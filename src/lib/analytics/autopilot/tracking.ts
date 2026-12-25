import { nullUnlessLimit } from "./usage";
import type { Connection } from "../connection";
import { ensureSchema, sql } from "../db";
import { toIso } from "../dates";
import { googleRequest } from "../google-auth";
import { getLists, THIN_GSC } from "../seo-tools";
import { fetchSerpDeep } from "./serp";
import { isJunkKeyword } from "./keyword-guard";
import { faithAllowed, isLongTail, readSiteKeywords, type SiteKeyword } from "./site-keywords";
import { readTargets } from "./targets";

/**
 * Daily rank tracking. Search Console lags about 3 days; this checks the Google
 * top 30 every day for the searches that matter most, so a drop can be
 * defended the next morning and a climb from page three shows early. position
 * stays page one only; 11 to 30 are kept in deep_position. One lookup (two
 * credits) per search per day, cached for a day and shared between accounts.
 */

export const TRACK_PER_DAY = 15;

export interface RankWatchRow {
  query: string;
  /** Today's (or the latest) position on page one, null when off page one. */
  position: number | null;
  /** When off page one: the position on pages two or three (11 to 30), 0 when checked to 30 and not found, null when only page one was checked. */
  deep: number | null;
  previous: number | null;
  /** Best position in the last 7 days. */
  best7: number | null;
  url: string | null;
  checkedOn: string;
  /** Quoted in Google's answer box on the latest check (null: not recorded). */
  quoted: boolean | null;
  history: { day: string; position: number | null; deep: number | null }[];
}

const DAY = 86_400_000;
const isOurs = (domain: string, ourDomain: string) => domain === ourDomain || domain.endsWith(`.${ourDomain}`);

/**
 * Long, chat style questions ("help me pick out a simple, effective ...") come
 * from AI search and never appear as ordinary Google results, so they aren't
 * worth a daily check.
 */
const isKeyword = (q: string) => q.split(/\s+/).length <= 6 && !/[?.!,]$/.test(q.trim()) && !/^(help me|can you|tell me|show me|i need|i want)\b/i.test(q);
/** Picked by the app (not the owner): also has to pass the keyword guardrail. */
const isGoodPick = (q: string, faith = false) => isKeyword(q) && !isJunkKeyword(q, { faith });

/**
 * App picks worth a daily check: specific searches with room on page one. Broad
 * support searches and ones page one shows we can't win yet are skipped, so the
 * daily checks go to searches a site like this can actually rank for.
 */
const canRank = (k: SiteKeyword) => k.role !== "support" && k.winnable !== false && isLongTail(k.keyword, k.monthlySearches);
const trackablePicks = async (accountId: string) =>
  (await readSiteKeywords(accountId).catch(() => [])).filter(canRank).map((k) => k.keyword);

/**
 * In order: saved keywords, the searches the autopilot is working on, then the
 * page one and page two searches with the most impressions (no brand searches).
 */
