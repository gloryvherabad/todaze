import assert from "node:assert/strict";
import { test } from "node:test";
import { barsFit, barsToShow } from "../src/lib/month.ts";

test("bars: how many fit in a cell", () => {
  assert.equal(barsFit(76, 15, 2), 4); // 4 bars of 15px with 2px gaps need 74px
  assert.equal(barsFit(0, 15, 2), 0);
  assert.equal(barsFit(10, 15, 2), 0);
});

test("bars: everything shows when it fits", () => {
  assert.deepEqual(barsToShow(3, 4), { shown: 3, more: 0 });
  assert.deepEqual(barsToShow(0, 4), { shown: 0, more: 0 });
});

test("bars: the last line becomes +N when they don't fit", () => {
  assert.deepEqual(barsToShow(7, 4), { shown: 3, more: 4 });
  assert.deepEqual(barsToShow(5, 1), { shown: 0, more: 5 });
});
