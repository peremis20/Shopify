import { test } from "node:test";
import assert from "node:assert/strict";
import { salesGapNote } from "../src/lib/analytics/autopilot/channels";
import { offsiteChannel } from "../src/lib/analytics/autopilot/shopify-sales";

test("online store orders are not off site", () => {
  assert.equal(offsiteChannel("web"), null);
  assert.equal(offsiteChannel(null), null);
  assert.equal(offsiteChannel("tiktok"), "TikTok Shop");
  assert.equal(offsiteChannel("pos"), "In person");
  assert.equal(offsiteChannel("iphone"), "Shop app");
  // Paid through the online checkout often enough that they are never blamed for a gap.
  assert.equal(offsiteChannel("123456"), null);
  assert.equal(offsiteChannel("shopify_draft_order"), null);
});

test("the gap note names the channels Analytics can't see, with the real amount", () => {
  const note = salesGapNote(300, 500, { ga: "USD", shop: "USD" }, { revenue: 180, channels: ["TikTok Shop", "In person"] });
  assert.match(note!, /180 USD of Shopify's sales came from TikTok Shop and In person/);
  assert.doesNotMatch(note!, /[-–—]/);
});

test("without off site sales the general note stays", () => {
  assert.match(salesGapNote(300, 500, {}, null)!, /every order from every sales channel/);
  assert.match(salesGapNote(300, 500, {}, { revenue: 0, channels: [] })!, /every order from every sales channel/);
});
