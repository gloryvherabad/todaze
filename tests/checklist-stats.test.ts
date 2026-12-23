import assert from "node:assert/strict";
import { test } from "node:test";
import { checkStats } from "../src/lib/checklist-stats.ts";

test("checklist stats: never checked", () => {
  assert.deepEqual(checkStats([], "2026-10-24"), { times: 0, window: 0, last: null, gap: null });
});

test("checklist stats: counts each day once and finds the last day", () => {
  const s = checkStats(["2026-10-17", "2026-10-17", "2026-10-20"], "2026-10-24");
  assert.equal(s.times, 2);
  assert.equal(s.last, "2026-10-20");
});

test("checklist stats: window runs from the first check to today", () => {
  // 17 Oct to 24 Oct, both days included: 8.
  assert.equal(checkStats(["2026-10-17"], "2026-10-24").window, 8);
});

test("checklist stats: average gap between checks", () => {
  // 17 Oct, 27 Oct, 6 Nov: 20 days over 2 gaps = 10.
  assert.equal(checkStats(["2026-10-17", "2026-10-27", "2026-11-06"], "2026-11-06").gap, 10);
  assert.equal(checkStats(["2026-10-17"], "2026-10-24").gap, null);
});
