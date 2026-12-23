"use client";

import { useMemo } from "react";
import { useApp } from "@/lib/app-context";
import { useToast } from "@/components/ui/Toast";
import type { ISODate } from "@/lib/dates";
import type { Task } from "@/lib/types";
import { parseLeadingTime } from "@/lib/time";
import { STORAGE_ERROR, useRows } from "@/lib/use-rows";
import { isPhoneWidth } from "@/lib/date-picker";

/**
 * Which tasks a screen shows.
 * - range:  scheduled between two dates (Today, Calendar)
 * - inbox:  no scheduled date
 * - search: title text plus optional filters
 */
export type TaskQuery =
  | { kind: "range"; from: ISODate; to: ISODate }
  | { kind: "inbox" }
  /** Every task in one list, done or not. */
  | { kind: "project"; projectId: string }
  /** Every task, done or not, any date (used by Categories). */
  | { kind: "all" }
  | {
      kind: "search";
      text: string;
      /** category id, "none" for Ungrouped, or undefined for all */
      category?: string;
      status?: "open" | "done";
      when?: "undated" | "past" | "today" | "upcoming";
      today: ISODate;
    };

export type TaskPatch = Partial<Pick<Task, "title" | "is_completed" | "scheduled_date" | "category_id" | "project_id" | "sort_order" | "start_time" | "habit_id" | "description" | "end_time" | "location">>;

const SEARCH_LIMIT = 200;

/** Whether a task belongs on a screen. */
function matches(t: Task, q: TaskQuery): boolean {
  if (t.deleted_at) return false;
  // Tasks in a list live there, not in the Inbox.
  if (q.kind === "inbox") return t.scheduled_date === null && !t.project_id;
  if (q.kind === "project") return t.project_id === q.projectId;
  if (q.kind === "all") return true;
  if (q.kind === "range") return t.scheduled_date !== null && t.scheduled_date >= q.from && t.scheduled_date <= q.to;
  const text = q.text.trim().toLowerCase();
  if (text && !t.title.toLowerCase().includes(text)) return false;
  if (q.category === "none" && t.category_id !== null) return false;
  if (q.category && q.category !== "none" && t.category_id !== q.category) return false;
  if (q.status === "open" && t.is_completed) return false;
  if (q.status === "done" && !t.is_completed) return false;
  const d = t.scheduled_date;
  if (q.when === "undated" && d !== null) return false;
  if (q.when === "past" && !(d !== null && d < q.today)) return false;
  if (q.when === "today" && d !== q.today) return false;
  if (q.when === "upcoming" && !(d !== null && d > q.today)) return false;
  return true;
}

function sortTasks(q: TaskQuery) {
  // Timed tasks come first in time order; the rest keep the user's own order.
  if (q.kind !== "search")
    return (a: Task, b: Task) => {
      if (a.start_time && b.start_time && a.start_time !== b.start_time) return a.start_time < b.start_time ? -1 : 1;
      if (!a.start_time !== !b.start_time) return a.start_time ? -1 : 1;
      return a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
    };
  // Search: undated first, then newest date first.
  return (a: Task, b: Task) => {
    if (a.scheduled_date === b.scheduled_date) return b.created_at.localeCompare(a.created_at);
    if (a.scheduled_date === null) return -1;
    if (b.scheduled_date === null) return 1;
    return b.scheduled_date.localeCompare(a.scheduled_date);
  };
}

/**
 * The user's tasks for a query, with create / update / delete actions. Reads and
 * writes this device's data, so it's instant and works offline; changes sync by themselves.
 */
export function useTasks(query: TaskQuery, options: { enabled?: boolean } = {}) {
  const enabled = options.enabled ?? true;
  const { db, today } = useApp();
  const toast = useToast();
  const { rows, loading } = useRows("tasks");
  const key = JSON.stringify(query);

  const tasks = useMemo(() => {
    if (!enabled) return [];
    const q = JSON.parse(key) as TaskQuery;
    const found = rows.filter((t) => matches(t, q)).sort(sortTasks(q));
    return q.kind === "search" ? found.slice(0, SEARCH_LIMIT) : found;
  }, [rows, key, enabled]);

  const failed = () => toast({ message: STORAGE_ERROR, tone: "error" });

  const create = async (
    rawTitle: string,
    date: ISODate | null,
    categoryId: string | null = null,
    projectId: string | null = null,
    habitId: string | null = null,
  ) => {
    // "8am gym" becomes the title "gym" at 08:00.
    const parsed = parseLeadingTime(rawTitle);
    const { error } = await db.insert("tasks", {
      title: parsed?.title ?? rawTitle,
      start_time: parsed?.time ?? null,
      scheduled_date: date,
      category_id: categoryId,
      ...(projectId ? { project_id: projectId } : {}),
      ...(habitId ? { habit_id: habitId } : {}),
    });
    if (error) failed();
  };

  const update = async (task: Task, patch: TaskPatch) => {
    // Ticking off an Inbox task files it under the day it was done.
    // Tasks in a list stay in their list.
    const movedFromInbox =
      patch.is_completed === true && task.scheduled_date === null && !task.project_id && patch.scheduled_date === undefined;
    if (movedFromInbox) patch = { ...patch, scheduled_date: today };
    // A task moved to another day goes to the end of that day's list.
    if (patch.scheduled_date !== undefined && patch.scheduled_date !== task.scheduled_date && patch.sort_order === undefined) {
      patch = { ...patch, sort_order: Date.now() };
    }
    const { error } = await db.update("tasks", task.id, patch);
    if (error) {
      failed();
      return false;
    }
    if (movedFromInbox) toast({ message: `Done. Moved to today's list.` });
    return true;
  };

  const remove = async (task: Task) => {
    const { error } = await db.update("tasks", task.id, { deleted_at: new Date(db.now()).toISOString() });
    if (error) return failed();
    // Phones: no toast, so the Undo bar does not cover the list.
    if (!isPhoneWidth()) toast({
      message: "Task deleted",
      action: {
        label: "Undo",
        onClick: async () => {
          const { error: undoError } = await db.update("tasks", task.id, { deleted_at: null });
          if (undoError) failed();
        },
      },
    });
  };

  /** Move a task to sit between two neighbours (either may be missing at the ends). */
  const reorder = (task: Task, before: Task | null, after: Task | null) => {
    let sort_order: number;
    if (before && after) sort_order = (before.sort_order + after.sort_order) / 2;
    else if (before) sort_order = before.sort_order + 1000;
    else if (after) sort_order = after.sort_order - 1000;
    else return;
    if (sort_order === task.sort_order) return;
    return update(task, { sort_order });
  };

  return { tasks, loading: enabled && loading, create, update, remove, reorder };
}

export type TaskActions = Pick<ReturnType<typeof useTasks>, "create" | "update" | "remove"> &
  Partial<Pick<ReturnType<typeof useTasks>, "reorder">>;
