import { applyOp, contentOf, nameOf, pick, queueOp, same, sameName, UNIQUE_FIELD } from "./merge";
import { openStorage, type Commit, type Storage } from "./storage";
import { EMPTY_META, type Conflict, type Fields, type Meta, type NewOp, type Op, type Row, type StoredImage, type TableName } from "./types";

export type WriteError = "duplicate" | "storage" | "gone";
export type WriteResult<T = Row> = { row: T; error: null } | { row: null; error: WriteError };

type Extras = {
  /** Pictures the row points to, saved together with the change. */
  images?: StoredImage[];
  removeImages?: string[];
  /** See Op.shared. */
  shared?: boolean;
};

/** Every column a new row has on screen before the server fills it in. */
const DEFAULTS: Partial<Record<TableName, () => Fields>> = {
  tasks: () => ({
    category_id: null,
    project_id: null,
    habit_id: null,
    list_task_id: null,
    start_time: null,
    scheduled_date: null,
    is_completed: false,
    completed_at: null,
    deleted_at: null,
    source: "todaze",
  }),
  categories: () => ({ color: "gray" }),
  habits: () => ({ category_id: null, color: null, icon: null }),
  list_tasks: () => ({ category_id: null }),
  projects: () => ({ image_url: null, target_date: null }),
  wishlist_items: () => ({ status: "active", purchased_at: null, image_url: null, product_url: null, price: null, notes: null, currency: "PHP" }),
};

/** Links between tables. The database clears these when the other row is deleted. */
export const PARENTS: Record<string, TableName> = { category_id: "categories", project_id: "projects" };
const LINKS: Record<string, TableName> = { ...PARENTS, habit_id: "habits", list_task_id: "list_tasks" };

const NO_ROWS: Row[] = [];

/**
 * The app's data on this device. Screens read from here and write to here, so
 * they work the same with or without a connection.
 *
 * What you see = the last rows confirmed by the server + the changes still
 * waiting in the queue. Loading newer rows never touches the queue, so a change
 * made here can't be overwritten before it's sent.
 */
export class LocalDb {
  private base = new Map<TableName, Map<string, Row>>();
  ops: Op[] = [];
  meta: Meta = EMPTY_META;
  conflicts: Conflict[] = [];
  /** Set when the connection is down, to mark changes made offline. */
  offline = false;
  /** Called after each local change. */
  onWrite: (() => void) | null = null;

  private views = new Map<TableName, Row[]>();
  private indexes = new Map<TableName, Map<string, Row>>();
  private listeners = new Set<() => void>();
  private channel: BroadcastChannel | null = null;
  private reloading: Promise<void> | null = null;
  private closed = false;

  private constructor(
    readonly userId: string,
    readonly storage: Storage,
  ) {}

  static async open(userId: string): Promise<LocalDb> {
    const db = new LocalDb(userId, await openStorage(userId));
    await db.reload();
    if (typeof BroadcastChannel !== "undefined") {
      db.channel = new BroadcastChannel(`todaze-${userId}`);
      // Another tab changed something: read it again.
      db.channel.onmessage = () => void db.reload().catch(() => {});
    }
    return db;
  }

  close() {
    this.closed = true;
    this.channel?.close();
    this.storage.close();
    this.listeners.clear();
  }

  // --- Reading -------------------------------------------------------------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };

  /** All rows of a table as they look right now. The same array until something in it changes. */
  rows<T = Row>(table: TableName): T[] {
    let view = this.views.get(table);
    if (!view) {
      view = [...this.compute(table).values()];
      this.views.set(table, view.length > 0 ? view : NO_ROWS);
      view = this.views.get(table)!;
    }
    return view as T[];
  }

  get<T = Row>(table: TableName, id: string): T | undefined {
    let index = this.indexes.get(table);
    if (!index) {
      index = new Map(this.rows(table).map((r) => [r.id, r]));
      this.indexes.set(table, index);
    }
    return (index.get(id) ?? index.get(this.resolveId(id))) as T | undefined;
  }

  /** The id an item has now, if it was joined with the same item from another device. */
  resolveId(id: string): string {
    let now = id;
    for (let i = 0; i < 5 && this.meta.aliases[now]; i++) now = this.meta.aliases[now];
    return now;
  }

  baseRow(table: TableName, id: string): Row | undefined {
    return this.base.get(table)?.get(id);
  }
  baseIds(table: TableName): string[] {
    return [...(this.base.get(table)?.keys() ?? [])];
  }

  /** True once the table has been loaded from the server at least once. */
  isLoaded(table: TableName) {
    return !!this.meta.loaded[table];
  }

  private raw(table: TableName): Map<string, Row> {
    const out = new Map(this.base.get(table) ?? []);
    for (const op of this.ops) {
      if (op.table !== table) continue;
      // A change to a row that isn't loaded yet shows from its own copy, once we know the table.
      const row = applyOp(out.get(op.rowId), op);
      if (row) out.set(op.rowId, row);
      else out.delete(op.rowId);
    }
    return out;
  }

