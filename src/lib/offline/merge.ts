import type { Fields, NewConflict, NewOp, Op, Row, TableName } from "./types";

/**
 * The rules for combining changes. Pure functions: no storage, no network.
 *
 * How conflicts are settled:
 * 1. Changes are compared field by field. Edits to different fields are both kept.
 * 2. The same field changed in two places: the newer edit wins, and the other
 *    value is recorded so it can be put back.
 * 3. An edit against a delete: the newer action wins. When the time isn't known,
 *    the edit wins, because a wrongly kept item is easier to fix than a lost one.
 */

/** Fields that must be unique per user, ignoring case. */
export const UNIQUE_FIELD: Partial<Record<TableName, string>> = {
  categories: "name",
  habits: "title",
  list_tasks: "title",
  projects: "name",
};

export const nameOf = (table: TableName, row: Fields): string =>
  String((table === "wishlist_items" ? row.item_name : (row.title ?? row.name)) ?? "Settings");

export const sameName = (a: unknown, b: unknown) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** Set by the database or following from another field, so never compared. */
const DERIVED = new Set(["id", "user_id", "created_at", "updated_at", "edited_at", "completed_at", "purchased_at"]);
/** Order in a list: the last one synced wins, quietly. */
const QUIET = new Set(["sort_order"]);

const isTime = (v: unknown): v is string => typeof v === "string" && /^\d\d:\d\d(:\d\d)?$/.test(v);
const isStamp = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:/.test(v);

/** Same value, allowing for how the database writes times, timestamps and numbers. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b || (a ?? null) === (b ?? null)) return true;
  if (a == null || b == null) return false;
  if (isTime(a) && isTime(b)) return a.slice(0, 5) === b.slice(0, 5) && (a.slice(6) || "00") === (b.slice(6) || "00");
  if (isStamp(a) && isStamp(b)) return Date.parse(a) === Date.parse(b);
  if (typeof a === "number" || typeof b === "number") return Number(a) === Number(b);
  return typeof a === "object" && JSON.stringify(a) === JSON.stringify(b);
}

/** Deleted is deleted: when it happened doesn't make two deletes a conflict. */
const sameField = (f: string, a: unknown, b: unknown) => (f === "deleted_at" ? !a === !b : same(a, b));

export const contentOf = (row: Fields): Fields =>
  Object.fromEntries(Object.entries(row).filter(([f]) => !DERIVED.has(f) && !QUIET.has(f) && f !== "google_snapshot" && f !== "google_event_url"));

export const pick = (row: Fields, keys: string[]): Fields => Object.fromEntries(keys.map((k) => [k, row[k] ?? null]));

/** A row with its waiting changes applied, or null when it's deleted. */
export function applyOp(row: Row | undefined, op: Op): Row | undefined {
  if (op.kind === "delete") return undefined;
  if (op.kind === "insert") return row ? { ...row, ...op.data } : op.full;
  return row ? { ...row, ...op.data } : op.full;
}

/**
 * Adds a change to the queue, folding it into the last one for the same row
 * when that one hasn't been sent yet. Returns what to store and what to drop.
 */
export function queueOp(ops: Op[], next: NewOp): { put: Array<Op | NewOp>; drop: number[] } {
  const mine = ops.filter((o) => o.table === next.table && o.rowId === next.rowId);
  const last = mine[mine.length - 1];
  const unsent = last && last.attempts === 0 ? last : undefined;
  const removeImages = (o: NewOp) => {
    const all = [...(unsent?.removeImages ?? []), ...(o.removeImages ?? [])];
    return all.length > 0 ? { removeImages: all } : {};
  };

  if (next.kind === "update" && unsent?.kind === "insert" && next.data.deleted_at === undefined) {
    // (The database ignores deleted_at on a new row, so a delete stays separate.)
    return {
      put: [{ ...unsent, data: { ...unsent.data, ...next.data }, full: next.full, error: undefined, ...removeImages(next) }],
      drop: [],
    };
  }
  if (next.kind === "update" && unsent?.kind === "update") {
    const data = { ...unsent.data, ...next.data };
    const base = { ...next.base, ...unsent.base };
    // Changed and changed back: nothing left to send.
    for (const f of Object.keys(data)) if (!DERIVED.has(f) && sameField(f, data[f], base[f])) delete data[f];
    if (!("is_completed" in data)) delete data.completed_at;
    if (!("status" in data)) delete data.purchased_at;
    if (Object.keys(data).length === 0) return { put: [], drop: [unsent.seq] };
    return {
      put: [{ ...unsent, data, base, full: next.full, at: next.at, offline: unsent.offline || next.offline, error: undefined, ...removeImages(next) }],
      drop: [],
    };
  }
  if (next.kind === "delete" && unsent) {
    const drop = mine.filter((o) => o.attempts === 0).map((o) => o.seq);
    // Never sent: the server doesn't need to hear about it at all.
    if (mine[0].kind === "insert" && mine[0].attempts === 0) return { put: [], drop };
    const base = mine.filter((o) => o.attempts === 0).reduceRight((b, o) => ({ ...b, ...o.base }), next.base);
    return { put: [{ ...next, base, ...removeImages(next) }], drop };
  }
  return { put: [next], drop: [] };
}

