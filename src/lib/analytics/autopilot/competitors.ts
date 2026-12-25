import crypto from "node:crypto";
import { getConnection } from "../connection";
import { ensureSchema, sql } from "../db";
import { readProfile } from "../profile";
import { authorityOf, authorityReady, type Rival } from "./authority";
import { NOT_PROSPECTS } from "./backlinks";
import { clientListKnown, otherClient } from "./clients";
import type { SerpResult } from "./serp";
import { aiProvider, readPlatformSettings } from "./settings";
import { faithAllowed, isBig, readSiteKeywords, topicWords, workableSearch } from "./site-keywords";
import { siteFor } from "./site-source";
import { report } from "./status";
import { readTargets } from "./targets";
import { SpendingLimitReached } from "./usage";
import { hasSecondAi, loadRests, pickCompetitors } from "./writer";

/**
 * The top three competitors this site can really beat: small and medium businesses a buyer could choose instead of it,
 * ranking above it on its own searches. Big companies are left out by site strength until this site grows near them. Once a week one AI picks them from the Google results already saved for this site (no new paid lookups) and
 * a second AI has to agree, so magazines, hospitals, forums and marketplaces never pass for competitors. Everything the
 * owner sees is then counted live from the newest saved results. The agents act on it:
 * - pages for searches a competitor holds are worked on first (apps/competitors.ts),
 * - the Authority Coach studies who links to them, and the Strategist plans with the comparison.
 */

/** One saved page one, for one of the site's own searches. */
export interface SavedPage {
  keyword: string;
  at: string;
  organic: Pick<SerpResult, "position" | "domain" | "title" | "link">[];
}

export interface HeadToHead {
  keyword: string;
  /** Their place on Google page one. */
  theirs: number;
  /** This site's place on the same saved page, or null when it wasn't on page one. */
  yours: number | null;
  title: string;
}

export interface Compared {
  domain: string;
  /** Searches where they are above this site, and where this site is above them. */
  ahead: number;
  behind: number;
  /** Best chances first. */
  searches: HeadToHead[];
}

interface Picked {
  at: string;
  domains: string[];
  /** Site strength (Open PageRank, 0 to 10) by domain, this site's own included, where known. */
  strength: Record<string, number>;
}

/** Older saved results say too little about who ranks today. */
const SAVED_DAYS = 45;
const SHOWN = 3;
const CANDIDATES = 40;
/** Small and medium sites score under this on Open PageRank (0 to 10); well known brands and chains score above it. */
const MEDIUM = 4;
/** Past that, a site takes on others up to this much stronger than itself, so bigger companies come in as it grows. */
const STEP_UP = 1.5;
/** Medium itself: only now may big companies be chosen. */
export const hasGrown = (strength: number | null | undefined): boolean => (strength ?? 0) >= MEDIUM;
export const sizeLimit = (strength: number | null | undefined): number => Math.max(MEDIUM, (strength ?? 0) + STEP_UP);
const key = (accountId: string) => `competitors:${accountId}`;
const triedKey = (accountId: string) => `competitors_tried:${accountId}`;
const bare = (d: string) => d.toLowerCase().replace(/^www\./, "");
const within = (d: string, parent: string) => d === parent || d.endsWith(`.${parent}`);

/** Not a fault: nothing to compare yet, and why. Looked at again the next day. */
export class NothingToCompare extends Error {
  /** `checked`: the whole check ran and worked, it just found nobody. */
  constructor(message: string, readonly checked = false) {
    super(message);
  }
}

async function put(k: string, value: string): Promise<void> {
  await sql`INSERT INTO insights_settings (key, value) VALUES (${k}, ${value})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

async function readPicked(accountId: string): Promise<Picked | null> {
  await ensureSchema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${key(accountId)}`;
  try {
    return row?.value ? (JSON.parse(String(row.value)) as Picked) : null;
  } catch {
    return null;
  }
}

