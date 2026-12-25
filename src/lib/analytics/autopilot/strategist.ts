import { readAuthorityPlan } from "./authority-coach";
import { readAiVisibility, topSources } from "./ai-visibility";
import { readCompetitors } from "./competitors";
import { readIdeas } from "./idea-finder";
import { lessons, measuredResults } from "./results";
import { salesFor } from "./shopify-sales";
import { readScorecard } from "./scorecard";
import { rankingTurbulence } from "./google-updates";
import { readReviewer, reviewList } from "./expert-review";
import { pageValues } from "./signals";
import type { Connection } from "../connection";
import { ensureSchema, sql } from "../db";
import { findOpportunities, gscClicks28d } from "../seo-tools";
import { readAuthorityHistory } from "./authority";
import { readProspects } from "./backlinks";
import { inspect } from "./inspector";
import { isJunkKeyword } from "./keyword-guard";
import { aiProvider, readAccountAutopilot, readPlatformSettings, type AiProvider } from "./settings";
import { faithAllowed, readSiteKeywords } from "./site-keywords";
import { bestPage, addTarget, readTargets, saveTarget } from "./targets";
import { rankWatch } from "./tracking";
import { boardFacts, postNote, readBoard } from "./team";
import { crmFacts } from "../crm";
import { pagesForQuery } from "./guards";
import { rescuable } from "./engine";
import { backedByFacts, challengeStrategy, NO_SECOND_AI, cleanPlan, ownerText, planStrategy, retryNote, type StrategyMove } from "./writer";

/**
 * The Strategist: once a week it reads everything the other agents learned
 * (rankings, near misses, difficulty, results of past changes, site strength,
 * backlinks, the Inspector's findings) and plans the week toward 20,000
 * visitors a month. A second AI, from another provider when there is one,
 * challenges each move; only moves that survive are acted on. Search moves
 * become targets the autopilot works on first. Everything is saved, including
 * the moves that were challenged and dropped, so the owner sees the debate.
 */

export interface StrategyReport {
  at: string;
  assessment: string;
  /** byAgent: set when the live status shows an agent is carrying the move out (see liveStatus). */
  moves: (StrategyMove & { kept: boolean; challenge: string; done: string | null; byAgent?: boolean })[];
  /** Google visitors in the last 28 days, when Search Console is connected. */
  visitors: number | null;
  /** Sales from Google visitors in the last 28 days (Google Analytics ecommerce), when tracked. */
  revenue?: number | null;
  goal: number;
  /** The exact data the plan was made from, so every kept or dropped move can be checked afterwards. */
  facts?: string;
  /** False when the reviewing AI was unavailable: the moves are shown but not acted on. */
  checked?: boolean;
}

const GOAL = 20_000;
const WEEK = 7 * 24 * 3600 * 1000;
const KEY = (accountId: string) => `strategy:${accountId}`;
/** New targets the Strategist may add in one week. */
const MAX_NEW_TARGETS = 3;
/** Below this many kept moves, the plan is tried once more with the reasons the first moves were turned down. */
const MIN_KEPT = 2;

/**
 * Whether a new search is within the site's reach now: easy searches first, harder ones as the site grows. A search
 * far bigger than the site's own monthly Google visitors, or a hard one (difficulty over 35) while the site is small,
 * waits. Pure, so it can be tested.
 */
export function withinReach(
  monthlySearches: number | null | undefined,
  difficulty: number | null | undefined,
  visitors: number | null,
  strength: number | null = null,
): boolean {
  // A weak site (Open PageRank, 0 to 10) waits on hard searches whatever its traffic: the stronger it gets, the harder it can aim.
  if (strength !== null && difficulty != null && difficulty > 35 + strength * 8) return false;
  // Site size unknown (no Search Console, or it couldn't be read): nothing is held back on a guess.
  if (visitors === null) return true;
  const v = visitors;
  if (monthlySearches != null && monthlySearches > Math.max(1000, v * 20)) return false;
  if (difficulty != null && difficulty > 35 && v < 1000) return false;
  return true;
}

