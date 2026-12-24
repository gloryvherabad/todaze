"use client";

import { cells } from "@/components/habits/HabitHeatmap";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { addDays, endOfMonth, formatDate, startOfWeek, type ISODate } from "@/lib/dates";
import type { Habit } from "@/lib/types";
import { useHabitHistory } from "@/lib/use-habit-history";

/**
 * One habit's month as a card: its name on a tinted strip, then the days as
 * tiles. Tap a day to mark or unmark it. Shares the page's month.
 */
export function HabitMonthCard({ habit, month }: { habit: Habit; month: ISODate }) {
  const { categories, today, profile } = useApp();
  const category = categories.find((c) => c.id === habit.category_id);
  const { done, loading, toggle } = useHabitHistory(habit, month, endOfMonth(month));
  const weekStartsOn = profile.week_starts_on;
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    // 4 Jan 1970 was a Sunday.
    formatDate(addDays("1970-01-04", (i + weekStartsOn) % 7), { weekday: "narrow" }),
  );

  return (
    <div
      className="habit-heat flex h-full flex-col rounded-2xl border p-3"
      data-neutral={category ? undefined : ""}
      style={{
        "--accent": category?.color.startsWith("#") ? category.color : `var(--color-cat-${category?.color})`,
        borderColor: "var(--done)",
      } as React.CSSProperties}
    >
      <h2
        className="mb-3 truncate rounded-md px-2 py-1 text-center text-body font-medium"
        style={{ background: "color-mix(in oklab, var(--done) 28%, transparent)" }}
      >
        {habit.icon ? <span aria-hidden className="mr-1">{habit.icon}</span> : null}
        {habit.title}
      </h2>
      <div aria-busy={loading} className={cn("grid grid-cols-7 gap-1 transition-opacity duration-150", loading && "opacity-50")}>
        {weekdays.map((w, i) => (
          <span key={i} aria-hidden className="text-center text-label text-text-secondary">
            {w}
          </span>
        ))}
        {cells(month, weekStartsOn).map((d, i) => {
          if (!d) return <span key={`pad-${i}`} aria-hidden />;
          const future = d > today;
          const isDone = done.has(d);
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              aria-pressed={future ? undefined : isDone}
              aria-label={`${formatDate(d, { weekday: "long", day: "numeric", month: "long" })}: ${future ? "upcoming" : isDone ? "done" : "not done"}`}
              onClick={() => void toggle(d)}
              className={cn(
                "flex aspect-square w-full items-center justify-center rounded-[6px] text-label tabular-nums transition-colors duration-150",
                future ? "habit-future cursor-default text-text-disabled" : isDone ? "habit-done" : "habit-missed text-text-secondary hover:brightness-95",
                d === today && "outline outline-1 outline-offset-1 outline-text-secondary",
              )}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * One habit's whole year: a square per day, a column per week, read-only.
 * Done days use the habit's color, like the month tiles.
 */
export function HabitYearCard({ habit, year }: { habit: Habit; year: string }) {
  const { categories, today, profile } = useApp();
  const category = categories.find((c) => c.id === habit.category_id);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const { done, loading } = useHabitHistory(habit, from, to);

  // Start on the week's first day that holds Jan 1; days before Jan 1 stay blank.
  const cells: Array<ISODate | null> = [];
  for (let d = startOfWeek(from, profile.week_starts_on); d <= to; d = addDays(d, 1)) {
    cells.push(d < from ? null : d);
  }

  return (
    <div
      className="habit-heat rounded-2xl border p-3"
      data-neutral={category ? undefined : ""}
      style={{
        "--accent": category?.color.startsWith("#") ? category.color : `var(--color-cat-${category?.color})`,
        borderColor: "var(--done)",
      } as React.CSSProperties}
    >
      <h2
        className="mb-3 truncate rounded-md px-2 py-1 text-center text-body font-medium"
        style={{ background: "color-mix(in oklab, var(--done) 28%, transparent)" }}
      >
        {habit.icon ? <span aria-hidden className="mr-1">{habit.icon}</span> : null}
        {habit.title}
      </h2>
      <div
        role="img"
        aria-label={`${habit.title} in ${year}: ${done.size} days done`}
        aria-busy={loading}
        className={cn("grid grid-flow-col auto-cols-fr grid-rows-7 gap-px transition-opacity duration-150", loading && "opacity-50")}
      >
        {cells.map((d, i) => {
          if (!d) return <span key={`pad-${i}`} aria-hidden />;
          const future = d > today;
          return (
            <span
              key={d}
              title={formatDate(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
              className={cn(
                "aspect-square w-full rounded-[2px]",
                future ? "habit-future" : done.has(d) ? "habit-done" : "habit-missed",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}
