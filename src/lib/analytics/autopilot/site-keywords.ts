import { nullUnlessLimit } from "./usage";
import { easeRank, keywordDifficulty } from "./difficulty";
import { authorityOf, authorityReady, STRONG_AUTHORITY } from "./authority";
import { ensureSchema, sql } from "../db";
import type { KeywordIdea } from "../keyword-options";
import { keywordIdeas, keywordsReady, keywordVolumes } from "../keywords";
import { isPostUrl, sitePages } from "../site-crawl";
import { allowsFaith, readProfile } from "../profile";
import { isJunkKeyword } from "./keyword-guard";
import { fetchSerp, type SerpResult } from "./serp";

/**
 * Keywords for sites without Search Console. Search Console tells the
 * autopilot which searches a site already shows up for; without it, the app
 * works the other way round: for each important page, Keyword Planner
 * suggests what people search for that page's topic (with real monthly
 * volume), and the daily rank check finds where the site stands for those
 * searches on Google. Refreshed weekly; a few Keyword Planner calls each time.
 *
 * With a search results key it also studies the competition, the way an SEO
 * would: for each page it looks at who's on Google page one for the page's
 * topic, asks Keyword Planner what those competitor pages rank for, adds
 * Google's related searches, then checks page one for the best candidates and
 * keeps the ones a site like this can win (small sites already rank there,
 * not only the big health publishers).
 */

export interface SiteKeyword {
  /** Difficulty from 0 to 100 (difficulty.ts), when page one was checked. */
  difficulty?: number;
  keyword: string;
  monthlySearches: number;
  /** The page that should rank for it. */
  page: string;
  /** Why it was picked, in a few words (shown in Opportunities). */
  why?: string;
  /** Page one has room: smaller sites rank there, so this site can too. */
  winnable?: boolean;
  /**
   * "main": a specific, long tail search the page aims to rank for first.
   * "support": a broad search (short or very high volume) used naturally in
   * the content to back up the main ones, not chased on its own.
   */
  role?: "main" | "support";
}

const KEY = (accountId: string) => `sitekw:${accountId}`;
const WEEK = 7 * 86_400_000;
const PAGES_PER_REFRESH = 15;
const TARGETING = { geo: "2840", language: "1000" };
/** Page one checks per refresh (search results API credits). */
const SERP_CHECKS = 20;

/** Big publishers and marketplaces: hard to outrank for a small site. */
const BIG =
  /(^|\.)(healthline|webmd|mayoclinic|clevelandclinic|medicalnewstoday|verywellhealth|verywellmind|verywellfit|hopkinsmedicine|health\.harvard|everydayhealth|health|prevention|menshealth|womenshealth|eatingwell|forbes|nytimes|amazon|walmart|target|wikipedia|youtube|reddit|quora|pinterest|facebook|instagram|tiktok|google|apple|microsoft|linkedin|twitter|x|github|medium|yelp|ebay|etsy|cdc|nih|ncbi\.nlm\.nih|medlineplus|fda)\.(com|org|gov|edu|net)$|\.gov$|\.edu$/;
export const isBig = (domain: string) => BIG.test(domain);

/**
 * How many page one results are smaller sites, and whether this site is
 * already there. With Open PageRank, "smaller" means an authority score
 * under STRONG_AUTHORITY; without it, not on the list of big publishers.
 * When this site's own strength is known, `beatable` counts the results no
 * stronger than it (plus a small margin): those are the ones it can pass.
 */
