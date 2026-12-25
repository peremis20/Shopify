import type { AutopilotSettingsView } from "./autopilot/settings";
import type { PageHealth } from "./autopilot/health";
import type { Problem } from "./autopilot/inspector";
import type { RankWatchRow } from "./autopilot/tracking";
import type { AutopilotChange, ChangeField } from "./autopilot/types";
import type { Opportunity } from "./seo-types";
import type { Delta, GaData, GscData } from "./types";

/** The words on the one page dashboard, which is about ranking on Google and nothing else. Pure functions, so every state can be tested. */

const DAY = 86_400_000;
const n = (x: number) => x.toLocaleString("en-US");
const clicks = (x: number) => `${n(x)} ${x === 1 ? "click" : "clicks"}`;

/** "Up", "down" or "steady": a change under 10%, or of only a few clicks, is ordinary noise and never called a trend. */
export function direction(c: Pick<Delta, "value" | "previous">): "up" | "down" | "steady" | "none" {
  if (c.value === 0 && c.previous === 0) return "none";
  const diff = c.value - c.previous;
  if (Math.abs(diff) < 3 || Math.abs(diff) < c.previous * 0.1) return "steady";
  return diff > 0 ? "up" : "down";
}

/** Days at the end of the period Google hasn't filled in yet, on a site that normally shows up every day. Empty days would read as a fall. */
export function lateDays(daily: { impressions: number }[]): number {
  let late = 0;
  while (late < daily.length && daily[daily.length - 1 - late].impressions === 0) late++;
  const rest = daily.slice(0, daily.length - late);
  const seen = rest.filter((d) => d.impressions > 0).length;
  // A site hidden from Google or barely showing has empty days of its own: more than three days is told as the fall it looks like, never explained away.
  return late >= 1 && late <= 3 && rest.length >= 14 && seen >= rest.length * 0.9 ? late : 0;
}

export function headline(c: Pick<Delta, "value" | "previous">, comparable = true, late = 0): { title: string; text: string } {
  if (late > 0 && direction(c) === "down")
    return { title: "Google's numbers are running late", text: `${clicks(c.value)} so far, and ${late === 1 ? "one day is" : `${late} days are`} still missing. It was ${n(c.previous)} in the four weeks before.` };
  // A property with no data before these four weeks has nothing to go up or down from.
  if (!comparable) return c.value ? { title: "Google is sending you visitors", text: `Google sent you ${clicks(c.value)} in four weeks. There isn't a full four weeks before to compare with yet.` } : { title: "No clicks from Google yet", text: "New sites often take a few weeks to show up." };
  const d = direction(c);
  if (d === "none") return { title: "No clicks from Google yet", text: "Your pages haven't had a click from Google search in the last eight weeks." };
  if (d === "up") return { title: "You're going up on Google", text: `${clicks(c.value)}, up from ${n(c.previous)}` };
  if (d === "down") return { title: "You're down on Google", text: `${clicks(c.value)}, down from ${n(c.previous)}` };
  return { title: "You're holding steady on Google", text: c.value === c.previous ? `${clicks(c.value)}, same as before` : `${clicks(c.value)}, was ${n(c.previous)}` };
}

export type NeedAction = "google" | "content" | "keywords" | "keys" | "settings" | "search-console" | "none";
export interface Need { id: string; title: string; text: string; button: string; action: NeedAction; /** Only the main sign in can do it, not a team member. */ ownerOnly?: boolean }

/** Services that have nothing to do with ranking. The dashboard leaves them out; the Inspector still checks them. */
const NOT_RANKING = new Set(
  ["share-kit", "threads", "facebook", "instagram", "communities", "creators", "shopify-sales", "press", "media-requests", "store-audit", "conversion", "crm", "newsletter", "prospect-finder", "leads", "article-images"].map((x) => `service:${x}`)
);
/** Told elsewhere on the screen: rank check limits beside the rankings, form requests beside the requests. */
const ELSEWHERE = new Set(["ranks:stale", "limit:search", "leads:access"]);

/** What keeps the whole site out of Google comes before anything else. */
const SITE: Record<string, string> = {
  "site:down": "Your site is down",
  "site:certificate": "Your site's security certificate needs renewing",
  "site:robots": "Google is told to stay out of your site",
  "site:noindex": "Your home page is hidden from Google",
  "site:domain": "Your domain needs renewing",
};
const TITLE: Record<string, string> = {
  "limit:ai": "The monthly AI limit is used up",
  "audit:manual": "Some pages need a quick fix",
  "autopilot:idle": "The autopilot ran out of work",
  "autopilot:blocked": "The autopilot can't run",
  "autopilot:not-started": "The autopilot can't start",
  "site:sitemap": "Your sitemap needs a look",
  "site:duplicate": "Google can see two copies of your site",
  "site:https": "Your site isn't always secure",
  "article-image:needs": "Blog posts need a picture",
};

