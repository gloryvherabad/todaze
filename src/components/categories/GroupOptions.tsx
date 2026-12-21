"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/app-context";
import type { Category } from "@/lib/types";

export type GroupPlace = "tasks" | "habits" | "recurring";

type Place = "tasks" | "goals" | "habits" | "recurring";

const PLACES: { key: Place; label: string }[] = [
  { key: "tasks", label: "To do" },
  { key: "goals", label: "Goals" },
  { key: "habits", label: "Habits" },
  { key: "recurring", label: "Recurring" },
];

type Usage = Record<Place, Set<string>>;
type Loaded = Omit<Usage, "habits">;

// Shared by every group dropdown on the page; refreshed when one mounts.
let cached: Loaded | null = null;

type Row = { category_id: string | null; project_id?: string | null };

/** Which groups are used where. Groups are one shared list across the app. */
function useGroupUsage(): Usage {
  const { supabase, habits } = useApp();
  const [loaded, setLoaded] = useState(cached);

  useEffect(() => {
    let live = true;
    const loadTasks = async (): Promise<Row[]> => {
      const withGoals = await supabase
        .from("tasks")
        .select("category_id, project_id")
        .not("category_id", "is", null)
        .is("deleted_at", null);
      if (!withGoals.error) return (withGoals.data ?? []) as Row[];
      // Before the goals migration there's no project_id column.
      const plain = await supabase.from("tasks").select("category_id").not("category_id", "is", null);
      return (plain.data ?? []) as Row[];
    };
    void Promise.all([
      loadTasks(),
      supabase.from("list_tasks").select("category_id").not("category_id", "is", null),
    ]).then(([tasks, r]) => {
      const ids = (rows: Row[]) =>
        new Set(rows.map((x) => x.category_id).filter((x): x is string => !!x));
      cached = {
        tasks: ids(tasks.filter((t) => !t.project_id)),
        goals: ids(tasks.filter((t) => !!t.project_id)),
        recurring: ids((r.data ?? []) as Row[]),
      };
      if (live) setLoaded(cached);
    });
    return () => {
      live = false;
    };
  }, [supabase]);

  return {
    tasks: loaded?.tasks ?? new Set(),
    goals: loaded?.goals ?? new Set(),
    recurring: loaded?.recurring ?? new Set(),
    habits: new Set(habits.map((h) => h.category_id).filter((x): x is string => !!x)),
  };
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
