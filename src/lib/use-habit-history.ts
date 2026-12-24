"use client";

import { useMemo, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "./app-context";
import type { ISODate } from "./dates";
import type { LocalDb } from "./offline/local-db";
import type { Category, Habit, Task } from "./types";
import { STORAGE_ERROR, useRows } from "./use-rows";

/**
 * A habit's tasks between two dates: those added from the habit, and those
 * typed by hand with its name.
 */
function habitRows(tasks: Task[], habit: Habit, from: ISODate, to: ISODate): Task[] {
  const title = habit.title.trim().toLowerCase();
  return tasks.filter(
    (t) =>
      !t.deleted_at &&
      t.scheduled_date !== null &&
      t.scheduled_date >= from &&
      t.scheduled_date <= to &&
      (t.habit_id === habit.id || (!t.habit_id && t.title.toLowerCase() === title)),
  );
}

/** The same id for the same habit and day on every device, so marking a day twice can't add two tasks. */
async function habitDayId(habitId: string, date: ISODate): Promise<string> {
  if (!crypto.subtle) return crypto.randomUUID();
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`todaze:${habitId}:${date}`)));
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Adds a completed task for a habit on a day that has none. False when it couldn't be saved. */
export async function addHabitDone(db: LocalDb, habit: Habit, date: ISODate, categories: Category[]): Promise<boolean> {
  const id = await habitDayId(habit.id, date);
  const fields = {
    title: habit.title,
    scheduled_date: date,
    is_completed: true,
    category_id: categories.some((c) => c.id === habit.category_id) ? habit.category_id : null,
    habit_id: habit.id,
  };
  // Marked before, then deleted or moved: a deleted one comes back, a moved one stays where it is.
  const old = db.get<Task>("tasks", id);
  if (old?.deleted_at) return !(await db.update("tasks", id, { ...fields, deleted_at: null })).error;
  if (old) return !(await db.insert("tasks", fields)).error;
  return !(await db.insert("tasks", fields, { id, shared: true })).error;
}

/**
 * How many of a group's habits were done on each day between two dates
 * (read-only; used for a category's heatmap).
 */
export function useHabitsHistory(habits: Habit[], from: ISODate, to: ISODate) {
  const { rows, loading } = useRows("tasks");
  const { counts, doneHabits } = useMemo(() => {
    const next = new Map<ISODate, number>();
    const byDay = new Map<ISODate, Habit[]>();
    for (const h of habits) {
      // Each habit counts once per day, however many of its tasks were done.
      for (const d of new Set(habitRows(rows, h, from, to).filter((t) => t.is_completed).map((t) => t.scheduled_date!))) {
        next.set(d, (next.get(d) ?? 0) + 1);
        byDay.set(d, [...(byDay.get(d) ?? []), h]);
      }
    }
    return { counts: next, doneHabits: byDay };
  }, [rows, habits, from, to]);
  return { counts, doneHabits, loading };
}

/**
 * A habit's completions between two dates, read from its tasks: a day is done
 * when a task added from the habit (or with the same name) was completed that day.
 * `toggle` marks or unmarks a day by completing or un-completing that task,
 * adding one when the day has none.
 */
export function useHabitHistory(habit: Habit | undefined, from: ISODate, to: ISODate) {
  const { db, categories } = useApp();
  const toast = useToast();
  const { rows: tasks, loading } = useRows("tasks");
  const busy = useRef(new Set<ISODate>());

  const rows = useMemo(() => (habit ? habitRows(tasks, habit, from, to) : []), [tasks, habit, from, to]);
  const done = useMemo(() => new Set(rows.filter((r) => r.is_completed).map((r) => r.scheduled_date!)), [rows]);

  const toggle = async (date: ISODate) => {
    if (!habit || busy.current.has(date)) return;
    busy.current.add(date);
    const onDay = rows.filter((r) => r.scheduled_date === date);
    let ok = true;
    if (onDay.some((r) => r.is_completed)) {
      // Unmark: every completed task for the habit that day becomes not done.
      for (const r of onDay.filter((x) => x.is_completed)) {
        ok = !(await db.update("tasks", r.id, { is_completed: false })).error && ok;
      }
    } else if (onDay.length > 0) {
      ok = !(await db.update("tasks", onDay[0].id, { is_completed: true })).error;
    } else {
      ok = await addHabitDone(db, habit, date, categories);
    }
    busy.current.delete(date);
    if (!ok) toast({ message: STORAGE_ERROR, tone: "error" });
  };

  return { done, loading, toggle };
}
