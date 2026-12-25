import crypto from "crypto";
import { alsoSearched, canBuySearches, domainKeywords, keReady, keywordData, relatedKeywords, urlKeywords, type KeKeywordData } from "./autopilot/keywords-everywhere";
import { ensureSchema, hasDatabase, sql } from "./db";
import { ADS_SCOPE, GoogleApiError, googleRequest, hasScope, type GoogleAuth } from "./google-auth";
import { report } from "./autopilot/status";
import type { Competition, KeywordIdea, KeywordStatus } from "./keyword-options";
import { tokenSecret } from "./oauth-client";
import { decrypt, encrypt } from "./secrets";

/**
 * Keyword ideas and search volume, from two sources that each do what they are best at. Google Keyword Planner (the
 * Google Ads API) gives the volumes: it's free, and Keywords Everywhere sells the same Google numbers. Keywords
 * Everywhere finds searches Planner can't (what rivals and pages rank for, related searches) and gives volumes when
 * Planner can't. Planner runs on the platform owner's Google Ads account (developer token, Ads account ID and a Google
 * login with the adwords scope), so customers need nothing of their own.
 */

const SETTING_KEY = "google_ads";
const PLATFORM_TOKEN_KEY = "platform_ads_token";
const CACHE_HOURS = 24;

interface AdsSettings {
  developerToken?: string;
  customerId?: string;
  loginCustomerId?: string;
}

const apiBase = () => `https://googleads.googleapis.com/${process.env.GOOGLE_ADS_API_VERSION || "v26"}`;
const digits = (id?: string) => id?.replace(/\D/g, "") || undefined;