/** Sites whose weekly look is due. A failed try waits a day, or a week at the monthly limit. */
export async function accountsDueForCompetitors(limit: number): Promise<string[]> {
  await ensureSchema();
  const rows = await sql`
    SELECT a.account_id FROM insights_account_autopilot a
    LEFT JOIN insights_settings s ON s.key = 'competitors:' || a.account_id
    LEFT JOIN insights_settings f ON f.key = 'competitors_tried:' || a.account_id
    WHERE a.enabled AND (s.updated_at IS NULL OR s.updated_at < now() - interval '7 days')
      AND (f.updated_at IS NULL OR f.updated_at < now() - CASE WHEN f.value LIKE 'limit:%' THEN interval '7 days' ELSE interval '1 day' END)
    ORDER BY s.updated_at NULLS FIRST LIMIT ${limit}`;
  return rows.map((r) => String(r.account_id));
}

/** A try that failed: it waits, and the status board shows it (a spending limit or a normal wait isn't a fault). */
export async function markCompetitorsTried(accountId: string, err: unknown): Promise<void> {
  const limit = err instanceof SpendingLimitReached;
  const wait = err instanceof NothingToCompare;
  const msg = (err as Error)?.message ?? String(err);
  await put(triedKey(accountId), `${wait ? "wait" : limit ? "limit" : "error"}: ${msg}`.slice(0, 300));
  // A wait's reason stays with this site only; an old fault clears once a whole check has worked.
  if (wait) {
    if (err.checked) void report("competitors", true);
  } else if (!limit) void report("competitors", false, msg);
}

// ---------- pure parts, tested ----------

/** Newest first, one page per topic: "best lions mane" and "lion's mane" are the same fight and count once. */
export function onePerTopic(pages: SavedPage[]): SavedPage[] {
  const seen = new Set<string>();
  return [...pages]
    .sort((a, b) => b.at.localeCompare(a.at) || a.keyword.localeCompare(b.keyword))
    .filter((p) => {
      const topic = [...topicWords(p.keyword)].sort().join(" ") || p.keyword;
      return !seen.has(topic) && Boolean(seen.add(topic));
    });
}

/** Counts one competitor against this site over the saved pages. */
export function compare(pages: SavedPage[], ours: string, domain: string): Compared {
  const out: Compared = { domain, ahead: 0, behind: 0, searches: [] };
  for (const p of pages) {
    const best = (of: string) => p.organic.filter((r) => r.position <= 10 && within(bare(r.domain), of)).sort((a, b) => a.position - b.position)[0];
    const them = best(domain), us = best(ours);
    if (us && (!them || us.position < them.position)) out.behind++;
    if (!them || (us && us.position < them.position)) continue;
    out.ahead++;
    out.searches.push({ keyword: p.keyword, theirs: them.position, yours: us?.position ?? null, title: them.title });
  }
  // Where this site is already on page one comes first, then where the competitor sits lowest: the shortest way past.
  out.searches.sort((a, b) => Number(b.yours !== null) - Number(a.yours !== null) || (a.yours ?? 0) - (b.yours ?? 0) || b.theirs - a.theirs);
  return out;
}

/** Everyone above this site on one of its searches, most searches first, before size is looked at. */
export function candidates(pages: SavedPage[], ours: string, skip: (domain: string) => boolean): Compared[] {
  const domains = new Set(pages.flatMap((p) => p.organic.map((r) => bare(r.domain))));
  return [...domains]
    // A shop. or blog. address belongs to its main site, and the main site of this one is its own.
    .filter((d) => d && !within(d, ours) && !within(ours, d) && ![...domains].some((x) => x !== d && within(d, x)) && !isBig(d) && !NOT_PROSPECTS.test(d) && !/\.(gov|edu|mil)$/.test(d) && !skip(d))
    .map((d) => compare(pages, ours, d))
    .filter((c) => c.ahead > 0)
    .sort((a, b) => b.ahead - a.ahead || a.domain.localeCompare(b.domain));
}

/** Only sites small enough to beat now. One whose strength isn't known is left out: its size is never guessed. */
export function beatable(list: Compared[], scores: Map<string, number>, ours: string): Compared[] {
  const limit = sizeLimit(scores.get(ours));
  return list
    .filter((c) => (scores.get(c.domain) ?? Infinity) <= limit)
    .sort((a, b) => b.ahead - a.ahead || scores.get(a.domain)! - scores.get(b.domain)! || a.domain.localeCompare(b.domain))
    .slice(0, CANDIDATES);
}

