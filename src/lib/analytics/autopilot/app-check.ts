import { createHash } from "node:crypto";
import { ensureSchema, sql } from "../db";
import type { Connection } from "../connection";
import { getOverview } from "../overview";
import { readProfile } from "../profile";
import { lateDays } from "../simple-screen";
import type { OverviewResponse } from "../types";
import { weeklyReportData, type WeeklyReportData } from "./alerts";
import type { Problem } from "./inspector";
import { readAccountAutopilot, readPlatformSettings, aiProvider } from "./settings";
import { readStrategy } from "./strategist";
import { asPlatform, siteVerified } from "./usage";
import { readClientErrors } from "./client-errors";
import { findProspects } from "./backlinks";
import { readSiteKeywords } from "./site-keywords";
const domainOf = (site: string) => new URL(site.replace(/^sc-domain:/, "https://")).hostname.replace(/^www\./, "");
import { hasSecondAi, reviewCustomerView } from "./writer";

/**
 * The App checker: part of the Inspector that looks past each agent's own job. It opens a site's account the way the
 * owner sees it and asks: does anything look broken, empty, contradictory, confusing or worse than on other sites?
 * The other agents check that their own work ran; this one checks what the customer ends up looking at.
 *
 * 1. Rules, every 6 hours: each section loads, loads fast, shows no "NaN"/"undefined"/dashes, agrees with what is
 *    connected, and isn't empty while it is filled on most other sites of the same age.
 *    The dashboard's numbers are read fresh too: they load, add up, and aren't missing days Google is late with.
 * 2. Once a day, a second AI reads the whole view as a demanding first time customer and lists anything that looks
 *    wrong, and the first AI confirms each point against the data before it counts (nothing guessed is reported).
 *
 * Other sites are compared by shape only (which sections have content), never by their data.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const KEY = (id: string) => `app_check:${id}`;
/** When the last full checks started in this process, to cap them per tick. */
let recent: number[] = [];

const within = <T>(work: Promise<T>, ms: number, why: string): Promise<T> =>
  Promise.race([work, new Promise<T>((_, no) => setTimeout(() => no(new Error(why)), ms).unref?.())]);

/** The view as JSON under the AI's size budget, shortened by dropping detail, never by cutting the JSON midway. */
export function fitView(view: Record<string, unknown>, max = 9000): string {
  // Fields shortened here are named in "shortenedByChecker", so neither AI mistakes the shortening for what the customer sees.
  let json = JSON.stringify(view);
  const r = view.report as Record<string, unknown> | null | undefined;
  const shortened: string[] = [];
  for (const field of ["agents", "plan", "traffic", "shopify"]) {
    if (json.length <= max || !r) break;
    if (Array.isArray(r[field])) r[field] = (r[field] as unknown[]).slice(0, 3);
    else if (r[field] && typeof r[field] === "object") r[field] = "(left out for length)";
    else continue;
    shortened.push(`report.${field}`);
    json = JSON.stringify({ ...view, shortenedByChecker: shortened });
  }
  if (json.length <= max) return json;
  return JSON.stringify({ ...view, report: "(left out for length)", shortenedByChecker: ["report"] });
}

/** Which parts of the app have something to show for this site. Shape only, shared between sites for comparison. */
export type Shape = Record<Section, boolean>;
type Section = "visits" | "plan" | "backlinks" | "keywords" | "pages" | "ranks" | "business" | "changes";
const SECTION_NAME: Record<Section, string> = {
  visits: "Report: where visits came from",
  plan: "Report: this week's plan",
  backlinks: "Backlinks list",
  keywords: "Keywords list",
  pages: "Site pages read",
  ranks: "Daily rank checks",
  business: "Business profile",
  changes: "Changes made by the autopilot",
};
/** Sections a site on the free trial (not yet shown to be the owner's) may leave empty: its small limits run out first. */
const TRIAL_MAY_LACK: Section[] = ["plan", "backlinks", "changes"];
/** Days after connecting by which a working site has each section filled. */
const READY_DAYS: Record<Section, number> = { visits: 7, plan: 8, backlinks: 5, keywords: 3, pages: 3, ranks: 4, business: 3, changes: 7 };

