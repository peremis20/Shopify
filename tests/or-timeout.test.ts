import test from "node:test";
import assert from "node:assert/strict";
import { orTimeout } from "../src/lib/analytics/autopilot/alerts";

test("orTimeout: work that finishes in time never reports itself as late", async () => {
  let late = 0;
  const v = await orTimeout(Promise.resolve("html"), 30, () => late++);
  assert.equal(v, "html");
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(late, 0);
});

test("orTimeout: slow work gives undefined and reports once", async () => {
  let late = 0;
  const v = await orTimeout(new Promise<string>((r) => setTimeout(() => r("html"), 80)), 20, () => late++);
  assert.equal(v, undefined);
  assert.equal(late, 1);
});

test("orTimeout: a failure still rejects and clears the timer", async () => {
  let late = 0;
  await assert.rejects(orTimeout(Promise.reject(new Error("boom")), 30, () => late++), /boom/);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(late, 0);
});
