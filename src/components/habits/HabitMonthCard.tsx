"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cells } from "@/components/habits/HabitHeatmap";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { dotFillPaint } from "@/lib/categories";
import { addDays, endOfMonth, formatDate, startOfWeek, type ISODate } from "@/lib/dates";
import type { Category, Habit } from "@/lib/types";
import { useHabitHistory, useHabitsHistory } from "@/lib/use-habit-history";

type Level = "done" | "partial" | "none" | "future";

const TILE: Record<Level, string> = {
  done: "habit-done",
  partial: "habit-partial",
  none: "habit-missed",
  future: "habit-future",
};

/** The card around a habit or a group: the group's color, a tinted name strip, then the days. */
function Card({ title, category, href, children }: { title: ReactNode; category: Category | undefined; href?: string; children: ReactNode }) {
  return (
    <div
      className="habit-heat flex h-full flex-col rounded-2xl border p-3"
      data-neutral={category ? undefined : ""}
      style={
        {
          "--accent": category?.color.startsWith("#") ? category.color : `var(--color-cat-${category?.color})`,
          borderColor: "var(--done)",
        } as CSSProperties
      }
    >
      <h2
        className="mb-3 truncate rounded-md px-2 py-1 text-center text-body font-medium"
        style={{ background: "color-mix(in oklab, var(--done) 28%, transparent)" }}
      >
        {href ? (
          <Link href={href} className="hover:underline">
            {title}
          </Link>
        ) : (
          title
        )}
      </h2>
      {children}
    </div>
  );
}

/** Day-of-week initials, starting on the chosen day. */
function Weekdays({ weekStartsOn }: { weekStartsOn: 0 | 1 }) {
  return (
    <>
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} aria-hidden className="text-center text-label text-text-secondary">
          {/* 4 Jan 1970 was a Sunday. */}
          {formatDate(addDays("1970-01-04", (i + weekStartsOn) % 7), { weekday: "narrow" })}
        </span>
      ))}
    </>
  );
}

/** One month of tiles. Tiles are buttons only when `onToggle` is given. */
function MonthTiles({
  month,
  levelOf,
  onToggle,
  loading,
  describe,
}: {
  month: ISODate;
  levelOf: (d: ISODate) => Level;
  onToggle?: (d: ISODate) => void;
  loading: boolean;
  describe?: (d: ISODate) => string | undefined;
}) {
  const { today, profile } = useApp();
  const weekStartsOn = profile.week_starts_on;
  return (
    <div aria-busy={loading} className={cn("grid grid-cols-7 gap-x-1.5 gap-y-2 transition-opacity duration-150", loading && "opacity-50")}>
      <Weekdays weekStartsOn={weekStartsOn} />
      {cells(month, weekStartsOn).map((d, i) => {
        if (!d) return <span key={`pad-${i}`} aria-hidden />;
        const level = d > today ? "future" : levelOf(d);
        const label = formatDate(d, { weekday: "long", day: "numeric", month: "long" });
        const state = level === "future" ? "upcoming" : level === "done" ? "done" : level === "partial" ? "partly done" : "not done";
        const detail = describe?.(d);
        const className = cn(
          "flex aspect-square w-full items-center justify-center rounded-full text-label tabular-nums transition-colors duration-150",
          TILE[level],
          level === "future" ? "cursor-default text-text-disabled" : level === "none" ? "text-text-secondary" : "",
          onToggle && level !== "future" && level !== "done" && "hover:brightness-95",
          d === today && "outline outline-1 outline-offset-1 outline-text-secondary",
        );
        const number = Number(d.slice(8));
        if (!onToggle) {
          return (
            <span key={d} role="img" aria-label={`${label}: ${detail ?? state}`} title={`${label}: ${detail ?? state}`} className={className}>
              {number}
            </span>
          );
        }
        return (
          <button
            key={d}
            type="button"
            disabled={level === "future"}
            aria-pressed={level === "future" ? undefined : level === "done"}
            aria-label={`${label}: ${state}`}
            onClick={() => onToggle(d)}
            className={className}
          >
            {number}
          </button>
        );
      })}
    </div>
  );
}