async function queriesToTrack(accountId: string, conn: Connection, ourDomain: string): Promise<string[]> {
  // The owner's Rank for this picks come first and are all checked, then a few other saved keywords.
  const chosen = (await readTargets(accountId).catch(() => [])).map((t) => t.keyword);
  const saved = [...chosen, ...(await getLists(accountId).catch(() => [])).flatMap((l) => l.keywords).filter((k) => !chosen.includes(k)).slice(0, 10)];
  const targets = (
    await sql`SELECT query, max(created_at) AS at FROM insights_autopilot_changes
      WHERE account_id = ${accountId} AND field NOT IN ('intent', 'article_image') AND coalesce(trim(query), '') <> '' AND created_at > now() - interval '120 days'
      GROUP BY query ORDER BY at DESC LIMIT 10`
  ).map((r) => r.query!).filter((q) => q.trim());
  // Without Search Console: the keywords picked for each page (see site-keywords.ts).
  if (!conn.gscSiteUrl) {
    const picked = await trackablePicks(accountId);
    // More than a day's checks: they take turns (see trackRanks).
    return [...new Set([...saved, ...targets, ...picked].map((q) => q.trim().toLowerCase()))].slice(0, 40);
  }
  const end = new Date(Date.now() - 3 * DAY);
  const body = await googleRequest<{ rows?: { keys: string[]; clicks: number; impressions: number; position: number }[] }>(
    { kind: "oauth", refreshToken: conn.refreshToken },
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(conn.gscSiteUrl!)}/searchAnalytics/query`,
    { startDate: toIso(new Date(end.getTime() - 27 * DAY)), endDate: toIso(end), dimensions: ["query"], rowLimit: 500 }
  ).catch(() => ({ rows: [] }));
  const brand = ourDomain.split(".")[0];
  const faith = await faithAllowed(accountId).catch(() => false);
  // Down to position 30 (what the daily check covers): pages two and three are where a young site's next wins are.
  const searches = (body.rows ?? [])
    .filter((r) => r.position <= 30 && r.impressions >= 5 && isGoodPick(r.keys[0], faith) && !(brand && r.keys[0].includes(brand)))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
    .map((r) => r.keys[0]);
  // Search Console new or thin: the Keyword Planner picks fill the rest, taking turns like above.
  if (searches.length < THIN_GSC) {
    const picked = await trackablePicks(accountId);
    return [...new Set([...saved, ...targets, ...searches, ...picked].map((q) => q.trim().toLowerCase()))].slice(0, 40);
  }
  return [...new Set([...saved, ...targets, ...searches].map((q) => q.trim().toLowerCase()))].slice(0, TRACK_PER_DAY);
}

/**
 * Guardrail cleanup: rank history for searches the keyword guard now rejects
 * (picked before it existed) is deleted, so junk never shows on the dashboard.
 * The owner's own picks are kept whatever they are.
 */
async function dropJunkHistory(accountId: string): Promise<void> {
  const faith = await faithAllowed(accountId).catch(() => false);
  const owner = new Set(
    [
      ...(await readTargets(accountId).catch(() => [])).map((t) => t.keyword),
      ...(await getLists(accountId).catch(() => [])).flatMap((l) => l.keywords),
    ].map((k) => k.trim().toLowerCase())
  );
  const rows = await sql`SELECT DISTINCT query FROM insights_rank_daily WHERE account_id = ${accountId}`;
  const junk = rows.map((r) => r.query!).filter((q) => !owner.has(q) && isJunkKeyword(q, { faith }));
  if (junk.length) await sql`DELETE FROM insights_rank_daily WHERE account_id = ${accountId} AND query = ANY(string_to_array(${junk.join("\u001f")}, chr(31)))`;
}

/** Checks today's Google positions once a day. Returns how many searches were checked. */
export async function trackRanks(accountId: string, conn: Connection, serpKey: string, ourDomain: string): Promise<number> {
  await ensureSchema();
  const today = toIso(new Date());
  await dropJunkHistory(accountId);
  const doneToday = new Set(
    (await sql`SELECT query FROM insights_rank_daily WHERE account_id = ${accountId} AND checked_on = ${today}`).map((r) => r.query!)
  );
  if (doneToday.size >= TRACK_PER_DAY) return 0;
  // Only searches not checked yet today, so a second run the same day costs nothing extra.
  const lastChecked = new Map(
    (await sql`SELECT query, max(checked_on) AS last FROM insights_rank_daily WHERE account_id = ${accountId} GROUP BY query`).map((r) => [r.query!, r.last!])
  );
  // Never checked first, then the longest unchecked, within what's left of today's checks.
  const queries = (await queriesToTrack(accountId, conn, ourDomain))
    .filter((q) => !doneToday.has(q))
    .map((q, i) => ({ q, i, last: lastChecked.get(q) ?? "" }))
    .sort((a, b) => a.last.localeCompare(b.last) || a.i - b.i)
    .slice(0, TRACK_PER_DAY - doneToday.size)
    .map((x) => x.q);
  let checked = 0;
  // A few at a time, to stay friendly with the search results API.
  for (let i = 0; i < queries.length; i += 5) {
    await Promise.all(
      queries.slice(i, i + 5).map(async (q) => {
        const serp = await fetchSerpDeep(serpKey, q).catch(nullUnlessLimit);
        if (!serp) return;
        const found = serp.organic.find((r) => isOurs(r.domain, ourDomain));
        // position keeps meaning page one (the autopilot acts on it); 11 to 30 go in deep_position.
        const ours = found && found.position <= 10 ? found : undefined;
        // 0 means checked to 30 and not found; null (older rows) means only page one was checked.
        const deep = found ? (found.position > 10 ? found.position : null) : 0;
        // Quoted in Google's answer box? Unknown (null) for page one results cached before this was recorded.
        let quoted: boolean | null = null;
        if (serp.answerLink !== undefined) {
          let host = "";
          try {
            host = serp.answerLink ? new URL(serp.answerLink).hostname.replace(/^www\./, "") : "";
          } catch {
            host = "";
          }
          quoted = Boolean(host) && isOurs(host, ourDomain);
        }
        await sql`
          INSERT INTO insights_rank_daily (account_id, query, checked_on, position, url, quoted, deep_position)
          VALUES (${accountId}, ${q}, ${today}, ${ours?.position ?? null}, ${ours?.link ?? null}, ${quoted}, ${deep})
          ON CONFLICT (account_id, query, checked_on) DO UPDATE SET position = EXCLUDED.position, url = EXCLUDED.url, quoted = EXCLUDED.quoted, deep_position = EXCLUDED.deep_position`;
        checked++;
      })
    );
  }
  return checked;
}

/** The last 14 days of daily positions per tracked search, latest first by importance. */
export async function rankWatch(accountId: string): Promise<RankWatchRow[]> {
  await ensureSchema();
  const since = toIso(new Date(Date.now() - 14 * DAY));
  const rows = await sql`
    SELECT query, checked_on, position, url, quoted, deep_position FROM insights_rank_daily
    WHERE account_id = ${accountId} AND checked_on >= ${since} ORDER BY query, checked_on`;
  const byQuery = new Map<string, { day: string; position: number | null; deep: number | null; url: string | null; quoted: boolean | null }[]>();
  for (const r of rows) {
    const list = byQuery.get(r.query!) ?? [];
    // Booleans come back as text: "t" or "f" (null when not recorded).
    list.push({ day: r.checked_on!.slice(0, 10), position: r.position === null ? null : Number(r.position), deep: r.deep_position === null || r.deep_position === undefined ? null : Number(r.deep_position), url: r.url, quoted: r.quoted === null ? null : r.quoted === "t" || r.quoted === "true" });
    byQuery.set(r.query!, list);
  }
  const weekAgo = toIso(new Date(Date.now() - 7 * DAY));
  // Junk the app picked before the guardrail drops out; searches the owner saved always stay.
  const saved = new Set((await getLists(accountId).catch(() => [])).flatMap((l) => l.keywords));
  const faith = await faithAllowed(accountId);
  const out: RankWatchRow[] = [];
  for (const [query, hist] of byQuery) {
    if (!isKeyword(query) || (isJunkKeyword(query, { faith }) && !saved.has(query))) continue;
    const last = hist.at(-1)!;
    const prev = hist.at(-2);
    const week = hist.filter((h) => h.day >= weekAgo && h.position !== null).map((h) => h.position!);
    out.push({
      query,
      position: last.position,
      deep: last.position === null ? last.deep : null,
      previous: prev?.position ?? null,
      best7: week.length ? Math.min(...week) : null,
      url: last.url ?? [...hist].reverse().find((h) => h.url)?.url ?? null,
      checkedOn: last.day,
      quoted: last.quoted,
      history: hist.map(({ day, position, deep }) => ({ day, position, deep })),
    });
  }
  return out.sort((a, b) => (a.position ?? (a.deep || 99)) - (b.position ?? (b.deep || 99)));
}

/** Accounts with the autopilot on that haven't had today's rank check. */
export async function accountsDueForTracking(limit: number): Promise<string[]> {
  await ensureSchema();
  const today = toIso(new Date());
  // Fewer checks than the daily allowance means some may still be due (finding none costs one Search Console call).
  const rows = await sql`
    SELECT a.account_id FROM insights_account_autopilot a
    WHERE a.enabled AND (
      SELECT count(*) FROM insights_rank_daily r WHERE r.account_id = a.account_id AND r.checked_on = ${today}) < ${TRACK_PER_DAY}
      AND (a.upkeep_tried_at IS NULL OR a.upkeep_tried_at < now() - interval '3 hours')
    ORDER BY a.upkeep_tried_at NULLS FIRST LIMIT ${limit}`;
  return rows.map((r) => r.account_id!);
}
