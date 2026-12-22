import { EMPTY_META, type Conflict, type Meta, type NewConflict, type NewOp, type Op, type Row, type StoredImage, type TableName } from "./types";

/** Everything the app keeps on the device for one person. */
export type Snapshot = { rows: Array<[TableName, Row]>; ops: Op[]; meta: Meta; conflicts: Conflict[] };

/** Changes written together: all of them are saved, or none. */
export type Commit = {
  putRows?: Array<[TableName, Row]>;
  dropRows?: Array<[TableName, string]>;
  dropOps?: number[];
  /**
   * Rewrites waiting changes. Runs on the queue as stored, inside the same
   * write, so a change made at this very moment can't be overwritten.
   */
  mapOps?: (op: Op) => Op;
  meta?: Meta;
  conflicts?: NewConflict[];
  dropConflicts?: number[];
  dropImages?: string[];
};

export type OpEdit = (ops: Op[]) => { put: Array<Op | NewOp>; drop: number[]; images?: StoredImage[] };

export interface Storage {
  /** False when the browser won't keep data (blocked storage): changes last until the page closes. */
  readonly durable: boolean;
  load(): Promise<Snapshot>;
  /** Reads the queue and changes it in one step, so two tabs can't overwrite each other. Returns the new queue. */
  editOps(edit: OpEdit): Promise<Op[]>;
  /** Saves everything in `c` together. Returns the queue afterwards. */
  commit(c: Commit): Promise<Op[]>;
  image(id: string): Promise<StoredImage | undefined>;
  /** Deletes saved pictures that no waiting change uses. */
  sweepImages(): Promise<void>;
  /** Removes the saved copy of the data. Changes that haven't synced are kept unless `everything`. */
  clear(everything: boolean): Promise<void>;
  close(): void;
}

const STORES = ["rows", "ops", "meta", "conflicts", "images"] as const;
type StoreName = (typeof STORES)[number];

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

class IndexedDbStorage implements Storage {
  readonly durable = true;
  private db: IDBDatabase | null = null;

  constructor(private name: string) {}

