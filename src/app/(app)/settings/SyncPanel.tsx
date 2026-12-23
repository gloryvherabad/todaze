"use client";

import { useState, useSyncExternalStore } from "react";
import { RefreshCw } from "lucide-react";
import { describeSync } from "@/components/layout/SyncIndicator";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useApp, useSyncStatus } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import type { LocalDb } from "@/lib/offline/local-db";
import type { Conflict, Op, TableName } from "@/lib/offline/types";
import { formatTimeOfDay } from "@/lib/time";
import type { Category, Project } from "@/lib/types";

const THING: Record<TableName, string> = {
  tasks: "Task",
  categories: "Group",
  habits: "Habit",
  list_tasks: "Checklist item",
  projects: "Goal",
  wishlist_items: "Wishlist item",
  profiles: "Settings",
};
const FIELD: Record<string, string> = {
  title: "name",
  name: "name",
  item_name: "name",
  scheduled_date: "date",
  start_time: "time",
  end_time: "end time",
  category_id: "group",
  project_id: "goal",
  is_completed: "done or not",
  target_date: "target date",
  image_url: "image",
  product_url: "link",
  week_starts_on: "first day of the week",
  status: "status",
};
const ACTION: Record<Op["kind"], string> = { insert: "Add", update: "Edit", delete: "Delete" };

/** A value the way it reads on screen. */
function show(db: LocalDb, field: string | undefined, v: unknown): string {
  if (v === null || v === undefined || v === "") return "none";
  if (field === "category_id") return db.get<Category>("categories", String(v))?.name ?? "a deleted group";
  if (field === "project_id") return db.get<Project>("projects", String(v))?.name ?? "a deleted goal";
  if (field === "is_completed") return v ? "done" : "not done";
  if (field === "image_url") return "an image";
  if (field === "start_time" || field === "end_time") return formatTimeOfDay(String(v));
  if (field === "week_starts_on") return v === 0 ? "Sunday" : "Monday";
  return `“${String(v)}”`;
}

function explain(db: LocalDb, c: Conflict): string {
  const field = FIELD[c.field ?? ""] ?? c.field?.replaceAll("_", " ") ?? "";
  switch (c.kind) {
    case "field":
      return `The ${field} was changed in two places. Kept the newer one: ${show(db, c.field, c.kept)}. The other was ${show(db, c.field, c.lost)}.`;
    case "restored":
      return "It was deleted on another device, but you edited it here, so it was kept.";
    case "delete-skipped":
      return "You deleted it here, but it was edited later on another device. It was kept.";
    case "edit-dropped":
      return c.field
        ? `It was deleted on another device, so your edit to the ${field} (${show(db, c.field, c.lost)}) wasn't used.`
        : "It was deleted on another device, so your edit wasn't used.";
    case "merged":
      return "It was added on two devices with the same name. They're now one.";
    case "renamed":
      return `That name was already taken, so this one is now ${show(db, c.field, c.kept)}.`;
    case "column-missing":
      return `The ${field} couldn't be saved until the latest database update is run in Supabase.`;
  }
}

/** Connection, sync status, changes that couldn't sync, and changes made in two places. */
export function SyncPanel() {
  const { db, sync } = useApp();
  const toast = useToast();
  const status = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const [discarding, setDiscarding] = useState<Op | null>(null);
  const ops = useSyncExternalStore(db.subscribe, () => db.ops, () => db.ops);
  const conflicts = useSyncExternalStore(db.subscribe, () => db.conflicts, () => db.conflicts);
  const refused = ops.filter((o) => o.error);
  const view = describeSync(status);
  const Icon = view.icon;

  const syncNow = async () => {
    setBusy(true);
    const ok = await sync.retry();
    setBusy(false);
    if (ok && db.ops.length === 0) toast({ message: "Everything is synced" });
  };

  const takeOther = async (c: Conflict) => {
    const ok = await db.restore(c);
    toast(ok ? { message: "Changed to the other version" } : { message: "Couldn't bring that back. The item may be gone.", tone: "error" });
  };

  return (
    <section id="sync" aria-labelledby="sync-heading" className="mb-10 scroll-mt-20">
      <h2 id="sync-heading" className="mb-2 text-subheading">Sync</h2>
      <div className="flex items-center justify-between gap-4 border-b border-border py-4">
        <div className="flex min-w-0 items-start gap-3">
          <Icon
            className={cn("mt-0.5 size-5 shrink-0", view.tone === "error" ? "text-error" : "text-text-secondary", view.spin && "motion-safe:animate-spin")}
            aria-hidden
          />
          <div className="min-w-0">
            <p className="text-body font-medium">{status.online && view.label === "Synced" ? "Online · Synced" : view.label}</p>
            <p className="text-secondary text-text-secondary">{view.detail}</p>
            {status.lastSyncedAt !== null && (
              <p className="text-secondary text-text-secondary">
                Last synced{" "}
                {new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(status.lastSyncedAt)}
              </p>
            )}
          </div>
        </div>
        <Button size="sm" loading={busy} disabled={!status.online} onClick={() => void syncNow()}>
          {!busy && <RefreshCw className="size-4" aria-hidden />}
          Sync now
        </Button>
      </div>
      {!status.durable && (
        <p role="alert" className="mt-3 text-secondary text-error">
          This browser doesn&apos;t allow saving on the device (private browsing does this). Offline changes are lost if you close the app before they sync.
        </p>
      )}

      {refused.length > 0 && (
        <>
          <h3 className="mt-5 text-body font-medium">Couldn&apos;t sync</h3>
          <p className="text-secondary text-text-secondary">These are kept on this device and tried again. Editing the item can also fix it.</p>
          <ul>
            {refused.map((o) => (
              <li key={o.seq} className="flex items-center justify-between gap-3 border-b border-border py-3">
                <div className="min-w-0">
                  <p className="truncate text-body">
                    {ACTION[o.kind]} {THING[o.table].toLowerCase()} “{db.title(o)}”
                  </p>
                  <p className="text-secondary text-error">{o.error}</p>
                </div>
                <Button size="sm" onClick={() => setDiscarding(o)}>
                  Discard
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      {conflicts.length > 0 && (
        <>
          <div className="mt-5 flex items-center justify-between gap-3">
            <h3 className="text-body font-medium">Changed in two places</h3>
            <Button size="sm" variant="ghost" onClick={() => void db.dismiss(conflicts.map((c) => c.id))}>
              Clear all
            </Button>
          </div>
          <ul>
            {[...conflicts].reverse().map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-b border-border py-3 max-sm:flex-col max-sm:items-start">
                <div className="min-w-0">
                  <p className="text-body break-words">
                    {THING[c.table]} “{c.title}”
                  </p>
                  <p className="text-secondary break-words text-text-secondary">{explain(db, c)}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {(c.kind === "field" || (c.kind === "edit-dropped" && c.field)) && (
                    <Button size="sm" onClick={() => void takeOther(c)}>
                      {c.kind === "field" ? "Use the other" : "Bring back"}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => void db.dismiss([c.id])}>
                    Dismiss
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog
        open={discarding !== null}
        onClose={() => setDiscarding(null)}
        title="Discard this change?"
        description={discarding ? `“${db.title(discarding)}” goes back to how it is in your account. You can't undo this.` : undefined}
        footer={
          <>
            <Button onClick={() => setDiscarding(null)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (discarding) void db.discard(discarding);
                setDiscarding(null);
              }}
            >
              Discard change
            </Button>
          </>
        }
      />
    </section>
  );
}