// ---------- reading what is saved ----------

/** The newest saved Google page one for each of this site's own searches. Never a paid lookup. */
async function savedPages(accountId: string, brands: (string | null)[]): Promise<SavedPage[]> {
  const [ranked, targets, kws, faith] = await Promise.all([
    sql`SELECT DISTINCT query FROM insights_rank_daily WHERE account_id = ${accountId} AND checked_on > now() - make_interval(days => ${SAVED_DAYS})`,
    readTargets(accountId),
    readSiteKeywords(accountId),
    faithAllowed(accountId).catch(() => false),
  ]);
  const words = [...new Set([...ranked.map((r) => String(r.query)), ...targets.map((t) => t.keyword), ...kws.map((k) => k.keyword)].map((k) => k.trim().toLowerCase()))]
    // On its own name a site is only compared with itself.
    .filter((k) => k && workableSearch(k, brands, faith));
  if (!words.length) return [];
  const names = new Map<string, string>();
  for (const w of words) {
    const h = crypto.createHash("sha256").update(`us|en|${w}`).digest("hex");
    names.set(`serp:${h}`, w).set(`serp30:${h}`, w);
  }
  const rows = await sql`
    SELECT cache_key, data->'organic' AS organic, fetched_at FROM insights_report_cache
    WHERE cache_key = ANY(string_to_array(${[...names.keys()].join(",")}, ',')) AND fetched_at > now() - make_interval(days => ${SAVED_DAYS})`;
  return onePerTopic(
    rows.flatMap((r) => {
      const organic = r.organic ? (JSON.parse(String(r.organic)) as SavedPage["organic"]) : [];
      return organic.length ? [{ keyword: names.get(String(r.cache_key))!, at: new Date(String(r.fetched_at)).toISOString(), organic }] : [];
    }),
  );
}

