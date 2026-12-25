import { test } from "node:test";
import assert from "node:assert/strict";
import { coversStart } from "../src/lib/analytics/dates";
import { direction, headline, moves, niceTop, needs, needsTitle, pageName, rankNote, searchMetrics, visitMetrics, weekChanges } from "../src/lib/analytics/simple-screen";
import type { AutopilotChange } from "../src/lib/analytics/autopilot/types";
import type { AutopilotSettingsView } from "../src/lib/analytics/autopilot/settings";
import type { Problem } from "../src/lib/analytics/autopilot/inspector";
import type { RankWatchRow } from "../src/lib/analytics/autopilot/tracking";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const change = (p: Partial<AutopilotChange>): AutopilotChange => ({
  id: "1", createdAt: ago(1), pageUrl: "https://shop.example/blogs/news/best-tea-for-sleep", query: "tea for sleep", field: "meta_title", before: null, after: "x",
  reason: null, status: "applied", baselinePosition: null, resultPosition: null, evaluatedAt: null, note: null, targetId: null, ...p,
});
const settings = (p: object = {}) => ({ enabled: true, platformReady: true, platform: { hasAnthropic: true, hasGroq: true }, ...p }) as unknown as AutopilotSettingsView;
const problem = (id: string, who: Problem["who"] = "owner", platform = false): Problem => ({ id, text: "Something happened.", fix: "Do this.", who, platform });
const ask = (p: Partial<Parameters<typeof needs>[0]>) => needs({ problems: [], settings: settings(), changes: [], health: [], admin: true, ...p });

test("headline: says up, down, steady or nothing yet, as the numbers do", () => {
  assert.equal(headline({ value: 65, previous: 24 }).title, "You're going up on Google");
  assert.equal(headline({ value: 65, previous: 24 }).text, "65 clicks, up from 24");
  assert.equal(headline({ value: 24, previous: 65 }).title, "You're down on Google");
  assert.equal(direction({ value: 102, previous: 100 }), "steady");
  assert.equal(direction({ value: 2, previous: 1 }), "steady");
  assert.match(headline({ value: 1, previous: 1 }).text, /^1 click, same as before/);
  assert.equal(headline({ value: 0, previous: 0 }).title, "No clicks from Google yet");
  assert.equal(direction({ value: 0, previous: 9 }), "down");
  assert.doesNotMatch(headline({ value: 9, previous: 0 }, false).title + headline({ value: 9, previous: 0 }, false).text, /up/i);
  assert.equal(ask({ google: { text: "Choose a Search Console property in Settings.", setup: true } })[0].id, "google");
});

test("needs: nothing the agents handle themselves is given to the owner", () => {
  assert.deepEqual(ask({ problems: [problem("autopilot:failed", "watching"), problem("x", "repaired"), problem("ranks:stale"), problem("limit:search"), problem("leads:access"), problem("service:newsletter"), problem("service:crm")] }), []);
});

test("needs: every other owner problem shows, known or not", () => {
  const ids = ["traffic:drop", "google:recrawl", "service:email", "limit:ai", "audit:manual", "autopilot:idle", "autopilot:blocked", "autopilot:not-started", "new:kind"];
  assert.deepEqual(new Set(ask({ problems: ids.map((i) => problem(i)) }).map((c) => c.id)), new Set(ids));
  assert.equal(ask({ problems: ids.map((i) => problem(i)) })[0].id, "traffic:drop");
  const down = ask({ problems: [problem("google:recrawl"), problem("site:sitemap"), problem("site:down")], changes: [change({ status: "suggested", awaiting: true })] });
  assert.deepEqual([down[0].id, down[0].title], ["site:down", "Your site is down"]);
});

test("needs: the second AI card shows only to the platform owner and only when a key is missing", () => {
  const missing = settings({ platform: { hasAnthropic: true, hasGroq: false } });
  assert.deepEqual(ask({ settings: missing }).map((c) => c.id), ["second-ai"]);
  assert.deepEqual(ask({}), []);
  assert.deepEqual(ask({ settings: settings({ platform: undefined }), admin: false }), []);
});

test("needs: changes to approve and to paste are counted apart; an autopilot that is off is said once", () => {
  const c = [change({ status: "suggested", awaiting: true }), change({ status: "suggested", awaiting: true }), change({ status: "suggested" })];
  assert.deepEqual(ask({ changes: c }).map((x) => x.title), ["Approve 2 changes", "Paste in one change"]);
  assert.deepEqual(ask({ settings: settings({ enabled: false }) }).map((x) => x.id), ["off"]);
  assert.deepEqual(ask({ settings: settings({ enabled: false, platformReady: false }), admin: false }), []);
  assert.equal(needsTitle(0), "Nothing needs you");
  assert.equal(needsTitle(2), "Two things need you");
  assert.equal(needsTitle(9), "9 things need you");
});

test("week: one line per page, only what is live, undone edits said plainly", () => {
  const w = weekChanges([
    change({}), change({ field: "meta_description" }), change({ field: "content" }), change({ field: "meta_title" }),
    change({ pageUrl: "https://shop.example/blogs/news/new-one", field: "new_article", createdAt: ago(2) }),
    change({ pageUrl: "https://shop.example/a", status: "suggested" }), change({ pageUrl: "https://shop.example/b", createdAt: ago(9) }), change({ pageUrl: "https://shop.example/f", status: "failed" }),
    change({ pageUrl: "https://shop.example/pages/joint_guide", status: "reverted", createdAt: ago(30), undoneAt: ago(3) }),
    change({ pageUrl: "https://shop.example/pages/by-hand", status: "reverted", createdAt: ago(30), undoneAt: ago(4), byHand: true }),
    change({ pageUrl: "https://shop.example/pages/draft", field: "new_article", createdAt: ago(5), note: "Saved as a draft: turn on new content." }),
  ], NOW);
  assert.deepEqual(w.map((x) => [x.page, x.tags.map((t) => t.label + (t.yours ? "!" : ""))]), [
    ["Best tea for sleep", ["Title", "Description", "New text"]],
    ["New one", ["New article"]],
    ["Joint guide", ["Old version back"]],
    ["By hand", ["Change back by hand!"]],
    ["Draft", ["Draft article to publish!"]],
  ]);
  for (const [v, top] of [[0, 2], [3, 4], [7, 8], [9, 10], [11, 20], [41, 60], [900, 1000], [1234, 2000]]) assert.equal(niceTop(v), top);
  assert.equal(pageName("https://shop.example/"), "Home page");
  assert.equal(pageName("/x/%E0%A4%A"), "%E0%A4%A");
});

