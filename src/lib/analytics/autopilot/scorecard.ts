import { ensureSchema, sql } from "../db";
import { readAuthorityPlan } from "./authority-coach";
import { readIdeas } from "./idea-finder";
import { readProspects } from "./backlinks";
import { readStrategy } from "./strategist";
import { controlComparison } from "./results";
import { usageThisMonth } from "./usage";

/**
 * The agents' scorecard for one site: what each agent did and what came of it, from this site's own records and
 * measurements only. Numbers, never opinions: an agent whose work doesn't help shows it here.
 */
export interface AgentScore {
  agent: string;
  /** What it did, counted. */
  did: string;
  /** What came of it, measured; null while there's nothing to measure yet. */
  result: string | null;
}

const CHANGE_AGENTS: { agent: string; fields: string[]; unit: [string, string]; ranked?: false; judged?: string }[] = [
  { agent: "Page improver", fields: ["meta_title", "meta_description", "heading", "content", "alt", "schema"], unit: ["change", "changes"] },
  { agent: "Link builder", fields: ["internal_link"], unit: ["link", "links"] },
  { agent: "Article writer", fields: ["new_article"], unit: ["article", "articles"], judged: "Judged by the Pruning agent after three months." },
  // Repairs and take downs aren't judged by a page's ranking.
  { agent: "Link fixer", fields: ["link_fix"], unit: ["fix", "fixes"], ranked: false },
  { agent: "Pruning agent", fields: ["prune"], unit: ["take down", "take downs"], ranked: false },
];

const PROSPECT_AGENTS: { agent: string; kinds: string[] }[] = [
  { agent: "Broken Link Agent", kinds: ["broken"] },
  { agent: "PR and Mentions Agent", kinds: ["mention", "resource", "guest", "podcast", "roundup"] },
  { agent: "Authority Coach (competitor sources)", kinds: ["competitor"] },
];

export interface FieldStats {
  field: string;
  made: number;
  suggested: number;
  compared: number;
  up: number;
  down: number;
  undone: number;
  gainSum: number;
  /** Made in the last 7 days and still on the site: counted exactly like the weekly summary's "Last 7 days" line. */
  week?: number;
}

const n = (k: number, unit: [string, string]) => `${k} ${k === 1 ? unit[0] : unit[1]}`;

/** Turns the counted records into the scorecard (kept apart from the database so it can be tested). */
export function scoreChanges(stats: FieldStats[]): AgentScore[] {
  return CHANGE_AGENTS.map(({ agent, fields, unit, ranked, judged }) => {
    const s = stats.filter((x) => fields.includes(x.field));
    const sum = (k: keyof Omit<FieldStats, "field">) => s.reduce((a, x) => a + (x[k] ?? 0), 0);
    const made = sum("made");
    const suggested = sum("suggested");
    const compared = sum("compared");
    // "made" counts every change since the start (undone ones too); the weekly summary counts the last 7 days, so
    // both are named, and the two never read as one number contradicting the other.
    const week = s.some((x) => x.week !== undefined) ? sum("week") : null;
    const did = `${n(made, unit)} made on the site${week !== null ? ` since the start, ${week} in the last 7 days` : ""}${suggested ? `, ${suggested} suggested` : ""}`;
    if (ranked === false) return { agent, did, result: made ? "Not measured by ranking." : null };
    if (!compared) return { agent, did, result: made ? (judged ?? "Nothing measured yet (four weeks after each change).") : null };
    const avg = sum("gainSum") / compared;
    return {
      agent,
      did,
      result:
        `${compared} measured: ${sum("up")} moved up, ${sum("down")} moved down, average ${avg >= 0 ? "up" : "down"} ${Math.abs(avg).toFixed(1)} places` +
        (sum("undone") ? `, ${sum("undone")} undone for falling` : "") +
        ".",
    };
  });
}

export function scoreProspects(prospects: { kind: string; status: string; paid?: boolean }[]): AgentScore[] {
  return PROSPECT_AGENTS.map(({ agent, kinds }) => {
    const mine = prospects.filter((p) => kinds.includes(p.kind));
    const contacted = mine.filter((p) => p.status === "contacted" || p.status === "won").length;
    const won = mine.filter((p) => (p.status === "won" && !p.paid)).length;
    return {
      agent,
      did: `${mine.length} backlink ${mine.length === 1 ? "site" : "sites"} found`,
      result: contacted ? `${contacted} emailed, ${won} ${won === 1 ? "link" : "links"} won.` : mine.length ? "None emailed yet." : null,
    };
  });
}