export type Resolution = {
  /** What to send, on top of the server's row. Empty: nothing left to do. */
  data: Fields;
  conflicts: NewConflict[];
};

const time = (v: unknown) => (typeof v === "string" ? Date.parse(v) : NaN);

/** When the server's row was last edited. (Before migration 0021: when it was last saved.) */
export const editedAt = (row: Row): number => time(row.edited_at ?? row.updated_at);

/** Settles an update against the server's current row. */
export function resolveUpdate(op: Op, server: Row): Resolution {
  const title = nameOf(op.table, op.full);
  const about = { table: op.table, rowId: op.rowId, title };
  const serverTime = editedAt(server);
  const newer = Number.isNaN(serverTime) || op.at >= serverTime;
  const conflicts: NewConflict[] = [];
  let data: Fields = { ...op.data };

  const deletedThere = !!server.deleted_at && !op.base.deleted_at && !op.data.deleted_at;
  const deletesHere = !!op.data.deleted_at && !op.base.deleted_at;

  if (deletesHere && !server.deleted_at) {
    // Deleted here, edited there since.
    const edited = Object.keys(op.base).some((f) => !(f in op.data) && !DERIVED.has(f) && !QUIET.has(f) && !same(op.base[f], server[f]));
    if (edited && !newer) return { data: {}, conflicts: [{ ...about, kind: "delete-skipped", winner: "other" }] };
  }
  if (deletedThere) {
    const removedBySync = !!(server.google_snapshot as { removed_by_sync?: boolean } | null)?.removed_by_sync;
    const edits = Object.keys(data).filter((f) => !DERIVED.has(f) && !QUIET.has(f) && !same(data[f], server[f]));
    if (edits.length === 0) return { data: {}, conflicts: [] };
    if (!newer || removedBySync) {
      return { data: {}, conflicts: edits.map((field) => ({ ...about, kind: "edit-dropped" as const, field, lost: data[field], winner: "other" as const })) };
    }
    data.deleted_at = null;
    conflicts.push({ ...about, kind: "restored", winner: "this" });
  }

  for (const f of Object.keys(op.data)) {
    if (DERIVED.has(f)) continue;
    if (sameField(f, data[f], server[f])) {
      delete data[f];
      continue;
    }
    if (QUIET.has(f) || sameField(f, op.base[f], server[f])) continue;
    conflicts.push({
      ...about,
      kind: "field",
      field: f,
      kept: newer ? data[f] : server[f],
      lost: newer ? server[f] : data[f],
      winner: newer ? "this" : "other",
    });
    if (!newer) delete data[f];
  }
  // These two only mean something together with the field they follow.
  if (!("is_completed" in data)) delete data.completed_at;
  if (!("status" in data)) delete data.purchased_at;
  if (Object.keys(data).every((f) => DERIVED.has(f))) data = {};
  return { data, conflicts };
}

/** True when a row deleted here was edited elsewhere since, and should stay. */
export function keepDespiteDelete(op: Op, server: Row): boolean {
  const edited = Object.keys(op.base).some((f) => !DERIVED.has(f) && !QUIET.has(f) && !same(op.base[f], server[f]));
  if (!edited) return false;
  const serverTime = editedAt(server);
  return Number.isNaN(serverTime) || serverTime > op.at;
}
