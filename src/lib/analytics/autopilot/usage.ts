import { AsyncLocalStorage } from "node:async_hooks";
import { ensureSchema, sql } from "../db";
import { readPlatformSettings } from "./settings";

/**
 * Spending limits per site. Every AI request and every paid Google results lookup made while working on a site is
 * counted against that site for the month. Past the limit, that site's agents pause what costs money until next month
 * (the owner sees why); the other sites carry on. Work not tied to one site is not counted.
 */
const site = new AsyncLocalStorage<{ accountId: string }>();

/** Runs `work` on behalf of one site, so what it spends is counted for that site. */
export const forSite = <T>(accountId: string, work: () => Promise<T>): Promise<T> => site.run({ accountId }, work);
/** Runs `work` as the platform's own (a check of the app, not work for the site): nothing is counted against a site. */
export const asPlatform = <T>(work: () => Promise<T>): Promise<T> => site.exit(work);
export const currentSite = (): string | null => site.getStore()?.accountId ?? null;

export type Spend = "ai" | "search";
/** Defaults the platform owner can change in the platform keys (aiMonthlyLimit, searchMonthlyLimit). */
export const DEFAULT_LIMITS: Record<Spend, number> = { ai: 3000, search: 1500 };

let cached: { at: number; limits: Record<Spend, number> } | null = null;
export async function monthlyLimits(): Promise<Record<Spend, number>> {
  if (cached && Date.now() - cached.at < 60_000) return cached.limits;
  const p = await readPlatformSettings().catch(() => null);
  const pick = (v: unknown, d: number) => (typeof v === "number" && v > 0 ? v : d);
  const limits = { ai: pick(p?.aiMonthlyLimit, DEFAULT_LIMITS.ai), search: pick(p?.searchMonthlyLimit, DEFAULT_LIMITS.search) };
  cached = { at: Date.now(), limits };
  return limits;
}

export class SpendingLimitReached extends Error {
  name = "SpendingLimitReached";
}

/**
 * For a `.catch` that turns a failed lookup into "nothing found": a reached spending limit is passed on instead, so
 * the work pauses visibly rather than saving "nothing found" as if it were a result.
 */
export const nullUnlessLimit = (e: unknown): null => {
  if (e instanceof SpendingLimitReached) throw e;
  return null;
};

const month = () => new Date().toISOString().slice(0, 7);

/**
 * A site proven to be this account's, for the address the account works on (profile.siteDomain): its Shopify store's
 * own domain is that address, or the signed in Google account has that address's Search Console property. Anyone can
 * type any web address, so until one of these is true the agents only do a small trial there (TRIAL_LIMITS), never
 * full work on a site that may belong to someone else. Connections that aren't tied to the address (a Wix or Webflow
 * site of one's own, a snippet flag kept from an earlier address) don't count. The platform owner's accounts always do.
 */
const verifiedCache = new Map<string, { at: number; ok: boolean }>();
export async function siteVerified(accountId: string): Promise<boolean> {
  const hit = verifiedCache.get(accountId);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.ok;
  const ok = await (async () => {
    const [{ getConnection }, { readProfile, bareDomain }, { isAdmin }, { readAccountAutopilot }, { shopifyGql }] = await Promise.all([
      import("../connection"),
      import("../profile"),
      import("../accounts"),
      import("./settings"),
      import("./shopify"),
    ]);
    const [acct] = await sql`SELECT email FROM insights_accounts WHERE id = ${accountId}`.catch(() => [] as { email: string | null }[]);
    if (acct?.email && (await isAdmin(String(acct.email)))) return true;
    const [conn, profile, auto] = await Promise.all([
      getConnection(accountId).catch(() => null),
      readProfile(accountId).catch(() => null),
      readAccountAutopilot(accountId).catch(() => null),
    ]);
    const domain = profile?.siteDomain ?? null;
    // Search Console: the signed in Google account has this exact address.
    if (conn?.gscSiteUrl && domain && bareDomain(conn.gscSiteUrl) === domain) return true;
    // Shopify: the connected store's own domain is this address (or it has none yet and no other address is set).
    if (auto?.shopDomain && auto.shopTokenEnc) {
      const d = await shopifyGql<{ shop: { primaryDomain: { host: string } } }>(
        { accountId, shopDomain: auto.shopDomain },
        "{ shop { primaryDomain { host } } }",
      ).catch(() => null);
      // Shopify didn't answer: the store's own token proves the owner, so a brief outage never puts them on the trial.
      if (!d) return true;
      const host = bareDomain(d.shop.primaryDomain.host) ?? d.shop.primaryDomain.host.toLowerCase();
      // No address set yet: the store's own domain becomes it, so the store is the site.
      if (!domain || host === domain) return true;
    }
    return false;
  })().catch(() => false);
  verifiedCache.set(accountId, { at: Date.now(), ok });
  return ok;
}

