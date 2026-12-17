/**
 * One-way import from Google Calendar into todaze tasks. Server only.
 *
 * - Each Google event becomes one task, found again by (calendar id, event id).
 * - A task field is only overwritten when Google changed it since the last
 *   sync, so edits made in todaze stay until the event changes in Google.
 * - Cancelled or deleted events, and events of calendars that are switched
 *   off, are removed from todaze. Completed tasks are never removed.
 * - Nothing is ever written to Google.
 */
import type { AdminClient } from "@/lib/supabase/admin";
import { addDays, todayIn } from "@/lib/dates";
import { GoogleAuthError, refreshAccessToken } from "./oauth";

const API = "https://www.googleapis.com/calendar/v3";
/** Events are imported from this many days back... */
const PAST_DAYS = 30;
/** ...to this many days ahead. */
const FUTURE_DAYS = 180;

export type SyncResult = { added: number; updated: number; removed: number };

type Account = {
  user_id: string;
  refresh_token: string;
  access_token: string | null;
  access_token_expires_at: string | null;
};

type GoogleEvent = {
  id: string;
  status?: "confirmed" | "tentative" | "cancelled";
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  eventType?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  attendees?: Array<{ self?: boolean; responseStatus?: string }>;
};

/** What Google says about an event, in todaze's terms. */
type Snapshot = {
  title: string;
  description: string | null;
  date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  /** Set when sync (not the person) removed the task, so it can come back. */
  removed_by_sync?: boolean;
};

type ExistingTask = {
  id: string;
  google_calendar_id: string;
  google_event_id: string;
  deleted_at: string | null;
  is_completed: boolean;
  google_snapshot: Snapshot | null;
};

const FIELDS: Array<[keyof Snapshot, string]> = [
  ["title", "title"],
  ["description", "description"],
  ["date", "scheduled_date"],
  ["start_time", "start_time"],
  ["end_time", "end_time"],
  ["location", "location"],
];

/** A valid access token, refreshed and saved when it is about to expire. */
async function accessToken(admin: AdminClient, account: Account): Promise<string> {
  const expires = account.access_token_expires_at ? Date.parse(account.access_token_expires_at) : 0;
  if (account.access_token && expires - Date.now() > 60_000) return account.access_token;

  const t = await refreshAccessToken(account.refresh_token);
  const expiresAt = new Date(Date.now() + t.expires_in * 1000).toISOString();
  await admin
    .from("google_accounts")
    .update({
      access_token: t.access_token,
      access_token_expires_at: expiresAt,
      ...(t.refresh_token ? { refresh_token: t.refresh_token } : {}),
    })
    .eq("user_id", account.user_id);
  return t.access_token;
}

async function googleGet<T>(token: string, path: string, params: Record<string, string> = {}): Promise<T | null> {
  const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (res.status === 401) throw new GoogleAuthError("Google access was revoked.", true);
  // The calendar was deleted or unshared.
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw new Error(`Google Calendar answered ${res.status}.`);
  return (await res.json()) as T;
}

/** Updates the saved list of calendars. On first connect, the main calendar is switched on. */
export async function refreshCalendarList(admin: AdminClient, userId: string, token: string, firstTime = false) {
  type Entry = { id: string; summary?: string; summaryOverride?: string; backgroundColor?: string; primary?: boolean };
  const entries: Entry[] = [];
  let pageToken: string | undefined;
  for (let i = 0; i < 5; i++) {
    const page = await googleGet<{ items?: Entry[]; nextPageToken?: string }>(token, "/users/me/calendarList", {
      minAccessRole: "reader",
      maxResults: "250",
      ...(pageToken ? { pageToken } : {}),
    });
    entries.push(...(page?.items ?? []));
    pageToken = page?.nextPageToken;
    if (!pageToken) break;
  }

  const { data: saved } = await admin.from("google_calendars").select("calendar_id, selected").eq("user_id", userId);
  const wasSelected = new Map((saved ?? []).map((c) => [c.calendar_id as string, c.selected as boolean]));

  if (entries.length > 0) {
    const { error } = await admin.from("google_calendars").upsert(
      entries.map((e) => ({
        user_id: userId,
        calendar_id: e.id,
        summary: (e.summaryOverride || e.summary || e.id).slice(0, 200),
        color: e.backgroundColor ?? null,
        is_primary: !!e.primary,
        selected: wasSelected.get(e.id) ?? (firstTime && !!e.primary),
      })),
      { onConflict: "user_id,calendar_id" },
    );
    if (error) throw new Error("Couldn't save your calendar list.");
  }
  const gone = [...wasSelected.keys()].filter((id) => !entries.some((e) => e.id === id));
  if (gone.length > 0) await admin.from("google_calendars").delete().eq("user_id", userId).in("calendar_id", gone);
}