interface Saved {
  at: string;
  /** Each section's last repair and how many in a row didn't fill it, so a repair that doesn't work is escalated, not repeated. */
  repairs?: Partial<Record<Section, { at: string; tries: number; failed?: boolean }>>;
  aiAt: string | null;
  /** When the AI review last ran, worked or not, so a failing AI isn't retried (and paid for) every hour. */
  aiTriedAt?: string | null;
  shape: Shape;
  age: number;
  problems: Problem[];
  aiProblems: Problem[];
}

async function readSaved(accountId: string): Promise<Saved | null> {
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${KEY(accountId)}`.catch(() => [] as { value: string | null }[]);
  try {
    return row?.value ? (JSON.parse(row.value) as Saved) : null;
  } catch {
    return null;
  }
}

/** Every string a customer would read, with where it came from. Addresses and paths are skipped. */
export function visibleText(value: unknown, path = ""): { path: string; text: string }[] {
  if (typeof value === "number") return Number.isFinite(value) ? [] : [{ path, text: String(value) }];
  if (typeof value === "string") return /^(https?:\/\/|\/)\S*$/.test(value) || /^\d{4}-\d\d-\d\dT/.test(value) ? [] : [{ path, text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => visibleText(v, `${path}[${i}]`));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => (/^(at|url|path|domain|currency)$/.test(k) ? [] : visibleText(v, path ? `${path}.${k}` : k)));
  return [];
}

/** Text a customer should never see: leaked code values, or dashes (the app's writing rule). */
export function badText(text: string): string | null {
  if (/\bNaN\b|\bundefined\b|\[object Object\]|\bInfinity\b/.test(text)) return "a broken value";
  if (/^null$/.test(text.trim())) return "a broken value";
  if (/\s[-–—]\s|[–—]/.test(text)) return "a dash";
  return null;
}

/** What the rules find; pure so it can be tested. */
export function ruleProblems(input: {
  report: WeeklyReportData | null;
  reportError: string | null;
  reportMs: number;
  conn: { ga: boolean; gsc: boolean };
  /** False on the free trial. */
  verified: boolean;
  /** With the autopilot off, the agents rightly leave their sections empty. */
  autopilotOn: boolean;
  shape: Shape;
  age: number;
  peers: { shape: Shape; age: number }[];
}): Problem[] {
  const out: Problem[] = [];
  const add = (id: string, text: string, fix: string) => out.push({ id: `app:${id}`, text, fix, who: "watching", platform: true });
  if (input.reportError) add("report-fails", `The Report page can't load for this site: ${input.reportError.slice(0, 200)}`, "The platform owner is told, so the cause gets fixed.");
  else if (input.reportMs > 15_000) add("report-slow", `The Report page took ${Math.round(input.reportMs / 1000)} seconds to build for this site.`, "The platform owner is told, so it can be made faster.");
  const r = input.report;
  if (r) {
    if (input.conn.ga && r.traffic === "error") add("ga-unread", "Google Analytics is connected, but the Report couldn't read it.", "The platform owner is told. If it stays, reconnect Google in Settings.");
    if (r.shopify === "error") add("shop-unread", "The store is connected, but its orders couldn't be read for the Report.", "The platform owner is told. If it stays, reconnect the store under Content.");
    if (r.backlinks === "error") add("backlinks-unread", "The backlinks list couldn't be read for the Report.", "The platform owner is told, so the cause gets fixed.");
    const bad = visibleText(r)
      .map((t) => ({ ...t, why: badText(t.text) }))
      .filter((t) => t.why);
    if (bad.length) add("bad-text", `The Report shows ${bad[0].why} in "${bad[0].text.slice(0, 120)}"${bad.length > 1 ? ` and ${bad.length - 1} more places` : ""}.`, "The platform owner is told, so the wording gets fixed.");
  }
  // Empty well past when it should be filled, while most sites of that age have it: a gap a customer would notice.
  const grown = input.peers.filter((p) => p.age >= 7);
  // A Report that failed to load says nothing about which sections are empty; its failure is the one finding.
  for (const s of r ? (Object.keys(READY_DAYS) as Section[]) : []) {
    if (input.shape[s] || input.age < READY_DAYS[s]) continue;
    const others = grown.filter((p) => p.age >= READY_DAYS[s]);
    const filled = others.filter((p) => p.shape[s]).length;
    // With no other site to compare, or empty on most of them too, it depends on the site (a new store, no traffic
    // yet), not a sign this one is broken.
    if (!others.length || filled / others.length < 0.5) continue;
    // Already reported as its cause, or not possible on this site.
    if (s === "visits" && (!input.conn.ga || r?.traffic === "error")) continue;
    if (s === "backlinks" && r?.backlinks === "error") continue;
    if (!input.verified && TRIAL_MAY_LACK.includes(s)) continue;
    if (!input.autopilotOn && s !== "visits") continue;
    add(`empty:${s}`, `${SECTION_NAME[s]} is still empty ${Math.floor(input.age)} days after this site connected Google, while ${filled} of ${others.length} other sites have it.`, "The platform owner is told, so the agent that fills it gets looked at.");
  }
  return out;
}

