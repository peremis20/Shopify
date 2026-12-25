import Anthropic from "@anthropic-ai/sdk";
import { getConnection, type Connection } from "../connection";
import { ensureSchema, sql } from "../db";
import { allOf, excludedHostsFilter } from "../ga4";
import { googleRequest } from "../google-auth";
import { readProfile } from "../profile";
import { NOT_PROSPECTS, upsertProspects, type Prospect } from "./backlinks";
import { readCapped, safeFetch } from "./broken-links";
import { clientListKnown, otherClient } from "./clients";
import { readPlatformSettings } from "./settings";
import { faithAllowed, isBig, readSiteKeywords, topicWords, workableSearch } from "./site-keywords";
import { siteFor } from "./site-source";
import { robotsBlocksAll } from "./site-watch";
import { report } from "./status";
import { readTargets } from "./targets";
import { spend, SpendingLimitReached } from "./usage";

/**
 * AI visibility: do AI assistants recommend this business? Once a week the assistants are asked the questions the
 * site's own buyers search for, with web search on and without being told which business is asking. What comes back is
 * measured (was the business named, was its site used) and acted on:
 * - pages of this site for questions it isn't named in are worked on first (apps/ai-visibility.ts),
 * - the pages the assistants relied on become outreach prospects (the owner sends every email),
 * - a robots.txt that shuts an assistant's search crawler out is reported.
 * Assistants give different answers on different days, so one answer is a reading, not a verdict; the same questions
 * are asked every week so the readings can be compared.
 */
export type Assistant = "Claude" | "ChatGPT";

export interface AiAnswer {
  keyword: string;
  assistant: Assistant;
  /** The business is named in the answer. */
  named: boolean;
  /** The answer cites a page of this site. */
  cited: boolean;
  /** Pages the answer relied on, never this site's own. */
  sources: { url: string; title: string }[];
}

export interface AiVisibility {
  at: string;
  /** The searches asked about, the same each week. */
  keywords: string[];
  answers: AiAnswer[];
  /** Assistants whose search crawler robots.txt shuts out. Null when robots.txt couldn't be read. */
  blocked: string[] | null;
  /** Visits that AI assistants sent, last 28 days and the 28 before. Null without Analytics. */
  visits: { now: number; before: number } | null;
  /** One line a week, oldest first. */
  history: { at: string; named: number; asked: number; assistants: Assistant[]; /** Which questions were answered, as "assistant: search", so only like weeks are compared. */ answered: string[] }[];
  note: string;
}

const QUESTIONS = 6;
const WEEKS_KEPT = 52;
const PROSPECTS_A_WEEK = 5;
/** Claude's model is the one the app already writes with. */
const CLAUDE_MODEL = "claude-sonnet-5-5";
const TIMEOUT = 90_000;
/** The hourly run's share for one site: no new question is asked after it. */
const RUN_TIME = 5 * 60_000;
const key = (accountId: string) => `aivisibility:${accountId}`;
const triedKey = (accountId: string) => `aivisibility_tried:${accountId}`;

