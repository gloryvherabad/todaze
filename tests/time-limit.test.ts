import assert from "node:assert/strict";
import { test } from "node:test";
import { withinLimit } from "../src/lib/time-limit.ts";

test("time limit: finished in time", async () => {
  assert.equal(await withinLimit(Promise.resolve("ok"), 50), true);
  assert.equal(await withinLimit(undefined, 50), true);
});

test("time limit: something stuck doesn't hold things up", async () => {
  const from = Date.now();
  assert.equal(await withinLimit(new Promise(() => {}), 30), false);
  assert.ok(Date.now() - from < 1000);
});

test("time limit: a failure is reported, not thrown", async () => {
  assert.equal(await withinLimit(Promise.reject(new Error("no")), 50), false);
});