async function readSettings(): Promise<AdsSettings> {
  let stored: AdsSettings = {};
  if (hasDatabase()) {
    await ensureSchema();
    const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${SETTING_KEY}`;
    const json = row?.value ? decrypt(row.value, await tokenSecret()) : null;
    if (json) stored = JSON.parse(json);
  }
  return {
    developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN || stored.developerToken,
    customerId: digits(process.env.GOOGLE_ADS_CUSTOMER_ID) || stored.customerId,
    loginCustomerId: digits(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID) || stored.loginCustomerId,
  };
}

export async function saveAdsSettings(patch: AdsSettings): Promise<void> {
  if (!hasDatabase()) throw new Error("A database is needed to save Google Ads settings.");
  const current = await readSettings();
  const next: AdsSettings = { ...current };
  if (patch.developerToken !== undefined) next.developerToken = patch.developerToken.trim() || undefined;
  if (patch.customerId !== undefined) next.customerId = digits(patch.customerId);
  if (patch.loginCustomerId !== undefined) next.loginCustomerId = digits(patch.loginCustomerId);
  // A new token or manager account can change which accounts are reachable.
  if (patch.developerToken !== undefined || patch.loginCustomerId !== undefined) {
    if (patch.customerId === undefined) next.customerId = undefined;
  }
  const value = encrypt(JSON.stringify(next), await tokenSecret());
  await sql`
    INSERT INTO insights_settings (key, value) VALUES (${SETTING_KEY}, ${value})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

/** Turns Google Ads API errors into a plain next step. */
export function explainAdsError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const raw = err instanceof GoogleApiError ? `${err.message} ${JSON.stringify(err.details)}` : err.message;
  if (raw.includes("DEVELOPER_TOKEN_NOT_APPROVED")) {
    return "Your developer token only has test access. In Google Ads, open Admin, then API Center, and apply for Basic access. Keyword data works once Google approves it.";
  }
  if (raw.includes("DEVELOPER_TOKEN_INVALID") || raw.includes("DEVELOPER_TOKEN_PROHIBITED")) {
    return "Google didn't accept that developer token. Copy it again from Google Ads, under Admin, then API Center.";
  }
  if (raw.includes("has not been used in project") || raw.includes("SERVICE_DISABLED")) {
    return "The Google Ads API is turned off in your Google Cloud project. Enable it under APIs & Services, then try again in a few minutes.";
  }
  if (raw.includes("USER_PERMISSION_DENIED")) {
    return "Your Google account can't reach that Ads account directly. If it sits under a manager account, add the manager account ID.";
  }
  if (raw.includes("CUSTOMER_NOT_ENABLED")) {
    return "That Google Ads account isn't active yet. Finish setting it up in Google Ads, then try again.";
  }
  if (raw.includes("insufficient authentication scopes") || raw.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT")) {
    return "Reconnect your Google account to allow Keyword Planner access.";
  }
  return err.message;
}

function adsHeaders(s: AdsSettings): Record<string, string> {
  const headers: Record<string, string> = { "developer-token": s.developerToken! };
  if (s.loginCustomerId) headers["login-customer-id"] = s.loginCustomerId;
  return headers;
}

async function listAccounts(auth: GoogleAuth, s: AdsSettings): Promise<string[]> {
  const body = await googleRequest<{ resourceNames?: string[] }>(
    auth,
    `${apiBase()}/customers:listAccessibleCustomers`,
    undefined,
    adsHeaders(s)
  );
  return (body.resourceNames ?? []).map((r) => r.replace("customers/", ""));
}

/** The platform's Google login for Ads, saved by the admin's "Connect Google Ads" step. */
async function platformAuth(): Promise<GoogleAuth | null> {
  if (!hasDatabase()) return null;
  await ensureSchema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${PLATFORM_TOKEN_KEY}`;
  let enc = row?.value;
  if (!enc) {
    // Before accounts existed, the owner's own sign-in carried the Ads permission.
    const [legacy] = await sql`SELECT refresh_token_enc FROM insights_google_connection WHERE id = 'default'`.catch(() => []);
    enc = legacy?.refresh_token_enc ?? null;
  }
  const token = enc ? decrypt(enc, await tokenSecret()) : null;
  return token ? { kind: "oauth", refreshToken: token } : null;
}

export async function savePlatformAdsToken(refreshToken: string): Promise<void> {
  await ensureSchema();
  const value = encrypt(refreshToken, await tokenSecret());
  await sql`
    INSERT INTO insights_settings (key, value) VALUES (${PLATFORM_TOKEN_KEY}, ${value})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

const UNAVAILABLE = "Keyword data is being set up and will appear here soon.";

/** Setup progress. Customers only ever see "ready" or "unavailable"; the admin sees each step. */
export async function keywordStatus(admin: boolean): Promise<KeywordStatus> {
  const status = await adminKeywordStatus();
  // Keywords Everywhere works on its own; the owner still sees that Keyword Planner needs them.
  if (status.step !== "ready" && hasDatabase() && (await keReady().catch(() => false)))
    return admin ? { step: "ready", planner: status } : { step: "ready" };
  if (admin || status.step === "ready") return status;
  return { step: "unavailable", error: UNAVAILABLE };
}

async function adminKeywordStatus(): Promise<KeywordStatus> {
  const auth = await platformAuth();
  if (!auth || !(await hasScope(auth, ADS_SCOPE).catch(() => false))) return { step: "reconnect" };

  const s = await readSettings();
  if (!s.developerToken) return { step: "token" };

  let accounts: string[];
  try {
    accounts = await listAccounts(auth, s);
  } catch (err) {
    return { step: "token", error: explainAdsError(err), loginCustomerId: s.loginCustomerId };
  }
  if (!s.customerId) {
    if (accounts.length === 1) {
      await saveAdsSettings({ customerId: accounts[0] });
      return { step: "ready", customerId: accounts[0], loginCustomerId: s.loginCustomerId, accounts };
    }
    return {
      step: "account",
      accounts,
      loginCustomerId: s.loginCustomerId,
      error: accounts.length ? undefined : "This Google account has no Google Ads accounts. Create one at ads.google.com (no ads or billing needed), then reload.",
    };
  }
  return { step: "ready", accounts, customerId: s.customerId, loginCustomerId: s.loginCustomerId };
}

/** Whether keyword research works, without calling Google Ads: through Keywords Everywhere or Keyword Planner. */
export async function keywordsReady(): Promise<boolean> {
  if (hasDatabase() && (await keReady().catch(() => false))) return true;
  const s = await readSettings();
  if (!s.developerToken || !s.customerId) return false;
  const auth = await platformAuth();
  return auth ? hasScope(auth, ADS_SCOPE).catch(() => false) : false;
}

interface Metrics {
  avgMonthlySearches?: string;
  competition?: Competition;
  competitionIndex?: string;
  lowTopOfPageBidMicros?: string;
  highTopOfPageBidMicros?: string;
  monthlySearchVolumes?: { month: string; year: string; monthlySearches?: string }[];
}

const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const toNum = (v?: string) => (v === undefined ? null : Number(v));
const micros = (v?: string) => (v === undefined ? null : Number(v) / 1_000_000);

function toIdea(keyword: string, m: Metrics = {}): KeywordIdea {
  return {
    keyword,
    avgMonthlySearches: toNum(m.avgMonthlySearches),
    competition: m.competition ?? "UNKNOWN",
    competitionIndex: toNum(m.competitionIndex),
    lowBid: micros(m.lowTopOfPageBidMicros),
    highBid: micros(m.highTopOfPageBidMicros),
    trend: (m.monthlySearchVolumes ?? []).map((v) => ({
      month: `${v.year}-${String(MONTHS.indexOf(v.month) + 1).padStart(2, "0")}`,
      searches: Number(v.monthlySearches ?? 0),
    })),
  };
}

export interface KeywordQuery {
  keywords: string[];
  url?: string;
  geo: string;
  language: string;
}

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const cacheKey = `kw:${crypto.createHash("sha256").update(key).digest("hex")}`;
  const [row] = await sql`
    SELECT data FROM insights_report_cache
    WHERE cache_key = ${cacheKey} AND fetched_at > now() - make_interval(hours => ${CACHE_HOURS})`;
  if (row?.data) return JSON.parse(row.data) as T;
  const data = await load();
  await sql`
    INSERT INTO insights_report_cache (cache_key, data, fetched_at)
    VALUES (${cacheKey}, ${JSON.stringify(data)}::jsonb, now())
    ON CONFLICT (cache_key) DO UPDATE SET data = EXCLUDED.data, fetched_at = now()`.catch(() => undefined);
  return data;
}

async function adsCall<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const s = await readSettings();
  const auth = await platformAuth();
  if (!s.developerToken || !s.customerId || !auth) throw new Error(UNAVAILABLE);
  await ensureSchema();
  return cached(`${s.customerId}|${method}|${JSON.stringify(body)}`, () =>
    googleRequest<T>(auth, `${apiBase()}/customers/${s.customerId}:${method}`, body, adsHeaders(s)).then(
      (r) => (void report("keyword-planner", true), r),
      (err) => {
        // Keywords Everywhere steps in, so without this nobody would know. An expired Google login has no status. One odd
        // search (400), or Google being down for a moment, isn't something the owner can fix.
        const status = err instanceof GoogleApiError ? err.status : 0;
        const passing = status === 400 || status >= 500 || /fetch failed|timeout|timed out|aborted/i.test(String((err as Error)?.message));
        if (!passing) void report("keyword-planner", false, explainAdsError(err));
        throw err;
      }
    )
  );
}