/** Only what a person must do for the site to rank, most urgent first. What the agents handle themselves never shows. */
export function needs({ problems, settings, changes, health, admin, google = null }: {
  /** What is wrong with the Search Console connection, if anything. */
  google?: { text: string; /** Nothing is connected or chosen yet, against Google not answering. */ setup: boolean } | null;
  problems: Problem[];
  settings: AutopilotSettingsView | null;
  changes: AutopilotChange[];
  health: PageHealth[];
  admin: boolean;
}): Need[] {
  const out: Need[] = [];
  const owner = problems.filter((p) => p.who === "owner" && !ELSEWHERE.has(p.id) && !NOT_RANKING.has(p.id));
  for (const id of Object.keys(SITE)) for (const p of owner.filter((x) => x.id === id)) out.push({ id, title: SITE[id], text: `${p.text} ${p.fix}`, button: "", action: "none" });
  if (google) out.push({ id: "google", title: google.setup ? "Connect Search Console" : "Search Console didn't answer", text: google.text, button: "Open Settings", action: "settings", ownerOnly: true });
  const drop = owner.find((p) => p.id === "traffic:drop");
  if (drop) out.push({ id: drop.id, title: "Google clicks fell sharply", text: `${drop.text} ${drop.fix}`, button: "Open Search Console", action: "search-console" });
  if (settings && !settings.platformReady && admin)
    out.push({ id: "platform", title: "Add the missing key", text: "The autopilot can't run without an AI key and the Shopify app keys.", button: "Add the key", action: "keys", ownerOnly: true });
  else if (settings?.platformReady && !settings.enabled)
    out.push({ id: "off", title: "Turn the autopilot on", text: "It's switched off, so no page is being improved.", button: "Turn it on", action: "content", ownerOnly: true });
  const waiting = changes.filter((c) => c.status === "suggested");
  const approve = waiting.filter((c) => c.awaiting).length;
  const paste = waiting.length - approve;
  if (approve)
    out.push({ id: "approve", title: approve === 1 ? "Approve one change" : `Approve ${n(approve)} changes`, text: "Nothing goes live until you say yes. Each takes about a minute.", button: "Read and approve", action: "content", ownerOnly: true });
  if (paste)
    out.push({ id: "paste", title: paste === 1 ? "Paste in one change" : `Paste in ${n(paste)} changes`, text: "They're written for you. Each takes about a minute.", button: "See them", action: "content" });
  const ai = settings?.platformReady && admin ? settings.platform : undefined;
  if (ai && !(ai.hasAnthropic && ai.hasGroq))
    out.push({ id: "second-ai", title: "Add the second AI key", text: "One AI writes and another checks it. With both, pages can be improved without waiting for you.", button: "Add the key", action: "keys", ownerOnly: true });
  const recrawl = owner.find((p) => p.id === "google:recrawl");
  if (recrawl)
    out.push({ id: recrawl.id, title: "Let Google see changes sooner", text: "Google needs your permission once. After that, each change can reach Google faster.", button: "Open Google to allow", action: "google", ownerOnly: true });
  const broken = health.filter((h) => h.issues.some((i) => i.level === "high")).length;
  if (broken)
    out.push({ id: "health", title: broken === 1 ? "One page has a serious problem" : `${n(broken)} pages have a serious problem`, text: "Google can see it, and it can keep a page out of search.", button: "See what's wrong", action: "keywords" });
  // Anything else the Inspector hands to a person, in its own words, so nothing is hidden by not being known here.
  const done = new Set(["traffic:drop", "google:recrawl", ...Object.keys(SITE)]);
  for (const p of owner.filter((x) => !done.has(x.id) && !(x.id.startsWith("service:") && /\b(by itself|nothing to (do|fix)|nothing is broken)\b/i.test(x.fix)))) {
    const to: Pick<Need, "button" | "action" | "ownerOnly"> =
      p.id === "service:keyword-planner" || /Keyword ideas/.test(p.fix) ? { button: "Open Keywords", action: "keywords", ownerOnly: true }
      // The monthly limits are set beside the full list of keys.
      : p.id.startsWith("limit:") || (p.id.startsWith("service:") && /\blimit\b/i.test(p.fix)) ? { button: "Open Content", action: "content", ownerOnly: true }
      : p.id.startsWith("service:") ? { button: "Open API keys", action: "keys", ownerOnly: true }
      : p.id === "autopilot:idle" ? { button: "Take a look", action: "content" }
      : p.id === "site:sitemap" ? { button: "Open Search Console", action: "search-console" }
      : p.id.startsWith("autopilot:") ? { button: "Fix the connection", action: /google/i.test(p.text) ? "settings" : "content", ownerOnly: true }
      : { button: "", action: "none" };
    out.push({ id: p.id, title: TITLE[p.id] ?? (p.id.startsWith("service:") ? "A connected service stopped" : "Something needs a look"), text: `${p.text} ${to.action === "keys" ? p.fix.replace(/Platform keys/g, "API keys") : p.fix}`, ...to });
  }
  return out;
}