export function pageOneRoom(
  results: SerpResult[],
  ourDomain: string,
  scores: Map<string, number>,
): { small: number; beatable: number | null; ours: number | null; strength: number | null } {
  const top = results.slice(0, 10);
  const bare = (d: string) => d.toLowerCase().replace(/^www\./, "");
  const isOurs = (d: string) => !!ourDomain && (bare(d) === bare(ourDomain) || bare(d).endsWith(`.${bare(ourDomain)}`));
  const ours = top.find((r) => isOurs(r.domain))?.position ?? null;
  const strength = ourDomain ? scores.get(bare(ourDomain)) ?? null : null;
  const others = top.filter((r) => !isOurs(r.domain));
  const weak = (domain: string) => {
    const score = scores.get(bare(domain));
    return score === undefined ? !isBig(domain) : score < STRONG_AUTHORITY && !isBig(domain);
  };
  const beatable =
    strength === null
      ? null
      : others.filter((r) => {
          const score = scores.get(bare(r.domain));
          return !isBig(r.domain) && (score === undefined ? strength >= 2 : score <= strength + BEAT_MARGIN);
        }).length;
  return { small: others.filter((r) => weak(r.domain)).length, beatable, ours, strength };
}

/** How far above this site's own strength a page one result can be and still be passed with better pages and links. */
export const BEAT_MARGIN = 1;

/** Page one has room for this site: it is already there, or at least 3 results are ones it can pass. */
export const hasRoom = (r: { small: number; beatable: number | null; ours: number | null }) => r.ours !== null || (r.beatable ?? r.small) >= 3;

export async function room(results: SerpResult[], ourDomain: string): Promise<{ small: number; beatable: number | null; ours: number | null; strength: number | null }> {
  const top = results.slice(0, 10);
  const domains = [...top.map((r) => r.domain), ...(ourDomain ? [ourDomain] : [])];
  const scores = (await authorityReady()) ? await authorityOf(domains).catch(() => new Map<string, number>()) : new Map<string, number>();
  return pageOneRoom(results, ourDomain, scores);
}

const STOP = new Set(
  "the and for with your you our are from that this what how why when best top guide review reviews home page about contact shop store blog news more".split(" ")
);
export const topicWords = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
  );

/** Pages worth targeting: posts, products, services, and other content pages; not legal or utility pages. */
const worthTargeting = (url: string) =>
  !/\/(cart|checkout|account|login|search|tag|tags|author|category|categories|page\/\d|privacy|terms|refund|return|shipping|policy|policies|contact|cookie|accessibility|sitemap)(\/|$)/i.test(new URL(url).pathname);

/** True while keywords picked in the last 8 days exist, i.e. the site is still worked from Keyword Planner. */
/** Above this many searches a month a search is broad, whatever its length. */
export const BROAD_VOLUME = 20_000;

/**
 * Specific searches (three words or more, not huge volume) are where a site
 * starts ranking: less competition and clearer intent. Broad ones back them up.
 */
export const isLongTail = (keyword: string, monthlySearches: number) =>
  keyword.trim().split(/\s+/).length >= 3 && monthlySearches <= BROAD_VOLUME;

/** Main targets per page, and broad searches kept to support them. */
const MAIN_PER_PAGE = 3;
const SUPPORT_PER_PAGE = 2;

export async function siteKeywordsActive(accountId: string): Promise<boolean> {
  await ensureSchema();
  const [row] = await sql`SELECT updated_at FROM insights_settings WHERE key = ${KEY(accountId)}`;
  // Two weeks: the list is rebuilt weekly, and a late rebuild shouldn't switch the app off in between.
  return Boolean(row?.updated_at && Date.now() - new Date(row.updated_at).getTime() < 2 * WEEK);
}

/** Broad searches that back up a page's main targets, for the writer. */
export async function supportFor(accountId: string, page: string): Promise<string[]> {
  return (await readSiteKeywords(accountId)).filter((k) => k.role === "support" && k.page === page).map((k) => k.keyword);
}

/**
 * Accounts whose keyword list is missing or over a week old, for the hourly
 * tick: the weekly rebuild doesn't wait for the daily rank check to be due.
 */
export async function accountsDueForKeywords(limit: number): Promise<string[]> {
  await ensureSchema();
  const rows = await sql`
    SELECT a.account_id FROM insights_account_autopilot a
    JOIN insights_account_profile p ON p.account_id = a.account_id
    LEFT JOIN insights_settings s ON s.key = 'sitekw:' || a.account_id::text
    WHERE a.enabled AND p.site_domain IS NOT NULL AND (s.updated_at IS NULL OR s.updated_at < now() - interval '7 days')
    ORDER BY s.updated_at NULLS FIRST LIMIT ${limit}`;
  return rows.map((r) => r.account_id!);
}

