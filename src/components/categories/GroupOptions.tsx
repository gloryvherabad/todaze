"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/app-context";
import type { Category } from "@/lib/types";

export type GroupPlace = "tasks" | "habits" | "recurring";

const PLACE_LABEL: Record<GroupPlace, string> = {
  tasks: "To do",
  habits: "Habits",
  recurring: "Recurring",
};

type Usage = Record<GroupPlace, Set<string>>;

// Shared by every group dropdown on the page; refreshed when one mounts.
let cached: { tasks: Set<string>; recurring: Set<string> } | null = null;

/**
 * Which groups are used where. Groups are one shared list, so the dropdown
 * shows them under the places they're used in.
 */
function useGroupUsage(): Usage {
  const { supabase, habits } = useApp();
  const [loaded, setLoaded] = useState(cached);

  useEffect(() => {
    let live = true;
    void Promise.all([
      supabase.from("tasks").select("category_id").not("category_id", "is", null),
      supabase.from("list_tasks").select("category_id").not("category_id", "is", null),
    ]).then(([t, r]) => {
      const ids = (rows: { category_id: string | null }[] | null) =>
        new Set((rows ?? []).map((x) => x.category_id).filter((x): x is string => !!x));
      cached = { tasks: ids(t.data), recurring: ids(r.data) };
      if (live) setLoaded(cached);
    });
    return () => {
      live = false;
    };
  }, [supabase]);

  return {
    tasks: loaded?.tasks ?? new Set(),
    recurring: loaded?.recurring ?? new Set(),
    habits: new Set(habits.map((h) => h.category_id).filter((x): x is string => !!x)),
  };
}

/**
 * The group <option>s for a dropdown, split by where each group is used.
 * This page's own groups come first; groups used nowhere yet come last.
 * Each group is listed once.
 */
export function GroupOptions({ categories, place }: { categories: Category[]; place: GroupPlace }) {
  const usage = useGroupUsage();
  const order: GroupPlace[] = [place, ...(["tasks", "habits", "recurring"] as const).filter((p) => p !== place)];
  const placed = new Set<string>();
  const sections = order.map((p) => {
    const items = categories.filter((c) => !placed.has(c.id) && usage[p].has(c.id));
    items.forEach((c) => placed.add(c.id));
    return { label: `Used in ${PLACE_LABEL[p]}`, items };
  });
  sections.push({ label: "Not used yet", items: categories.filter((c) => !placed.has(c.id)) });

  return (
    <>
      {sections
        .filter((s) => s.items.length > 0)
        .map((s) => (
          <optgroup key={s.label} label={s.label}>
            {s.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        ))}
    </>
  );
}
