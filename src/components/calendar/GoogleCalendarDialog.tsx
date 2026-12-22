"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import type { useGoogleCalendar } from "@/lib/use-google-calendar";

type Google = ReturnType<typeof useGoogleCalendar>;

/** "Synced 3 min ago". */
export function syncedLabel(iso: string | null): string {
  if (!iso) return "Not synced yet";
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 1) return "Synced just now";
  if (mins < 60) return `Synced ${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Synced ${hours} h ago`;
  return `Synced ${new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(new Date(iso))}`;
}

/** Connect Google Calendar, pick the calendars to import, sync, or disconnect. */
export function GoogleCalendarDialog({ open, onClose, google }: { open: boolean; onClose: () => void; google: Google }) {
  const { profile } = useApp();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const { connection, calendars, sync } = google;

  useEffect(() => {
    if (open) setConfirming(false);
  }, [open]);

  const syncNow = async () => {
    const err = await google.syncNow();
    toast(err ? { message: err, tone: "error" } : { message: "Google Calendar is up to date" });
  };

  const disconnect = async () => {
    setDisconnecting(true);
    const err = await google.disconnect();
    setDisconnecting(false);
    if (err) return toast({ message: err, tone: "error" });
    toast({ message: "Google Calendar disconnected" });
    onClose();
  };

  const stamp = (iso: string) =>
    new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: profile.timezone,
    }).format(new Date(iso));

  if (confirming) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="Disconnect Google Calendar?"
        description="Imported events that aren't done yet are removed from todaze. Completed ones stay as history. Nothing changes in your Google Calendar."
        footer={
          <>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="danger" loading={disconnecting} onClick={() => void disconnect()}>
              Disconnect
            </Button>
          </>
        }
      />
    );
  }

  if (!connection) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="Connect Google Calendar"
        description="Your Google Calendar events show up in todaze as tasks you can edit, complete or remove. todaze only reads your calendar: it never changes or deletes anything in Google."
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <a
              href="/api/google/connect"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-body font-medium text-on-primary hover:bg-primary-hover"
            >
              <GoogleMark />
              Connect Google Calendar
            </a>
          </>
        }
      />
    );
  }

  const needsReconnect = connection.last_sync_error?.includes("Reconnect");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Connected calendars"
      footer={
        <>
          <Button variant="ghost" className="mr-auto !text-error" onClick={() => setConfirming(true)}>
            Disconnect
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="flex max-h-[60dvh] flex-col gap-4 overflow-y-auto">
        <div className="flex items-start gap-3 rounded-md border border-border p-3">
          <GoogleMark className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium">{connection.google_email ?? "Google account"}</p>
            <p className="text-secondary text-text-secondary">
              Connected {stamp(connection.connected_at)}
              <br />
              {sync === "syncing" ? "Syncing…" : syncedLabel(connection.last_synced_at)}
              {connection.last_synced_at && sync !== "syncing" && ` (${stamp(connection.last_synced_at)})`}
            </p>
            {connection.last_sync_error && (
              <p role="alert" className="mt-1 text-secondary text-error">
                {connection.last_sync_error}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {needsReconnect ? (
            <a
              href="/api/google/connect"
              className="relative tap inline-flex h-8 items-center gap-2 rounded-md bg-primary px-3 text-secondary font-medium text-on-primary hover:bg-primary-hover"
            >
              Reconnect Google Calendar
            </a>
          ) : (
            <Button size="sm" loading={sync === "syncing"} onClick={() => void syncNow()}>
              {sync !== "syncing" && <RefreshCw className="size-4" aria-hidden />}
              Sync now
            </Button>
          )}
        </div>

        <fieldset>
          <legend className="text-label text-text-secondary">Calendars to import</legend>
          {calendars.length === 0 ? (
            <p className="mt-2 text-secondary text-text-secondary">No calendars found yet. Try syncing.</p>
          ) : (
            <ul className="mt-1">
              {calendars.map((c) => (
                <li key={c.calendar_id}>
                  <label className="flex min-h-touch cursor-pointer items-center gap-3 rounded-md px-1 hover:bg-hover">
                    <input
                      type="checkbox"
                      checked={c.selected}
                      disabled={sync === "syncing"}
                      onChange={async (e) => {
                        const err = await google.setSelected(c.calendar_id, e.target.checked);
                        if (err) toast({ message: err, tone: "error" });
                      }}
                      className="size-4 accent-primary"
                    />
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: c.color ?? "var(--color-border-strong)" }}
                    />
                    <span className="min-w-0 flex-1 truncate text-body">{c.summary}</span>
                    {c.is_primary && <span className="shrink-0 text-label text-text-secondary">Main</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-secondary text-text-secondary">
            Events from the last 30 days and the next 6 months are imported. Changes in Google Calendar show up in todaze
            on the next sync.
          </p>
        </fieldset>
      </div>
    </Dialog>
  );
}
