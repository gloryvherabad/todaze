"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MonthPicker } from "@/components/calendar/MonthPicker";
import { ViewSwitch, type CalendarViewName } from "@/components/calendar/CalendarHeader";
import { GoogleCalendarDialog } from "@/components/calendar/GoogleCalendarDialog";
import { MonthGrid } from "@/components/calendar/MonthGrid";
import { QuickAddDialog } from "@/components/calendar/QuickAddDialog";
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
  const { today, profile, sync } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();

  const viewParam = params.get("view");
  const view: CalendarViewName = VIEWS.includes(viewParam as CalendarViewName) ? (viewParam as CalendarViewName) : "day";
  const dateParam = params.get("date");
  const date: ISODate = isValidISODate(dateParam) ? dateParam : today;
  const weekStartsOn = profile.week_starts_on;

  /**
   * Changes the view or date in the address. The page isn't loaded again, so it
   * is instant. Opening a day from the calendar is pushed, so Back returns to it.
   */
  const go = (next: { view?: CalendarViewName; date?: ISODate }, { push = false } = {}) => {
    const v = next.view ?? view;
    const d = next.date ?? date;
    const sp = new URLSearchParams();
    if (v !== "day") sp.set("view", v);
    if (d !== today) sp.set("date", d);
    const url = `${pathname}${sp.size ? `?${sp}` : ""}`;
    if (push) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  };

  const weekStart = startOfWeek(date, weekStartsOn);
  const monthStart = startOfMonth(date);
  const gridStart = startOfWeek(monthStart, weekStartsOn);

  const range = useMemo(() => {
    if (view === "day") return { from: date, to: date };
    if (view === "week") return { from: weekStart, to: addDays(weekStart, 6) };
    return { from: gridStart, to: addDays(startOfWeek(endOfMonth(monthStart), weekStartsOn), 6) };
  }, [view, date, weekStart, gridStart, monthStart, weekStartsOn]);

  const { tasks: allTasks, loading, create, update, remove, reorder } = useTasks({ kind: "range", ...range });
  const actions: TaskActions = { create, update, remove, reorder };
  // Keeps imported Google events fresh in every view.
  const google = useGoogleCalendar(() => void sync.sync());
  const [managing, setManaging] = useState(false);
  /** The date the month view's quick add is open for, or null. */
  const [quickDate, setQuickDate] = useState<ISODate | null>(null);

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
      <div>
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
                className="relative tap max-md:hidden whitespace-nowrap text-secondary text-text-secondary underline-offset-2 hover:text-text hover:underline"
              >
                Back to today
              </button>
            )
          }
          actions={switcher}
        />
        {/* Today's day and date under "Today". */}
        {isToday && (
          <p className={subline}>
            {formatDate(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
          </p>
        )}
        {dialog}
        {loading ? (
          <TaskListSkeleton />
        ) : (
          <TaskList
            addTo={date}
            tasks={allTasks}
            actions={actions}
            rowMenu={false}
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
          ) : relativeWeek ? (
            relativeWeek
          ) : (
            <span className="inline-flex items-center gap-1">
              <button type="button" onClick={() => step(-1)} aria-label="Previous week" className="max-sm:-ml-2.5 relative tap inline-flex size-9 lg:hidden items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text">
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <span>
                {/* A shorter title on phones so it stays on one line. */}
                <span className="sm:hidden">{shortWeekLabel(weekStart)}</span>
                <span className="max-sm:hidden">{weekLabel(weekStart)}</span>
              </span>
              <button type="button" onClick={() => step(1)} aria-label="Next week" className="relative tap inline-flex size-9 lg:hidden items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text">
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
        // The arrows sit on either side of the dates.
        <div className="-mt-6 mb-4 sm:-mt-7 flex h-8 w-fit items-center gap-1 text-subheading font-normal text-text-secondary">
          <button type="button" onClick={() => step(-1)} aria-label="Previous week" className="max-sm:-ml-2.5 relative tap inline-flex size-8 lg:hidden items-center justify-center rounded-md hover:bg-hover hover:text-text">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <span>{weekLabel(weekStart)}</span>
          <button type="button" onClick={() => step(1)} aria-label="Next week" className="relative tap inline-flex size-8 lg:hidden items-center justify-center rounded-md hover:bg-hover hover:text-text">
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
      {view === "week" &&
        (loading ? (
          <TaskListSkeleton />
        ) : (
          <WeekBoard
            weekStart={weekStart}
            today={today}
            tasks={allTasks}
            actions={actions}
            onOpenDay={(d) => go({ view: "day", date: d }, { push: true })}
            onPrev={() => step(-1)}
            onNext={() => step(1)}
          />
        ))}

      {view === "month" && (
        <>
          {/* Month and date picker: open it to jump to any month or date. */}
          <div className={subline}>
            <MonthPicker date={date} today={today} onSelect={(d) => go({ date: d })} />
          </div>
          <MonthGrid
            gridStart={gridStart}
            month={monthStart.slice(0, 7)}
            today={today}
            selected={date}
            tasks={allTasks}
            // Tapping a date opens that day.
            onSelect={(d) => go({ view: "day", date: d }, { push: true })}
            onStep={step}
            onAddDate={setQuickDate}
          />
          <QuickAddDialog date={quickDate} onClose={() => setQuickDate(null)} onAdd={(title, d) => void create(title, d)} />
          {loading && <TaskListSkeleton rows={2} />}
          {/* Room under the month for the pinned add bar (phones). */}
          <div aria-hidden className="h-20 md:hidden" />
        </>
      )}
    </div>
  );
}

/** The line under the title (date, week range or month picker): same spot in every view. */
const subline = "-mt-6 mb-4 sm:-mt-7 flex h-8 w-fit items-center text-subheading font-normal text-text-secondary";

/** The page title: Today / This week / This month on the left, the view switch on the right (above it on phones). */
function PeriodBar({ title, extra, actions }: { title: ReactNode; extra?: ReactNode; actions: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="text-title">{title}</h1>
        {extra}
      </div>
      <div className="relative max-md:hidden sm:shrink-0">{actions}</div>
    </div>
  );
}
