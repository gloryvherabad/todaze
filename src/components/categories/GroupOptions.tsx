"use client";

import { useMemo } from "react";
import { useApp } from "@/lib/app-context";
import type { Category } from "@/lib/types";
import { useRows } from "@/lib/use-rows";

export type GroupPlace = "tasks" | "habits" | "recurring";

type Place = "tasks" | "lists" | "habits" | "recurring";

const PLACES: { key: Place; label: string }[] = [
  { key: "tasks", label: "To do" },
  { key: "lists", label: "Lists" },
  { key: "habits", label: "Habits" },
  { key: "recurring", label: "Recurring" },
];

/** Which groups are used where. Groups are shared across the app. */
function useGroupUsage(): Record<Place, Set<string>> {
  const { habits } = useApp();
  const { rows: tasks } = useRows("tasks");
  const { rows: recurring } = useRows("list_tasks");
  return useMemo(() => {
    const ids = (rows: Array<{ category_id: string | null }>) =>
      new Set(rows.map((x) => x.category_id).filter((x): x is string => !!x));
    const open = tasks.filter((t) => !t.deleted_at);
    return {
      tasks: ids(open.filter((t) => !t.project_id)),
      lists: ids(open.filter((t) => !!t.project_id)),
      habits: ids(habits),
      recurring: ids(recurring),
    };
  }, [tasks, habits, recurring]);
}

/**
 * The group <option>s for a dropdown. Each says where the group is used,
 * e.g. "Home · To do, Habits", or "Home · Not used yet".
 */
export function GroupOptions({
  categories,
  selected,
}: {
  categories: Category[];
  place?: GroupPlace;
  /** The picked group shows just its name, so the closed dropdown stays short. */
  selected?: string | null;
}) {
  const usage = useGroupUsage();
  return (
    <>
      {categories.map((c) => {
        const where = PLACES.filter((p) => usage[p.key].has(c.id)).map((p) => p.label);
        return (
          <option key={c.id} value={c.id}>
            {c.id === selected ? c.name : `${c.name} · ${where.length ? where.join(", ") : "Not used yet"}`}
          </option>
        );
      })}
    </>
  );
}