export async function readAiVisibility(accountId: string): Promise<AiVisibility | null> {
  await ensureSchema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${key(accountId)}`;
  try {
    return row?.value ? (JSON.parse(String(row.value)) as AiVisibility) : null;
  } catch {
    return null;
  }
}

async function put(k: string, value: string): Promise<void> {
  await sql`INSERT INTO insights_settings (key, value) VALUES (${k}, ${value})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

/** Sites whose weekly questions are due. A failed try waits a day, or a week at the monthly limit. */
export async function accountsDueForAiVisibility(limit: number): Promise<string[]> {
  await ensureSchema();
  const p = await readPlatformSettings();
  if (!p.anthropicKey && !p.openaiKey) return [];
  const rows = await sql`
    SELECT a.account_id FROM insights_account_autopilot a
    LEFT JOIN insights_settings s ON s.key = 'aivisibility:' || a.account_id
    LEFT JOIN insights_settings f ON f.key = 'aivisibility_tried:' || a.account_id
    WHERE a.enabled AND (s.updated_at IS NULL OR s.updated_at < now() - interval '7 days')
      AND (f.updated_at IS NULL OR f.updated_at < now() - CASE WHEN f.value LIKE 'limit:%' THEN interval '7 days' ELSE interval '1 day' END)
    ORDER BY s.updated_at NULLS FIRST LIMIT ${limit}`;
  return rows.map((r) => String(r.account_id));
}

/** Not a fault: this site can't be asked about yet, and why. Looked at again the next day. */
export class NothingToAsk extends Error {}

/** Why a site can't be asked about yet, for its owner. */
export async function aiVisibilityWaiting(accountId: string): Promise<string | null> {
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${triedKey(accountId)}`;
  return String(row?.value ?? "").match(/^wait: (.*)$/)?.[1] ?? null;
}

/** A new ChatGPT key: every site ChatGPT hasn't answered for is asked again in the next runs, not a week later. */
export async function askAgainWithChatGpt(): Promise<void> {
  await sql`UPDATE insights_settings SET updated_at = now() - interval '8 days' WHERE key LIKE 'aivisibility:%' AND value NOT LIKE '%"assistant":"ChatGPT"%'`;
  await sql`DELETE FROM insights_settings WHERE key LIKE 'aivisibility!_tried:%' ESCAPE '!'`;
}

/** A try that failed: it waits, and the status board shows it (a spending limit isn't a fault). */
export async function markAiVisibilityTried(accountId: string, err: unknown): Promise<void> {
  const limit = err instanceof SpendingLimitReached;
  const wait = err instanceof NothingToAsk;
  const msg = (err as Error)?.message ?? String(err);
  await put(triedKey(accountId), `${wait ? "wait" : limit ? "limit" : "error"}: ${msg}`.slice(0, 300));
  if (!limit && !wait) void report("ai-visibility", false, msg);
}

// ---------- pure parts, tested ----------

/** Someone asking for facts, not for something to choose. */
const FACTS = /^(how|what|why|when|where|who|is|are|does|do|can|should)\b/;
const CHOOSING = /\b(best|top|recommended|brands?|buy|near me|compan(y|ies)|services?)\b/;

/**
 * The searches to ask about: real ones from the site's own data, where a person is choosing something. Last week's are
 * kept while the site still aims at them, so weeks compare; only empty places are filled.
 */
export function pickQuestions(pool: { keyword: string; monthlySearches: number }[], before: string[], n = QUESTIONS): string[] {
  const usable = pool.filter((p) => {
    const k = p.keyword.toLowerCase();
    return CHOOSING.test(k) || !FACTS.test(k);
  });
  const have = new Set(usable.map((p) => p.keyword));
  const out = before.filter((k) => have.has(k)).slice(0, n);
  const same = (a: string, b: string) => {
    const x = topicWords(a), y = topicWords(b);
    return x.size === y.size && [...x].every((w) => y.has(w));
  };
  const ranked = [...usable].sort((a, b) => Number(CHOOSING.test(b.keyword)) - Number(CHOOSING.test(a.keyword)) || b.monthlySearches - a.monthlySearches);
  for (const p of ranked) {
    if (out.length >= n) break;
    if (!out.some((k) => same(k, p.keyword))) out.push(p.keyword);
  }
  return out;
}

/** The question as a buyer would put it. It never names the business, so the answer is the assistant's own. */
export const questionFor = (keyword: string) =>
  `I'm looking for: ${keyword}. Which ones do you recommend? Please name specific brands, products or businesses.`;

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};
const isOurs = (u: string, domain: string) => {
  const h = host(u), d = domain.toLowerCase().replace(/^www\./, "");
  return Boolean(d) && (h === d || h.endsWith(`.${d}`));
};

/**
 * Whether the business is named: its name as a whole word, or its web address. A name written with a capital must have
 * one in the answer too (in any other case, "PEREMIS" or "Peremis"), so an everyday word isn't taken for a name.
 */
export function namesBusiness(text: string, brand: string | null, domain: string): boolean {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const d = domain.toLowerCase().replace(/^www\./, "");
  if (d && new RegExp(`(^|[^a-z0-9.-])(www\\.)?${esc(d)}(?![a-z0-9-])`, "i").test(text)) return true;
  const b = brand?.trim();
  if (!b || b.length < 2) return false;
  const capital = /^\p{Lu}/u.test(b);
  return [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${esc(b)}(?![\\p{L}\\p{N}])`, "giu"))].some((m) => !capital || /^\p{Lu}/u.test(m[0]));
}

export interface RawAnswer {
  text: string;
  cites: { url: string; title: string }[];
}

export function readAnswer(keyword: string, assistant: Assistant, raw: RawAnswer, brand: string | null, domain: string): AiAnswer {
  const seen = new Set<string>();
  const sources: AiAnswer["sources"] = [];
  for (const c of raw.cites) {
    const url = c.url.split("#")[0].replace(/[?&]utm_[^&]*/g, "");
    if (!host(url) || isOurs(url, domain) || seen.has(url)) continue;
    seen.add(url);
    sources.push({ url, title: c.title });
  }
  // A source link, and a label that is only its address, isn't the business being named: `cited` counts those.
  const words = raw.text.replace(/\[\s*(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s\]]*)?\s*\]\([^)]*\)/gi, " ").replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, " ");
  return { keyword, assistant, named: namesBusiness(words, brand, domain), cited: raw.cites.some((c) => isOurs(c.url, domain)), sources: sources.slice(0, 10) };
}

/** The answers of the assistants that answered at least three quarters of the questions. */
export function completeOnly(all: AiAnswer[], asked: number): { answers: AiAnswer[]; complete: Assistant[] } {
  const names = [...new Set(all.map((a) => a.assistant))].sort();
  const complete = names.filter((n) => all.filter((a) => a.assistant === n).length >= Math.ceil(asked * 0.75));
  return { answers: all.filter((a) => complete.includes(a.assistant)), complete };
}

/** The websites the assistants relied on most, counted once per answer. */
export function topSources(answers: AiAnswer[], n = 5): { domain: string; answers: number }[] {
  const count = new Map<string, number>();
  for (const a of answers) for (const d of new Set(a.sources.map((s) => host(s.url)))) count.set(d, (count.get(d) ?? 0) + 1);
  return [...count.entries()].map(([domain, answers]) => ({ domain, answers })).sort((a, b) => b.answers - a.answers || a.domain.localeCompare(b.domain)).slice(0, n);
}

/** The crawlers assistants use to look things up for an answer (not the ones that collect training text). */
const CRAWLERS: [string, string][] = [["oai-searchbot", "ChatGPT"], ["claude-searchbot", "Claude"], ["perplexitybot", "Perplexity"], ["bingbot", "Copilot"]];
export const blockedAssistants = (robots: string): string[] => CRAWLERS.filter(([bot]) => robotsBlocksAll(robots, bot)).map(([, name]) => name);

/** What an OpenAI Responses reply says, and what it cites. */
export function parseOpenAi(body: unknown): RawAnswer {
  const out: RawAnswer = { text: "", cites: [] };
  const items = (body as { output?: { type?: string; content?: { type?: string; text?: string; annotations?: { type?: string; url?: string; title?: string }[] }[] }[] })?.output;
  for (const item of items ?? []) {
    if (item.type !== "message") continue;
    for (const c of item.content ?? []) {
      if (c.type !== "output_text") continue;
      out.text += c.text ?? "";
      for (const a of c.annotations ?? []) if (a.type === "url_citation" && a.url) out.cites.push({ url: a.url, title: a.title ?? "" });
    }
  }
  return out;
}

// ---------- asking ----------

async function askClaude(apiKey: string, question: string, until: number): Promise<RawAnswer> {
  const client = new Anthropic({ apiKey, timeout: TIMEOUT, maxRetries: 0 });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: question }];
  const out: RawAnswer = { text: "", cites: [] };
  // A long search can pause; the same turn is sent back so it carries on, twice at most.
  for (let turn = 0; ; turn++) {
    const r = await client.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default" as const,
      output_config: { effort: "low" },
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3, allowed_callers: ["direct"] }],
      messages,
    });
    for (const b of r.content) {
      if (b.type !== "text") continue;
      out.text += b.text;
      for (const c of b.citations ?? []) if (c.type === "web_search_result_location") out.cites.push({ url: c.url, title: c.title ?? "" });
    }
    if (r.stop_reason === "refusal") throw new Error("Claude declined to answer.");
    if (r.stop_reason === "max_tokens") throw new Error("Claude's answer was cut short.");
    if (r.stop_reason !== "pause_turn") break;
    if (turn === 2 || Date.now() > until) throw new Error("Claude took too long to answer.");
    messages.push({ role: "assistant", content: r.content as Anthropic.Beta.BetaContentBlockParam[] });
  }
  if (!out.text.trim()) throw new Error("Claude gave an empty answer.");
  return out;
}

const OPENAI = "https://api.openai.com/v1";
/** The newest main GPT model this key can use, read from OpenAI's own list. */
export function newestGpt(ids: string[]): string | null {
  const v = (id: string) => Number(id.slice(4));
  return ids.filter((id) => /^gpt-\d+(\.\d+)?$/.test(id)).sort((a, b) => v(b) - v(a))[0] ?? null;
}
async function openAiModel(apiKey: string): Promise<string> {
  const res = await fetch(`${OPENAI}/models`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(20_000) });
  const body = (await res.json().catch(() => ({}))) as { data?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`OpenAI didn't accept the key (${res.status}).`);
  const model = newestGpt((body.data ?? []).map((m) => m.id));
  if (!model) throw new Error("No ChatGPT model is available for this OpenAI key.");
  return model;
}
/** Tries a newly saved key without asking anything. */
export const checkOpenAiKey = async (apiKey: string): Promise<void> => void (await openAiModel(apiKey));

async function askChatGpt(apiKey: string, model: string, question: string): Promise<RawAnswer> {
  const res = await fetch(`${OPENAI}/responses`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, input: question, tools: [{ type: "web_search" }], max_output_tokens: 16000 }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const body = (await res.json().catch(() => ({}))) as { status?: string; error?: { message?: string } };
  if (!res.ok) throw new Error(`OpenAI answered ${res.status}: ${(body.error?.message ?? "no reason given").slice(0, 200)}`);
  if (body.status && body.status !== "completed") throw new Error("ChatGPT's answer was cut short.");
  const out = parseOpenAi(body);
  if (!out.text.trim()) throw new Error("ChatGPT gave an empty answer.");
  return out;
}

/** Visits Google Analytics saw come from an AI assistant. */
async function aiVisits(conn: Connection): Promise<AiVisibility["visits"]> {
  if (!conn.gaPropertyId || !conn.refreshToken) return null;
  const r = await googleRequest<{ rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[] }>(
    { kind: "oauth", refreshToken: conn.refreshToken },
    `https://analyticsdata.googleapis.com/v1beta/properties/${conn.gaPropertyId}:runReport`,
    {
      dateRanges: [
        { startDate: "28daysAgo", endDate: "yesterday", name: "now" },
        { startDate: "56daysAgo", endDate: "29daysAgo", name: "before" },
      ],
      metrics: [{ name: "sessions" }],
      dimensionFilter: allOf(excludedHostsFilter(conn.gaExcludeHosts), {
        filter: { fieldName: "sessionSource", stringFilter: { matchType: "PARTIAL_REGEXP", value: "chatgpt|openai|perplexity|claude\\.ai|gemini\\.google|copilot", caseSensitive: false } },
      }),
    },
  );
  const of = (name: string) => (r.rows ?? []).filter((x) => x.dimensionValues[0]?.value === name).reduce((n, x) => n + (Number(x.metricValues[0]?.value) || 0), 0);
  return { now: of("now"), before: of("before") };
}

async function readRobots(domain: string): Promise<string[] | null> {
  const res = await safeFetch(`https://${domain}/robots.txt`, "GET", 10_000).catch(() => null);
  if (!res || res === "unresolved") return null;
  // No robots.txt shuts nobody out.
  if (res.status === 404 || res.status === 410) return [];
  return res.ok ? blockedAssistants(await readCapped(res, 200_000)) : null;
}

/** Pages the assistants relied on where this site wasn't named: each could add it. Checked by the second AI, sent by the owner. */
async function passToOutreach(accountId: string, answers: AiAnswer[], domain: string, sells: string): Promise<number> {
  const at = new Date().toISOString();
  const seen = new Set<string>();
  const finds: Prospect[] = [];
  for (const a of answers.filter((x) => !x.named)) {
    for (const s of a.sources) {
      const d = host(s.url);
      if (seen.has(d) || NOT_PROSPECTS.test(d) || isBig(d) || /\.(gov|edu|mil)$/.test(d) || new URL(s.url).pathname === "/") continue;
      seen.add(d);
      finds.push({ url: s.url, domain: d, title: s.title || d, snippet: `${a.assistant} used this page to answer "${a.keyword}".`, kind: "resource", topic: a.keyword, authority: null, status: "new", foundAt: at });
    }
  }
  return finds.length ? (await upsertProspects(accountId, finds.slice(0, PROSPECTS_A_WEEK), sells)).size : 0;
}

export async function runAiVisibility(accountId: string, ourDomain: string): Promise<AiVisibility> {
  const [platform, profile, targets, kws, faith, last] = await Promise.all([
    readPlatformSettings(),
    readProfile(accountId),
    readTargets(accountId),
    readSiteKeywords(accountId),
    faithAllowed(accountId).catch(() => false),
    readAiVisibility(accountId),
  ]);
  const domain = ourDomain.replace(/^www\./, "");
  if (!domain) throw new NothingToAsk("Connect your website first.");
  const brand = profile.brandName ?? (await siteFor(accountId).then((s) => (s && s.mode !== "manual" ? s.name() : null)));
  if (!brand) throw new NothingToAsk("Add your business name in Settings first.");
  const pool = [...targets.map((t) => ({ keyword: t.keyword, monthlySearches: t.monthlySearches })), ...kws.map((k) => ({ keyword: k.keyword, monthlySearches: k.monthlySearches }))]
    .filter((p, i, all) => all.findIndex((x) => x.keyword === p.keyword) === i && workableSearch(p.keyword, [brand, domain.split(".")[0]], faith));
  const keywords = pickQuestions(pool, last?.keywords ?? []);
  if (!keywords.length) throw new NothingToAsk("No buyer searches are known for your site yet.");
  // Marked before anything is paid for, so a run that is cut off isn't paid for again an hour later.
  await put(triedKey(accountId), "started");
  const until = Date.now() + RUN_TIME;

  const problems: string[] = [];
  const ask: { name: Assistant; go: (q: string) => Promise<RawAnswer> }[] = [];
  if (platform.anthropicKey) ask.push({ name: "Claude", go: (q) => askClaude(platform.anthropicKey!, q, until) });
  if (platform.openaiKey) {
    const model = await openAiModel(platform.openaiKey).catch((e) => (problems.push((e as Error).message), null));
    if (model) ask.push({ name: "ChatGPT", go: (q) => askChatGpt(platform.openaiKey!, model, q) });
  }
  // By assistant, so when time runs out the first one is still complete.
  const jobs = ask.flatMap((a) => keywords.map((k) => ({ a, k })));
  const all: AiAnswer[] = [];
  const failed = new Map<Assistant, number>();
  let limit: SpendingLimitReached | null = null;
  // Three at a time: quick enough for the hourly run, gentle on rate limits.
  for (let i = 0; i < jobs.length && !limit && Date.now() < until; i += 3) {
    await Promise.all(
      jobs.slice(i, i + 3).map(async ({ a, k }) => {
        // An assistant that only fails (no credit, a bad key) isn't asked the rest.
        if ((failed.get(a.name) ?? 0) >= 2 && !all.some((x) => x.assistant === a.name)) return;
        try {
          await spend("ai");
          all.push(readAnswer(k, a.name, await a.go(questionFor(k)), brand, domain));
        } catch (e) {
          if (e instanceof SpendingLimitReached) limit = e;
          else {
            failed.set(a.name, (failed.get(a.name) ?? 0) + 1);
            problems.push(`${a.name}: ${(e as Error).message}`);
          }
        }
      }),
    );
  }
  // An assistant counts only with nearly all its answers, so a few can't pass for its week. What the others said is kept.
  const { answers, complete } = completeOnly(all, keywords.length);
  if (!complete.length) throw limit ?? new Error(problems[0] ?? "The AI assistants didn't answer in time.");
  if (!limit) for (const a of ask) if (!complete.includes(a.name) && !problems.some((p) => p.startsWith(a.name))) problems.push(`${a.name} wasn't asked everything in time.`);
  // Another customer's site is never kept, shown or learned from. When the customer list can't be read, no source is kept.
  const isClient = (await clientListKnown()) ? await otherClient(domain) : () => true;
  for (const a of answers) a.sources = a.sources.filter((s) => !isClient(host(s.url)));

  const conn = await getConnection(accountId).catch(() => null);
  // These belong to this site alone, so they go in its own note, not on the board every account sees.
  const own: string[] = [];
  const note = (what: string) => (e: unknown) => (console.error(`ai visibility, account ${accountId}: ${what}: ${(e as Error).message}`), own.push(`${what}: ${(e as Error).message}`), null);
  const [blocked, visits] = await Promise.all([readRobots(domain), conn ? aiVisits(conn).catch(note("Visits from AI weren't read")) : null]);
  const named = answers.filter((a) => a.named).length;
  const result: AiVisibility = {
    at: new Date().toISOString(),
    keywords,
    answers: answers.sort((a, b) => keywords.indexOf(a.keyword) - keywords.indexOf(b.keyword) || a.assistant.localeCompare(b.assistant)),
    blocked,
    visits,
    history: [...(last?.history ?? []), { at: new Date().toISOString(), named, asked: answers.length, assistants: complete, answered: answers.map((a) => `${a.assistant}: ${a.keyword}`).sort() }].slice(-WEEKS_KEPT),
    note: `Named in ${named} of ${answers.length} AI answers.`,
  };
  // Saved before the outreach step, so a failure there never costs the week's answers.
  await put(key(accountId), JSON.stringify(result));
  const added = await passToOutreach(accountId, answers, domain, profile.siteDomain ?? "this website").catch(note("Pages AI relies on weren't passed to outreach"));
  if (own.length) result.note += ` ${own.join(" ")}`;
  if (added) result.note += ` ${added} ${added === 1 ? "page" : "pages"} they rely on went to outreach.`;
  if (added || own.length) await put(key(accountId), JSON.stringify(result));
  void report("ai-visibility", problems.length === 0, problems.length ? problems.join(" ").slice(0, 500) : null);
  return result;
}
