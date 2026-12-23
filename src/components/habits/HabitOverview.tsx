"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MonthHeatmap, MonthHeatmapLarge, type DayLevel } from "@/components/habits/HabitHeatmap";
import { IconButton } from "@/components/ui/IconButton";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { addMonths, endOfMonth, formatDate, startOfMonth, type ISODate } from "@/lib/dates";
import type { Category, Habit } from "@/lib/types";
import { useHabitHistory, useHabitsHistory } from "@/lib/use-habit-history";

type View = "year" | "month";

/** The Year / Month view and the period shown. */
function usePeriod() {
  const { today } = useApp();
  const [view, setView] = useState<View>("month");
  const [month, setMonth] = useState<ISODate>(startOfMonth(today));
  const year = month.slice(0, 4);
  return {
    view,
    setView,
    month,
    setMonth,
    from: view === "year" ? `${year}-01-01` : month,
    to: view === "year" ? `${year}-12-31` : endOfMonth(month),
  };
}
type Period = ReturnType<typeof usePeriod>;

function OverviewBody({
  period,
  category,
  heading,
  loading,
  levelOf,
  onToggle,
  describe,
}: {
  period: Period;
  category: Category | undefined;
  heading: ReactNode;
  loading: boolean;
  levelOf: (d: ISODate) => DayLevel;
  onToggle?: (d: ISODate) => void;
  describe?: (d: ISODate) => string | undefined;
}) {
  const { today, profile } = useApp();
  const { view, setView, month, setMonth } = period;
  const year = month.slice(0, 4);
  const step = (dir: 1 | -1) => setMonth(addMonths(month, view === "year" ? dir * 12 : dir));
  const label = view === "year" ? year : formatDate(month, { month: "long", year: "numeric" });
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}-01`);
  const shared = { today, weekStartsOn: profile.week_starts_on, levelOf, onToggle, describe };

  return (
    <div
      className="habit-heat"
      data-neutral={category ? undefined : ""}
      style={{ "--accent": category?.color.startsWith("#") ? category.color : `var(--color-cat-${category?.color})` } as React.CSSProperties}
    >
      <div className="mb-4 flex min-w-0 items-center gap-2">{heading}</div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="History view" className="flex rounded-md border border-border p-0.5">
          {(["year", "month"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={cn(
                "relative tap h-8 rounded-sm px-3 text-secondary font-medium",
                view === v ? "bg-primary text-on-primary" : "text-text-secondary hover:bg-hover hover:text-text",
              )}
            >
              {v === "year" ? "Year" : "Month"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <IconButton label={view === "year" ? "Previous year" : "Previous month"} icon={<ChevronLeft className="size-4" />} onClick={() => step(-1)} />
          <span className="min-w-28 text-center text-subheading tabular-nums" aria-live="polite">
            {label}
          </span>
          <IconButton label={view === "year" ? "Next year" : "Next month"} icon={<ChevronRight className="size-4" />} onClick={() => step(1)} />
        </div>
      </div>

      <div aria-busy={loading} className={cn("transition-opacity duration-150", loading && "opacity-50")}>
        {view === "year" ? (
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
            {months.map((m) => (
              <MonthHeatmap
                key={m}
                month={m}
                {...shared}
                onOpen={() => {
                  setMonth(m);
                  setView("month");
                }}
              />
            ))}
          </div>
        ) : (
          <MonthHeatmapLarge month={month} {...shared} />
        )}
      </div>
    </div>
  );
}

/**
 * A habit's daily history as a heatmap, by year or by month.
 * Tap a day to mark or unmark it.
 */
export function HabitOverview({ habit, heading }: { habit: Habit; heading: ReactNode }) {
  const { categories } = useApp();
  const period = usePeriod();
  const { done, loading, toggle } = useHabitHistory(habit, period.from, period.to);
  return (
    <OverviewBody
      period={period}
      category={categories.find((c) => c.id === habit.category_id)}
      heading={heading}
      loading={loading}
      levelOf={(d) => (done.has(d) ? "done" : "none")}
      onToggle={(d) => void toggle(d)}
    />
  );
}

/**
 * A category's habits together: a day is filled when all of them were done,
 * lighter when only some were. Read-only.
 */
export function CategoryOverview({
  category,
  habits,
  heading,
}: {
  category: Category | undefined;
  habits: Habit[];
  heading: ReactNode;
}) {
  const period = usePeriod();
  const { counts, loading } = useHabitsHistory(habits, period.from, period.to);
  const total = habits.length;
  return (
    <OverviewBody
      period={period}
      category={category}
      heading={heading}
      loading={loading}
      levelOf={(d) => {
        const n = counts.get(d) ?? 0;
        return n === 0 ? "none" : n >= total ? "done" : "partial";
      }}
      describe={(d) => `${counts.get(d) ?? 0} of ${total} ${total === 1 ? "habit" : "habits"} done`}
    />
  );
}
