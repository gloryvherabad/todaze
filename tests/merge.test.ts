import assert from "node:assert/strict";
import { test } from "node:test";
import { applyOp, keepDespiteDelete, queueOp, resolveUpdate, same } from "../src/lib/offline/merge.ts";
import type { Fields, NewOp, Op, Row } from "../src/lib/offline/types.ts";

const T0 = Date.parse("2026-12-22T08:00:00Z");
const iso = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();
const row = (over: Fields = {}) =>
  ({ id: "t1", user_id: "u", title: "Milk", scheduled_date: "2026-12-22", is_completed: false, deleted_at: null, updated_at: iso(0), ...over }) as unknown as Row;

/** An edit made `at` minutes after T0, on a row that looked like `base`. */
const edit = (data: Fields, at: number, base: Row = row(), over: Partial<Op> = {}): Op =>
  ({ seq: 1, table: "tasks", rowId: "t1", kind: "update", data, base: base as Fields, full: { ...base, ...data }, at: T0 + at * 60_000, attempts: 0, ...over }) as Op;

/** The same change before it joins the queue. */
const unsent = (op: Op): NewOp => {
  const next: Partial<Op> = { ...op };
  delete next.seq;
  return next as NewOp;
};

test("edits to different fields are both kept", () => {
  const r = resolveUpdate(edit({ title: "Oat milk" }, 5), row({ scheduled_date: "2026-12-23", updated_at: iso(9) }));
  assert.deepEqual(r, { data: { title: "Oat milk" }, conflicts: [] });
});

test("same field: the newer edit wins and the other value is recorded", () => {
  const mine = resolveUpdate(edit({ title: "Mine" }, 9), row({ title: "Theirs", updated_at: iso(5) }));
  assert.equal(mine.data.title, "Mine");
  assert.deepEqual([mine.conflicts[0].kept, mine.conflicts[0].lost, mine.conflicts[0].winner], ["Mine", "Theirs", "this"]);

  const theirs = resolveUpdate(edit({ title: "Mine" }, 5), row({ title: "Theirs", updated_at: iso(9) }));
  assert.deepEqual(theirs.data, {});
  assert.deepEqual([theirs.conflicts[0].kept, theirs.conflicts[0].lost, theirs.conflicts[0].winner], ["Theirs", "Mine", "other"]);
});

test("the edit time decides, not when it reached the server", () => {
  const r = resolveUpdate(edit({ title: "Mine" }, 7), row({ title: "Theirs", edited_at: iso(5), updated_at: iso(30) }));
  assert.equal(r.data.title, "Mine");
});

test("the same change on both sides is not a conflict", () => {
  assert.deepEqual(resolveUpdate(edit({ is_completed: true }, 5), row({ is_completed: true, updated_at: iso(9) })), { data: {}, conflicts: [] });
});

test("edited here after a delete elsewhere: kept", () => {
  const r = resolveUpdate(edit({ title: "Mine" }, 9), row({ deleted_at: iso(5), updated_at: iso(5) }));
  assert.equal(r.data.title, "Mine");
  assert.equal(r.data.deleted_at, null);
  assert.equal(r.conflicts[0].kind, "restored");
});

test("edited here before a delete elsewhere: stays deleted, edit is recorded", () => {
  const r = resolveUpdate(edit({ title: "Mine" }, 5), row({ deleted_at: iso(9), updated_at: iso(9) }));
  assert.deepEqual(r.data, {});
  assert.deepEqual([r.conflicts[0].kind, r.conflicts[0].lost], ["edit-dropped", "Mine"]);
});

test("deleted here, then edited elsewhere: kept", () => {
  const server = row({ title: "Theirs", updated_at: iso(9) });
  assert.equal(resolveUpdate(edit({ deleted_at: iso(5) }, 5), server).conflicts[0].kind, "delete-skipped");
  const del = edit({}, 5, row(), { kind: "delete" });
  assert.equal(keepDespiteDelete(del, server), true);
  assert.equal(keepDespiteDelete(del, row({ title: "Theirs", updated_at: iso(2) })), false);
  assert.equal(keepDespiteDelete(del, row({ updated_at: iso(9) })), false, "saved again but unchanged");
});

test("queue: edits to an unsent item are folded together", () => {
  const added = edit({ id: "t1", title: "Milk" }, 0, row(), { kind: "insert" });
  const next = unsent(edit({ title: "Oat milk" }, 1));
  const r = queueOp([added], next);
  assert.equal(r.put.length, 1);
  assert.deepEqual([r.put[0].kind, r.put[0].data.title], ["insert", "Oat milk"]);
});

test("queue: a change that may have been sent is never folded into", () => {
  const next = unsent(edit({ title: "Second" }, 1));
  const r = queueOp([edit({ title: "First" }, 0, row(), { attempts: 1 })], next);
  assert.deepEqual([r.put.length, r.drop], [1, []]);
  assert.equal("seq" in r.put[0], false);
});

test("queue: changed and changed back leaves nothing to send", () => {
  const back = unsent(edit({ title: "Milk" }, 1, row({ title: "Oat milk" })));
  assert.deepEqual(queueOp([edit({ title: "Oat milk" }, 0, row(), { base: { title: "Milk" } })], { ...back, base: { title: "Oat milk" } }), { put: [], drop: [1] });
});

test("queue: added and deleted before syncing never reaches the server", () => {
  const del = unsent(edit({}, 1, row(), { kind: "delete" }));
  assert.deepEqual(queueOp([edit({ title: "Milk" }, 0, row(), { kind: "insert" })], del), { put: [], drop: [1] });
});

test("waiting changes show on top of the server's row", () => {
  assert.equal((applyOp(row({ scheduled_date: "2026-12-30" }), edit({ title: "Mine" }, 1)) as unknown as Fields).title, "Mine");
  assert.equal(applyOp(row(), edit({}, 1, row(), { kind: "delete" })), undefined);
});

test("values compare the way the database writes them", () => {
  assert.ok(same("08:00", "08:00:00"));
  assert.ok(same("2026-12-22T08:00:00.000Z", "2026-12-22T08:00:00+00:00"));
  assert.ok(same(12.5, "12.50"));
  assert.ok(same(null, undefined));
  assert.ok(!same("", null));
});