/** Whether the dashboard's own numbers load, add up and are up to date, so a wrong headline is found before the owner sees it. */
export function dashboardProblems(o: Pick<OverviewResponse, "ga" | "gsc"> | null, error: string | null): Problem[] {
  const out: Problem[] = [];
  const add = (id: string, text: string, fix: string) => out.push({ id: `app:dash-${id}`, text, fix, who: "watching", platform: true });
  if (error || !o) {
    add("fails", `The dashboard's numbers can't load for this site: ${(error ?? "no answer").slice(0, 200)}`, "The platform owner is told, so the cause gets fixed.");
    return out;
  }
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const apart = (a: number, b: number) => Math.abs(a - b) > Math.max(3, Math.max(a, b) * 0.05);
  for (const [id, name, r] of [["ga", "Google Analytics", o.ga], ["gsc", "Search Console", o.gsc]] as const)
    if (r.status === "error" && !/^Choose a /.test(r.error ?? "")) add(id, `The dashboard couldn't read ${name}: ${(r.error ?? "no reason given").slice(0, 200)}`, "It is read again in 6 hours. If it stays, reconnect Google in Settings.");
  const gsc = o.gsc.status === "live" ? o.gsc.data : null;
  if (gsc) {
    const c = sum(gsc.daily.map((d) => d.clicks));
    if (apart(c, gsc.totals.clicks.value)) add("clicks", `The dashboard's daily clicks add up to ${c}, but its total says ${gsc.totals.clicks.value}.`, "The code repair agent looks at the cause.");
    const late = lateDays(gsc.daily);
    if (late) add("late", `Search Console hasn't reported the last ${late === 1 ? "day" : `${late} days`} of the period yet, so clicks look lower than they are.`, "Nothing to do: Google fills them in, and the dashboard says so meanwhile.");
  }
  const ga = o.ga.status === "live" ? o.ga.data : null;
  if (ga) {
    const v = sum(ga.daily.map((d) => d.pageViews));
    if (apart(v, ga.totals.pageViews.value)) add("views", `The dashboard's daily page views add up to ${v}, but its total says ${ga.totals.pageViews.value}.`, "The code repair agent looks at the cause.");
  }
  return out;
}

async function shapeOf(accountId: string, report: WeeklyReportData | null, conn: Connection | null): Promise<Shape> {
  const [counts] = await sql`
    SELECT
      (SELECT count(*) FROM insights_tracked_keywords t JOIN insights_keyword_lists l ON l.id = t.list_id WHERE l.account_id = ${accountId}) AS keywords,
      (SELECT count(*) FROM insights_site_pages WHERE account_id = ${accountId}) AS pages,
      (SELECT count(*) FROM insights_rank_daily WHERE account_id = ${accountId} AND checked_on > now() - interval '4 days') AS ranks,
      (SELECT count(*) FROM insights_autopilot_changes WHERE account_id = ${accountId}) AS changes`;
  const profile = await readProfile(accountId).catch(() => null);
  const strategy = await readStrategy(accountId).catch(() => null);
  const traffic = report && Array.isArray(report.traffic) ? report.traffic : [];
  const bl = report && report.backlinks && typeof report.backlinks === "object" ? report.backlinks : null;
  return {
    visits: traffic.length > 0,
    plan: Boolean(strategy && Date.now() - Date.parse(strategy.at) < 8 * DAY && strategy.moves.length),
    backlinks: Boolean(bl?.found),
    keywords: Number(counts?.keywords ?? 0) > 0,
    // Every site has its public pages read, Shopify stores too: an empty list means the reader isn't working.
    pages: Number(counts?.pages ?? 0) > 0,
    ranks: Number(counts?.ranks ?? 0) > 0,
    business: Boolean(profile?.about),
    changes: Number(counts?.changes ?? 0) > 0,
  };
}

