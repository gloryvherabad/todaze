import type { SupabaseClient } from "@supabase/supabase-js";
import { storagePathOf, WISHLIST_BUCKET } from "@/lib/wishlist";
import { createSyncClient } from "./client";
import { isLocalImage, localImageId, uploadImage } from "./images";
import { PARENTS, type LocalDb } from "./local-db";
import { editedAt, keepDespiteDelete, nameOf, resolveUpdate, same, sameName, UNIQUE_FIELD } from "./merge";
import type { Commit } from "./storage";
import type { ISODate } from "@/lib/dates";
import { TABLES, type Fields, type Meta, type NewConflict, type Op, type Row, type TableName } from "./types";

export type SyncStatus = {
  online: boolean;
  syncing: boolean;
  /** Changes waiting to reach the server. */
  pending: number;
  /** Of those, how many the server refused. They're kept and tried again. */
  failed: number;
  /** The connection works, but the server had a problem. Trying again shortly. */
  trouble: boolean;
  lastSyncedAt: number | null;
  /** The session ended: changes wait until the person signs in again. */
  signedOut: boolean;
  /** False when the browser won't save data on this device. */
  durable: boolean;
};

const PAGE = 500;
const POLL_MS = 60_000;
/** After a change is sent, load what's new at most this often. */
const PULL_EVERY_MS = 30_000;
/** Groups, habits, lists and the rest change far less than tasks: load them at most this often while the app stays open. */
const REST_EVERY_MS = 5 * 60_000;
/** First visit: the tasks this many days around today come first, so the app can be used while the rest loads. */
const NEARBY_DAYS = 45;
/** Load every task again this often, to catch anything a partial load can't see. */
const FULL_TASKS_MS = 24 * 3_600_000;
const MAX_BACKOFF_MS = 60_000;

/** Stops the current run: no connection, or a server problem. Everything stays queued. */
class Stop extends Error {
  constructor(readonly reason: "network" | "server" | "signed-out") {
    super(reason);
  }
}
/** The server looked at this change and said no. */
class Refused extends Error {}

type DbError = { code?: string; message?: string; details?: string | null };
type Reply<T> = { data: T | null; error: DbError | null; status: number };

/** Narrows which rows a page-by-page load reads. */
type Narrow = { live?: boolean; undated?: boolean; dates?: [ISODate, ISODate] };

const MISSING_TABLE = ["42P01", "PGRST205"];
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function explain(e: DbError): string {
  if (e.code === "P0001" && e.message) return e.message;
  if (e.code === "42501") return "This account isn't allowed to make this change.";
  if (e.code?.startsWith("23") || e.code?.startsWith("22")) return "The database didn't accept one of the values.";
  return "The server didn't accept this change.";
}

/**
 * Keeps the device and the database in step, on its own:
 * 1. sends waiting changes in the order they were made, and removes each one
 *    only after the server confirms it;
 * 2. loads what changed elsewhere.
 * Runs on start, after each change, when the connection or the tab comes back,
 * and every minute. Failed runs are tried again, waiting a little longer each time.
 */
export class SyncEngine {
  status: SyncStatus;
  /** Called when all changes made offline have been saved. */
  onOfflineSynced: ((count: number) => void) | null = null;