function dateIn(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function timeIn(d: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

/** Google descriptions can hold simple HTML. Keep the text and line breaks. */
function plainText(html: string | undefined, max: number): string | null {
  if (!html) return null;
  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text ? text.slice(0, max) : null;
}

function toSnapshot(e: GoogleEvent, timeZone: string): Snapshot | null {
  let date: string;
  let start: string | null = null;
  let end: string | null = null;
  if (e.start?.dateTime) {
    const s = new Date(e.start.dateTime);
    date = dateIn(s, timeZone);
    start = timeIn(s, timeZone);
    if (e.end?.dateTime) {
      const en = new Date(e.end.dateTime);
      // Only keep an end time on the same day.
      if (dateIn(en, timeZone) === date) end = timeIn(en, timeZone);
    }
  } else if (e.start?.date) {
    date = e.start.date;
  } else {
    return null;
  }
  return {
    title: (e.summary?.trim() || "(No title)").slice(0, 500),
    description: plainText(e.description, 8000),
    date,
    start_time: start,
    end_time: end,
    location: e.location?.trim().slice(0, 1000) || null,
  };
}

/** Postgres returns times as "HH:MM:SS"; snapshots use "HH:MM". */
const same = (a: unknown, b: unknown) =>
  (typeof a === "string" ? a.replace(/^(\d\d:\d\d):00$/, "$1") : a ?? null) ===
  (typeof b === "string" ? b.replace(/^(\d\d:\d\d):00$/, "$1") : b ?? null);

/** Events that shouldn't show up as tasks. */
function isGone(e: GoogleEvent) {
  return (
    e.status === "cancelled" ||
    e.eventType === "workingLocation" ||
    !!e.attendees?.some((a) => a.self && a.responseStatus === "declined")
  );
}

async function allGoogleTasks(admin: AdminClient, userId: string): Promise<ExistingTask[]> {
  const out: ExistingTask[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin
      .from("tasks")
      .select("id, google_calendar_id, google_event_id, deleted_at, is_completed, google_snapshot")
      .eq("user_id", userId)
      .eq("source", "google")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error("Couldn't read your imported events.");
    out.push(...(data as ExistingTask[]));
    if (!data || data.length < 1000) return out;
  }
}

/** Imports the selected calendars for one user. */
export async function syncUser(admin: AdminClient, userId: string, opts: { firstTime?: boolean } = {}): Promise<SyncResult> {
  const { data: account } = await admin
    .from("google_accounts")
    .select("user_id, refresh_token, access_token, access_token_expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (!account) throw new GoogleAuthError("Google Calendar isn't connected.", true);

  try {
    const result = await runSync(admin, account as Account, !!opts.firstTime);
    await admin
      .from("google_accounts")
      .update({ last_synced_at: new Date().toISOString(), last_sync_error: null })
      .eq("user_id", userId);
    return result;
  } catch (err) {
    const message =
      err instanceof GoogleAuthError && err.reconnect
        ? "Google stopped giving todaze access. Reconnect Google Calendar."
        : "The last sync didn't finish. It will try again.";
    await admin.from("google_accounts").update({ last_sync_error: message }).eq("user_id", userId);
    throw err;
  }
}

async function runSync(admin: AdminClient, account: Account, firstTime: boolean): Promise<SyncResult> {
  const userId = account.user_id;
  const token = await accessToken(admin, account);
  await refreshCalendarList(admin, userId, token, firstTime);

  const { data: profile } = await admin.from("profiles").select("timezone").eq("id", userId).single();
  const timeZone = (profile?.timezone as string | undefined) || "UTC";
  const today = todayIn(timeZone);
  const from = addDays(today, -PAST_DAYS);
  const to = addDays(today, FUTURE_DAYS);
  // A day of slack on each side for timezones; dates are checked again below.
  const timeMin = new Date(Date.parse(`${addDays(from, -1)}T00:00:00Z`)).toISOString();
  const timeMax = new Date(Date.parse(`${addDays(to, 2)}T00:00:00Z`)).toISOString();

  const { data: calendars } = await admin.from("google_calendars").select("calendar_id, selected").eq("user_id", userId);
  const selected = new Set((calendars ?? []).filter((c) => c.selected).map((c) => c.calendar_id as string));

  const existing = await allGoogleTasks(admin, userId);
  const byKey = new Map(existing.map((t) => [`${t.google_calendar_id}\n${t.google_event_id}`, t]));
  const seen = new Set<string>();
  const fetched = new Set<string>();
  const inserts: Record<string, unknown>[] = [];
  const updates: Array<{ id: string; patch: Record<string, unknown> }> = [];
  const now = new Date().toISOString();
  const removePatch = (t: ExistingTask) => ({
    deleted_at: now,
    google_snapshot: { ...(t.google_snapshot ?? {}), removed_by_sync: true },
  });

  for (const calendarId of selected) {
    const events: GoogleEvent[] = [];
    let pageToken: string | undefined;
    let missing = false;
    for (let i = 0; i < 10; i++) {
      const page = await googleGet<{ items?: GoogleEvent[]; nextPageToken?: string }>(
        token,
        `/calendars/${encodeURIComponent(calendarId)}/events`,
        {
          singleEvents: "true",
          showDeleted: "true",
          orderBy: "startTime",
          maxResults: "2500",
          timeMin,
          timeMax,
          ...(pageToken ? { pageToken } : {}),
        },
      );
      if (!page) {
        missing = true;
        break;
      }
      events.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
      if (!pageToken) break;
    }
    if (missing) continue;
    fetched.add(calendarId);

    for (const e of events) {
      const key = `${calendarId}\n${e.id}`;
      const task = byKey.get(key);
      const snap = isGone(e) ? null : toSnapshot(e, timeZone);

      if (!snap) {
        if (task && !task.deleted_at && !task.is_completed) updates.push({ id: task.id, patch: removePatch(task) });
        if (task) seen.add(key);
        continue;
      }
      seen.add(key);

      if (!task) {
        inserts.push({
          user_id: userId,
          source: "google",
          title: snap.title,
          description: snap.description,
          scheduled_date: snap.date,
          start_time: snap.start_time,
          end_time: snap.end_time,
          location: snap.location,
          google_calendar_id: calendarId,
          google_event_id: e.id,
          google_event_url: e.htmlLink ?? null,
          google_snapshot: snap,
        });
        continue;
      }

      const old = task.google_snapshot;
      const patch: Record<string, unknown> = {};
      for (const [field, column] of FIELDS) {
        if (!old || !same(old[field], snap[field])) patch[column] = snap[field];
      }
      // Removed by sync earlier (e.g. calendar switched off), and back now.
      if (task.deleted_at && old?.removed_by_sync) patch.deleted_at = null;
      const snapshotChanged = !old || FIELDS.some(([f]) => !same(old[f], snap[f])) || !!old.removed_by_sync;
      if (Object.keys(patch).length > 0 || snapshotChanged) {
        updates.push({ id: task.id, patch: { ...patch, google_event_url: e.htmlLink ?? null, google_snapshot: snap } });
      }
    }
  }

  // Events that disappeared from Google, and calendars that were switched off.
  for (const t of existing) {
    if (t.deleted_at || t.is_completed) continue;
    const key = `${t.google_calendar_id}\n${t.google_event_id}`;
    if (seen.has(key)) continue;
    const calendarOff = !selected.has(t.google_calendar_id);
    const date = t.google_snapshot?.date;
    const deletedInGoogle = fetched.has(t.google_calendar_id) && !!date && date >= from && date <= to;
    if (calendarOff || deletedInGoogle) updates.push({ id: t.id, patch: removePatch(t) });
  }

  let added = 0;
  if (inserts.length > 0) {
    const { error } = await admin.from("tasks").insert(inserts);
    if (!error) added = inserts.length;
    else {
      // Another sync may have added some of them already: add the rest one by one.
      for (const row of inserts) {
        const { error: e } = await admin.from("tasks").insert(row);
        if (!e) added++;
        else if (e.code !== "23505") throw new Error("Couldn't add imported events.");
      }
    }
  }

  let updated = 0;
  let removed = 0;
  for (const u of updates) {
    const { error } = await admin.from("tasks").update(u.patch).eq("id", u.id).eq("user_id", userId);
    if (error) throw new Error("Couldn't update imported events.");
    if (u.patch.deleted_at) removed++;
    else updated++;
  }

  return { added, updated, removed };
}
