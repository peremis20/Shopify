/** Improve before adding: no new articles unless the owner turns them on, and a stuck page gets a different edit. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { stuckBrief } from "../src/lib/analytics/autopilot/engine";
import { nextNewArticle } from "../src/lib/analytics/autopilot/new-articles";
import { liveStatus, needsNewPage } from "../src/lib/analytics/autopilot/strategist";

const edit = (from: number | null, to: number | "gone" | null) => ({ field: "meta_title", after: "Old title", from, to });

test("a page its last edit didn't lift is told what was tried", () => {
  assert.match(stuckBrief([edit(12, 12.2)])!, /Old title/);
  assert.equal(stuckBrief([edit(12, 9)]), null);
  assert.equal(stuckBrief([edit(12, null)]), null);
  assert.equal(stuckBrief([]), null);
  // Fell out of the top 10: the clearest case of all. The stand in place 25 is never told as a real one.
  assert.match(stuckBrief([edit(8, "gone")])!, /place 8 before, not on page one after/);
  assert.doesNotMatch(stuckBrief([edit(25, 40)])!, /25/);
  assert.match(stuckBrief([{ ...edit(20, 27), across: true }])!, /may not be the cause/);
});

test("with new articles off, nothing is written and no plan may need one", async () => {
  assert.equal(await nextNewArticle({ perWeek: 0, accountId: "x" } as never), null);
  const t = new Set(["has page"]);
  assert.equal(needsNewPage("cluster", "has page", t), true);
  assert.equal(needsNewPage("target", "no page", t), true);
  assert.equal(needsNewPage("target", "has page", t), false);
  assert.equal(needsNewPage("fix", "no page", t), false);
});

test("the plan never says an article is queued when articles are off", () => {
  const report = { moves: [{ kind: "target", keyword: "no page", kept: true, done: null }] } as never;
  assert.match(liveStatus(report, [{ keyword: "no page", page: null }], 0).moves[0].done!, /articles are off/);
});