test("moves: latest per search, biggest first; the off page one marker is never shown as a place", () => {
  const m = (query: string, a: number, b: number | null, d: number, note: string | null = null) => change({ query, baselinePosition: a, resultPosition: b, evaluatedAt: ago(d), note });
  assert.deepEqual(moves([m("a", 18.2, 11.1, 2), m("A", 30, 12, 9), m("b", 4, 8, 1), m("c", 5.1, 5.4, 1), m("old", 50, 2, 40), m("new", 25, 8, 1), m("still off", 25, 14, 1), m("gone", 9, null, 1, "Dropped out: was 9.0."), m("no data", 9, null, 1)], NOW).map((x) => [x.query, x.from, x.to, x.up]), [
    ["a", 18, 11, true],
    ["b", 4, 8, false],
    ["gone", 9, null, false],
  ]);
});

test("numbers: a lower place is better, and nothing is compared with nothing", () => {
  const d = (value: number, previous: number) => ({ value, previous, change: null });
  assert.deepEqual(searchMetrics({ totals: { clicks: d(1, 1), impressions: d(5000, 2000), ctr: d(1.3, 1.2), position: d(18.2, 24) } }).map((x) => [x.value, x.was, x.tone]), [["5,000", "2,000", "good"], ["1.3%", "1.2%", "good"], ["18.2", "24.0", "good"]]);
  assert.deepEqual(searchMetrics({ totals: { clicks: d(0, 0), impressions: d(9, 0), ctr: d(0, 0), position: d(8, 0) } })[2], { label: "Average place", value: "8.0", was: null, tone: "flat" });
  assert.equal(searchMetrics({ totals: { clicks: d(0, 0), impressions: d(0, 0), ctr: d(0, 0), position: d(0, 0) } })[2].value, "None yet");
  const v = visitMetrics({ totals: { users: d(300, 350), pageViews: d(0, 0), sessions: d(0, 0), avgEngagementSec: d(75, 60) }, channels: [{ name: "Organic Search", sessions: 90, share: 25 }] });
  assert.deepEqual(v.map((x) => [x.value, x.was, x.tone]), [["300", "350", "bad"], ["90", null, "flat"], ["1 min 15 sec", "1 min 0 sec", "good"]]);
  assert.equal(visitMetrics({ totals: { users: d(0, 0), pageViews: d(0, 0), sessions: d(0, 0), avgEngagementSec: d(0, 0) }, channels: [] }).length, 2);
});

test("rank note: only when checks are late, with the reason", () => {
  const row = (checkedOn: string) => ({ query: "a", checkedOn }) as RankWatchRow;
  assert.equal(rankNote([row("2026-12-24")], [], NOW), null);
  assert.equal(rankNote([], [], NOW), null);
  assert.equal(rankNote([row("2026-12-17"), row("2026-12-18")], [], NOW), "Daily checks last ran on December 18.");
  assert.match(rankNote([row("2026-12-18")], [problem("limit:search")], NOW)!, /start again next month\.$/);
  assert.doesNotMatch(rankNote([row("2026-12-18")], [problem("limit:search", "watching")], NOW)!, /used up/);
});

test("copy: no dashes in anything the screen writes itself", () => {
  const cards = ask({
    problems: ["leads:access", "google:recrawl", "limit:ai", "service:email", "other"].map((i) => problem(i)), settings: settings({ enabled: false }), changes: [change({ status: "suggested", awaiting: true })],
    health: [{ issues: [{ level: "high" }] }] as never,
  });
  for (const c of cards) assert.doesNotMatch(`${c.title} ${c.text} ${c.button}`, /[-–—]/);
});

test("a period that starts halfway is never compared", () => {
  const d = (value: number, previous: number) => ({ value, previous, change: 0 });
  assert.equal(coversStart("2026-11-03", "2026-11-01"), true);
  assert.equal(coversStart("2026-11-22", "2026-11-01"), false);
  assert.equal(coversStart(undefined, "2026-11-01"), false);
  assert.equal(searchMetrics({ comparable: false, totals: { clicks: d(9, 2), impressions: d(900, 200), ctr: d(1, 1), position: d(8, 9) } })[0].was, null);
});

test("needs: a service that retries by itself asks for nothing, and a key problem opens the keys", () => {
  const own = (id: string, fix: string): Problem => ({ id, text: "It isn't working.", fix, who: "owner", platform: true });
  assert.deepEqual(ask({ problems: [own("service:site-audit", "It tries again next hour by itself.")] }), []);
  const [k] = ask({ problems: [own("service:serper", "Check the serper.dev key in Platform keys.")] });
  assert.equal(k.action, "keys");
  assert.match(k.text, /in API keys\./);
  assert.equal(ask({ problems: [own("limit:ai", "Raise it in Platform keys.")] })[0].action, "content");
  assert.equal(ask({ problems: [own("service:keyword-planner", "Reconnect Google Ads under Keyword ideas.")] })[0].action, "keywords");
});
