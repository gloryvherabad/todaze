"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { TaskSuggestion } from "@/components/ui/SlashMenu";
import { useToast } from "@/components/ui/Toast";
import { StartScreen, type StartState } from "@/components/layout/StartScreen";
import { createClient } from "@/lib/supabase/client";
import { todayIn, type ISODate } from "@/lib/dates";
import { readLocal } from "@/lib/local-store";
import { isPendingAccount } from "@/lib/new-account";
import { LocalDb } from "@/lib/offline/local-db";
import { SyncEngine, type SyncStatus } from "@/lib/offline/sync";
import { withinLimit } from "@/lib/time-limit";
import type { Category, Habit, ListTask, Profile, Project, Task } from "@/lib/types";

type AppContextValue = {
  /** For things that only work online (Google Calendar). App data goes through `db`. */
  supabase: SupabaseClient;
  /** The app's data on this device. Read and write here; it syncs by itself. */
  db: LocalDb;
  sync: SyncEngine;
  profile: Profile;
  categories: Category[];
  habits: Habit[];
  /** The person's lists (the `projects` table), newest first. */
  projects: Project[];
  /** Today's date in the user's timezone. Updates at midnight. */
  today: ISODate;
  /** Titles of tasks added before, newest first, one per title. Used by the "/" menu. */
  loadSuggestions: () => Promise<TaskSuggestion[]>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

/** Online or offline, and how the sync is going. */
export function useSyncStatus(): SyncStatus {
  const { sync } = useApp();
  const get = () => sync.status;
  return useSyncExternalStore(sync.subscribe, get, get);
}

/** Who used this device last, so the app can open without a connection. */
const USER_KEY = "todaze.user";

type Session = { supabase: SupabaseClient; db: LocalDb; sync: SyncEngine };

/**
 * Finds out who is signed in. Without a connection the session can't always be
 * checked (its token may have expired), so the last person on this device is used.
 * Their changes are only ever sent with their own valid session.
 */
async function whoIsSignedIn(supabase: SupabaseClient): Promise<{ id: string | null; signedOut: boolean; pending?: boolean }> {
  const last = readLocal(USER_KEY);
  if (!navigator.onLine && last) return { id: last, signedOut: false };
  const slow = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
  const res = await Promise.race([supabase.auth.getSession(), slow]);
  const user = res?.data.session?.user;
  if (user) return { id: user.id, signedOut: false, pending: isPendingAccount(user) };
  // No session and no error: they're signed out. An error or no answer: we can't tell.
  if (res && !res.error) return { id: null, signedOut: true };
  return { id: last, signedOut: false };
}

/** Opens this device's data and starts syncing, then shows the app. */
export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [start, setStart] = useState<StartState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let closed = false;
    let opened: Session | null = null;
    const supabase = createClient();
    const toLogin = () => {
      const here = window.location.pathname + window.location.search;
      router.replace(`/login?next=${encodeURIComponent(here)}`);
      router.refresh();
    };

    void (async () => {
      const { id, signedOut, pending } = await whoIsSignedIn(supabase);
      if (closed) return;
      // Opened from a saved page before saying whether they want an account. The session
      // on this device can be behind (answered on another one), so ask the server first.
      if (pending && navigator.onLine) {
        const { data: fresh } = await supabase.auth.getUser();
        if (closed) return;
        if (isPendingAccount(fresh.user)) return router.replace("/welcome");
      }
      if (!id) {
        if (signedOut && navigator.onLine) toLogin();
        else setStart("offline");
        return;
      }
      const db = await LocalDb.open(id);
      if (closed) return db.close();
      const sync = new SyncEngine(db, supabase.auth);
      opened = { supabase, db, sync };
      localStorage.setItem(USER_KEY, id);
      // Ask the browser not to clear this data when the device runs low on space.
      void navigator.storage?.persist?.().catch(() => {});

      // The app can open as soon as the profile is on the device.
      const show = () => {
        if (closed || !db.rows("profiles")[0]) return false;
        setSession(opened);
        return true;
      };
      const stop = db.subscribe(() => show() && stop());
      if (show()) stop();
      // Changes can't be sent: this session ended, or someone else signed in here.
      sync.subscribe(() => {
        if (!sync.status.signedOut || !navigator.onLine) return;
        void supabase.auth.getSession().then(({ data: s }) => {
          if (closed) return;
          if (s.session) window.location.reload();
          else toLogin();
        });
      });
      sync.start();
      if (db.rows("profiles")[0]) return;
      // First time on this device: everything has to be loaded once.
      const ok = await sync.sync();
      if (closed || show()) return;
      if (sync.status.signedOut) toLogin();
      else setStart(ok ? "setup" : sync.status.online ? "failed" : "offline");
    })();

    // Leave the app as soon as the session ends: signed out in another tab, expired,
    // or revoked. Being offline is not a reason to leave.
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && navigator.onLine) toLogin();
    });
    // Sign-out happens on the server, which only clears cookies. Check them when
    // the tab comes back into view or the page is restored with the Back button.
    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const { data: s, error } = await supabase.auth.getSession();
      if (!closed && !s.session && !error) toLogin();
    };
    const onShow = (e: PageTransitionEvent) => e.persisted && void check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", onShow);
    return () => {
      closed = true;
      data.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", onShow);
      opened?.sync.stop();
      opened?.db.close();
    };
  }, [router, attempt]);

  // Waiting for the first load without a connection: go on by itself when it's back.
  useEffect(() => {
    if (session || start === "loading") return;
    const again = () => {
      setStart("loading");
      setAttempt((a) => a + 1);
    };
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [session, start]);

  if (!session) {
    return (
      <StartScreen
        state={start}
        onRetry={() => {
          setStart("loading");
          setAttempt((a) => a + 1);
        }}
      />
    );
  }
  return <AppData session={session}>{children}</AppData>;
}