/** Days since the site connected Google (0 when it hasn't). */
async function ageOf(accountId: string): Promise<number> {
  // From connecting Google, not from signing up: a site that waited to connect isn't late.
  const [row] = await sql`SELECT connected_at AS since FROM insights_account_google WHERE account_id = ${accountId}`;
  return row?.since ? (Date.now() - Date.parse(String(row.since))) / DAY : 0;
}

/**
 * Puts the agent that fills an empty section back to work now, instead of waiting for its usual turn. Returns what it
 * did, or null when no agent can fill it (then the code repair agent and the platform owner take it).
 */
async function repairSection(accountId: string, s: Section, conn: Connection | null, shape: Shape): Promise<string | null | "not-stalled"> {
  // Only what really puts the agent back to work counts as a repair: each agent's own conditions are checked first.
  const profile = await readProfile(accountId).catch(() => null);
  switch (s) {
    case "plan":
      await sql`DELETE FROM insights_settings WHERE key = ${`strategy_tried:${accountId}`}`;
      await sql`UPDATE insights_settings SET updated_at = now() - interval '8 days' WHERE key = ${`strategy:${accountId}`}`;
      return "The Strategist was told to plan this site on the next hourly check.";
    case "business":
      if (!profile?.siteDomain || profile.aboutSource === "owner") return null;
      await sql`DELETE FROM insights_settings WHERE key = ${`business_tried:${accountId}`}`;
      return "The business profile agent was told to read the site again on the next hourly check.";
    case "keywords": {
      // The list is filled from the Strategist's targets; it can only pick searches the agents already know. With
      // keyword ideas for the site's pages on hand, it plans again on the next hourly check and adds them as targets.
      if (!(await readSiteKeywords(accountId).catch(() => [])).some((k) => k.role !== "support")) return null;
      await sql`DELETE FROM insights_settings WHERE key = ${`strategy_tried:${accountId}`}`;
      await sql`UPDATE insights_settings SET updated_at = now() - interval '8 days' WHERE key = ${`strategy:${accountId}`}`;
      return "The Strategist was told to plan again on the next hourly check, from the keyword ideas found for this site's pages.";
    }
    case "ranks":
      if (!shape.keywords) return null;
      await sql`UPDATE insights_account_autopilot SET upkeep_tried_at = NULL WHERE account_id = ${accountId}`;
      return "The rank tracker was told to check this site on the next hourly check.";
    case "changes": {
      const [a] = await sql`SELECT last_run_at, shop_token_enc IS NOT NULL AS shop FROM insights_account_autopilot WHERE account_id = ${accountId}`;
      // A run in the last 20 hours that changed nothing is the autopilot's own finding (autopilot:idle), not a stall.
      if (a?.last_run_at && Date.now() - Date.parse(String(a.last_run_at)) < 20 * HOUR) return "not-stalled";
      // With neither a store nor a website the autopilot can't run; the Inspector already tells the owner.
      if (!(String(a?.shop) === "true" || String(a?.shop) === "t") && !profile?.siteDomain) return null;
      await sql`UPDATE insights_account_autopilot SET run_tried_at = NULL WHERE account_id = ${accountId}`;
      return "The autopilot was told to run for this site on the next hourly check.";
    }
    case "backlinks": {
      // Found until now only when the owner opened the Backlinks page; the checker finds them itself.
      const platform = await readPlatformSettings();
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? null);
      if (!platform.serperKey || !domain) return null;
      const list = await findProspects(accountId, platform.serperKey, domain, profile?.brandName ?? null);
      return `The backlink agent searched now and found ${list.prospects.length} ${list.prospects.length === 1 ? "site" : "sites"}.`;
    }
    default:
      return null;
  }
}

/**
 * Runs the App checker for one site when due, and returns what it found (the saved findings between runs).
 * Never throws: a failure of the checker itself is reported as a problem, not swallowed.
 */
