import { test } from "node:test";
import assert from "node:assert/strict";
import { measureReserve, allowedUse, MEASURE_PER_DAY } from "../src/lib/analytics/autopilot/usage";

test("reserve keeps the rest of the month's rank checks", () => {
  // Dec 21: 11 days left including today.
  assert.equal(measureReserve(1500, new Date(Date.UTC(2026, 11, 21))), 11 * MEASURE_PER_DAY);
});

test("reserve never takes more than 40% of the limit", () => {
  assert.equal(measureReserve(1500, new Date(Date.UTC(2026, 11, 1))), 600);
  assert.equal(measureReserve(40, new Date(Date.UTC(2026, 11, 1))), 16);
});

test("measurement may use the whole limit, other work stops at the reserve", () => {
  assert.equal(allowedUse(1500, 330, true), 1500);
  assert.equal(allowedUse(1500, 330, false), 1170);
});