  private client: SupabaseClient;
  private listeners = new Set<() => void>();
  private running: Promise<boolean> | null = null;
  private again = false;
  private wantPull = false;
  /** The next load includes every table, not just the tasks that changed. */
  private wantRest = true;
  private stopped = false;
  private failures = 0;
  private reachable = true;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private poll: ReturnType<typeof setInterval> | null = null;
  private lastPull = 0;
  private lastRest = 0;
  private offlineSent = 0;
  /** When to try a refused change again. */
  private retryAt = new Map<number, { at: number; tries: number }>();
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly db: LocalDb,
    private readonly auth: SupabaseClient["auth"],
  ) {
    this.client = createSyncClient(auth, db.userId);
    this.status = {
      online: navigator.onLine,
      syncing: false,
      pending: db.ops.length,
      failed: db.ops.filter((o) => o.error).length,
      trouble: false,
      lastSyncedAt: db.meta.lastSyncedAt,
      signedOut: false,
      durable: db.storage.durable,
    };
    db.offline = !navigator.onLine;
  }

  // --- Lifecycle -------------------------------------------------------------

  start() {
    window.addEventListener("online", this.onOnline);
    window.addEventListener("offline", this.onOffline);
    window.addEventListener("pageshow", this.onVisible);
    document.addEventListener("visibilitychange", this.onVisible);
    this.poll = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      this.wantPull = true;
      void this.run();
    }, POLL_MS);
    this.unsubscribe = this.db.subscribe(() => this.refresh());
    this.db.onWrite = () => void this.run();
    void this.sync();
  }

  stop() {
    this.stopped = true;
    window.removeEventListener("online", this.onOnline);
    window.removeEventListener("offline", this.onOffline);
    window.removeEventListener("pageshow", this.onVisible);
    document.removeEventListener("visibilitychange", this.onVisible);
    if (this.poll) clearInterval(this.poll);
    if (this.timer) clearTimeout(this.timer);
    this.unsubscribe?.();
    this.db.onWrite = null;
    this.listeners.clear();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };

  private onOnline = () => {
    this.reachable = true;
    this.failures = 0;
    this.refresh();
    void this.sync();
  };
  private onOffline = () => this.refresh();
  private onVisible = () => {
    if (document.visibilityState !== "visible") return;
    // Another tab may have synced while this one was asleep.
    void this.db
      .reload()
      .catch(() => {})
      .then(() => this.sync());
  };

  private refresh(patch: Partial<SyncStatus> = {}) {
    const online = navigator.onLine && this.reachable;
    this.db.offline = !online;
    const next: SyncStatus = {
      ...this.status,
      pending: this.db.ops.length,
      failed: this.db.ops.filter((o) => o.error).length,
      lastSyncedAt: this.db.meta.lastSyncedAt,
      ...patch,
      online,
    };
    if (!online) next.syncing = false;
    const changed = (Object.keys(next) as Array<keyof SyncStatus>).some((k) => next[k] !== this.status[k]);
    if (!changed) return;
    this.status = next;
    this.listeners.forEach((fn) => fn());
  }

  /** Sends waiting changes and loads what's new. True when it all worked. */
  sync(): Promise<boolean> {
    this.wantPull = true;
    // An explicit sync (focus, back online, Sync now) also loads the small tables.
    this.wantRest = true;
    return this.run();
  }

  /** Tries everything again right away, refused changes included. */
  retry(): Promise<boolean> {
    this.retryAt.clear();
    this.failures = 0;
    this.wantRest = true;
    return this.sync();
  }

  private run(): Promise<boolean> {
    if (this.stopped) return Promise.resolve(false);
    if (this.running) {
      this.again = true;
      return this.running;
    }
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.running = this.loop().finally(() => (this.running = null));
    return this.running;
  }

  private async loop(): Promise<boolean> {
    let ok = true;
    do {
      this.again = false;
      ok = await this.locked(() => this.pass());
    } while (this.again && ok && !this.stopped);
    return ok;
  }

  /** Only one tab syncs at a time. */
  private async locked(work: () => Promise<boolean>): Promise<boolean> {
    if (!navigator.locks) return work();
    return navigator.locks.request(`todaze-sync-${this.db.userId}`, { ifAvailable: true }, async (lock) => {
      if (lock) return work();
      // Another tab is on it. Look again shortly, in case it missed something of ours.
      this.schedule(3000);
      return true;
    });
  }

  private schedule(ms: number) {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, ms);
  }

  private async pass(): Promise<boolean> {
    const pull = this.wantPull || Date.now() - this.lastPull > PULL_EVERY_MS;
    if (navigator.onLine) this.refresh({ syncing: true });
    try {
      await this.checkSession();
      await this.push();
      if (pull) {
        await this.pull();
        this.wantPull = false;
        this.lastPull = Date.now();
      } else {
        await this.db.saveMeta({ ...this.db.meta, lastSyncedAt: Date.now() });
      }
      this.failures = 0;
      this.reachable = true;
      this.refresh({ syncing: false, trouble: false, signedOut: false });
      await this.db.storage.sweepImages().catch(() => {});
      this.reportOfflineSynced();
      this.scheduleRefused();
      return true;
    } catch (e) {
      const reason = e instanceof Stop ? e.reason : "server";
      if (!(e instanceof Stop)) console.error("Sync stopped", e);
      this.failures++;
      if (reason === "network") {
        this.reachable = false;
        await this.markOffline();
      } else if (reason === "server") {
        this.reachable = true;
      }
      this.refresh({ syncing: false, trouble: reason === "server", signedOut: reason === "signed-out" });
      if (reason !== "signed-out") {
        const wait = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(this.failures - 1, 6));
        this.schedule(wait * (0.75 + Math.random() / 2));
      }
      return false;
    }
  }

  private async checkSession() {
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Stop("network")), 10_000));
    const { data, error } = await Promise.race([this.auth.getSession(), timeout]);
    if (data.session) {
      if (data.session.user.id !== this.db.userId) throw new Stop("signed-out");
      return;
    }
    // An error here means the session couldn't be refreshed right now, not that it ended.
    throw new Stop(error ? "network" : "signed-out");
  }

  /** The connection turned out to be down: count what's waiting as made offline. */
  private async markOffline() {
    if (this.db.ops.every((o) => o.offline)) return;
    await this.db.commit({ mapOps: (o) => (o.offline ? o : { ...o, offline: true }) }).catch(() => {});
  }

  private reportOfflineSynced() {
    if (this.offlineSent === 0 || this.db.ops.some((o) => o.offline && !o.error)) return;
    const n = this.offlineSent;
    this.offlineSent = 0;
    this.onOfflineSynced?.(n);
  }

  /** Refused changes are tried again too, less and less often. */
  private scheduleRefused() {
    const due = this.db.ops.filter((o) => o.error).map((o) => this.retryAt.get(o.seq)?.at ?? 0);
    if (due.length > 0 && !this.timer) this.schedule(Math.max(5000, Math.min(...due) - Date.now()));
  }

  // --- Requests --------------------------------------------------------------

  /** Turns "try again later" replies into a Stop. Anything else comes back to the caller. */
  private async ask<T>(req: PromiseLike<Reply<T>>): Promise<Reply<T>> {
    if (this.stopped) throw new Stop("server");
    const res = await req;
    if (!res.error) return res;
    const s = res.status;
    if (s === 0) throw new Stop("network");
    if (s === 401) {
      // The token was refused, e.g. because this device's clock is off. Get a new one for the next try.
      await this.auth.refreshSession().catch(() => {});
      throw new Stop("server");
    }
    // Replies from the database always carry a code. Anything else came from something in between
    // (a sign-in page on public Wi-Fi, a gateway), so it says nothing about the change itself.
    if (s === 408 || s === 425 || s === 429 || s >= 500 || !res.error.code) throw new Stop("server");
    return res;
  }

  from(table: TableName) {
    return this.client.from(table);
  }

  private async fetchRow(table: TableName, id: string): Promise<Row | null> {
    const { data, error } = await this.ask<Row>(this.from(table).select("*").eq("id", id).maybeSingle());
    if (error) throw new Refused(explain(error));
    return data;
  }

  // --- Sending ---------------------------------------------------------------

  /** The next change that can be sent, in order. Skips ones that wait on a refused change. */
  private nextOp(): Op | undefined {
    const stuckRows = new Set<string>();
    const now = Date.now();
    for (const op of this.db.ops) {
      const waitsOnParent = Object.entries(PARENTS).some(([f, t]) => typeof op.data[f] === "string" && stuckRows.has(`${t}/${op.data[f]}`));
      const key = `${op.table}/${op.rowId}`;
      if (stuckRows.has(key) || waitsOnParent || (op.error && (this.retryAt.get(op.seq)?.at ?? 0) > now)) {
        stuckRows.add(key);
        continue;
      }
      return op;
    }
    return undefined;
  }

  private async push() {
    for (let next = this.nextOp(); next; next = this.nextOp()) {
      const op = await this.db.claim(next.seq);
      if (!op) continue;
      try {
        await this.send(op);
        if (op.offline) this.offlineSent++;
        this.retryAt.delete(op.seq);
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        const tries = (this.retryAt.get(op.seq)?.tries ?? 0) + 1;
        this.retryAt.set(op.seq, { at: Date.now() + Math.min(3_600_000, 30_000 * 2 ** tries), tries });
        // It wasn't saved, so the next edit to the same item may be folded into it.
        await this.db.commit({ mapOps: (o) => (o.seq === op.seq ? { ...o, attempts: 0, error: e.message } : o) });
      }
    }
  }

  private async send(op: Op) {
    const ready = await this.sendImage(op);
    if (ready.kind === "insert") return this.sendInsert(ready, { ...ready.data });
    if (ready.kind === "update") return this.sendUpdate(ready);
    return this.sendDelete(ready);
  }

  /** Uploads the picture a change points to, then points every waiting change at its link. */
  private async sendImage(op: Op): Promise<Op> {
    const local = op.data.image_url;
    if (!isLocalImage(local)) return op;
    const image = await this.db.storage.image(localImageId(local));
    let url: string | null = null;
    if (image) {
      const res = await uploadImage(this.client, this.db.userId, image);
      if ("error" in res) {
        const { status } = res.error;
        if (status === 0) throw new Stop("network");
        if (status === 401 || status === 408 || status === 429 || status >= 500) throw new Stop("server");
        throw new Refused("The picture couldn't be uploaded.");
      }
      url = res.url;
    }
    const swap = (f: Fields): Fields => (f.image_url === local ? { ...f, image_url: url } : f);
    const map = (o: Op): Op =>
      o.table === op.table && o.rowId === op.rowId
        ? {
            ...o,
            data: swap(o.data),
            base: swap(o.base),
            full: swap(o.full) as Row,
            ...(o.removeImages ? { removeImages: o.removeImages.map((u) => (u === local && url ? url : u)) } : {}),
          }
        : o;
    await this.db.commit({ mapOps: map });
    return map(op);
  }

  private async sendInsert(op: Op, payload: Fields, conflicts: NewConflict[] = []): Promise<void> {
    const { table } = op;
    if (this.tracksEdits(table)) payload.edited_at = new Date(op.at).toISOString();
    for (let i = 0; i < 8; i++) {
      const sentAt = Date.now();
      const { data, error } = await this.ask<Row>(this.from(table).insert(payload).select().single());
      if (data) return this.confirm(op, data, { conflicts, sentAt });
      if (error?.code === "23505") {
        // Same id: an earlier try did arrive, only its answer got lost. Nothing is added twice.
        const mine = await this.fetchRow(table, op.rowId);
        if (mine) return op.shared ? this.fillShared(op, mine) : this.confirm(op, mine, { conflicts });
        const twin = await this.findByName(table, payload);
        if (twin) return this.join(op, twin, payload);
      }
      if (!(await this.repair(op, payload, error!, conflicts))) throw new Refused(explain(error!));
    }
    throw new Refused("The server didn't accept this change.");
  }

  /** The same habit was marked on another device for the same day: one row, not two. */
  private async fillShared(op: Op, server: Row) {
    if (op.at < editedAt(server)) return this.confirm(op, server);
    const want: Fields = { is_completed: op.data.is_completed ?? false, deleted_at: null };
    for (const f of Object.keys(want)) if (same(want[f], server[f])) delete want[f];
    if (Object.keys(want).length === 0) return this.confirm(op, server);
    if (want.is_completed) want.completed_at = op.data.completed_at;
    const { data, error } = await this.ask<Row>(this.from(op.table).update(want).eq("id", op.rowId).select().single());
    if (!data) throw new Refused(explain(error!));
    return this.confirm(op, data);
  }

  /** A group, habit, list or recurring task with this name was made on another device: use that one. */
  private async join(op: Op, twin: Row, payload: Fields) {
    const swap = this.db.replaceId(op.table, op.rowId, twin.id);
    await this.db.commit({
      ...swap,
      putRows: [...(swap.putRows ?? []), [op.table, twin]],
      dropOps: [op.seq],
      conflicts: [{ kind: "merged", table: op.table, rowId: twin.id, title: nameOf(op.table, twin) }],
    });
    // Keep details only this device had, like a target date.
    const extra: Fields = {};
    for (const [f, v] of Object.entries(payload)) {
      if (f in twin && twin[f] === null && v !== null && f !== "edited_at") extra[f] = v;
    }
    if (Object.keys(extra).length > 0) await this.db.update(op.table, twin.id, extra);
    if (payload.image_url && !extra.image_url) this.removeImages([String(payload.image_url)]);
  }

  private async sendUpdate(op: Op): Promise<void> {
    const { table, rowId } = op;
    for (let i = 0; i < 6; i++) {
      const server = await this.fetchRow(table, rowId);
      if (!server) return this.sendToMissing(op);

      const { data, conflicts } = resolveUpdate(op, server);
      if (Object.keys(data).length === 0) return this.confirm(op, server, { conflicts });
      const payload: Fields = { ...data };
      if ("edited_at" in server) {
        // Never earlier than the edit already there.
        const at = Math.max(op.at, (editedAt(server) || 0) + 1);
        payload.edited_at = new Date(at).toISOString();
      }
      for (let j = 0; j < 6; j++) {
        const sentAt = Date.now();
        let req = this.from(table).update(payload).eq("id", rowId);
        // Only if nobody changed it since we looked. Otherwise look again.
        if (server.updated_at) req = req.eq("updated_at", server.updated_at);
        const { data: rows, error } = await this.ask<Row[]>(req.select());
        if (rows?.[0]) return this.confirm(op, rows[0], { conflicts, sentAt });
        if (!error) break;
        if (!(await this.repair(op, payload, error, conflicts))) throw new Refused(explain(error));
        if (Object.keys(payload).every((f) => f === "edited_at")) return this.confirm(op, server, { conflicts });
      }
    }
    throw new Stop("server");
  }

  /** The row was deleted for good on another device while it was edited here. */
  private async sendToMissing(op: Op): Promise<void> {
    if (op.table === "profiles") throw new Refused("Your profile couldn't be found.");
    const about = { table: op.table, rowId: op.rowId, title: nameOf(op.table, op.full) };
    if (op.full.deleted_at) return this.forget(op);
    if (op.full.source === "google") return this.forget(op, [{ ...about, kind: "edit-dropped", winner: "other" }]);
    const { user_id: _u, updated_at: _t, edited_at: _e, deleted_at: _d, ...row } = op.full;
    void [_u, _t, _e, _d];
    return this.sendInsert(op, row, [{ ...about, kind: "restored", winner: "this" }]);
  }

  private async sendDelete(op: Op): Promise<void> {
    const { table, rowId } = op;
    for (let i = 0; i < 6; i++) {
      const server = await this.fetchRow(table, rowId);
      if (!server) return this.forget(op);
      if (keepDespiteDelete(op, server)) {
        return this.confirm({ ...op, removeImages: undefined }, server, {
          conflicts: [{ kind: "delete-skipped", table, rowId, title: nameOf(table, server), winner: "other" }],
        });
      }
      let req = this.from(table).delete().eq("id", rowId);
      if (server.updated_at) req = req.eq("updated_at", server.updated_at);
      const { data, error } = await this.ask<Array<{ id: string }>>(req.select("id"));
      if (error) throw new Refused(explain(error));
      if (data && data.length > 0) return this.forget(op);
    }
    throw new Stop("server");
  }

  /**
   * Adjusts a payload the database refused, when there's a safe way to:
   * a name that's taken, a link to something deleted, or a column that isn't there yet.
   */
  private async repair(op: Op, payload: Fields, error: DbError, conflicts: NewConflict[]): Promise<boolean> {
    const about = { table: op.table, rowId: op.rowId, title: nameOf(op.table, op.full) };
    if (error.code === "23505") {
      const f = UNIQUE_FIELD[op.table];
      if (!f || typeof payload[f] !== "string") return false;
      const taken = payload[f];
      const n = Number(/ \((\d+)\)$/.exec(taken)?.[1] ?? 1) + 1;
      payload[f] = `${taken.replace(/ \(\d+\)$/, "").slice(0, 44)} (${n})`;
      const said = conflicts.find((c) => c.kind === "renamed");
      if (said) said.kept = payload[f];
      else conflicts.push({ ...about, kind: "renamed", field: f, kept: payload[f] });
      return true;
    }
    if (error.code === "23503") {
      let fixed = false;
      for (const [f, parent] of Object.entries(PARENTS)) {
        if (typeof payload[f] !== "string" || (await this.fetchRow(parent, payload[f]))) continue;
        payload[f] = null;
        fixed = true;
      }
      return fixed;
    }
    if (error.code === "PGRST204") {
      const column = /'([^']+)' column/.exec(error.message ?? "")?.[1];
      if (!column || !(column in payload)) return false;
      if (payload[column] != null && !["edited_at", "habit_id", "list_task_id", "project_id"].includes(column)) {
        conflicts.push({ ...about, kind: "column-missing", field: column, lost: payload[column] });
      }
      delete payload[column];
      return true;
    }
    return false;
  }

  private async findByName(table: TableName, payload: Fields): Promise<Row | null> {
    const f = UNIQUE_FIELD[table];
    if (!f || typeof payload[f] !== "string") return null;
    const { data } = await this.ask<Row[]>(this.from(table).select("*").ilike(f, `%${escapeLike(payload[f].trim())}%`));
    return data?.find((r) => sameName(r[f], payload[f])) ?? null;
  }

  /** True when the table has edited_at (migration 0021). */
  private tracksEdits(table: TableName) {
    const id = this.db.baseIds(table)[0];
    return !!id && "edited_at" in this.db.baseRow(table, id)!;
  }

  /** The server has the change: save its row and remove the change from the queue, together. */
  private async confirm(op: Op, row: Row, opts: { conflicts?: NewConflict[]; sentAt?: number } = {}) {
    const c: Commit = { putRows: [[op.table, row]], dropOps: [op.seq], conflicts: opts.conflicts };
    const meta = opts.sentAt ? this.clock(row, opts.sentAt) : null;
    if (meta) c.meta = meta;
    await this.db.commit(c);
    if (op.removeImages) this.removeImages(op.removeImages.filter((u) => u !== row.image_url));
  }

  private async forget(op: Op, conflicts?: NewConflict[]) {
    await this.db.commit({ dropRows: [[op.table, op.rowId]], dropOps: [op.seq], conflicts });
    if (op.removeImages) this.removeImages(op.removeImages);
  }

  /** Deletes stored pictures nothing uses any more. A leftover file does no harm, so this isn't retried. */
  private removeImages(urls: string[]) {
    const paths = urls.map(storagePathOf).filter((p): p is string => !!p);
    if (paths.length > 0) void this.client.storage.from(WISHLIST_BUCKET).remove(paths).catch(() => {});
  }

  /** Learns how far off this device's clock is, so "which edit is newer" is fair across devices. */
  private clock(row: Row, sentAt: number): Meta | null {
    const now = Date.now();
    if (typeof row.updated_at !== "string" || now - sentAt > 5000) return null;
    const offset = Math.round(Date.parse(row.updated_at) - (sentAt + now) / 2);
    const fair = Math.abs(offset) < 3000 ? 0 : offset;
    return Math.abs(fair - this.db.meta.clockOffset) > 3000 ? { ...this.db.meta, clockOffset: fair } : null;
  }

  // --- Loading ---------------------------------------------------------------

  private async pull() {
    if (!this.db.isLoaded("tasks") && !this.db.nearbyLoaded) await this.pullNearby();
    const rest = this.wantRest || Date.now() - this.lastRest > REST_EVERY_MS;
    const [tasks, others] = await Promise.all([this.loadTasks(), rest ? this.loadRest() : null]);
    await this.store(others, tasks.rows, tasks.gone, {
      ...tasks.meta,
      lastSyncedAt: Date.now(),
      loaded: { ...this.db.meta.loaded, tasks: true },
    });
    if (rest) this.restLoaded();
  }

  /** First visit: everything but the tasks far from today, which are most of the data. */
  private async pullNearby() {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const [others, undated, nearby] = await Promise.all([
      this.loadRest(),
      this.loadAll("tasks", { live: true, undated: true }),
      this.loadAll("tasks", { live: true, dates: [day(-NEARBY_DAYS), day(NEARBY_DAYS)] }),
    ]);
    this.db.nearbyLoaded = true;
    await this.store(others, [...(undated ?? []), ...(nearby ?? [])], [], {});
    this.restLoaded();
  }

  private restLoaded() {
    this.wantRest = false;
    this.lastRest = Date.now();
  }

  /** Every table but tasks. Null for a table the database doesn't have yet. */
  private async loadRest() {
    const tables = TABLES.filter((t) => t !== "tasks");
    const rows = await Promise.all(tables.map((t) => this.loadAll(t)));
    return tables.map((table, i) => ({ table, rows: rows[i] }));
  }

  /** Saves what was loaded, touching only the rows that are different. */
  private async store(others: Awaited<ReturnType<SyncEngine["loadRest"]>> | null, tasks: Row[], gone: string[], patch: Partial<Meta>) {
    const before = this.db.meta;
    const meta: Meta = { ...before, ...patch };
    const putRows: Array<[TableName, Row]> = [];
    const dropRows: Array<[TableName, string]> = gone.map((id) => ["tasks", id]);
    const take = (table: TableName, rows: Row[]) => {
      for (const r of rows) {
        const have = this.db.baseRow(table, r.id);
        if (!have || JSON.stringify(have) !== JSON.stringify(r)) putRows.push([table, r]);
      }
    };
    take("tasks", tasks);
    if (others) {
      meta.loaded = { ...meta.loaded };
      meta.missing = {};
      for (const { table, rows } of others) {
        meta.loaded[table] = true;
        if (!rows) {
          meta.missing[table] = true;
          continue;
        }
        take(table, rows);
        const ids = new Set(rows.map((r) => r.id));
        this.db.baseIds(table).forEach((id) => !ids.has(id) && dropRows.push([table, id]));
      }
    }
    const sameTables = JSON.stringify([before.loaded, before.missing]) === JSON.stringify([meta.loaded, meta.missing]);
    if (putRows.length === 0 && dropRows.length === 0 && sameTables) await this.db.saveMeta(meta);
    else await this.db.commit({ putRows, dropRows, meta });
  }

  /** Every row of a table, or null when the table doesn't exist yet. */
  private async loadAll(table: TableName, narrow: Narrow = {}): Promise<Row[] | null> {
    const out: Row[] = [];
    for (;;) {
      // A new query for each page: the query builder changes itself as it's written to.
      let req = this.rowsQuery(table, narrow).order("id").limit(PAGE);
      if (out.length > 0) req = req.gt("id", out[out.length - 1].id);
      const { data, error } = await this.ask<Row[]>(req);
      if (error && MISSING_TABLE.includes(error.code ?? "")) return null;
      if (error || !data) throw new Stop("server");
      out.push(...data);
      if (data.length < PAGE) return out;
    }
  }

  private rowsQuery(table: TableName, narrow: Narrow) {
    let query = this.from(table).select("*");
    if (narrow.live) query = query.is("deleted_at", null);
    if (narrow.undated) query = query.is("scheduled_date", null);
    if (narrow.dates) query = query.gte("scheduled_date", narrow.dates[0]).lte("scheduled_date", narrow.dates[1]);
    return query;
  }

  /** Tasks changed since the last load, or every task the first time and once a day. */
  private async loadTasks(): Promise<{ rows: Row[]; gone: string[]; meta: Partial<Meta> }> {
    const { tasksCursor, tasksFullAt } = this.db.meta;
    const recent = (iso: unknown) => Date.now() - Date.parse(String(iso)) < 24 * 3_600_000;

    if (!tasksCursor || Date.now() - tasksFullAt > FULL_TASKS_MS) {
      // Note where "now" is first, so changes made while loading come with the next load.
      const newest = await this.ask<Row[]>(this.from("tasks").select("*").order("updated_at", { ascending: false }).limit(1));
      if (newest.error) throw new Stop("server");
      const rows: Row[] = [];
      for (;;) {
        let req = this.from("tasks").select("*").is("deleted_at", null).order("id").limit(PAGE);
        if (rows.length > 0) req = req.gt("id", rows[rows.length - 1].id);
        const { data, error } = await this.ask<Row[]>(req);
        if (error || !data) throw new Stop("server");
        rows.push(...data);
        if (data.length < PAGE) break;
      }
      const ids = new Set(rows.map((r) => r.id));
      const gone = this.db.baseIds("tasks").filter((id) => {
        const deletedAt = this.db.baseRow("tasks", id)!.deleted_at;
        // Recently deleted tasks stay a while, so Undo keeps working.
        return !ids.has(id) && !(deletedAt && recent(deletedAt));
      });
      return { rows, gone, meta: { tasksCursor: (newest.data?.[0]?.updated_at as string) ?? null, tasksFullAt: Date.now() } };
    }

    const rows: Row[] = [];
    // Look back a little: a change can become visible slightly after its time.
    const since = new Date(Date.parse(tasksCursor) - 60_000).toISOString();
    for (;;) {
      let req = this.from("tasks").select("*").order("updated_at").order("id").limit(PAGE);
      const last = rows[rows.length - 1];
      req = last
        ? req.or(`updated_at.gt."${last.updated_at}",and(updated_at.eq."${last.updated_at}",id.gt.${last.id})`)
        : req.gte("updated_at", since);
      const { data, error } = await this.ask<Row[]>(req);
      if (error || !data) throw new Stop("server");
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    const cursor = rows.length > 0 ? (rows[rows.length - 1].updated_at as string) : tasksCursor;
    return { rows, gone: [], meta: { tasksCursor: Date.parse(cursor) > Date.parse(tasksCursor) ? cursor : tasksCursor } };
  }
}