export async function readStrategy(accountId: string): Promise<StrategyReport | null> {
  await ensureSchema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${KEY(accountId)}`;
  // Saved word for word; what the owner reads is cleaned here, so older plans read right too.
  return row?.value ? cleanPlan(JSON.parse(row.value) as StrategyReport) : null;
}

/**
 * What the agents have done since the plan was written, read live for each kept move that names a search: the article
 * that went live, the existing page now being improved for it, or that it waits for the weekly article. The saved
 * note is only kept when nothing newer is known. Pure, so it can be tested.
 */
export function liveStatus(
  report: StrategyReport,
  targets: { keyword: string; page: string | null; role?: string; pillar?: boolean; winnable?: boolean | null; article?: { url: string | null; live: boolean } }[],
  /** New articles this site allows a week; 0 means only its existing pages are worked on. */
  articlesPerWeek = 1,
): StrategyReport {
  const path = (u: string) => {
    try {
      return new URL(u).pathname || "/";
    } catch {
      return u;
    }
  };
  return {
    ...report,
    moves: report.moves.map((m) => {
      const k = m.keyword?.trim().toLowerCase();
      if (!m.kept || !k || !["target", "cluster", "fix"].includes(m.kind)) return m;
      const t = targets.find((x) => x.keyword === k);
      if (!t) return m;
      const live = { ...m, byAgent: true };
      if (t.article?.live && t.article.url) return { ...live, done: `Done: the autopilot published it at ${path(t.article.url)}.` };
      // A draft waiting for approval, or one taken down: the saved note already says what happened.
      if (t.article) return m;
      if (articlesPerWeek <= 0 && !t.page) return { ...m, done: "No page covers this search yet, and new articles are off, so nothing is written for it." };
      // Broad searches only back up the specific ones; the agents don't aim a page or an article at them directly.
      if (t.role === "support" && !t.pillar) return m;
      if (t.page && path(t.page) !== "/") return { ...live, done: `In progress: your page ${path(t.page)} already covers this search, so the autopilot improves that page instead of writing a new one.` };
      if (t.page) return { ...live, done: "In progress: the autopilot is improving your home page for this search." };
      if (t.winnable === false && !t.pillar) return m;
      return { ...live, done: `Queued: the autopilot writes this article (up to ${articlesPerWeek} a week on this site).` };
    }),
  };
}

const EXISTING_ONLY =
  "The owner allows no new articles or pages: only pages the site already has may be worked on. Suggest target (for a search an existing page is about), fix, rescue, outreach or hold moves, never a cluster, an asset or a new article.";

/** Whether a move could only be carried out by writing something new. */
export const needsNewPage = (kind: string, keyword: string | null, covered: Set<string>): boolean =>
  kind === "cluster" || kind === "asset" || (kind === "target" && !(keyword && covered.has(keyword)));

export const strategyDue = (r: StrategyReport | null) => !r || Date.now() - Date.parse(r.at) > WEEK;

/** Adds an item to an agent's work queue (newest first, no repeats, at most 10). */
async function queueFor(key: string, item: string): Promise<void> {
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${key}`.catch(() => [] as { value: string | null }[]);
  const cur = row?.value ? (JSON.parse(row.value) as string[]) : [];
  const next = [item, ...cur.filter((x) => x !== item)].slice(0, 10);
  await sql`INSERT INTO insights_settings (key, value) VALUES (${key}, ${JSON.stringify(next)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

/** Everything the agents know, as plain facts the strategist (and its critic) can check against. */
async function gatherFacts(accountId: string, conn: Connection | null, ourDomain: string): Promise<{ facts: string; known: Set<string>; visitors: number | null; revenue: number | null }> {
  const lines: string[] = [];
  const known = new Set<string>();
  let visitors: number | null = null;

  const near = conn?.gscSiteUrl ? await findOpportunities(conn, "28d").catch(() => []) : [];
  if (conn?.gscSiteUrl) visitors = await gscClicks28d(conn).catch((e) => (console.error(`strategist: Google visitors not read: ${(e as Error).message}`), null));
  const top = [...near].sort((a, b) => b.impressions - a.impressions).slice(0, 15);
  const pathOf = (u: string) => {
    try {
      return new URL(u).pathname || "/";
    } catch {
      return u;
    }
  };
  if (top.length) {
    // The page Google shows for each search, so a move can name exactly what to work on.
    lines.push(
      "Searches where the site is on Google positions 4 to 20 (last 28 days): " +
        top.map((o) => `"${o.query}" #${o.position.toFixed(0)} on ${pathOf(o.page)} (${o.impressions} impressions, ${o.clicks} clicks)`).join("; "),
    );
    top.forEach((o) => known.add(o.query.toLowerCase()));
  }

  const ranks = await rankWatch(accountId).catch(() => []);
  const onPage1 = ranks.filter((r) => r.position !== null && r.position <= 10);
  lines.push(`Daily rank check: ${ranks.length} searches tracked, ${onPage1.length} on page 1.`);
  const moved = ranks.filter((r) => r.previous !== null && r.position !== null && r.previous !== r.position).slice(0, 8);
  if (moved.length) lines.push("Recent moves: " + moved.map((r) => `"${r.query}" #${r.previous} to #${r.position}`).join("; "));
  ranks.forEach((r) => known.add(r.query.toLowerCase()));

  const [targets, kws] = await Promise.all([readTargets(accountId).catch(() => []), readSiteKeywords(accountId).catch(() => [])]);
  if (targets.length) {
    lines.push("Searches already targeted: " + targets.slice(0, 15).map((t) => `"${t.keyword}" (${t.monthlySearches}/mo${t.difficulty !== undefined ? `, difficulty ${t.difficulty}` : ""}${t.page ? "" : ", no page yet"})`).join("; "));
    targets.forEach((t) => known.add(t.keyword));
  }
  // New searches from the Idea finder (Google related searches, People also ask, competitor pages), with real volumes.
  const found = await readIdeas(accountId).catch(() => null);
  // Easy searches first, harder ones as the site grows: searches out of reach now aren't offered to the plan at all.
  const waiting = new Set<string>();
  const hist = await readAuthorityHistory(accountId).catch(() => []);
  const strength = hist.length ? hist[hist.length - 1].score : null;
  const reach = (keyword: string, monthly: number | null | undefined, difficulty: number | null | undefined) => withinReach(monthly, difficulty, visitors, strength) || (waiting.add(keyword), false);
  const fresh = (found?.ideas ?? [])
    .filter((i) => i.monthlySearches !== null && !known.has(i.keyword) && !targets.some((t) => t.keyword === i.keyword))
    .filter((i) => reach(i.keyword, i.monthlySearches, null))
    .slice(0, 15);
  if (fresh.length) {
    const label = { related: "related search", question: "people also ask", competitor: "a competitor page ranks for it" } as const;
    lines.push(
      `New search ideas found ${found!.at.slice(0, 10)} (Idea finder): ` +
        fresh.map((i) => `"${i.keyword}" (${i.monthlySearches === null ? "searches unknown" : `${i.monthlySearches}/mo`}, ${label[i.source]})`).join("; ")
    );
    fresh.forEach((i) => known.add(i.keyword));
  }
  const rivals = await readCompetitors(accountId).catch((e) => (console.error(`strategist: competitors not read: ${(e as Error).message}`), null));
  if (rivals) {
    lines.push(
      `Direct competitors of a size it can beat, on this site's own searches (saved Google results, ${rivals.from.slice(0, 10)} to ${rivals.to.slice(0, 10)}): ` +
        rivals.competitors
          .map((c) => `${c.domain} is above it on ${c.ahead} and below it on ${c.behind}${c.searches.length ? ` (${c.searches.slice(0, 4).map((s) => `"${s.keyword}": them #${s.theirs}, this site ${s.yours ? `#${s.yours}` : "not on page one"}`).join(", ")})` : ""}`)
          .join("; ")
    );
  }
  const ai = await readAiVisibility(accountId).catch(() => null);
  if (ai?.answers.length) {
    const missing = ai.keywords.filter((k) => ai.answers.some((a) => a.keyword === k) && !ai.answers.some((a) => a.keyword === k && a.named));
    lines.push(
      `AI assistants (${[...new Set(ai.answers.map((a) => a.assistant))].join(" and ")}) asked ${ai.at.slice(0, 10)}: the business is named in ${ai.answers.filter((a) => a.named).length} of ${ai.answers.length} answers.` +
        (missing.length ? ` Not named for: ${missing.map((k) => `"${k}"`).join(", ")}.` : "") +
        ` Websites they relied on most: ${topSources(ai.answers).map((s) => s.domain).join(", ") || "none"}.`
    );
  }
  if (found?.questions.length) lines.push(`Questions people ask on Google about these topics: ${found.questions.slice(0, 8).join(" | ")}`);
  const ideas = kws.filter((k) => k.role !== "support" && !targets.some((t) => t.keyword === k.keyword) && reach(k.keyword, k.monthlySearches, k.difficulty)).slice(0, 15);
  if (ideas.length) {
    lines.push("Keyword ideas not targeted yet: " + ideas.map((k) => `"${k.keyword}" (${k.monthlySearches}/mo${k.difficulty !== undefined ? `, difficulty ${k.difficulty}` : ""}${k.winnable === false ? ", page 1 crowded" : ""})`).join("; "));
    ideas.forEach((k) => known.add(k.keyword));
  }
  if (waiting.size) lines.push(`${waiting.size} bigger or harder search ${waiting.size === 1 ? "idea waits" : "ideas wait"} until the site has more Google visitors or more authority from links.`);

  const changes = await sql`
    SELECT field, status, baseline_position, result_position FROM insights_autopilot_changes
    WHERE account_id = ${accountId} AND created_at > now() - interval '30 days'`;
  const measured = changes.filter((c) => c.baseline_position && c.result_position);
  const up = measured.filter((c) => Number(c.result_position) < Number(c.baseline_position) - 0.5).length;
  const down = measured.filter((c) => Number(c.result_position) > Number(c.baseline_position) + 0.5).length;
  const articles = changes.filter((c) => c.field === "new_article").length;
  lines.push(`Last 30 days the agents made ${changes.length} changes (${articles} new articles); of ${measured.length} measured, ${up} moved up and ${down} moved down; ${changes.filter((c) => c.status === "reverted").length} were undone.`);

  lines.push(hist.length ? `Site strength (Open PageRank, 0 to 10): ${hist[hist.length - 1].score}.` : "Site strength: not measured yet.");
  const prospects = await readProspects(accountId).catch(() => null);
  if (prospects) {
    const ps = prospects.prospects;
    lines.push(`Backlinks: ${ps.filter((p) => (p.status === "won" && !p.paid)).length} won, ${ps.filter((p) => p.status === "contacted").length} emailed, ${ps.filter((p) => p.status === "new").length} not contacted yet.`);
    // Sites with an email already written are left out: the Drafter has nothing more to do for them.
    const open = ps.filter((p) => p.status === "new" && !p.draft).sort((a, b) => (b.authority ?? 0) - (a.authority ?? 0)).slice(0, 8);
    if (open.length)
      lines.push(
        "Backlink sites not contacted yet (for outreach): " +
          open.map((p) => `${p.domain} (${p.kind}${p.authority != null ? `, strength ${p.authority.toFixed(1)}` : ""}${p.draft ? ", email written" : ""})`).join("; "),
      );
  }
  // Pages Google left out of its index, for the Index rescue.
  // Only pages the Index rescue can take now (rested, not a control), so a rescue move is always acted on.
  const left = (await rescuable(accountId).catch(() => [])).slice(0, 8);
  if (left.length) lines.push("Pages Google crawled but left out of its index (for rescue): " + left.join("; "));
  const problems = await inspect(accountId, conn, { repair: false, ourDomain }).catch(() => []);
  if (problems.length) lines.push("Inspector found: " + problems.map((p) => p.text).join(" "));
  // What the agents' own changes did on this site, measured four weeks after each one: the data to learn from.
  lines.push(...(await measuredResults(accountId).catch(() => [])));
  lines.push(...(await lessons(accountId).catch(() => [])));
  // Sales straight from Shopify: which pages Google searchers buy from (real orders, not estimates).
  const shop = await salesFor(accountId).catch(() => null);
  if (shop && shop !== "access")
    lines.push(
      `Shopify orders, last ${shop.days} days: ${shop.orders} (${Math.round(shop.revenue)} ${shop.currency ?? ""}); from Google search: ${shop.fromGoogle}` +
        (shop.pages.length ? `, landing on ${shop.pages.map((p) => `${p.path} (${p.orders})`).join("; ")}` : "") +
        ".",
    );
  // Expert review: a trust signal Google weighs heavily on health and money topics.
  const items = await reviewList(accountId).catch(() => []);
  if (items.length) {
    const reviewer = await readReviewer(accountId).catch(() => null);
    lines.push(`Expert review: ${items.filter((i) => i.reviewedAt).length} of ${items.length} app written articles reviewed${reviewer ? "" : " (no reviewer added yet)"}.`);
  }
  const swing = await rankingTurbulence().catch(() => null);
  if (swing) lines.push(`Google update: ${swing}`);
  // Each agent's record on this site, counted: which agents' work is paying off.
  for (const s of await readScorecard(accountId).catch(() => [])) {
    if (s.agent !== "Strategist") lines.push(`Agent record, ${s.agent}: ${s.did}.${s.result ? ` ${s.result}` : ""}`);
  }
  // The Authority Coach shares what it measured (not its plan): link sources found from competitors this week.
  const authority = await readAuthorityPlan(accountId).catch(() => null);
  if (authority?.studied.length) {
    lines.push(`Link sources found from competitors (Authority Coach, ${authority.at.slice(0, 10)}): ` + authority.studied.map((s) => `${s.domain}: ${s.found}`).join("; ") + ".");
  }
  // What the rest of the team did and found this week (the team board), and the owner's own sales pipeline.
  lines.push(...boardFacts(await readBoard(accountId, 7).catch(() => []).then((n) => n.filter((x) => x.agent !== "Strategist" && x.agent !== "Inspector"))));
  lines.push(...(await crmFacts(accountId).catch(() => [])));
  lines.push(visitors !== null ? `Visitors from Google search, last 28 days: ${visitors}. Goal: ${GOAL} a month.` : `Google visitors: unknown (Search Console not connected). Goal: ${GOAL} a month.`);
  // Revenue matters as much as visitors: fewer visitors who buy beat many who don't.
  let revenue: number | null = null;
  if (conn?.gaPropertyId) {
    const values = await pageValues(conn).catch(() => null);
    if (values) {
      const pages = [...values.entries()].filter(([, v]) => v.revenue > 0).sort((a, b) => b[1].revenue - a[1].revenue);
      revenue = pages.reduce((a, [, v]) => a + v.revenue, 0);
      lines.push(
        revenue > 0
          ? `Sales from Google visitors, last 28 days: ${Math.round(revenue)}. Pages that sell most: ${pages.slice(0, 5).map(([p, v]) => `${p} (${Math.round(v.revenue)})`).join("; ")}.`
          : "Sales from Google visitors: none tracked in the last 28 days (Google Analytics may not record purchases yet)."
      );
    }
  }

  return { facts: lines.join("\n"), known, visitors, revenue };
}

/** Plans the week, has it challenged, acts on what survives. */
export async function runStrategist(accountId: string, conn: Connection | null, ourDomain: string): Promise<StrategyReport | null> {
  const platform = await readPlatformSettings();
  const ai: AiProvider | null = aiProvider(platform);
  if (!ai) return null;
  const gathered = await gatherFacts(accountId, conn, ourDomain);
  const { known, visitors, revenue } = gathered;
  // Improve what is there: no plan may lead to a new article.
  const noArticles = (await readAccountAutopilot(accountId)).articlesPerWeek <= 0;
  const facts = noArticles ? `${gathered.facts}\n${EXISTING_ONLY}` : gathered.facts;
  const faith = await faithAllowed(accountId);
  /** One try at the plan: written, challenged by the second AI, then checked against the data. */
  const attempt = async (feedback: string) => {
    // Unchallenged moves are shown, but nothing is acted on until a second AI has checked it.
    let ok = true;
    const plan = await planStrategy(ai, facts, feedback);
    const moves = plan.moves.slice(0, 5);
    const verdict = await challengeStrategy(ai, facts, { ...plan, moves }).catch((e) => {
      // One AI service: each move is checked against this week's real data below, and everything it leads to waits for
      // the owner's approval before it goes live, so the plan is acted on.
      if ((e as Error).message === NO_SECOND_AI) return { keep: moves.map(() => true), notes: moves.map(() => "Checked against your own data; you approve what it leads to.") };
      ok = false;
      console.error(`strategist review failed: ${(e as Error).message}`);
      return { keep: moves.map(() => true), notes: moves.map(() => "Not challenged: the reviewing AI was unavailable, so nothing was acted on.") };
    });
    // Searches an existing page can be improved for: a target's own page, or the page a new target would be matched to.
    const covered = new Set<string>();
    if (noArticles) {
      const now = await readTargets(accountId);
      for (const m of moves) {
        const k = m.keyword?.trim().toLowerCase();
        if (!k || m.kind !== "target") continue;
        const t = now.find((x) => x.keyword === k);
        if (t ? t.page : await bestPage(accountId, k)) covered.add(k);
      }
    }
    const screened = moves.map((m, i) => {
      const k = m.keyword?.trim().toLowerCase() ?? null;
      let kept = verdict.keep[i];
      let challenge = verdict.notes[i];
      // A step no agent can act on: a fix is carried out through the search it names, so one without a search is dropped.
      if (kept && m.kind === "fix" && !m.keyword?.trim()) {
        kept = false;
        challenge = "Dropped: it names no search to work on.";
      }
      // Data, not opinion: a move whose evidence isn't in this week's facts is dropped, whatever the critic said.
      if (kept && !backedByFacts(m.evidence, facts)) {
        kept = false;
        challenge = "Dropped: what it rests on isn't in this week's data.";
      }
      // The agents only act on searches that really appear in the data, never invented ones.
      if (kept && k && (m.kind === "target" || m.kind === "cluster") && (!known.has(k) || isJunkKeyword(k, { faith }))) {
        kept = false;
        challenge = `Dropped: "${k}" isn't in the site's data or isn't on topic.`;
      }
      if (kept && noArticles && needsNewPage(m.kind, k, covered)) {
        kept = false;
        challenge = "Dropped: it needs a new article, and this site only improves the pages it has.";
      }
      return { m, k, kept, challenge };
    });
    return { plan, screened, ok };
  };
  const first = await attempt("");
  let { plan, screened } = first;
  const checked = first.ok;
  // Too little survived: one more try, told what was turned down and why, and checked the same way.
  // Only when something was turned down: with no reasons to give, a second try would just repeat the first.
  if (checked && screened.filter((x) => x.kept).length < MIN_KEPT && screened.some((x) => !x.kept)) {
    const note = retryNote(screened.filter((x) => !x.kept).map((x) => ({ ...x.m, challenge: x.challenge })));
    const second = await attempt(note).catch((e) => (console.error(`strategist second try failed: ${(e as Error).message}`), null));
    // A second try the reviewing AI couldn't check is left out; the first try's checked moves still stand.
    if (second?.ok) {
      // The same move twice: same kind and search or page, or (with neither) the same action.
      const id = (x: (typeof screened)[number]) => `${x.m.kind}|${x.k || x.m.page || x.m.action}`.toLowerCase();
      const keptFirst = screened.filter((x) => x.kept);
      const keptNew = second.screened.filter((x) => x.kept && !keptFirst.some((y) => id(y) === id(x)));
      const both = [...keptFirst, ...keptNew];
      const kept = both.slice(0, 5);
      // Every move from both tries is kept on record, so the owner sees what was turned down and why.
      const later = both.slice(5).map((x) => ({ ...x, kept: false, challenge: "Left for next week: five moves are already planned." }));
      screened = [...kept, ...later, ...screened.filter((x) => !x.kept), ...second.screened.filter((x) => !x.kept)];
      if (!keptFirst.length && keptNew.length) plan = { ...plan, assessment: second.plan.assessment };
    }
  }

  let added = 0;
  const out: StrategyReport["moves"] = [];
  for (const { m, k, kept, challenge } of screened) {
    let done: string | null = null;
    if (checked && kept && k && (m.kind === "target" || m.kind === "cluster") && added < MAX_NEW_TARGETS && platform.serperKey) {
      const already = (await readTargets(accountId).catch(() => [])).some((t) => t.keyword === k);
      if (already) done = "Already a target: the autopilot is working on it.";
      if (!already) {
        const result = await addTarget(accountId, k, { serperKey: platform.serperKey, ourDomain }, m.kind === "cluster").catch((e) => {
          console.error(`strategist could not add target "${k}": ${(e as Error).message}`);
          return null;
        });
        if (result) {
          added++;
          // A cluster: the topic itself becomes the pillar, and the long tail searches added with it are its articles.
          if (m.kind === "cluster" && result.added.length > 0) {
            const all = await readTargets(accountId).catch(() => []);
            for (const t of all) {
              if (t.keyword === k) await saveTarget(accountId, { ...t, cluster: k, pillar: true });
              else if (result.added.includes(t.keyword)) await saveTarget(accountId, { ...t, cluster: k });
            }
          }
          done = m.kind === "cluster" ? `Added as a target, with its best long tail searches, so the autopilot builds articles around it.` : "Added as a target: the autopilot works on it first.";
        } else {
          done = "Couldn't be added as a target this time; it will be tried again next week.";
        }
      }
    }
    // A fix for a search the site already shows for on Google (a weak title or description, say): the page Google
    // ranks for it becomes that search's target page, so the autopilot works on that page first. Nothing is guessed:
    // with no ranking page in Search Console, the move stays an idea for the owner.
    if (checked && kept && k && m.kind === "fix" && conn && !isJunkKeyword(k, { faith }) && added < MAX_NEW_TARGETS) {
      const ranking = (await pagesForQuery(conn, k).catch(() => []))[0]?.page ?? null;
      if (ranking) {
        const current = (await readTargets(accountId).catch(() => [])).find((t) => t.keyword === k);
        const ok = current
          ? await saveTarget(accountId, { ...current, page: ranking, role: "main" }).then(() => true, () => false)
          : await addTarget(accountId, k, { serperKey: platform.serperKey ?? null, ourDomain }, false)
              .then(async () => {
                const t = (await readTargets(accountId)).find((x) => x.keyword === k);
                if (!t) return false;
                await saveTarget(accountId, { ...t, page: ranking, role: "main" });
                return true;
              })
              .catch((e) => (console.error(`strategist could not add fix target "${k}": ${(e as Error).message}`), false));
        if (ok) {
          if (!current) added++;
          const path = (() => {
            try {
              return new URL(ranking).pathname;
            } catch {
              return ranking;
            }
          })();
          done = `Handled by the autopilot: ${path} is now the target page for this search, so it works on that page first.`;
        }
      }
    }
    // Held back only by this week's cap on new targets: picked up by next week's plan, not a step nobody acts on.
    if (checked && kept && k && m.kind === "fix" && !done && added >= MAX_NEW_TARGETS) done = "Waits for next week: this week's new targets are full.";
    // Rescue: a page from the facts Google left out goes to the front of the Index rescue's queue.
    if (checked && kept && m.kind === "rescue") {
      const url = (m.page ?? "").trim();
      if (url && facts.includes(url) && /Pages Google crawled but left out/.test(facts)) {
        await queueFor(`rescue_queue:${accountId}`, url);
        done = "Sent to the Index rescue: this page is worked on first.";
      }
    }
    // Outreach: a backlink site from the facts goes to the front of the Outreach Drafter's queue.
    if (checked && kept && m.kind === "outreach") {
      const domain = (m.page ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
      if (domain && facts.includes(domain) && /Backlink sites not contacted yet/.test(facts)) {
        await queueFor(`draft_queue:${accountId}`, domain);
        done = "Sent to the Outreach Drafter: its email is written first.";
      }
    }
    if (kept && m.kind === "asset" && !done) done = "An idea for you: the agents can't make this one on their own yet.";
    out.push({ ...m, keyword: k, kept, challenge, done });
  }
  const report: StrategyReport = { at: new Date().toISOString(), assessment: plan.assessment, moves: out, visitors, revenue, goal: GOAL, facts, checked };
  const keptMoves = out.filter((m) => m.kept);
  await postNote(
    accountId,
    "Strategist",
    "did",
    `Planned the week: ${keptMoves.length} of ${out.length} moves kept${checked ? " after the second AI's challenge" : ""}${keptMoves.length ? `: ${keptMoves.slice(0, 3).map((m) => ownerText(m.action, [m.keyword, m.page])).join("; ")}` : ""}.`,
    { ref: `plan:${report.at.slice(0, 10)}` },
  );
  await sql`
    INSERT INTO insights_settings (key, value) VALUES (${KEY(accountId)}, ${JSON.stringify(report)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  return report;
}

/** Accounts with the autopilot on whose weekly plan is due, oldest first. */
export async function accountsDueForStrategy(limit: number): Promise<string[]> {
  await ensureSchema();
  const rows = await sql`
    SELECT a.account_id FROM insights_account_autopilot a
    LEFT JOIN insights_settings s ON s.key = 'strategy:' || a.account_id
    LEFT JOIN insights_settings f ON f.key = 'strategy_tried:' || a.account_id
    WHERE a.enabled AND (s.updated_at IS NULL OR s.updated_at < now() - interval '7 days'
        -- A plan whose second AI check failed (service down, no credit) is planned again after 6 hours, so it isn't
        -- left unacted on for the rest of the week.
        OR (s.value::jsonb ->> 'checked' = 'false' AND s.updated_at < now() - interval '6 hours'))
      -- A site whose plan failed waits 6 hours before trying again, so it can't hold up the others.
      AND (f.updated_at IS NULL OR f.updated_at < now() - interval '6 hours')
    ORDER BY s.updated_at NULLS FIRST LIMIT ${limit}`;
  return rows.map((r) => String(r.account_id));
}

/** Records a planning attempt (and its error), so a failing site is retried later instead of blocking the queue. */
export async function markStrategyTried(accountId: string, error: string | null): Promise<void> {
  await sql`
    INSERT INTO insights_settings (key, value) VALUES (${`strategy_tried:${accountId}`}, ${JSON.stringify({ at: new Date().toISOString(), error })})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`.catch(() => undefined);
}