/** One year as a column per week, one square per day. Read-only. */
function YearTiles({ year, levelOf, loading }: { year: string; levelOf: (d: ISODate) => Level; loading: boolean }) {
  const { today, profile } = useApp();
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const days: Array<ISODate | null> = [];
  for (let d = startOfWeek(from, profile.week_starts_on); d <= to; d = addDays(d, 1)) days.push(d < from ? null : d);
  return (
    <div
      role="img"
      aria-label={`${year}`}
      aria-busy={loading}
      className={cn("grid grid-flow-col auto-cols-fr grid-rows-7 gap-px transition-opacity duration-150", loading && "opacity-50")}
    >
      {days.map((d, i) => {
        if (!d) return <span key={`pad-${i}`} aria-hidden />;
        const level = d > today ? "future" : levelOf(d);
        return (
          <span
            key={d}
            title={formatDate(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
            className={cn("aspect-square w-full rounded-[2px]", TILE[level])}
          />
        );
      })}
    </div>
  );
}

/** A habit's month: tap a day to mark or unmark it. */
export function HabitMonthCard({ habit, month }: { habit: Habit; month: ISODate }) {
  const { categories } = useApp();
  const category = categories.find((c) => c.id === habit.category_id);
  const { done, loading, toggle } = useHabitHistory(habit, month, endOfMonth(month));
  return (
    <Card title={`${habit.icon ? `${habit.icon} ` : ""}${habit.title}`} category={category}>
      <MonthTiles
        month={month}
        loading={loading}
        levelOf={(d) => (done.has(d) ? "done" : "none")}
        onToggle={(d) => void toggle(d)}
      />
    </Card>
  );
}

/**
 * A group's month as round day tiles, like a habit calendar: a day shows the emoji
 * of a habit done that day in a white circle, with a dot when more than one was done.
 * Days with nothing done show their number; upcoming days are outlined. Read-only.
 */
function EmojiMonthTiles({
  month,
  doneByDay,
  total,
  category,
  loading,
}: {
  month: ISODate;
  doneByDay: Map<ISODate, Habit[]>;
  total: number;
  category: Category | undefined;
  loading: boolean;
}) {
  const { today, profile } = useApp();
  const weekStartsOn = profile.week_starts_on;
  return (
    <div aria-busy={loading} className={cn("grid grid-cols-7 gap-x-1.5 gap-y-2 transition-opacity duration-150", loading && "opacity-50")}>
      <Weekdays weekStartsOn={weekStartsOn} />
      {cells(month, weekStartsOn).map((d, i) => {
        if (!d) return <span key={`pad-${i}`} aria-hidden />;
        const future = d > today;
        const list = future ? [] : (doneByDay.get(d) ?? []);
        const first = list[0];
        const label = formatDate(d, { weekday: "long", day: "numeric", month: "long" });
        const summary = future
          ? "upcoming"
          : list.length === 0
            ? "nothing done"
            : `${list.length} of ${total} done: ${list.map((h) => h.title).join(", ")}`;
        // A done day is filled with the habit's chosen color (or its group's color).
        const fill = first ? dotFillPaint(first.color ?? category?.color ?? "gray") : null;
        return (
          <span
            key={d}
            role="img"
            aria-label={`${label}: ${summary}`}
            title={`${label}: ${summary}`}
            className="relative mx-auto flex aspect-square w-full items-center justify-center"
          >
            <span
              className={cn(
                "flex aspect-square w-full items-center justify-center rounded-full text-label tabular-nums",
                future && "ring-1 ring-inset ring-border-strong text-text-disabled",
                !future && first && cn("text-text", fill?.className),
                !future && !first && "bg-hover text-text-secondary",
                d === today && "outline outline-1 outline-offset-2 outline-text-secondary",
              )}
              style={!future && first ? fill?.style : undefined}
            >
              {future || !first || !first.icon ? (
                Number(d.slice(8))
              ) : (
                <span aria-hidden className="text-[clamp(0.625rem,2.4vw,0.875rem)] leading-none">{first.icon}</span>
              )}
            </span>
            {list.length > 1 && (
              <span aria-hidden className="absolute right-0 top-0 size-2.5 rounded-full bg-primary ring-2 ring-bg" />
            )}
          </span>
        );
      })}
    </div>
  );
}

/** A group's month: a day shows the emoji of each habit done that day. Read-only. */
export function GroupMonthCard({
  name,
  category,
  habits,
  month,
  href,
}: {
  name: string;
  category: Category | undefined;
  habits: Habit[];
  month: ISODate;
  href?: string;
}) {
  const { doneHabits, loading } = useHabitsHistory(habits, month, endOfMonth(month));
  return (
    <Card title={name} category={category} href={href}>
      <EmojiMonthTiles month={month} doneByDay={doneHabits} total={habits.length} category={category} loading={loading} />
    </Card>
  );
}

/** A habit's year: one square per day. */
export function HabitYearCard({ habit, year }: { habit: Habit; year: string }) {
  const { categories } = useApp();
  const category = categories.find((c) => c.id === habit.category_id);
  const { done, loading } = useHabitHistory(habit, `${year}-01-01`, `${year}-12-31`);
  return (
    <Card title={`${habit.icon ? `${habit.icon} ` : ""}${habit.title}`} category={category}>
      <YearTiles year={year} loading={loading} levelOf={(d) => (done.has(d) ? "done" : "none")} />
    </Card>
  );
}

/** A group's year: one square per day, filled when all its habits were done. */
export function GroupYearCard({ name, category, habits, year }: { name: string; category: Category | undefined; habits: Habit[]; year: string }) {
  const { counts, loading } = useHabitsHistory(habits, `${year}-01-01`, `${year}-12-31`);
  const total = habits.length;
  return (
    <Card title={name} category={category}>
      <YearTiles year={year} loading={loading} levelOf={(d) => levelOfCount(counts.get(d) ?? 0, total)} />
    </Card>
  );
}

function levelOfCount(n: number, total: number): Level {
  return n === 0 ? "none" : n >= total ? "done" : "partial";
}