export interface Metric { label: string; value: string; was: string | null; tone: "good" | "bad" | "flat" }
const pct = (x: number) => `${x.toFixed(1)}%`;
const time = (s: number) => { const t = Math.round(s); return t < 60 ? `${t} sec` : `${Math.floor(t / 60)} min ${t % 60} sec`; };

function metric(label: string, d: Delta, show: (x: number) => string, o: { lowerIsBetter?: boolean; comparable?: boolean } = {}): Metric {
  const value = show(d.value);
  if (o.comparable === false) return { label, value, was: null, tone: "flat" };
  const was = show(d.previous);
  const better = o.lowerIsBetter ? d.value < d.previous : d.value > d.previous;
  return { label, value, was, tone: value === was ? "flat" : better ? "good" : "bad" };
}

/** Search Console: how often the site shows, how many click, and its average place. Clicks are the headline already. */
export function searchMetrics({ totals: t, comparable }: Pick<GscData, "totals" | "comparable">): Metric[] {
  const seen = t.impressions.value > 0;
  const before = comparable !== false && t.impressions.previous > 0;
  return [
    metric("Times you showed up", t.impressions, n, { comparable: before }),
    seen ? metric("Share who clicked", t.ctr, pct, { comparable: before }) : { label: "Share who clicked", value: "None yet", was: null, tone: "flat" },
    seen ? metric("Average place", t.position, (x) => x.toFixed(1), { lowerIsBetter: true, comparable: before }) : { label: "Average place", value: "None yet", was: null, tone: "flat" },
  ];
}

/** Analytics: people on the site, visits that came from Google search, and time spent. */
export function visitMetrics(g: Pick<GaData, "totals" | "channels" | "comparable">): Metric[] {
  const before = g.comparable !== false && g.totals.users.previous > 0;
  const organic = g.channels.find((c) => /^organic search$/i.test(c.name));
  return [
    metric("People on your site", g.totals.users, n, { comparable: before }),
    // Only the biggest channels are listed, so a missing one is not the same as zero.
    ...(organic ? [{ label: "Visits from search engines", value: n(organic.sessions), was: null, tone: "flat" as const }] : []),
    metric("Average time on your site", g.totals.avgEngagementSec, time, { comparable: before }),
  ];
}

/** Searches closest to paying off: already in place 4 to 20 on Google, most searched first, each at its best page. */
export function nextKeywords(ops: Pick<Opportunity, "query" | "position" | "volume">[]): { query: string; place: number; searches: number }[] {
  const best = new Map<string, { query: string; place: number; searches: number }>();
  for (const o of ops) {
    if (!o.volume || o.volume < 10 || o.position < 3.5 || o.position > 20.5) continue;
    const had = best.get(o.query);
    if (!had || o.position < had.place) best.set(o.query, { query: o.query, place: o.position, searches: o.volume });
  }
  return [...best.values()].sort((a, b) => b.searches - a.searches || a.place - b.place);
}

export const needsTitle = (count: number) => {
  const word = ["Nothing needs", "One thing needs", "Two things need", "Three things need", "Four things need", "Five things need"][count] ?? `${count} things need`;
  return `${word} you`;
};

/** "/blogs/news/best-magnesium-for-sleep" becomes "Best magnesium for sleep". */
export function pageName(url: string): string {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    /* already a path */
  }
  const last = path.split(/[?#]/)[0].split("/").filter(Boolean).pop();
  if (!last) return "Home page";
  let text = last;
  try {
    text = decodeURIComponent(last);
  } catch {
    /* keep it as written */
  }
  text = text.replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_–—]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : "Home page";
}

