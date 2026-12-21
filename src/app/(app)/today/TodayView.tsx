"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MonthPicker } from "@/components/calendar/MonthPicker";
import { ViewSwitch, type CalendarViewName } from "@/components/calendar/CalendarHeader";
import { useSourceFilter } from "@/components/calendar/CalendarSources";
import { GoogleCalendarDialog } from "@/components/calendar/GoogleCalendarDialog";
import { MonthGrid } from "@/components/calendar/MonthGrid";
import { WeekBoard } from "@/components/calendar/WeekBoard";
import { TaskList } from "@/components/tasks/TaskList";
import { TaskListSkeleton } from "@/components/tasks/TaskListSkeleton";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import {
  addDays,
  addMonths,
  endOfMonth,
  formatDate,
  isValidISODate,
  startOfMonth,
  startOfWeek,
  type ISODate,
} from "@/lib/dates";
import { useGoogleCalendar } from "@/lib/use-google-calendar";
import { useTasks, type TaskActions } from "@/lib/use-tasks";

/** Messages for ?google=… after connecting. */
const GOOGLE_RESULTS: Record<string, { message: string; error?: boolean }> = {
  connected: { message: "Google Calendar connected. Choose which calendars to import." },
  cancelled: { message: "Google Calendar wasn't connected." },
  failed: { message: "Couldn't connect Google Calendar. Try again.", error: true },
  "no-calendar-access": {
    message: "Google didn't share your calendar. Connect again and allow calendar access.",
    error: true,
  },
  "not-configured": { message: "Google Calendar isn't set up on this site yet.", error: true },
  "setup-needed": { message: "Google Calendar needs a one-time database update (migration 0013).", error: true },
};

const VIEWS: CalendarViewName[] = ["day", "week", "month"];

/** "7–13 Dec" (short, for phones). */
function shortWeekLabel(start: ISODate): string {
  const end = addDays(start, 6);
  const from = formatDate(start, start.slice(0, 7) === end.slice(0, 7) ? { day: "numeric" } : { day: "numeric", month: "short" });
  return `${from}–${formatDate(end, { day: "numeric", month: "short" })}`;
}

