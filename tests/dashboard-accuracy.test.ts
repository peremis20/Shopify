/**
 * Every part of the app reads the same numbers: other sites sharing the Analytics tag are left out everywhere, days
 * Google is late with never read as a fall, and the App checker finds a dashboard whose numbers don't add up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hostsOf } from "../src/lib/analytics/connection";
import { dashboardProblems } from "../src/lib/analytics/autopilot/app-check";
import { weekAgainstUsual } from "../src/lib/analytics/autopilot/guards";
import { weekResults } from "../src/lib/analytics/autopilot/signals";
import { headline, lateDays } from "../src/lib/analytics/simple-screen";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith(".ts") ? [join(dir, f.name)] : []));

test("every file that asks Analytics for a report leaves out the other sites on the tag", () => {
  const asks = files("src/lib/analytics").filter((f) => readFileSync(f, "utf8").includes(":runReport`"));
  assert.ok(asks.length >= 5);
  for (const f of asks) assert.match(readFileSync(f, "utf8"), /excludedHostsFilter\(/, f);
});

test("the weekly results send the filter, and only when the site has one", async () => {
  const real = globalThis.fetch;
  const bodies: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes(":runReport")) bodies.push(String(init?.body));
    return new Response(JSON.stringify({ access_token: "t", expires_in: 3600, rows: [] }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  process.env.GOOGLE_OAUTH_CLIENT_ID ??= "test";
  process.env.GOOGLE_OAUTH_CLIENT_SECRET ??= "test";
  try {
    await weekResults({ refreshToken: "r", gaPropertyId: "1", gaExcludeHosts: ["other.com"] });
    assert.equal(bodies.length, 2);
    for (const b of bodies) assert.match(b, /"hostName".*"other\.com"/);
    bodies.length = 0;
    await weekResults({ refreshToken: "r", gaPropertyId: "1", gaExcludeHosts: [] });
    for (const b of bodies) assert.doesNotMatch(b, /hostName/);
  } finally {
    globalThis.fetch = real;
  }
});

test("hosts are read bare", () => assert.deepEqual(hostsOf(" https://Other.com/x, b.com ,"), ["other.com", "b.com"]));

const days = (...xs: number[]) => xs.map((impressions) => ({ impressions }));
const busy = Array(26).fill(50) as number[];

test("days Google is late with are not called a fall", () => {
  assert.equal(lateDays(days(...busy, 0, 0)), 2);
  assert.equal(lateDays(days(...busy, 5, 9)), 0);
  assert.equal(lateDays(days(...busy.slice(0, 20), ...Array(8).fill(0))), 0, "more than three days is a real fall");
  assert.equal(lateDays(days(...Array(28).fill(0))), 0);
  assert.equal(lateDays(days(...Array.from({ length: 27 }, (_, i) => (i % 3 ? 0 : 2)), 0)), 0, "a small site has empty days of its own");
  assert.equal(headline({ value: 30, previous: 60 }, true, 2).title, "Google's numbers are running late");
  assert.equal(headline({ value: 90, previous: 60 }, true, 2).title, "You're going up on Google");
  assert.equal(headline({ value: 30, previous: 60 }, true, 0).title, "You're down on Google");
});

test("the sharp drop alarm waits for days Google is late with", () => {
  const steady = Array.from({ length: 35 }, () => ({ clicks: 10, impressions: 100 }));
  const none = { clicks: 0, impressions: 0 };
  assert.equal(weekAgainstUsual(steady).sharp, false);
  assert.equal(weekAgainstUsual(steady).recentWeek, 70);
  const late = weekAgainstUsual([...steady.slice(0, 32), none, none, none]);
  assert.deepEqual([late.recentWeek, late.usualWeek, late.sharp], [70, 70, false]);
  assert.equal(weekAgainstUsual([...steady.slice(0, 28), ...steady.slice(0, 7).map(() => ({ clicks: 2, impressions: 90 }))]).sharp, true);
  assert.equal(weekAgainstUsual([...steady.slice(0, 30), none, none, none, none, none]).sharp, true);
});

const d = (value: number) => ({ value, previous: 0, change: null });
const range = { start: "2026-01-01", end: "2026-01-28" };
const good = () => ({
  gsc: { status: "live" as const, range, data: { totals: { clicks: d(28), impressions: d(1400), ctr: d(2), position: d(9) }, daily: Array.from({ length: 28 }, () => ({ date: "", clicks: 1, impressions: 50 })), topQueries: [], topPages: [] } },
  ga: { status: "live" as const, range, data: { totals: { users: d(20), pageViews: d(56), sessions: d(30), avgEngagementSec: d(9) }, daily: Array.from({ length: 28 }, () => ({ date: "", users: 1, pageViews: 2 })), channels: [], topPages: [] } },
});

test("the App checker finds a dashboard that doesn't load, add up or keep up", () => {
  assert.deepEqual(dashboardProblems(good() as never, null), []);
  assert.equal(dashboardProblems(null, "timeout")[0].id, "app:dash-fails");
  const off = good();
  off.gsc.data.totals.clicks = d(99);
  off.ga.data.totals.pageViews = d(500);
  assert.deepEqual(dashboardProblems(off as never, null).map((p) => p.id), ["app:dash-clicks", "app:dash-views"]);
  const err = { ...good(), ga: { status: "error", range, data: null, error: "Google said no" } };
  assert.deepEqual(dashboardProblems(err as never, null).map((p) => p.id), ["app:dash-ga"]);
  const unset = { ...good(), ga: { status: "error", range, data: null, error: "Choose a Google Analytics property in Settings." } };
  assert.deepEqual(dashboardProblems(unset as never, null), []);
});
