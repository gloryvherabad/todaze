"use client";

import { useMemo } from "react";
import { useApp } from "@/lib/app-context";
import type { Category } from "@/lib/types";
import { useRows } from "@/lib/use-rows";

export type GroupPlace = "tasks" | "habits" | "recurring";

type Place = "lists" | "habits" | "recurring";

/** The dropdown sections, in order. A group appears under each place it is used. */
const SECTIONS: { key: Place; label: string }[] = [
  { key: "habits", label: "Habits" },
  { key: "recurring", label: "Checklists" },
  { key: "lists", label: "Goals" },
];

/** Which groups are used where. Groups are shared across the app. */
function useGroupUsage(): Record<Place, Set<string>> {
  const { habits } = useApp();
  const { rows: tasks } = useRows("tasks");
  const { rows: recurring } = useRows("list_tasks");
  return useMemo(() => {
    const ids = (rows: Array<{ category_id: string | null }>) =>
      new Set(rows.map((x) => x.category_id).filter((x): x is string => !!x));
    return {
      lists: ids(tasks.filter((t) => !t.deleted_at && !!t.project_id)),
      habits: ids(habits),
      recurring: ids(recurring),
    };
  }, [tasks, habits, recurring]);
}

/** The section for groups that no habit, recurring task or list uses yet. */
export const NOT_USED_YET = "Not used yet";

/**
 * The groups under each section, in order. A group used in To do and Habits appears in both.
 * Every place is listed, even with no groups yet. Groups used nowhere go under NOT_USED_YET,
 * which is left out when there are none.
 */
export function useGroupSections(categories: Category[]): { label: string; items: Category[] }[] {
  const usage = useGroupUsage();
  const sections = SECTIONS.map(({ key, label }) => ({
    label,
    items: categories.filter((c) => usage[key].has(c.id)),
  }));
  const unused = categories.filter((c) => !SECTIONS.some(({ key }) => usage[key].has(c.id)));
  return unused.length > 0 ? [...sections, { label: NOT_USED_YET, items: unused }] : sections;
}

/** The groups for a dropdown, under their sections. */
export function GroupOptions({ categories, place }: { categories: Category[]; place?: GroupPlace }) {
  // A habit only picks from habit groups (plus groups no one uses yet).
  const sections = useGroupSections(categories)
    .filter((section) => place !== "habits" || section.label === "Habits" || section.label === NOT_USED_YET)
    .filter((section) => section.items.length > 0);
  return (
    <>
      {sections.map(({ label, items }) => (
        <optgroup key={label} label={label}>
          {items.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
