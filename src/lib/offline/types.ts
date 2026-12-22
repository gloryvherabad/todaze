/** Tables kept on the device, parents before the rows that point to them. */
export const TABLES = ["profiles", "categories", "habits", "list_tasks", "projects", "wishlist_items", "tasks"] as const;
export type TableName = (typeof TABLES)[number];

export type Fields = Record<string, unknown>;
export type Row = Fields & { id: string };

/** One local change waiting to reach the server. Removed only once the server confirms it. */
export type Op = {
  /** Order of the change. Given by the device's database. */
  seq: number;
  table: TableName;
  rowId: string;
  kind: "insert" | "update" | "delete";
  /** insert: the fields to send. update: only the changed fields. delete: empty. */
  data: Fields;
  /** What the changed fields were before (delete: all content fields), to spot edits made elsewhere. */
  base: Fields;
  /** The whole row after the change, in case it has to be created again. */
  full: Row;
  /** When it was made, in server time (ms). */
  at: number;
  /** Times it was sent. Once sent it is never merged with later changes: the server may already have it. */
  attempts: number;
  /** Made while offline (for the "synced" message). */
  offline?: boolean;
  /**
   * The id is derived from what the row stands for (a habit on a day), so another
   * device may have made the same row. Fill it in instead of adding a second one.
   */
  shared?: boolean;
  /** Stored images to delete once this change is confirmed. */
  removeImages?: string[];
  /** Why the server refused it. It stays queued and is tried again. */
  error?: string;
};
export type NewOp = Omit<Op, "seq">;

export type ConflictKind = "field" | "restored" | "delete-skipped" | "edit-dropped" | "merged" | "renamed" | "column-missing";

/** What happened when the same thing was changed in two places. Kept so nothing is lost silently. */
export type Conflict = {
  id: number;
  at: number;
  kind: ConflictKind;
  table: TableName;
  rowId: string;
  /** Name of the item, for the list. */
  title: string;
  field?: string;
  kept?: unknown;
  /** The value that wasn't kept. Can be put back. */
  lost?: unknown;
  /** Whose value was kept. */
  winner?: "this" | "other";
};
export type NewConflict = Omit<Conflict, "id" | "at">;

export type Meta = {
  /** Tables loaded from the server at least once. */
  loaded: Partial<Record<TableName, boolean>>;
  /** Tables the database doesn't have yet (a migration hasn't been run). */
  missing: Partial<Record<TableName, boolean>>;
  /** Tasks changed up to here are already on the device. */
  tasksCursor: string | null;
  tasksFullAt: number;
  lastSyncedAt: number | null;
  /** Server clock minus device clock (ms). */
  clockOffset: number;
  /** Ids replaced when the same item was made on two devices. */
  aliases: Record<string, string>;
};

export const EMPTY_META: Meta = {
  loaded: {},
  missing: {},
  tasksCursor: null,
  tasksFullAt: 0,
  lastSyncedAt: null,
  clockOffset: 0,
  aliases: {},
};

export type StoredImage = { id: string; type: string; data: ArrayBuffer };