const targeting = (q: KeywordQuery) => ({
  language: `languageConstants/${q.language}`,
  ...(q.geo ? { geoTargetConstants: [`geoTargetConstants/${q.geo}`] } : {}),
  keywordPlanNetwork: "GOOGLE_SEARCH",
});

/** Keywords Everywhere's names for the countries the app offers; "" is every country. */
const KE_COUNTRY: Record<string, string> = { "2840": "us", "2124": "ca", "2826": "uk", "2036": "au", "2356": "in", "": "" };
const ENGLISH = "1000";

export function keIdea(d: KeKeywordData): KeywordIdea {
  const c = d.competition;
  return {
    keyword: d.keyword,
    avgMonthlySearches: d.monthlySearches,
    competition: c === null ? "UNKNOWN" : c < 0.34 ? "LOW" : c < 0.67 ? "MEDIUM" : "HIGH",
    competitionIndex: c === null ? null : Math.round(c * 100),
    lowBid: null,
    highBid: null,
    trend: d.trend,
  };
}

const quiet = (what: string) => (e: unknown) => {
  // Out of credits or this site's limit: Keyword Planner's answer stands. A broken key is already on the status board.
  console.warn(`keywords everywhere ${what} skipped: ${e instanceof Error ? e.message : e}`);
  return [];
};

/** Volumes from Keywords Everywhere for up to 100 searches; empty when it can't answer. */
async function keVolumes(keywords: string[], q: Pick<KeywordQuery, "geo" | "language">): Promise<KeywordIdea[]> {
  const country = KE_COUNTRY[q.geo];
  if (country === undefined || q.language !== ENGLISH || !hasDatabase()) return [];
  const list = await keywordData(keywords, country).catch(quiet("volumes"));
  // It answers 0 for a search it has no number for, so 0 is "not known", never "nobody searches this".
  return list.filter((d) => d.monthlySearches > 0).map(keIdea);
}

