/**
 * Keywords Everywhere answers read as plain data: keyword volumes with a trend in month order
 * (never guessed when missing), and ranked keywords sorted by traffic.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { keIdea, mergeIdeas } from "../src/lib/analytics/keywords";
import { nextKeywords } from "../src/lib/analytics/simple-screen";
import { keywordDataRows, rankedKeywords, roomFor } from "../src/lib/analytics/autopilot/keywords-everywhere";

test("keyword data: volume, CPC, competition and a trend in month order", () => {
  const [d] = keywordDataRows([
    {
      keyword: "Keywords Tool",
      vol: 390,
      cpc: { currency: "$", value: "5.51" },
      competition: 0.33,
      trend: [
        { month: "January", year: 2020, value: 390 },
        { month: "December", year: 2019, value: 480 },
      ],
    },
  ]);
  assert.deepEqual(d, {
    keyword: "keywords tool",
    monthlySearches: 390,
    cpc: 5.51,
    competition: 0.33,
    trend: [
      { month: "2019-12", searches: 480 },
      { month: "2020-01", searches: 390 },
    ],
  });
});

test("keyword data: a missing trend stays empty and bad rows are dropped", () => {
  const out = keywordDataRows([{ keyword: "x y", vol: 0, cpc: { value: "0.00" }, competition: 0, trend: [] }, { vol: 5 }, "junk"]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].trend, []);
});

test("ranked keywords: lower case, most traffic first", () => {
  const out = rankedKeywords([
    { keyword: "B", estimated_monthly_traffic: 5, serp_position: 3 },
    { keyword: "A", estimated_monthly_traffic: 50, serp_position: 9 },
    { keyword: "" },
  ]);
  assert.deepEqual(out, [
    { keyword: "a", traffic: 50, position: 9 },
    { keyword: "b", traffic: 5, position: 3 },
  ]);
});

test("volumes leave a share of the month's credits for rival lookups", () => {
  assert.equal(roomFor(2000, 100, 3000), true);
  assert.equal(roomFor(2050, 100, 3000), false);
});

test("the first source wins for the same search, and ideas come biggest first", () => {
  const ke = keIdea({ keyword: "calm tea", monthlySearches: 90, cpc: 1, competition: 0.5, trend: [] });
  assert.equal(ke.competition, "MEDIUM");
  const other = { ...ke, avgMonthlySearches: 10 };
  assert.deepEqual(mergeIdeas([ke], [other, { ...other, keyword: "big tea", avgMonthlySearches: 500 }]).map((i) => [i.keyword, i.avgMonthlySearches]), [["big tea", 500], ["calm tea", 90]]);
});

test("next keywords: real volume only, place 4 to 20, once per search", () => {
  const o = (query: string, position: number, volume: number | null) => ({ query, position, volume });
  assert.deepEqual(nextKeywords([o("a", 12, 100), o("a", 8, 100), o("b", 5, null), o("c", 2, 900), o("d", 15, 700)]).map((k) => [k.query, k.place]), [["d", 15], ["a", 8]]);
});
