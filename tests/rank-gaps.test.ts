import { test } from "node:test";
import assert from "node:assert/strict";
import { pageOneRoom, hasRoom } from "../src/lib/analytics/autopilot/site-keywords";
import { withinReach } from "../src/lib/analytics/autopilot/strategist";
import { headingFix } from "../src/lib/analytics/autopilot/writer";

const serp = (domains: string[]) =>
  domains.map((domain, i) => ({ position: i + 1, title: "", link: `https://${domain}/`, domain, snippet: "" }));

test("page one room: counts only results no stronger than this site", () => {
  const r = serp(["a.com", "b.com", "c.com", "d.com", "e.com"]);
  const scores = new Map([["mysite.com", 3], ["a.com", 2], ["b.com", 4], ["c.com", 4.5], ["d.com", 6], ["e.com", 3]]);
  const room = pageOneRoom(r, "www.mysite.com", scores);
  assert.equal(room.strength, 3);
  assert.equal(room.beatable, 3); // a, b (within the margin), e
  assert.equal(room.ours, null);
  assert.equal(hasRoom(room), true);
});

test("page one room: big publishers never count, and our own result is found", () => {
  const r = serp(["healthline.com", "shop.mysite.com", "webmd.com", "x.com"]);
  const room = pageOneRoom(r, "mysite.com", new Map([["mysite.com", 4]]));
  assert.equal(room.ours, 2);
  assert.equal(room.beatable, 0);
  assert.equal(hasRoom(room), true);
});

test("page one room: strong page one has no room for a weak site", () => {
  const r = serp(["a.com", "b.com", "c.com"]);
  const room = pageOneRoom(r, "mysite.com", new Map([["mysite.com", 1], ["a.com", 5], ["b.com", 6], ["c.com", 3]]));
  assert.equal(room.beatable, 0);
  assert.equal(hasRoom(room), false);
});

test("page one room: without this site's strength it falls back to the small count", () => {
  const room = pageOneRoom(serp(["a.com", "b.com", "c.com"]), "mysite.com", new Map());
  assert.equal(room.beatable, null);
  assert.equal(room.small, 3);
  assert.equal(hasRoom(room), true);
});

test("within reach: a weak site waits on hard searches, a strong one can aim higher", () => {
  assert.equal(withinReach(500, 50, null, 1), false);
  assert.equal(withinReach(500, 50, null, 3), true);
  assert.equal(withinReach(500, 30, null, 0), true);
  assert.equal(withinReach(500, 50, null, null), true);
});

test("heading fix: kept only when it covers the search better and keeps the page's name", () => {
  const cur = "Magnesium Glycinate Capsules";
  assert.equal(headingFix("Best Magnesium Glycinate Capsules Today", cur, "magnesium glycinate"), ""); // already covers it
  assert.equal(headingFix("Magnesium Glycinate for Sleep", cur, "magnesium for sleep"), "Magnesium Glycinate for Sleep");
  assert.equal(headingFix("Lavender Pillow Spray for Better Sleep", "Lavender Spray", "pillow spray for sleep"), "Lavender Pillow Spray for Better Sleep");
  assert.equal(headingFix("Pillow Spray for Better Sleep", "Lavender Mist", "pillow spray for sleep"), "");
  assert.equal(headingFix("", "Lavender Spray", "pillow spray for sleep"), "");
  assert.equal(headingFix("Lavender Spray", "lavender spray", "pillow spray for sleep"), "");
  assert.equal(headingFix("Lavender Pillow Spray ".repeat(5), "Lavender Spray", "pillow spray for sleep"), "");
});