/** Searches from Keywords Everywhere: those close to the first keyword, or what the page or site already ranks for. */
async function keSearches(q: KeywordQuery): Promise<string[]> {
  if (q.language !== ENGLISH || !hasDatabase() || !(await canBuySearches().catch(() => false))) return [];
  const found = new Set<string>(q.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean));
  for (const seed of q.keywords.slice(0, 1)) {
    for (const k of await relatedKeywords(seed).catch(quiet("related searches"))) found.add(k);
    for (const k of await alsoSearched(seed).catch(quiet("related searches"))) found.add(k);
  }
  if (q.url && !q.keywords.length) {
    const url = /^https?:\/\//.test(q.url) ? q.url : `https://${q.url}`;
    const home = URL.canParse(url) && new URL(url).pathname === "/";
    for (const r of await (home ? domainKeywords(url) : urlKeywords(url)).catch(quiet("page searches"))) found.add(r.keyword);
  }
  return [...found];
}

const byVolume = (a: KeywordIdea, b: KeywordIdea) => (b.avgMonthlySearches ?? -1) - (a.avgMonthlySearches ?? -1);

/** Both lists as one, the first list's numbers winning. */
export function mergeIdeas(first: KeywordIdea[], second: KeywordIdea[]): KeywordIdea[] {
  const all = new Map(first.map((i) => [i.keyword.toLowerCase(), i]));
  for (const i of second) if (!all.has(i.keyword.toLowerCase())) all.set(i.keyword.toLowerCase(), i);
  return [...all.values()].sort(byVolume);
}

/**
 * Keyword ideas from seed keywords, a website address, or both. `extra` also buys related and page searches from
 * Keywords Everywhere: only for the platform owner asking by hand, within the share of credits kept for this. The
 * agents ask for dozens of pages at a time, which would use a month of credits in one run; they buy what they need
 * themselves (idea-finder.ts).
 */
export async function keywordIdeas(q: KeywordQuery, extra = false): Promise<KeywordIdea[]> {
  if (!extra) return plannerIdeas(q);
  let failure: unknown = null;
  const planner = await plannerIdeas(q).catch((err) => ((failure = err), [] as KeywordIdea[]));
  const known = new Set(planner.map((i) => i.keyword.toLowerCase()));
  const more = (await keSearches(q)).filter((k) => !known.has(k));
  const sized = more.length ? await keywordVolumes({ ...q, keywords: more, url: undefined }).catch(() => []) : [];
  if (failure && !sized.length) throw failure;
  return mergeIdeas(planner, sized);
}

async function plannerIdeas(q: KeywordQuery): Promise<KeywordIdea[]> {
  const keywords = q.keywords.slice(0, 20);
  const url = q.url ? (/^https?:\/\//.test(q.url) ? q.url : `https://${q.url}`) : undefined;
  const seed = url && keywords.length
    ? { keywordAndUrlSeed: { url, keywords } }
    : url
      ? { urlSeed: { url } }
      : { keywordSeed: { keywords } };

  const body = await adsCall<{ results?: { text: string; keywordIdeaMetrics?: Metrics }[] }>(
    "generateKeywordIdeas",
    { ...targeting(q), includeAdultKeywords: false, pageSize: 200, ...seed }
  );
  return (body.results ?? [])
    .map((r) => toIdea(r.text, r.keywordIdeaMetrics))
    .sort(byVolume);
}

/** Search volume and competition for an exact list of keywords. */
export async function keywordVolumes(q: KeywordQuery): Promise<KeywordIdea[]> {
  const keywords = [...new Set(q.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))].slice(0, 1000);
  let failure: unknown = null;
  const known = await plannerVolumes(keywords, q).catch((err) => ((failure = err), new Map<string, KeywordIdea>()));
  // Planner down, or silent on some searches: the same Google numbers through Keywords Everywhere.
  const rest = keywords.filter((k) => known.get(k)?.avgMonthlySearches == null).slice(0, 100);
  const filled = rest.length ? await keVolumes(rest, q) : [];
  // With neither source the failure is told, never shown as "no searches".
  if (failure && !filled.length) throw failure;
  for (const i of filled) known.set(i.keyword, i);
  return keywords.map((k) => known.get(k) ?? toIdea(k));
}

async function plannerVolumes(keywords: string[], q: KeywordQuery): Promise<Map<string, KeywordIdea>> {
  const body = await adsCall<{ results?: { text: string; keywordMetrics?: Metrics }[] }>(
    "generateKeywordHistoricalMetrics",
    { ...targeting(q), keywords }
  );
  return new Map((body.results ?? []).map((r) => [r.text.toLowerCase(), toIdea(r.text, r.keywordMetrics)]));
}