const DID: Partial<Record<ChangeField, string>> = {
  meta_title: "Title",
  meta_description: "Description",
  heading: "Heading",
  content: "New text",
  intent: "New text",
  alt: "Picture words",
  schema: "Google details",
  internal_link: "Link added",
  link_fix: "Link fixed",
  article_image: "Picture",
  prune: "Taken off the site",
};

/** A short label on a changed page. "yours": the owner has something to do about it. */
export interface Tag { label: string; yours?: boolean }

/** What went live or was undone in the last 7 days, one entry per page, newest first. */
export function weekChanges(changes: AutopilotChange[], now = Date.now()): { page: string; url: string; tags: Tag[] }[] {
  const since = now - 7 * DAY;
  const pages = new Map<string, { tags: Tag[]; at: number }>();
  for (const c of changes) {
    const made = (c.status === "applied" || c.status === "kept") && Date.parse(c.createdAt) >= since;
    const undone = c.status === "reverted" && Boolean(c.undoneAt) && Date.parse(c.undoneAt!) >= since;
    if (!made && !undone) continue;
    const row = pages.get(c.pageUrl) ?? { tags: [], at: 0 };
    row.at = Math.max(row.at, Date.parse(made ? c.createdAt : c.undoneAt!));
    const tag = undone ? undoneTag(c) : c.field === "new_article" ? (/^Saved as a draft/.test(c.note ?? "") ? { label: "Draft article to publish", yours: true } : { label: "New article" }) : { label: DID[c.field] ?? "Small fix" };
    if (!row.tags.some((t) => t.label === tag.label)) row.tags.push(tag);
    pages.set(c.pageUrl, row);
  }
  return [...pages.entries()].sort((a, b) => b[1].at - a[1].at).map(([url, r]) => ({ page: pageName(url), url, tags: r.tags }));
}

const undoneTag = (c: AutopilotChange): Tag =>
  c.byHand ? { label: "Change back by hand", yours: true }
  : c.field === "new_article" ? { label: "Article taken down" }
  : c.field === "prune" ? { label: "Published again" }
  : { label: "Old version back" };

export interface Move { query: string; from: number; /** Null: it dropped off page one. */ to: number | null; up: boolean }

/** The top of a chart's scale: the next round number above the biggest value, so it always halves cleanly. */
export function niceTop(max: number): number {
  if (max <= 2) return 2;
  const mag = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((m) => m * mag).find((v) => v >= max && Number.isInteger(v / 2)) ?? 20 * mag;
}

/** Stored when no real place was known (engine.ts OFF_PAGE_ONE, and audit fixes): a marker, so nothing is said from it. */
const OFF = 25;

/** Searches whose page was edited and then measured in the last 28 days, the biggest moves first. Under one place is noise. */
export function moves(changes: AutopilotChange[], now = Date.now()): Move[] {
  const latest = new Map<string, AutopilotChange>();
  for (const c of changes) {
    if (c.baselinePosition === null || !c.evaluatedAt || Date.parse(c.evaluatedAt) < now - 28 * DAY) continue;
    if (c.resultPosition === null && !/^Dropped out:/.test(c.note ?? "")) continue;
    const key = c.query.trim().toLowerCase();
    const cur = latest.get(key);
    if (key && (!cur || Date.parse(cur.evaluatedAt!) < Date.parse(c.evaluatedAt))) latest.set(key, c);
  }
  const out: (Move & { size: number })[] = [];
  for (const c of latest.values()) {
    const from = c.baselinePosition === OFF ? null : Math.round(c.baselinePosition!);
    const to = c.resultPosition === null || c.resultPosition === OFF ? null : Math.round(c.resultPosition);
    if (from !== null && to === null && from <= 10) out.push({ query: c.query, from, to, up: false, size: 11 - from });
    else if (from !== null && to !== null && from !== to) out.push({ query: c.query, from, to, up: to < from, size: Math.abs(from - to) });
  }
  return out.sort((a, b) => b.size - a.size).map(({ size: _, ...m }) => m);
}

/** A line about late rank checks, only when they are late. */
export function rankNote(ranks: RankWatchRow[], problems: Problem[], now = Date.now()): string | null {
  const last = ranks.reduce<string | null>((m, r) => (m === null || r.checkedOn > m ? r.checkedOn : m), null);
  if (!last || now - Date.parse(last) < 3 * DAY) return null;
  const day = new Date(last).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const limit = problems.some((p) => p.id === "limit:search" && p.who === "owner");
  return `Daily checks last ran on ${day}.${limit ? " This month's checks are used up, so they start again next month." : ""}`;
}
