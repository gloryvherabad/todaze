"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "./app-context";
import type { GoogleCalendar, GoogleConnection } from "./types";

/** Sync on its own when the last sync is older than this. */
const STALE_MS = 5 * 60_000;
/** While the calendar is open, sync this often. */
const INTERVAL_MS = 10 * 60_000;

export type SyncState = "idle" | "syncing";

/** The connection as last seen, so the calendar still knows about it offline. */
const CONNECTION_KEY = "todaze.google";
function readConnection(): GoogleConnection | null {
  try {
    return JSON.parse(localStorage.getItem(CONNECTION_KEY) ?? "null") as GoogleConnection | null;
  } catch {
    return null;
  }
}
function saveConnection(c: GoogleConnection | null) {
  if (c) localStorage.setItem(CONNECTION_KEY, JSON.stringify(c));
  else localStorage.removeItem(CONNECTION_KEY);
}

/**
 * The person's Google Calendar connection: status, calendars to import, and
 * sync / disconnect. `onSynced` runs after each sync so the calendar reloads.
 */
export function useGoogleCalendar(onSynced: () => void) {
  const { supabase } = useApp();
  const [loading, setLoading] = useState(true);
  /** false when migration 0013 hasn't been run yet. */
  const [available, setAvailable] = useState(true);
  const [connection, setConnection] = useState<GoogleConnection | null>(null);
  const [calendars, setCalendars] = useState<GoogleCalendar[]>([]);
  const [sync, setSync] = useState<SyncState>("idle");
  const syncingRef = useRef(false);
  const onSyncedRef = useRef(onSynced);
  onSyncedRef.current = onSynced;

  const load = useCallback(async () => {
    const [{ data, error }, { data: cals }] = await Promise.all([
      supabase.rpc("google_connection"),
      supabase.from("google_calendars").select("*").order("is_primary", { ascending: false }).order("summary"),
    ]);
    setLoading(false);
    if (error && !error.code) {
      // Offline or unreachable: keep showing the connection as it was last seen.
      const last = readConnection();
      if (last) setConnection((c) => c ?? last);
      return null;
    }
    if (error) {
      // PGRST202 / 42883: the function doesn't exist yet.
      if (error.code === "PGRST202" || error.code === "42883") setAvailable(false);
      return null;
    }
    const conn = ((data as GoogleConnection[] | null) ?? [])[0] ?? null;
    setConnection(conn);
    saveConnection(conn);
    setCalendars((cals ?? []) as GoogleCalendar[]);
    return conn;
  }, [supabase]);

  /** Returns an error message, or null when it worked. */
  const syncNow = useCallback(async (): Promise<string | null> => {
    if (syncingRef.current) return null;
    if (!navigator.onLine) return "Google Calendar needs the internet. Events already loaded stay in todaze.";
    syncingRef.current = true;
    setSync("syncing");
    let error: string | null = null;
    try {
      const res = await fetch("/api/google/sync", { method: "POST" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        error = body?.error ?? "Couldn't sync with Google Calendar. Try again in a moment.";
      }
    } catch {
      error = "Couldn't reach todaze. Check your connection and try again.";
    }
    syncingRef.current = false;
    setSync("idle");
    await load();
    onSyncedRef.current();
    return error;
  }, [load]);

  /** Switches a calendar on or off, then syncs so its events appear or go. */
  const setSelected = useCallback(
    async (calendarId: string, selected: boolean): Promise<string | null> => {
      setCalendars((cs) => cs.map((c) => (c.calendar_id === calendarId ? { ...c, selected } : c)));
      const { error } = await supabase.from("google_calendars").update({ selected }).eq("calendar_id", calendarId);
      if (error) {
        setCalendars((cs) => cs.map((c) => (c.calendar_id === calendarId ? { ...c, selected: !selected } : c)));
        return "Couldn't save that change. Try again.";
      }
      return syncNow();
    },
    [supabase, syncNow],
  );

  const disconnect = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch("/api/google/disconnect", { method: "POST" });
      if (!res.ok) return "Couldn't disconnect. Try again.";
    } catch {
      return "Couldn't reach todaze. Check your connection and try again.";
    }
    setConnection(null);
    saveConnection(null);
    setCalendars([]);
    onSyncedRef.current();
    return null;
  }, []);

  // Load, then sync if it's been a while; keep syncing while the page is open.
  useEffect(() => {
    let stopped = false;
    const maybeSync = async () => {
      if (!navigator.onLine) return void (await load());
      const conn = await load();
      if (stopped || !conn || conn.last_sync_error?.includes("Reconnect")) return;
      const last = conn.last_synced_at ? Date.parse(conn.last_synced_at) : 0;
      if (Date.now() - last > STALE_MS) await syncNow();
    };
    void maybeSync();
    const id = setInterval(() => document.visibilityState === "visible" && void maybeSync(), INTERVAL_MS);
    const onVisible = () => document.visibilityState === "visible" && void maybeSync();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      window.removeEventListener("online", onVisible);
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, syncNow]);

  return { loading, available, connection, calendars, sync, syncNow, setSelected, disconnect };
}