/** A month's AI and Google lookups for a site not yet proven to be the account's: enough to show what the app does. */
export const TRIAL_LIMITS: Record<Spend, number> = { ai: 40, search: 40 };

/**
 * Daily rank checks are how every change is measured, so the Google results limit keeps room for them: about 30
 * results a day (15 searches, 2 each) for the rest of the month, at most 40% of the limit. Other agents stop at the
 * limit minus that room; the rank tracker may use all of it. Without this, busy agents used the month up and rankings
 * went unchecked until the next month.
 */
export const MEASURE_PER_DAY = 30;
export function measureReserve(limit: number, now = new Date()): number {
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const daysLeft = daysInMonth - now.getUTCDate() + 1;
  return Math.min(daysLeft * MEASURE_PER_DAY, Math.floor(limit * 0.4));
}
/** How much of the month's limit a request may use: all of it for measurement, the rest less the measurement room. */
export const allowedUse = (limit: number, reserve: number, measure: boolean): number => (measure ? limit : limit - reserve);

/**
 * Counts a paid request (n units, 1 by default) for the current site, and refuses it once the site's monthly limit is
 * used up. `measure` marks the daily rank check, which may use the room the other agents leave for it.
 */
export async function spend(kind: Spend, n = 1, opts: { measure?: boolean } = {}): Promise<void> {
  const accountId = currentSite();
  if (!accountId) return;
  await ensureSchema();
  const verified = await siteVerified(accountId);
  const limit = verified ? (await monthlyLimits())[kind] : TRIAL_LIMITS[kind];
  const reserve = verified && kind === "search" ? measureReserve(limit) : 0;
  const allowed = allowedUse(limit, reserve, Boolean(opts.measure));
  const [row] = await sql`
    INSERT INTO insights_usage (account_id, month, ai, search) VALUES (${accountId}, ${month()}, ${kind === "ai" ? n : 0}, ${kind === "search" ? n : 0})
    ON CONFLICT (account_id, month) DO UPDATE SET ai = insights_usage.ai + EXCLUDED.ai, search = insights_usage.search + EXCLUDED.search
    RETURNING ai, search`;
  const used = Number(kind === "ai" ? row.ai : row.search);
  if (used > allowed) {
    // Refused requests aren't spent, so they don't count.
    await sql`UPDATE insights_usage SET ai = ai - ${kind === "ai" ? n : 0}, search = search - ${kind === "search" ? n : 0}
      WHERE account_id = ${accountId} AND month = ${month()}`.catch(() => undefined);
    throw new SpendingLimitReached(
      !verified
        ? "This site's free trial is used up. Connect your store, or Search Console for this site, to show it's yours and the agents carry on in full."
        : allowed < limit
          ? `This site used its Google results limit for the month (${allowed} of ${limit}; the rest is kept for daily rank checks). That part pauses until next month.`
          : `This site used its ${kind === "ai" ? "AI" : "Google results"} limit for the month (${limit}). That part pauses until next month.`,
    );
  }
}

export async function usageThisMonth(accountId: string): Promise<{ ai: number; search: number; limits: Record<Spend, number> }> {
  await ensureSchema();
  const [row] = await sql`SELECT ai, search FROM insights_usage WHERE account_id = ${accountId} AND month = ${month()}`;
  return { ai: Number(row?.ai ?? 0), search: Number(row?.search ?? 0), limits: await monthlyLimits() };
}
