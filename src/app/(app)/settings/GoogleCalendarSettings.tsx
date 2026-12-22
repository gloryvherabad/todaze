"use client";

import { useState } from "react";
import { RefreshCw, Settings2 } from "lucide-react";
import { GoogleCalendarDialog, syncedLabel } from "@/components/calendar/GoogleCalendarDialog";
import { Button } from "@/components/ui/Button";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { useGoogleCalendar } from "@/lib/use-google-calendar";

/**
 * Shown once Google Calendar is connected: when it last synced, sync now, and
 * choose which calendars come in (the dialog also disconnects).
 */
export function GoogleCalendarSettings() {
  const { sync } = useApp();
  const toast = useToast();
  const [managing, setManaging] = useState(false);
  const google = useGoogleCalendar(() => void sync.sync());
  const { connection } = google;
  if (!connection) return null;

  const syncing = google.sync === "syncing";
  const syncNow = async () => {
    const err = await google.syncNow();
    toast(err ? { message: err, tone: "error" } : { message: "Google Calendar is up to date" });
  };

  return (
    <section aria-labelledby="google-heading" className="mb-10">
      <h2 id="google-heading" className="mb-2 text-subheading">
        Google Calendar
      </h2>
      <div className="flex flex-col gap-3 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <GoogleMark className="size-5 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-body font-medium">{connection.google_email ?? "Connected"}</p>
            <p className={connection.last_sync_error ? "text-secondary text-error" : "text-secondary text-text-secondary"}>
              {connection.last_sync_error ?? (syncing ? "Syncing…" : syncedLabel(connection.last_synced_at))}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" disabled={syncing} onClick={() => void syncNow()}>
            <RefreshCw className={cn("size-4", syncing && "motion-safe:animate-spin")} aria-hidden />
            Sync now
          </Button>
          <Button size="sm" onClick={() => setManaging(true)}>
            <Settings2 className="size-4" aria-hidden />
            Calendars
          </Button>
        </div>
      </div>
      <GoogleCalendarDialog open={managing} onClose={() => setManaging(false)} google={google} />
    </section>
  );
}
