"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Check, Plus } from "lucide-react";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { solidPaint } from "@/lib/categories";
import { addDays, dayOfWeek, formatDate, type ISODate } from "@/lib/dates";
import { barsFit, barsToShow } from "@/lib/month";
import { formatTimeOfDay } from "@/lib/time";
import type { Category, Task } from "@/lib/types";

/** Bar heights and the gap between bars, in pixels (phone, then tablet and up). */
const BAR_PHONE = 15;
const BAR_WIDE = 20;
const GAP = 2;
/** A horizontal swipe this far (and mostly sideways) changes the month. */
const SWIPE_PX = 60;

/**
 * The month as a calendar grid, like Google Calendar's: each date shows its tasks
 * as solid bars with the title inside, cut off at the edge. Rows share the
 * height of the screen. Swipe sideways to change month; the round button adds a task.
 */
export function MonthGrid({
  gridStart,
  month,
  today,
  selected,
  tasks,
  onSelect,
  onStep,
  onAddDate,
}: {
  gridStart: ISODate;
  /** "YYYY-MM" of the month being shown. */
  month: string;
  today: ISODate;
  selected: ISODate;
  tasks: Task[];
  onSelect: (d: ISODate) => void;
  onStep: (dir: 1 | -1) => void;
  /** Opens a quick add for the selected date (phones only). */
  onAddDate: (d: ISODate) => void;
}) {
  const { categories } = useApp();
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  // Drop a trailing week that is entirely in the next month.
  const visible = days.slice(35).every((d) => d.slice(0, 7) !== month) ? days.slice(0, 35) : days;
  const weeks = visible.length / 7;

  // Open tasks first, then done ones, for each date.
  const byDate = new Map<ISODate, Task[]>();
  for (const t of tasks) {
    if (!t.scheduled_date) continue;
    byDate.set(t.scheduled_date, [...(byDate.get(t.scheduled_date) ?? []), t]);
  }
  for (const [d, list] of byDate) {
    byDate.set(d, [...list.filter((t) => !t.is_completed), ...list.filter((t) => t.is_completed)]);
  }
  const groups = new Map(categories.map((c) => [c.id, c]));
  const categoryOf = (t: Task) => (t.category_id ? groups.get(t.category_id) : undefined);

  // A swipe changes the month; the click that follows it must not open a day.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const onPointerDown = (e: PointerEvent) => {
    swiped.current = false;
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped.current = true;
    onStep(dx < 0 ? 1 : -1);
  };

  return (
    <>
      <div
        className="mb-6 flex flex-col touch-pan-y max-sm:-mx-4 max-sm:mb-0 max-sm:h-[calc(100dvh-17.5rem)] max-sm:min-h-[26rem]"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onClickCapture={(e) => {
          if (!swiped.current) return;
          e.preventDefault();
          e.stopPropagation();
          swiped.current = false;
        }}
      >
        <div className="grid grid-cols-7 pb-1.5" aria-hidden>
          {visible.slice(0, 7).map((d) => (
            <span
              key={d}
              className={cn("text-center text-label", dayOfWeek(d) === dayOfWeek(today) ? "font-semibold text-text" : "text-text-secondary")}
            >
              <span className="sm:hidden">{formatDate(d, { weekday: "narrow" })}</span>
              <span className="hidden sm:inline">{formatDate(d, { weekday: "short" })}</span>
            </span>
          ))}
        </div>
        <div
          className="grid min-h-0 flex-1 grid-cols-7 overflow-hidden border-t border-l border-border"
          style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}
        >
          {visible.map((d) => {
            const list = byDate.get(d) ?? [];
            const open = list.filter((t) => !t.is_completed).length;
            return (
              <DayCell
                key={d}
                date={d}
                inMonth={d.slice(0, 7) === month}
                isToday={d === today}
                isSelected={d === selected}
                tasks={list}
                label={`${formatDate(d, { weekday: "long", day: "numeric", month: "long" })}${
                  list.length ? `, ${open} open, ${list.length - open} done` : ", no tasks"
                }`}
                categoryOf={categoryOf}
                onSelect={onSelect}
              />
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onAddDate(selected)}
        aria-label={`Add a task on ${formatDate(selected, { weekday: "long", day: "numeric", month: "long" })}`}
        className="fixed right-4 bottom-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom)+1rem)] z-30 inline-flex size-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-popover hover:bg-primary-hover md:hidden"
      >
        <Plus className="size-6" aria-hidden />
      </button>
    </>
  );
}

function DayCell({
  date,
  inMonth,
  isToday,
  isSelected,
  tasks,
  label,
  categoryOf,
  onSelect,
}: {
  date: ISODate;
  inMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  tasks: Task[];
  label: string;
  categoryOf: (t: Task) => Category | undefined;
  onSelect: (d: ISODate) => void;
}) {
  const bars = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(3);

  // How many bars fit depends on the cell's height, so measure it as the cell changes size.
  useLayoutEffect(() => {
    const el = bars.current;
    if (!el) return;
    const measure = () => {
      const bar = window.matchMedia("(min-width: 640px)").matches ? BAR_WIDE : BAR_PHONE;
      setFit(barsFit(el.clientHeight, bar, GAP));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { shown, more } = barsToShow(tasks.length, fit);
  return (
    <button
      type="button"
      onClick={() => onSelect(date)}
      aria-current={isToday ? "date" : undefined}
      aria-label={label}
      className={cn(
        "flex min-h-0 min-w-0 flex-col gap-0.5 overflow-hidden border-r border-b border-border p-0.5 text-left hover:bg-hover sm:p-1.5",
        isSelected && "bg-primary-light",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mx-auto inline-flex size-7 shrink-0 items-center justify-center rounded-full text-secondary",
          !inMonth && "text-text-disabled",
          isToday && "bg-primary font-semibold text-on-primary",
          isSelected && !isToday && "ring-1 ring-inset ring-text font-semibold",
        )}
      >
        {formatDate(date, { day: "numeric" })}
      </span>
      <span ref={bars} aria-hidden className="flex min-h-0 flex-1 flex-col gap-[2px] overflow-hidden">
        {tasks.slice(0, shown).map((t) => (
          <Bar key={t.id} task={t} category={categoryOf(t)} />
        ))}
        {more > 0 && <span className="px-1 text-label leading-4 text-text-secondary">+{more}</span>}
      </span>
    </button>
  );
}

/** One task: a solid bar in its group's color, or outlined when it has no group. */
function Bar({ task, category }: { task: Task; category: Category | undefined }) {
  const paint = category ? solidPaint(category.color) : null;
  return (
    <span
      className={cn(
        "flex h-[15px] shrink-0 items-center gap-0.5 overflow-hidden rounded-[3px] px-1 text-[11px] leading-none font-medium whitespace-nowrap text-text sm:h-5 sm:text-label",
        paint ? paint.className : "border border-border-strong bg-bg",
        task.is_completed && "opacity-50",
      )}
      style={paint?.style}
    >
      {task.is_completed ? (
        <Check className="size-2.5 shrink-0" strokeWidth={3} aria-hidden />
      ) : task.source === "google" ? (
        <GoogleMark className="size-2.5 shrink-0" />
      ) : null}
      {task.start_time && <span className="shrink-0 tabular-nums">{formatTimeOfDay(task.start_time)}</span>}
      <span className="min-w-0 truncate">{task.title}</span>
    </span>
  );
}