export async function appCheck(accountId: string, conn: Connection | null, opts: { force?: boolean; readOnly?: boolean } = {}): Promise<Problem[]> {
  try {
    await ensureSchema();
    const saved = await readSaved(accountId);
    const kept = saved ? [...saved.problems, ...saved.aiProblems] : [];
    // The Inspector page and the Strategist only read what the last check found; the hourly tick runs it.
    if (opts.readOnly || (saved && !opts.force && Date.now() - Date.parse(saved.at) < 6 * HOUR)) return kept;
    // At most two full checks in any 10 minutes, so the hourly tick keeps its time for the agents' real work.
    recent = recent.filter((t) => Date.now() - t < 10 * 60_000);
    if (recent.length >= 2 && !opts.force) return kept;
    recent.push(Date.now());
    const started = Date.now();
    let reportError: string | null = null;
    // Built as the platform's own check: it isn't counted against the site's monthly limits.
    const report = await asPlatform(() => within(weeklyReportData(accountId), 60_000, "The Report took over a minute to build.")).catch((e) => ((reportError = (e as Error).message), null));
    const reportMs = Date.now() - started;
    const shape = await shapeOf(accountId, report, conn);
    const age = await ageOf(accountId);
    const peerRows = await sql`SELECT key, value FROM insights_settings WHERE key LIKE 'app_check:%' AND key <> ${KEY(accountId)}`.catch(() => [] as { key: string; value: string }[]);
    const peers = peerRows.flatMap((r) => {
      try {
        const v = JSON.parse(String(r.value)) as Saved;
        return v.shape ? [{ shape: v.shape, age: v.age + (Date.now() - Date.parse(v.at)) / DAY }] : [];
      } catch {
        return [];
      }
    });
    const verified = await siteVerified(accountId).catch(() => true);
    const autopilotOn = Boolean((await readAccountAutopilot(accountId).catch(() => null))?.enabled);
    const problems = ruleProblems({ report, reportError, reportMs, conn: { ga: Boolean(conn?.gaPropertyId), gsc: Boolean(conn?.gscSiteUrl) }, verified, autopilotOn, shape, age, peers });

    // The dashboard itself, read fresh the way the owner's screen reads it.
    if (conn) {
      let dashError: string | null = null;
      const dash = await within(getOverview(accountId, "28d", conn, "", true, conn.gaExcludeHosts), 45_000, "It took over 45 seconds.").catch((e) => ((dashError = (e as Error).message), null));
      problems.push(...dashboardProblems(dash, dashError));
    }

    // Act, don't just show: an empty section's agent is put back to work, once a day at most (the backlink search,
    // which spends the site's searches, once a week). Two repairs in a row that didn't fill it: no more repeating,
    // it stays listed for the code repair agent.
    const repairs = { ...(saved?.repairs ?? {}) };
    for (const s of Object.keys(repairs) as Section[]) if (shape[s]) delete repairs[s];
    for (const p of problems) {
      const s = /^app:empty:(\w+)$/.exec(p.id)?.[1] as Section | undefined;
      if (!s) continue;
      const last = repairs[s];
      if (last && last.tries >= 2) {
        p.fix = `An agent was put back to work on it ${last.tries} times without result, so the code repair agent looks at the cause.`;
        continue;
      }
      // A try that failed (an AI or search service down) is retried a day later, not after the weekly wait.
      if (last && Date.now() - Date.parse(last.at) < (s === "backlinks" && !last.failed ? 7 : 1) * DAY) {
        p.fix = "An agent was put back to work on it recently; if it stays empty, the code repair agent looks at the cause.";
        continue;
      }
      let failed = false;
      const did = await repairSection(accountId, s, conn, shape).catch((e) => ((failed = true), console.error(`app check repair of ${s} failed: ${(e as Error).message}`), null));
      // A failed attempt counts as a try (retried after the wait); one whose conditions don't hold is not recorded, so
      // it is checked afresh next time (a key added, a domain set).
      if (did || failed) repairs[s] = { at: new Date().toISOString(), tries: (last?.tries ?? 0) + 1, ...(failed ? { failed: true } : {}) };
      if (did === "not-stalled") p.id = "";
      else if (did) {
        p.who = "repaired";
        p.fix = did;
      } else if (failed) p.fix = "Putting its agent back to work failed this time; it is tried again later.";
      else p.fix = "No agent can fill it by itself here right now, so the code repair agent looks at the cause.";
    }
    // Not stalled after all: the autopilot's own idle finding covers it.
    for (let i = problems.length - 1; i >= 0; i--) if (!problems[i].id) problems.splice(i, 1);

    // What broke in owners' browsers in the last 3 days: script errors, failed requests, layout and drawing crashes.
    const browser = (await readClientErrors(accountId)).filter((e) => Date.now() - Date.parse(e.last) < 3 * DAY);
    for (const e of browser.slice(0, 8)) {
      problems.push({
        id: `app:browser:${createHash("sha1").update(`${e.kind}|${e.message}|${e.where}`).digest("hex").slice(0, 10)}`,
        text: `In the owner's browser (${e.kind}${e.where ? ` on ${e.where}` : ""}${e.width ? `, ${e.width}px wide` : ""}), ${e.count} ${e.count === 1 ? "time" : "times"}: ${e.message.slice(0, 200)}`,
        fix: "The code repair agent fixes it in the app's code.",
        who: "watching",
        platform: true,
      });
    }

    // Every 3 days (the rule checks above run every hour for free): a second AI reads the whole view like a customer
    // would, and the first confirms each point. A failed try waits a day before the next, so it can't spend every hour.
    let aiProblems = saved?.aiProblems ?? [];
    let aiAt = saved?.aiAt ?? null;
    let aiTriedAt = saved?.aiTriedAt ?? null;
    const since = (t: string | null) => (t ? Date.now() - Date.parse(t) : Infinity);
    if (report && ((since(aiAt) > 3 * DAY && since(aiTriedAt) > DAY) || opts.force)) {
      aiTriedAt = new Date().toISOString();
      const ai = aiProvider(await readPlatformSettings());
      // It needs two AI services to find and confirm; with one, only the rule checks run, and findings from an earlier
      // review are dropped instead of being shown for good with nothing left to recheck them.
      if (!hasSecondAi(ai)) {
        aiProblems = [];
        aiAt = null;
      }
      if (ai && hasSecondAi(ai)) {
        const [profile, auto, strategy] = await Promise.all([readProfile(accountId).catch(() => null), readAccountAutopilot(accountId).catch(() => null), readStrategy(accountId).catch(() => null)]);
        const view = {
          site: profile?.siteDomain ?? null,
          connected: { googleAnalytics: Boolean(conn?.gaPropertyId), searchConsole: Boolean(conn?.gscSiteUrl), store: Boolean(auto?.shopTokenEnc) },
          daysSinceConnected: Math.floor(age),
          autopilotOn: Boolean(auto?.enabled),
          sectionsWithContent: shape,
          report,
          planMadeAt: strategy?.at ?? null,
          ruleFindings: problems.map((p) => p.text),
        };
        const usual = (Object.keys(READY_DAYS) as Section[]).filter((s) => peers.filter((p) => p.age >= READY_DAYS[s]).some((p) => p.shape[s]));
        // A busy or failed AI keeps the earlier findings and tries again a day later; its outage shows on the status board.
        const issues = await asPlatform(() => within(reviewCustomerView(ai, fitView(view), usual.map((s) => SECTION_NAME[s])), 150_000, "The customer view review took too long.")).catch(
          (e) => (console.error(`app check AI review failed: ${(e as Error).message}`), null)
        );
        if (issues) aiProblems = issues.map((i) => ({
          id: `app:ai:${createHash("sha1").update(i.text).digest("hex").slice(0, 10)}`,
          text: `Customer view check: ${i.text}`,
          fix: i.fix || "The platform owner is told, so it gets fixed.",
          who: "watching" as const,
          platform: true,
        }));
        if (issues) aiAt = new Date().toISOString();
      }
    }
    // A shape read from a failed Report isn't the site's real one, so other sites keep comparing with the last good one.
    const next: Saved = { at: new Date().toISOString(), aiAt, aiTriedAt, shape: report || !saved?.shape ? shape : saved.shape, age, problems, aiProblems, repairs };
    await sql`INSERT INTO insights_settings (key, value) VALUES (${KEY(accountId)}, ${JSON.stringify(next)})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
    return [...problems, ...aiProblems];
  } catch (e) {
    return [{ id: "app:checker", text: `The App checker couldn't look at this site: ${(e as Error).message.slice(0, 200)}`, fix: "It tries again next hour by itself.", who: "watching", platform: true }];
  }
}