/**
 * A Search Console search the agents can work from: not the site's own name (written with or without spaces, so
 * "acme shop hours" is the brand for acmeshop.org) and past the keyword guardrail. A site whose searches are all its own
 * name, its address or "near me" has nothing to aim at from Search Console, so Keyword Planner finds its topics instead.
 */
export function workableSearch(query: string, brands: (string | null | undefined)[], faith: boolean): boolean {
  const q = query.trim().toLowerCase();
  const squashed = q.replace(/[^\p{L}\p{N}]+/gu, "");
  for (const b of brands) {
    const name = (b ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    if (name.length >= 4 && squashed.includes(name)) return false;
  }
  return !isJunkKeyword(q, { faith });
}

/** Faith topics count as on topic for a faith and health publication. */
export const faithAllowed = async (accountId: string) => allowsFaith((await readProfile(accountId).catch(() => null))?.businessType);

export async function readSiteKeywords(accountId: string): Promise<SiteKeyword[]> {
  await ensureSchema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${KEY(accountId)}`;
  // Older lists were picked before the guardrail: junk is left out when read too.
  if (!row?.value) return [];
  const faith = await faithAllowed(accountId);
  return ((JSON.parse(row.value) as { items: SiteKeyword[] }).items ?? []).filter((k) => !isJunkKeyword(k.keyword, { faith }));
}

/** The stored list as is (no junk filter), for filling in scores. */
export async function readSiteKeywordsRaw(accountId: string): Promise<SiteKeyword[]> {
  await ensureSchema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${KEY(accountId)}`;
  return row?.value ? ((JSON.parse(row.value) as { items: SiteKeyword[] }).items ?? []) : [];
}

/** Saves the list without touching its date, so the weekly rebuild and the active window stay as they were. */
export async function saveSiteKeywordsRaw(accountId: string, items: SiteKeyword[]): Promise<void> {
  await sql`UPDATE insights_settings SET value = ${JSON.stringify({ items })} WHERE key = ${KEY(accountId)}`;
}

/** Finds (or refreshes, weekly) the keywords to aim each page at. Returns them, best first. */
export async function refreshSiteKeywords(accountId: string, brand: string, serperKey?: string | null, ourDomain = ""): Promise<SiteKeyword[]> {
  await ensureSchema();
  const [row] = await sql`SELECT value, updated_at FROM insights_settings WHERE key = ${KEY(accountId)}`;
  if (row?.value && Date.now() - new Date(row.updated_at!).getTime() < WEEK) return readSiteKeywords(accountId);
  if (!(await keywordsReady().catch(() => false))) return readSiteKeywords(accountId);

  const pages = (await sitePages(accountId))
    .filter((p) => worthTargeting(p.url) && (p.h1 || p.title))
    // Blog posts and deeper pages first: they're where specific searches land.
    .sort((a, b) => Number(isPostUrl(b.url)) - Number(isPostUrl(a.url)) || b.text.length - a.text.length)
    .slice(0, PAGES_PER_REFRESH);

  const brandWord = brand.toLowerCase().split(/[^a-z0-9]+/)[0] ?? "";
  const faith = await faithAllowed(accountId);
  const found = new Map<string, SiteKeyword>();
  for (const p of pages) {
    const subject = (p.h1 || p.title).replace(/\s*[|·\-–—:]\s*[^|·\-–—:]{2,40}$/, "");
    const topic = topicWords(subject);
    if (!topic.size) continue;
    const ideas: KeywordIdea[] = await keywordIdeas({ ...TARGETING, keywords: [subject.slice(0, 80)], url: p.url }).catch(() => []);
    let rival = "";
    if (serperKey) {
      // Who's on page one for this page's topic, and what the best smaller competitor ranks for.
      const serp = await fetchSerp(serperKey, subject.slice(0, 80).toLowerCase()).catch(nullUnlessLimit);
      const comp = serp?.organic.find((r) => r.domain !== ourDomain && !isBig(r.domain));
      if (comp) {
        rival = comp.domain;
        ideas.push(...(await keywordIdeas({ ...TARGETING, keywords: [], url: comp.link }).catch(() => [])));
      }
      // Google's own related searches, with their volume.
      if (serp?.related.length) ideas.push(...(await keywordVolumes({ ...TARGETING, keywords: serp.related }).catch(() => [])));
    }
    const onTopic = ideas
      .filter((i) => (i.avgMonthlySearches ?? 0) >= 20 && i.keyword.split(/\s+/).length <= 7)
      .filter((i) => !(brandWord && i.keyword.toLowerCase().includes(brandWord)))
      // Guardrail: no stuttered, local, navigational or off topic searches.
      .filter((i) => !isJunkKeyword(i.keyword, { faith }))
      // On topic: shares at least half of its meaningful words with the page's subject.
      .filter((i) => {
        const w = [...topicWords(i.keyword)];
        return w.length > 0 && w.filter((x) => topic.has(x)).length / w.length >= 0.5;
      })
      // Easier and well searched first.
      .sort((a, b) => Number(a.competition === "HIGH") - Number(b.competition === "HIGH") || (b.avgMonthlySearches ?? 0) - (a.avgMonthlySearches ?? 0));
    // Long tail searches are what the page aims at; a couple of broad ones support them.
    const main = onTopic.filter((i) => isLongTail(i.keyword, i.avgMonthlySearches ?? 0)).slice(0, serperKey ? MAIN_PER_PAGE : 2);
    const support = onTopic.filter((i) => !isLongTail(i.keyword, i.avgMonthlySearches ?? 0)).slice(0, SUPPORT_PER_PAGE);
    for (const [list, role] of [[main, "main"], [support, "support"]] as const) {
      for (const i of list) {
        const k = i.keyword.toLowerCase();
        if (!found.has(k))
          found.set(k, { keyword: k, monthlySearches: i.avgMonthlySearches ?? 0, page: p.url, role, why: rival ? `${rival} ranks for it` : undefined });
      }
    }
  }
  let items = [...found.values()].sort((a, b) => b.monthlySearches - a.monthlySearches);
  if (serperKey) {
    // Look at page one for the main targets: keep the ones with room for a site like this.
    for (const k of items.filter((i) => i.role === "main").slice(0, SERP_CHECKS)) {
      const serp = await fetchSerp(serperKey, k.keyword).catch(nullUnlessLimit);
      if (!serp) continue;
      const r = await room(serp.organic, ourDomain);
      const { small, ours } = r;
      const passable = r.beatable ?? small;
      k.winnable = hasRoom(r);
      // Same page one lookup (cached for the day), so the 0 to 100 score costs nothing extra.
      k.difficulty = (await keywordDifficulty(k.keyword, serperKey, ourDomain).catch(() => null))?.score;
      const sites = r.beatable === null ? "smaller sites" : "sites no stronger than yours";
      k.why =
        ours !== null
          ? `You're #${ours}; ${passable} ${sites} on page 1`
          : passable >= 3
            ? `${passable} ${sites} on page 1${k.why ? `, ${k.why}` : ""}`
            : r.beatable === null
              ? "Page 1 is mostly big, well known sites"
              : "Page 1 is mostly sites stronger than yours";
    }
  }
  // Main targets first (winnable, then Easy before Medium before Hard, then by searches), then the broad ones that support them.
  items = items.filter((k) => !isJunkKeyword(k.keyword, { faith }));
  const rank = (k: SiteKeyword) => (k.role === "support" ? 2 : k.winnable === false ? 1 : 0);
  items.sort((a, b) => rank(a) - rank(b) || Number(b.winnable ?? false) - Number(a.winnable ?? false) || easeRank(a.difficulty) - easeRank(b.difficulty) || b.monthlySearches - a.monthlySearches);
  items = items.slice(0, 50);
  await sql`
    INSERT INTO insights_settings (key, value) VALUES (${KEY(accountId)}, ${JSON.stringify({ items })})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  return items;
}