  private compute(table: TableName): Map<string, Row> {
    const out = this.raw(table);
    if (table === "categories" || table === "projects" || table === "profiles" || table === "wishlist_items") return out;
    // Clear links to a deleted group or goal, as the database does.
    const known = Object.entries(PARENTS)
      .filter(([, t]) => this.isLoaded(t))
      .map(([field, t]) => [field, this.raw(t)] as const);
    for (const [id, row] of out) {
      for (const [field, parents] of known) {
        const ref = row[field];
        if (typeof ref === "string" && !parents.has(ref)) out.set(id, { ...out.get(id)!, [field]: null });
      }
    }
    return out;
  }

  private changed(table?: TableName) {
    if (!table || table === "categories" || table === "projects") {
      this.views.clear();
      this.indexes.clear();
    } else {
      this.views.delete(table);
      this.indexes.delete(table);
    }
    this.notify();
  }

  notify() {
    this.listeners.forEach((fn) => fn());
  }

  /** Reads everything from the device again. */
  reload(): Promise<void> {
    // One at a time; a request during a read runs one more afterwards.
    this.reloading = (this.reloading ?? Promise.resolve()).catch(() => {}).then(async () => {
      if (this.closed) return;
      const snap = await this.storage.load();
      if (this.closed) return;
      this.base = new Map();
      for (const [t, row] of snap.rows) {
        if (!this.base.has(t)) this.base.set(t, new Map());
        this.base.get(t)!.set(row.id, row);
      }
      this.ops = snap.ops;
      this.meta = snap.meta;
      this.conflicts = snap.conflicts;
      this.changed();
    });
    return this.reloading;
  }

  // --- Writing -------------------------------------------------------------

  now() {
    return Date.now() + this.meta.clockOffset;
  }

  private stamp() {
    return new Date(this.now()).toISOString();
  }

  private isTaken(table: TableName, id: string, fields: Fields) {
    const f = UNIQUE_FIELD[table];
    return !!f && f in fields && this.rows(table).some((r) => r.id !== id && sameName(r[f], fields[f]));
  }

  private async queue(op: NewOp, images?: StoredImage[]): Promise<boolean> {
    try {
      // Take the queue as saved: another tab may have added to it.
      this.ops = await this.storage.editOps((ops) => ({ ...queueOp(ops, op), images }));
    } catch {
      return false;
    }
    this.changed(op.table);
    this.channel?.postMessage("changed");
    this.onWrite?.();
    return true;
  }

  async insert<T = Row>(table: TableName, fields: Fields, opts: Extras & { id?: string } = {}): Promise<WriteResult<T>> {
    const id = opts.id ?? crypto.randomUUID();
    if (this.isTaken(table, id, fields)) return { row: null, error: "duplicate" };
    const now = this.stamp();
    const data: Fields = { id, ...fields, created_at: now };
    if (table === "tasks") {
      data.sort_order ??= Date.now();
      if (fields.is_completed) data.completed_at = now;
    }
    const full = { user_id: this.userId, ...DEFAULTS[table]?.(), updated_at: now, ...data } as unknown as Row;
    const op: NewOp = { table, rowId: id, kind: "insert", data, base: {}, full, at: this.now(), attempts: 0 };
    if (this.offline) op.offline = true;
    if (opts.shared) op.shared = true;
    return (await this.queue(op, opts.images)) ? { row: full as T, error: null } : { row: null, error: "storage" };
  }

  async update<T = Row>(table: TableName, rowId: string, patch: Fields, opts: Extras = {}): Promise<WriteResult<T>> {
    const id = this.resolveId(rowId);
    const row = this.raw(table).get(id);
    if (!row) return { row: null, error: "gone" };
    const data: Fields = {};
    for (const [f, v] of Object.entries(patch)) if (!same(row[f], v)) data[f] = v;
    if (Object.keys(data).length === 0) return { row: (this.get(table, id) ?? row) as T, error: null };
    if (this.isTaken(table, id, data)) return { row: null, error: "duplicate" };
    if (table === "tasks" && "is_completed" in data) data.completed_at = data.is_completed ? this.stamp() : null;
    if (table === "wishlist_items" && "status" in data) data.purchased_at = data.status === "purchased" ? this.stamp() : null;
    const full = { ...row, ...data } as Row;
    const op: NewOp = {
      table,
      rowId: id,
      kind: "update",
      data,
      // Deleting: remember everything, to notice edits made elsewhere meanwhile.
      base: data.deleted_at ? { ...contentOf(row), deleted_at: null } : pick(row, Object.keys(data)),
      full,
      at: this.now(),
      attempts: 0,
    };
    if (this.offline) op.offline = true;
    if (opts.removeImages?.length) op.removeImages = opts.removeImages;
    return (await this.queue(op, opts.images)) ? { row: full as T, error: null } : { row: null, error: "storage" };
  }

