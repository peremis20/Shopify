/** Top competitors: who is above the site on its own searches, counted from saved Google results. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { beatable, candidates, compare, hasGrown, onePerTopic, sizeLimit, type SavedPage } from "../src/lib/analytics/autopilot/competitors";
import { aheadFor } from "../src/lib/analytics/autopilot/apps/competitors";

const page = (keyword: string, domains: string[], at = "2026-12-10T00:00:00.000Z"): SavedPage => ({
  keyword, at, organic: domains.map((domain, i) => ({ position: i + 1, domain, title: `${domain} ${keyword}`, link: `https://${domain}/` })),
});
const compareAll = (domains: string[]) => domains.map((d) => compare([page("k", [d])], "acme.com", d));

test("the same topic counts once, from its newest result", () => {
  const r = onePerTopic([page("best lions mane", ["a.com"], "2026-12-01T00:00:00.000Z"), page("best lion's mane", ["b.com"]), page("zinc", ["a.com"])]);
  assert.deepEqual(r.map((p) => p.keyword).sort(), ["best lion's mane", "zinc"]);
});

test("ahead and behind are counted on page one only, subdomains and www included", () => {
  const pages = [
    page("one", ["www.rival.com", "acme.com"]),
    page("two", ["shop.acme.com", "rival.com"]),
    page("three", ["x.com", "y.com", "rival.com"]),
    page("four", ["acme.com"]),
    { ...page("five", []), organic: [{ position: 14, domain: "rival.com", title: "", link: "" }] },
  ];
  const c = compare(pages, "acme.com", "rival.com");
  assert.deepEqual([c.ahead, c.behind], [2, 2]);
  assert.deepEqual(c.searches.map((s) => [s.keyword, s.theirs, s.yours]), [["one", 1, 2], ["three", 3, null]]);
  assert.equal(compare([page("k", ["notrival.com"])], "acme.com", "rival.com").ahead, 0);
});

test("giants, public bodies and other customers never are", () => {
  const all = ["rival.com", "amazon.com", "nih.gov", "client.com", "acme.com"];
  const pages = [page("one", all), page("two", all), page("three", ["once.com"])];
  assert.deepEqual(candidates(pages, "acme.com", (d) => d === "client.com").map((c) => c.domain), ["rival.com", "once.com"]);
});

test("a shop or blog address is not a second company, nor is the site's own main address", () => {
  const pages = [page("one", ["rival.com", "shop.rival.com", "acme.com"])];
  assert.deepEqual(candidates(pages, "shop.acme.com", () => false).map((c) => c.domain), ["rival.com"]);
});

test("only sites near its size are chosen, and the limit rises as the site grows", () => {
  const list = compareAll(["small.com", "medium.com", "chain.com", "unknown.com"]);
  const scores = (ours: number) => new Map([["acme.com", ours], ["small.com", 1], ["medium.com", 3.5], ["chain.com", 6.9]]);
  assert.deepEqual(beatable(list, scores(0.6), "acme.com").map((c) => c.domain), ["small.com", "medium.com"]);
  assert.deepEqual(beatable(list, scores(5.5), "acme.com").map((c) => c.domain), ["small.com", "medium.com", "chain.com"]);
  assert.equal(sizeLimit(null), 4);
  assert.deepEqual([hasGrown(null), hasGrown(2.6), hasGrown(4)], [false, false, true]);
});

test("a page is matched to a held search on the same topic only", () => {
  const c = [compare([page("magnesium supplement for sleep", ["rival.com"])], "acme.com", "rival.com")];
  assert.equal(aheadFor("sleep magnesium supplements", c)[0]?.domain, "rival.com");
  assert.equal(aheadFor("magnesium", c).length, 0);
});
