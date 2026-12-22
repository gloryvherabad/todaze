"use client";

import Link from "next/link";
import { CircleCheck, CloudOff, CloudUpload, RefreshCw, TriangleAlert, type LucideIcon } from "lucide-react";
import { useSyncStatus } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import type { SyncStatus } from "@/lib/offline/sync";

export type SyncView = { icon: LucideIcon; label: string; detail: string; tone: "ok" | "waiting" | "error"; spin?: boolean };

const changes = (n: number) => `${n} ${n === 1 ? "change" : "changes"}`;

/** One icon and a few words for where the sync is. */
export function describeSync(s: SyncStatus): SyncView {
  if (!s.online) {
    return {
      icon: CloudOff,
      label: "Offline",
      detail: s.pending > 0 ? `${changes(s.pending)} saved on this device. They sync when you're back online.` : "You can keep working. Changes are saved on this device.",
      tone: "waiting",
    };
  }
  if (s.failed > 0) {
    return { icon: TriangleAlert, label: "Sync failed", detail: `${changes(s.failed)} couldn't be saved. Nothing is lost.`, tone: "error" };
  }
  if (s.syncing && s.pending > 0) return { icon: RefreshCw, label: "Syncing", detail: `Sending ${changes(s.pending)}.`, tone: "waiting", spin: true };
  if (s.trouble) {
    return { icon: TriangleAlert, label: "Sync failed", detail: "The server didn't answer. Trying again shortly.", tone: "error" };
  }
  if (s.pending > 0) return { icon: CloudUpload, label: "Pending sync", detail: `${changes(s.pending)} waiting to sync.`, tone: "waiting" };
  if (s.lastSyncedAt === null) return { icon: RefreshCw, label: "Syncing", detail: "Loading your data.", tone: "waiting", spin: true };
  return { icon: CircleCheck, label: "Synced", detail: "Everything is saved to your account.", tone: "ok" };
}

/** Connection and sync status, always in view. Opens the details in Settings. */
export function SyncIndicator({ place, quiet = false }: { place: "sidebar" | "header"; quiet?: boolean }) {
  const status = useSyncStatus();
  const view = describeSync(status);
  // "quiet" (phone headers) hides the icon while everything is synced, and shows it when something needs attention.
  if (quiet && view.tone === "ok") return null;
  const Icon = view.icon;
  const count = status.pending > 0 ? ` (${status.pending})` : "";
  const full = `${status.online ? "Online" : "Offline"}. ${view.label}. ${view.detail}`;
  const icon = <Icon className={cn("size-4 shrink-0", view.spin && "motion-safe:animate-spin")} aria-hidden />;
  const color = view.tone === "error" ? "text-error" : "text-text-secondary";

  return (
    <>
      <Link
        href="/settings#sync"
        aria-label={full}
        title={view.detail}
        className={cn(
          "flex items-center gap-2 rounded-md text-secondary hover:bg-hover",
          color,
          place === "sidebar" ? "mb-1 h-9 pointer-coarse:h-touch px-2.5 max-lg:justify-center" : "h-touch min-w-touch justify-center px-2",
        )}
      >
        {icon}
        {place === "sidebar" ? (
          <span className="truncate max-lg:hidden">
            {status.online && view.label === "Synced" ? "Online · Synced" : view.label}
            {count}
          </span>
        ) : (
          // On phones the words show only when there's something to know.
          view.tone !== "ok" && (
            <span className="truncate">
              {view.label}
              {count}
            </span>
          )
        )}
      </Link>
      {place === "sidebar" && (
        <span role="status" className="sr-only">
          {status.online ? "" : "You're offline. Changes are saved on this device."}
        </span>
      )}
    </>
  );
}