  /** Deletes a row for good. (Tasks use update with deleted_at, so they can be undone.) */
  async remove(table: TableName, rowId: string, opts: Extras = {}): Promise<{ error: WriteError | null }> {
    const id = this.resolveId(rowId);
    const row = this.raw(table).get(id);
    if (!row) return { error: null };
    const op: NewOp = { table, rowId: id, kind: "delete", data: {}, base: contentOf(row), full: row, at: this.now(), attempts: 0 };
    if (this.offline) op.offline = true;
    if (opts.removeImages?.length) op.removeImages = opts.removeImages;
    return { error: (await this.queue(op)) ? null : "storage" };
  }

  /**
   * Marks a change as being sent and returns it as stored, including any edit
   * that was folded in a moment ago. From here on it can't change.
   */
  async claim(seq: number): Promise<Op | undefined> {
    this.ops = await this.storage.editOps((ops) => {
      const op = ops.find((o) => o.seq === seq);
      return { put: op ? [{ ...op, attempts: op.attempts + 1, error: undefined }] : [], drop: [] };
    });
    return this.ops.find((o) => o.seq === seq);
  }

  /** Saves what the server said. Used by the sync engine only. */
  async commit(c: Commit) {
    this.ops = await this.storage.commit(c);
    c.dropRows?.forEach(([t, id]) => this.base.get(t)?.delete(id));
    c.putRows?.forEach(([t, row]) => {
      if (!this.base.has(t)) this.base.set(t, new Map());
      this.base.get(t)!.set(row.id, row);
    });
    if (c.meta) this.meta = c.meta;
    if (c.conflicts?.length || c.dropConflicts?.length) this.conflicts = (await this.storage.load()).conflicts;
    // Nothing on screen depends on the times in meta: keep the same rows then, so views don't redraw.
    if (c.putRows?.length || c.dropRows?.length || c.dropOps?.length || c.mapOps || c.meta) this.changed();
    else this.notify();
    this.channel?.postMessage("changed");
  }

  /** Saves sync times only. Rows stay the same, so nothing redraws. */
  async saveMeta(meta: Meta) {
    this.meta = meta;
    await this.storage.commit({ meta });
    this.notify();
  }

  /**
   * Swaps an id for the one the server already has for the same item, in every
   * row and waiting change that uses it. Returns the edits to save.
   */
  replaceId(table: TableName, from: string, to: string): Pick<Commit, "mapOps" | "putRows" | "dropRows" | "meta"> {
    const fields = Object.entries(LINKS).filter(([, t]) => t === table).map(([f]) => f);
    const swap = <T extends Fields>(x: T): T => {
      let out = x;
      for (const f of fields) if (out[f] === from) out = { ...out, [f]: to };
      return out;
    };
    const mapOps = (o: Op): Op => {
      const next = { ...o, data: swap(o.data), base: swap(o.base), full: swap(o.full) };
      if (o.table === table && o.rowId === from) {
        next.rowId = to;
        next.full = { ...next.full, id: to };
        if (next.data.id) next.data = { ...next.data, id: to };
        return next;
      }
      return next.data === o.data && next.base === o.base && next.full === o.full ? o : next;
    };
    const putRows: Array<[TableName, Row]> = [];
    for (const [t, rows] of this.base) for (const row of rows.values()) if (swap(row) !== row) putRows.push([t, swap(row)]);
    return { mapOps, putRows, dropRows: [[table, from]], meta: { ...this.meta, aliases: { ...this.meta.aliases, [from]: to } } };
  }

  /** Puts back a value that lost to a newer edit. */
  async restore(c: Conflict): Promise<boolean> {
    if (!c.field) return false;
    const patch: Fields = { [c.field]: c.lost ?? null };
    if (this.get<Fields>(c.table, c.rowId)?.deleted_at) patch.deleted_at = null;
    const { error } = await this.update(c.table, c.rowId, patch);
    if (error) return false;
    await this.dismiss([c.id]);
    return true;
  }

  dismiss(ids: number[]) {
    return this.commit({ dropConflicts: ids });
  }

  /** Gives up on one change, only when the person asks to. */
  async discard(op: Op) {
    // Later changes to the same new row can't work without it.
    const seqs = op.kind === "insert" ? this.ops.filter((o) => o.table === op.table && o.rowId === op.rowId).map((o) => o.seq) : [op.seq];
    await this.commit({ dropOps: seqs });
  }

  title(op: Op) {
    return nameOf(op.table, op.full);
  }

  /** On sign-out: removes the saved data. Changes that haven't synced stay for the next sign-in. */
  async clear() {
    await this.storage.clear(this.ops.length === 0);
    this.channel?.postMessage("changed");
  }
}