export async function readScorecard(accountId: string): Promise<AgentScore[]> {
  await ensureSchema();
  const rows = await sql`
    SELECT field,
      count(*) FILTER (WHERE status IN ('applied', 'kept', 'reverted')) AS made,
      count(*) FILTER (WHERE status = 'suggested') AS suggested,
      count(*) FILTER (WHERE status IN ('applied', 'kept') AND created_at > now() - interval '7 days') AS week,
      count(*) FILTER (WHERE evaluated_at IS NOT NULL AND result_position IS NOT NULL AND baseline_position IS NOT NULL AND baseline_position <> 25 AND across_update IS NULL) AS compared,
      count(*) FILTER (WHERE evaluated_at IS NOT NULL AND result_position IS NOT NULL AND baseline_position IS NOT NULL AND baseline_position <> 25 AND across_update IS NULL AND result_position < baseline_position - 0.5) AS up,
      count(*) FILTER (WHERE evaluated_at IS NOT NULL AND result_position IS NOT NULL AND baseline_position IS NOT NULL AND baseline_position <> 25 AND across_update IS NULL AND result_position > baseline_position + 0.5) AS down,
      count(*) FILTER (WHERE status = 'reverted' AND (note LIKE 'Ranking dropped%' OR note LIKE 'Dropped out:%')) AS undone,
      coalesce(sum(baseline_position - result_position) FILTER (WHERE evaluated_at IS NOT NULL AND result_position IS NOT NULL AND baseline_position IS NOT NULL AND baseline_position <> 25 AND across_update IS NULL), 0) AS gain
    FROM insights_autopilot_changes WHERE account_id = ${accountId} GROUP BY field`;
  const stats: FieldStats[] = rows.map((r) => ({
    field: String(r.field),
    made: Number(r.made),
    suggested: Number(r.suggested),
    compared: Number(r.compared),
    up: Number(r.up),
    down: Number(r.down),
    undone: Number(r.undone),
    gainSum: Number(r.gain),
    week: Number(r.week),
  }));
  const out = scoreChanges(stats);
  const list = await readProspects(accountId).catch(() => null);
  out.push(...scoreProspects(list?.prospects ?? []));
  const [{ held }] = await sql`SELECT count(*) AS held FROM insights_autopilot_controls WHERE account_id = ${accountId}`.catch(() => [{ held: 0 }]);
  if (Number(held)) {
    out.push({
      agent: "Control groups",
      did: `${held} similar ${Number(held) === 1 ? "page" : "pages"} left untouched beside a change`,
      result: (await controlComparison(accountId).catch(() => null)) ?? "Nothing measured yet (four weeks after each change).",
    });
  }
  const strategy = await readStrategy(accountId).catch(() => null);
  if (strategy) {
    const kept = strategy.moves.filter((m) => m.kept).length;
    out.push({ agent: "Strategist", did: `${strategy.moves.length} moves planned (${strategy.at.slice(0, 10)})`, result: `${kept} kept after the checks, ${strategy.moves.length - kept} dropped.` });
  }
  const ideas = await readIdeas(accountId).catch(() => null);
  if (ideas) out.push({ agent: "Idea finder", did: `${ideas.ideas.length} new searches found (${ideas.at.slice(0, 10)})`, result: ideas.note });
  const plan = await readAuthorityPlan(accountId).catch(() => null);
  if (plan) {
    const kept = plan.moves.filter((m) => m.kept).length;
    out.push({ agent: "Authority Coach (plan)", did: `${plan.moves.length} moves planned (${plan.at.slice(0, 10)})`, result: `${kept} kept after the checks, ${plan.moves.length - kept} dropped.` });
  }
  const [insp] = await sql`SELECT value FROM insights_settings WHERE key = ${`inspect:${accountId}`}`.catch(() => [] as { value: string | null }[]);
  let problems: { who: string }[] | null = null;
  try {
    // Only what the owner can see on their own list: platform problems are counted for the platform owner, not here.
    problems = insp?.value ? ((JSON.parse(insp.value) as { problems?: { who: string; platform?: boolean }[] }).problems ?? []).filter((p) => !p.platform) : null;
  } catch {
    problems = null; // a damaged record leaves out this one line, not the whole scorecard
  }
  if (problems) {
    const repaired = problems.filter((p) => p.who === "repaired").length;
    out.push({ agent: "Inspector", did: `${problems.length} ${problems.length === 1 ? "problem" : "problems"} found in the last check`, result: `${repaired} repaired by agents, ${problems.length - repaired} need a person or are being watched.` });
  }
  // Loaded when needed: the newsletter module reaches the site's store and writer, which the scorecard doesn't need.
  const letter = await import("../newsletter").then((m) => m.newsletterScore(accountId)).catch(() => null);
  if (letter) out.push(letter);
  const used = await usageThisMonth(accountId).catch(() => null);
  if (used) {
    out.push({
      agent: "Spending this month",
      did: `${used.ai} AI requests of ${used.limits.ai}, ${used.search} Google results lookups of ${used.limits.search}`,
      result: "Counted from the first of the month; cached lookups are free.",
    });
  }
  return out.filter((s) => s.result !== null || !/^0 /.test(s.did));
}