async function siteOf(accountId: string): Promise<{ domain: string; brands: (string | null)[]; about: string }> {
  const [conn, profile] = await Promise.all([getConnection(accountId), readProfile(accountId)]);
  const raw = conn?.gscSiteUrl ?? profile.siteDomain ?? "";
  const domain = bare(raw.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").split("/")[0]);
  const about = [profile.about?.offer, profile.about?.audience && `For: ${profile.about.audience}`].filter(Boolean).join(" ");
  return { domain, brands: [profile.brandName, domain.split(".")[0]], about };
}

export interface CompetitorView {
  /** When the three were last chosen. */
  at: string;
  competitors: (Compared & { strength: number | null })[];
  strength: number | null;
  /** This site has grown enough that bigger companies can be among them. */
  grown: boolean;
  /** The days the saved Google results come from. */
  from: string;
  to: string;
}

/** The three competitors against this site, counted from the newest saved results. Null before the first weekly look. */
export async function readCompetitors(accountId: string): Promise<CompetitorView | null> {
  const picked = await readPicked(accountId);
  if (!picked?.domains.length) return null;
  const { domain, brands } = await siteOf(accountId);
  if (!domain) return null;
  const [pages, isClient] = await Promise.all([savedPages(accountId, brands), otherClient(domain)]);
  const list = picked.domains
    // A competitor that became a customer since is never shown or studied.
    .filter((d) => !isClient(d))
    .map((d) => ({ ...compare(pages, domain, d), strength: picked.strength[d] ?? null }))
    .filter((c) => c.ahead > 0 || c.behind > 0);
  const days = pages.map((p) => p.at).sort();
  return list.length ? { at: picked.at, competitors: list, strength: picked.strength[domain] ?? null, grown: hasGrown(picked.strength[domain]), from: days[0], to: days[days.length - 1] } : null;
}

/** The same three for the Authority Coach, which studies who links to them. */
export async function competitorsAsRivals(accountId: string): Promise<Rival[]> {
  const v = await readCompetitors(accountId);
  return (v?.competitors ?? []).filter((c) => c.ahead).map((c) => ({ domain: c.domain, authority: c.strength, beats: c.ahead, searches: c.searches.slice(0, 3).map((s) => s.keyword) }));
}

/** Why there is nothing to show yet, for the owner. */
export async function competitorsWaiting(accountId: string): Promise<string | null> {
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${triedKey(accountId)}`;
  const v = String(row?.value ?? "");
  const wait = v.match(/^wait: (.*)$/)?.[1];
  if (wait) return wait;
  if (v.startsWith("limit:")) return "The monthly AI limit is reached, so your competitors are checked next month.";
  if (v.startsWith("error:")) return "The last check didn't finish. It tries again tomorrow by itself.";
  return (await readPicked(accountId)) ? "None of your competitors are on page one for your searches right now. New ones are looked for every week." : null;
}

/** Pages improved in the last four weeks for searches a competitor holds, matched by topic as the page picker does. */
export async function pagesWorkedOn(accountId: string, keywords: string[]): Promise<number> {
  if (!keywords.length) return 0;
  const rows = await sql`
    SELECT DISTINCT page_url, query FROM insights_autopilot_changes
    WHERE account_id = ${accountId} AND status IN ('applied', 'kept') AND created_at > now() - interval '28 days'
      AND field NOT IN ('new_article', 'prune', 'link_fix', 'internal_link', 'article_image')`;
  const topic = (q: string) => [...topicWords(q)].sort().join(" ");
  const held = new Set(keywords.map(topic));
  return new Set(rows.filter((r) => held.has(topic(String(r.query)))).map((r) => r.page_url)).size;
}

// ---------- the weekly look ----------

export async function runCompetitors(accountId: string): Promise<string> {
  const { domain, brands, about } = await siteOf(accountId);
  if (!domain) throw new NothingToCompare("Connect your website first.");
  // Other customers are never studied as competitors, so without the list nobody is.
  if (!(await clientListKnown())) throw new Error("The customer list couldn't be read, so no competitor was chosen.");
  const ai = aiProvider(await readPlatformSettings());
  await loadRests();
  if (!ai || !hasSecondAi(ai)) throw new NothingToCompare("Two AI services are needed to choose your competitors, and they aren't both free yet.");
  const [pages, isClient] = await Promise.all([savedPages(accountId, brands), otherClient(domain)]);
  // Those ahead most often; the rest would only slow the hourly run.
  const above = candidates(pages, domain, isClient).slice(0, 200);
  if (!above.length) throw new NothingToCompare("Your competitors show here once more of your searches have been checked on Google.");
  if (!(await authorityReady())) throw new NothingToCompare("Site strength isn't set up yet, so the app can't tell which competitors are your size.");
  const scores = await authorityOf([domain, ...above.map((c) => c.domain)]);
  if (!above.some((c) => scores.has(c.domain))) throw new NothingToCompare("The size of the sites above you isn't known yet, so no competitor was chosen.");
  const found = beatable(above, scores, domain);
  if (!found.length) throw new NothingToCompare("Only bigger sites are above you so far. Competitors your size show here when they appear.");
  const name = brands[0] ?? (await siteFor(accountId).then((s) => (s && s.mode !== "manual" ? s.name() : null)).catch(() => null)) ?? domain;
  // Marked before the AI is asked, so a run that is cut off isn't asked again an hour later.
  await put(triedKey(accountId), "started");
  const agreed = await pickCompetitors(
    ai,
    { name, domain, about, searches: pages.slice(0, 15).map((p) => p.keyword), strength: scores.get(domain) ?? null, grown: hasGrown(scores.get(domain)) },
    found.map((c) => ({ domain: c.domain, titles: c.searches.slice(0, 3).map((s) => s.title), strength: scores.get(c.domain) ?? null })),
  );
  const domains = found.filter((_, i) => agreed.has(i)).slice(0, SHOWN).map((c) => c.domain);
  if (!domains.length) throw new NothingToCompare("No small or medium business like yours is above you so far, only bigger or different sites.", true);
  await put(key(accountId), JSON.stringify({ at: new Date().toISOString(), domains, strength: Object.fromEntries([domain, ...domains].flatMap((d) => (scores.has(d) ? [[d, scores.get(d)!]] : []))) } satisfies Picked));
  void report("competitors", true);
  return `Top competitors: ${domains.join(", ")}.`;
}