function AppData({ session, children }: { session: Session; children: ReactNode }) {
  const { supabase, db, sync } = session;
  const toast = useToast();
  const router = useRouter();

  const getProfiles = useCallback(() => db.rows<Profile>("profiles"), [db]);
  const getCategories = useCallback(() => db.rows<Category>("categories"), [db]);
  const getHabits = useCallback(() => db.rows<Habit>("habits"), [db]);
  const getProjects = useCallback(() => db.rows<Project>("projects"), [db]);
  const profileNow = useSyncExternalStore(db.subscribe, getProfiles, getProfiles)[0];
  const allCategories = useSyncExternalStore(db.subscribe, getCategories, getCategories);
  const allHabits = useSyncExternalStore(db.subscribe, getHabits, getHabits);
  const allProjects = useSyncExternalStore(db.subscribe, getProjects, getProjects);

  // After signing out in another tab the rows are gone; keep the last profile until this tab leaves.
  const lastProfile = useRef(profileNow);
  if (profileNow) lastProfile.current = profileNow;
  const profile = lastProfile.current;

  const categories = useMemo(() => [...allCategories].sort((a, b) => a.name.localeCompare(b.name)), [allCategories]);
  const habits = useMemo(() => [...allHabits].sort((a, b) => a.title.localeCompare(b.title)), [allHabits]);
  const projects = useMemo(() => [...allProjects].sort((a, b) => b.created_at.localeCompare(a.created_at)), [allProjects]);

  const [today, setToday] = useState(() => todayIn(profile.timezone));
  // Keep "today" correct across midnight and timezone changes.
  useEffect(() => {
    const tick = () => setToday(todayIn(profile.timezone));
    tick();
    const id = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [profile.timezone]);

  // First visit: adopt the device timezone if the profile still has the default.
  useEffect(() => {
    const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const untouched = profile.timezone === "UTC" && profile.created_at === profile.updated_at;
    if (!untouched || !deviceTz || deviceTz === "UTC") return;
    void db.update("profiles", profile.id, { timezone: deviceTz });
  }, [profile, db]);

  useEffect(() => {
    sync.onOfflineSynced = (n) =>
      toast({ message: n === 1 ? "Back online. Your offline change is synced." : `Back online. ${n} offline changes synced.` });
    return () => {
      sync.onOfflineSynced = null;
    };
  }, [sync, toast]);

  // Say so when two devices changed the same thing, with a way to see what happened.
  const seen = useRef(Math.max(0, ...db.conflicts.map((c) => c.id)));
  useEffect(
    () =>
      db.subscribe(() => {
        const fresh = db.conflicts.filter((c) => c.id > seen.current);
        if (fresh.length === 0) return;
        seen.current = Math.max(...fresh.map((c) => c.id));
        const items = new Set(fresh.map((c) => c.rowId)).size;
        toast({
          message:
            items === 1 ? `"${fresh[0].title}" was changed in two places.` : `${items} items were changed in two places.`,
          action: { label: "Review", onClick: () => router.push("/settings#sync") },
          durationMs: 8000,
        });
      }),
    [db, toast, router],
  );

  const loadSuggestions = useCallback(async (): Promise<TaskSuggestion[]> => {
    // A title can appear once per place, so a list task and a To do task with the same name both show.
    const seen = new Set<string>();
    const out: TaskSuggestion[] = [];
    const add = (place: TaskSuggestion["place"], title: string, category_id: string | null, list?: string) => {
      const key = `${place}:${title.trim().toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ title, category_id, place, ...(list ? { list } : {}) });
    };
    const listNames = new Map(db.rows<Project>("projects").map((p) => [p.id, p.name]));
    // Recurring tasks by name, as on the Habits page.
    const recurring = db
      .rows<ListTask>("list_tasks")
      .sort((a, b) => a.title.localeCompare(b.title));
    for (const r of recurring) add("recurring", r.title, r.category_id);
    const newest = db
      .rows<Task>("tasks")
      .filter((t) => !t.deleted_at)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    for (const t of newest) {
      // Copies made from a recurring task are listed above by their own name.
      if (t.list_task_id) continue;
      const list = t.project_id ? listNames.get(t.project_id) : undefined;
      add(t.project_id ? "lists" : "tasks", t.title, t.category_id, list);
    }
    return out;
  }, [db]);

  const value = useMemo(
    () => ({ supabase, db, sync, profile, categories, habits, projects, today, loadSuggestions }),
    [supabase, db, sync, profile, categories, habits, projects, today, loadSuggestions],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/**
 * Signs out, then clears what's saved on this device, except changes that haven't
 * synced: those stay and are sent the next time this person signs in here.
 * Returns false when the server couldn't be reached. Then nothing has changed.
 */
export async function signOut({ db, sync }: Pick<Session, "db" | "sync">): Promise<boolean> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  try {
    const res = await fetch("/auth/signout", { method: "POST", signal: stop.signal });
    // It ends on the sign-in page. Anywhere else means the session is still there.
    if (!res.ok || new URL(res.url).pathname !== "/login") return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
  const clean = async () => {
    sync.stop();
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem("todaze.google");
    await Promise.all([db.clear(), window.caches?.delete("todaze-images")]);
  };
  // Phones sometimes leave storage stuck. Never let that keep someone signed in.
  await withinLimit(clean(), 1500);
  window.location.replace("/login");
  return true;
}