  async open(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(this.name, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore("rows", { keyPath: ["t", "v.id"] });
        d.createObjectStore("ops", { keyPath: "seq", autoIncrement: true });
        d.createObjectStore("meta");
        d.createObjectStore("conflicts", { keyPath: "id", autoIncrement: true });
        d.createObjectStore("images", { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    // Phones can close the database while the app is in the background: open it again next time.
    db.onclose = () => (this.db = null);
    db.onversionchange = () => this.close();
    this.db = db;
    return db;
  }

  /** Runs `work` in one transaction. Resolves only when it's safely written. */
  private async tx<T>(stores: readonly StoreName[], mode: IDBTransactionMode, work: (s: (n: StoreName) => IDBObjectStore) => Promise<T>): Promise<T> {
    const attempt = async () => {
      const db = await this.open();
      const t = db.transaction(stores as unknown as string[], mode, mode === "readwrite" ? { durability: "strict" } : undefined);
      const finished = new Promise<void>((resolve, reject) => {
        t.oncomplete = () => resolve();
        t.onabort = () => reject(t.error ?? new Error("Storage write was cancelled"));
        t.onerror = () => reject(t.error);
      });
      finished.catch(() => {});
      let out: T;
      try {
        out = await work((n) => t.objectStore(n));
      } catch (e) {
        try {
          t.abort();
        } catch {
          // Already finished.
        }
        throw e;
      }
      await finished;
      return out;
    };
    try {
      return await attempt();
    } catch (e) {
      // The connection was dropped (common after a phone wakes up): try once more on a new one.
      const lost = e instanceof DOMException && ["InvalidStateError", "UnknownError", "AbortError"].includes(e.name);
      if (!lost) throw e;
      this.close();
      return attempt();
    }
  }

  load() {
    return this.tx(["rows", "ops", "meta", "conflicts"], "readonly", async (s) => {
      const [rows, ops, meta, conflicts] = await Promise.all([
        done(s("rows").getAll()) as Promise<Array<{ t: TableName; v: Row }>>,
        done(s("ops").getAll()) as Promise<Op[]>,
        done(s("meta").get("meta")) as Promise<Meta | undefined>,
        done(s("conflicts").getAll()) as Promise<Conflict[]>,
      ]);
      return { rows: rows.map((r) => [r.t, r.v] as [TableName, Row]), ops, meta: { ...EMPTY_META, ...meta }, conflicts };
    });
  }

  editOps(edit: OpEdit) {
    return this.tx(["ops", "images"], "readwrite", async (s) => {
      const { put, drop, images } = edit((await done(s("ops").getAll())) as Op[]);
      drop.forEach((seq) => s("ops").delete(seq));
      put.forEach((op) => s("ops").put(op));
      images?.forEach((i) => s("images").put(i));
      return (await done(s("ops").getAll())) as Op[];
    });
  }

  commit(c: Commit) {
    return this.tx(STORES, "readwrite", async (s) => {
      c.dropRows?.forEach(([t, id]) => s("rows").delete([t, id]));
      c.putRows?.forEach(([t, v]) => s("rows").put({ t, v }));
      c.dropOps?.forEach((seq) => s("ops").delete(seq));
      if (c.mapOps) {
        for (const op of (await done(s("ops").getAll())) as Op[]) {
          const next = c.mapOps(op);
          if (next !== op) s("ops").put(next);
        }
      }
      if (c.meta) s("meta").put(c.meta, "meta");
      c.conflicts?.forEach((x) => s("conflicts").add({ ...x, at: Date.now() }));
      c.dropConflicts?.forEach((id) => s("conflicts").delete(id));
      c.dropImages?.forEach((id) => s("images").delete(id));
      return (await done(s("ops").getAll())) as Op[];
    });
  }

  image(id: string) {
    return this.tx(["images"], "readonly", (s) => done(s("images").get(id)) as Promise<StoredImage | undefined>);
  }

  sweepImages() {
    return this.tx(["ops", "images"], "readwrite", async (s) => {
      const ids = (await done(s("images").getAllKeys())) as string[];
      if (ids.length === 0) return;
      const used = JSON.stringify(await done(s("ops").getAll()));
      ids.forEach((id) => !used.includes(id) && s("images").delete(id));
    });
  }

  async clear(everything: boolean) {
    await this.tx(STORES, "readwrite", async (s) => {
      s("rows").clear();
      s("meta").clear();
      s("conflicts").clear();
      if (everything) {
        s("ops").clear();
        s("images").clear();
      }
    });
  }

  close() {
    this.db?.close();
    this.db = null;
  }
}

/** Used when the browser blocks storage. Works the same, but only until the page closes. */
class MemoryStorage implements Storage {
  readonly durable = false;
  private rows = new Map<string, [TableName, Row]>();
  private ops: Op[] = [];
  private meta: Meta = EMPTY_META;
  private conflicts: Conflict[] = [];
  private images = new Map<string, StoredImage>();
  private next = 1;

  async load() {
    return { rows: [...this.rows.values()], ops: [...this.ops], meta: this.meta, conflicts: [...this.conflicts] };
  }
  private putOp(op: Op | NewOp) {
    const seq = "seq" in op ? op.seq : this.next++;
    this.ops = [...this.ops.filter((o) => o.seq !== seq), { ...op, seq }].sort((a, b) => a.seq - b.seq);
  }
  async editOps(edit: OpEdit) {
    const { put, drop, images } = edit([...this.ops]);
    this.ops = this.ops.filter((o) => !drop.includes(o.seq));
    put.forEach((op) => this.putOp(op));
    images?.forEach((i) => this.images.set(i.id, i));
    return [...this.ops];
  }
  async commit(c: Commit) {
    c.dropRows?.forEach(([t, id]) => this.rows.delete(`${t}/${id}`));
    c.putRows?.forEach(([t, v]) => this.rows.set(`${t}/${v.id}`, [t, v]));
    this.ops = this.ops.filter((o) => !c.dropOps?.includes(o.seq));
    if (c.mapOps) this.ops = this.ops.map(c.mapOps);
    if (c.meta) this.meta = c.meta;
    c.conflicts?.forEach((x) => this.conflicts.push({ ...x, id: this.next++, at: Date.now() }));
    this.conflicts = this.conflicts.filter((x) => !c.dropConflicts?.includes(x.id));
    c.dropImages?.forEach((id) => this.images.delete(id));
    return [...this.ops];
  }
  async image(id: string) {
    return this.images.get(id);
  }
  async sweepImages() {
    const used = JSON.stringify(this.ops);
    for (const id of this.images.keys()) if (!used.includes(id)) this.images.delete(id);
  }
  async clear(everything: boolean) {
    this.rows.clear();
    this.meta = EMPTY_META;
    this.conflicts = [];
    if (everything) {
      this.ops = [];
      this.images.clear();
    }
  }
  close() {}
}

/** Opens the device's storage for one person. Each account has its own. */
export async function openStorage(userId: string): Promise<Storage> {
  try {
    const s = new IndexedDbStorage(`todaze-${userId}`);
    await s.open();
    return s;
  } catch {
    return new MemoryStorage();
  }
}
