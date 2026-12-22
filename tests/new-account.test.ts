import assert from "node:assert/strict";
import { test } from "node:test";
import { isNewAccount, isPendingAccount } from "../src/lib/new-account.ts";

const NOW = Date.parse("2026-12-22T08:00:00Z");
const user = (minutesAgo: number, user_metadata = {}) => ({ created_at: new Date(NOW - minutesAgo * 60_000).toISOString(), user_metadata });

test("account: made by this sign-in, so ask", () => {
  assert.equal(isNewAccount(user(0), NOW), true);
});

test("account: from before the question existed, so never ask", () => {
  const old = user(60 * 24 * 30, { full_name: "Glory" });
  assert.equal(isNewAccount(old, NOW), false);
  assert.equal(isPendingAccount(old), false);
});

test("account: already answered, so don't ask again", () => {
  const created = user(1, { todaze_account: "created" });
  assert.equal(isNewAccount(created, NOW), false);
  assert.equal(isPendingAccount(created), false);
});

test("account: closed the page before answering, so still pending later", () => {
  assert.equal(isPendingAccount(user(60 * 24, { todaze_account: "pending" })), true);
  assert.equal(isPendingAccount(null), false);
});