/** "7–13 December 2026", "29 Nov – 5 Dec 2026" or "29 Dec 2026 – 4 Jan 2027". */
function weekLabel(start: ISODate): string {
  const end = addDays(start, 6);
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${formatDate(start, { day: "numeric" })}–${formatDate(end, { day: "numeric", month: "long", year: "numeric" })}`;
  }
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const from = formatDate(start, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  return `${from} – ${formatDate(end, { day: "numeric", month: "short", year: "numeric" })}`;
}

/**
 * To do and the calendar on one page. Day view (the default) is the day's
 * list; Week and Month add the
 * calendar and its navigation.
 * The view and date live in the address (?view=week&date=2026-12-08).
 */
export function TodayView() {
  const { today, profile } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();

  const viewParam = params.get("view");
  const view: CalendarViewName = VIEWS.includes(viewParam as CalendarViewName) ? (viewParam as CalendarViewName) : "day";
  const dateParam = params.get("date");
  const date: ISODate = isValidISODate(dateParam) ? dateParam : today;
  const weekStartsOn = profile.week_starts_on;

  const go = (next: { view?: CalendarViewName; date?: ISODate }) => {
    const v = next.view ?? view;
    const d = next.date ?? date;
    const sp = new URLSearchParams();
    if (v !== "day") sp.set("view", v);
    if (d !== today) sp.set("date", d);
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };

  const weekStart = startOfWeek(date, weekStartsOn);
  const monthStart = startOfMonth(date);
  const gridStart = startOfWeek(monthStart, weekStartsOn);

  const range = useMemo(() => {
    if (view === "day") return { from: date, to: date };
    if (view === "week") return { from: weekStart, to: addDays(weekStart, 6) };
    return { from: gridStart, to: addDays(startOfWeek(endOfMonth(monthStart), weekStartsOn), 6) };
  }, [view, date, weekStart, gridStart, monthStart, weekStartsOn]);

  const { tasks: allTasks, loading, create, update, remove, reorder, reload } = useTasks({ kind: "range", ...range });
  const actions: TaskActions = { create, update, remove, reorder };
  // Keeps imported Google events fresh in every view.
  const google = useGoogleCalendar(() => void reload());
  const [managing, setManaging] = useState(false);
  const [sources] = useSourceFilter();
  // The source filter is a calendar control, so it only applies to Week and Month.
  const calendarTasks = allTasks.filter((t) => (t.source === "google" ? sources.google : sources.todaze));

  // Coming back from Google: say how it went, then tidy the address.
  const googleResult = params.get("google");
  useEffect(() => {
    if (!googleResult) return;
    const r = GOOGLE_RESULTS[googleResult];
    if (r) toast({ message: r.message, tone: r.error ? "error" : "default" });
    if (googleResult === "connected") setManaging(true);
    const sp = new URLSearchParams(params);
    sp.delete("google");
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleResult]);

  const switcher = <ViewSwitch view={view} onChange={(v) => go({ view: v, date: v === "day" ? today : date })} />;
  const dialog = <GoogleCalendarDialog open={managing} onClose={() => setManaging(false)} google={google} />;

  if (view === "day") {
    const isToday = date === today;
    return (
      <div data-wide>
        <PeriodBar
          title={
            isToday ? (
              "Today"
            ) : (
              <>
                <span className="sm:hidden">{formatDate(date, { weekday: "short", day: "numeric", month: "short" })}</span>
                <span className="max-sm:hidden">{formatDate(date, { weekday: "long", day: "numeric", month: "long" })}</span>
              </>
            )
          }
          extra={
            !isToday && (
              <button
                type="button"
                onClick={() => go({ date: today })}
                className="whitespace-nowrap text-secondary text-text-secondary underline-offset-2 hover:text-text hover:underline"
              >
                Back to today
              </button>
            )
          }
          actions={switcher}
        />
        {dialog}
        {loading ? (
          <TaskListSkeleton />
        ) : (
          <TaskList
            addTo={date}
            tasks={allTasks}
            actions={actions}
            emptyText={isToday ? undefined : "Nothing scheduled for this day. Add a task below."}
          />
        )}
      </div>
    );
  }

  const thisWeek = startOfWeek(today, weekStartsOn);
  const relativeWeek =
    weekStart === thisWeek
      ? "This week"
      : weekStart === addDays(thisWeek, 7)
        ? "Next week"
        : weekStart === addDays(thisWeek, -7)
          ? "Last week"
          : null;
  const thisMonth = startOfMonth(today);
  const relativeMonth =
    monthStart === thisMonth
      ? "This month"
      : monthStart === addMonths(thisMonth, 1)
        ? "Next month"
        : monthStart === addMonths(thisMonth, -1)
          ? "Last month"
          : null;
  const step = (dir: 1 | -1) => go({ date: view === "week" ? addDays(date, dir * 7) : addMonths(date, dir) });

  return (
    <div data-wide>
      <PeriodBar
        title={
          view === "month" ? (
            relativeMonth ?? formatDate(date, { month: "long", year: "numeric" })
          ) : (
            <span className="inline-flex items-center gap-1">
              <button type="button" onClick={() => step(-1)} aria-label="Previous week" className="inline-flex size-9 lg:hidden items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text">
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <span>
                {relativeWeek ?? (
                  <>
                    {/* A shorter title on phones so it stays on one line next to the switcher. */}
                    <span className="sm:hidden">{shortWeekLabel(weekStart)}</span>
                    <span className="max-sm:hidden">{weekLabel(weekStart)}</span>
                  </>
                )}
              </span>
              <button type="button" onClick={() => step(1)} aria-label="Next week" className="inline-flex size-9 lg:hidden items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text">
                <ChevronRight className="size-5" aria-hidden />
              </button>
            </span>
          )
        }
        actions={switcher}
      />
      {dialog}
      {/* The week's dates under "This week" (the title already shows them for other weeks). */}
      {view === "week" && relativeWeek && (
        <p className="-mt-4 mb-4 text-subheading text-text-secondary">{weekLabel(weekStart)}</p>
      )}
      {view === "week" &&
        (loading ? (
          <TaskListSkeleton />
        ) : (
          <WeekBoard
            weekStart={weekStart}
            today={today}
            tasks={calendarTasks}
            actions={actions}
            onOpenDay={(d) => go({ view: "day", date: d })}
            onPrev={() => step(-1)}
            onNext={() => step(1)}
          />
        ))}

      {view === "month" && (
        <>
          {/* Month and date picker: step a month at a time, or open the picker to jump to any date. */}
          <div className="-mt-3 mb-4 flex items-center gap-1 text-subheading">
            <button type="button" onClick={() => step(-1)} aria-label="Previous month" className={monthArrow}>
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <MonthPicker date={date} today={today} onSelect={(d) => go({ date: d })} />
            <button type="button" onClick={() => step(1)} aria-label="Next month" className={monthArrow}>
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
          <MonthGrid
            gridStart={gridStart}
            month={monthStart.slice(0, 7)}
            today={today}
            selected={date}
            tasks={calendarTasks}
            // Tapping a date opens that day.
            onSelect={(d) => go({ view: "day", date: d })}
          />
          {loading && <TaskListSkeleton rows={2} />}
        </>
      )}
    </div>
  );
}

const monthArrow =
  "inline-flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text";

/** The page title: Today / This week / This month on the left, the view switch on the right. */
function PeriodBar({ title, extra, actions }: { title: ReactNode; extra?: ReactNode; actions: ReactNode }) {
  return (
    <div className="mb-6 flex items-center justify-between gap-4">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="text-title">{title}</h1>
        {extra}
      </div>
      <div className="shrink-0">{actions}</div>
    </div>
  );
}
