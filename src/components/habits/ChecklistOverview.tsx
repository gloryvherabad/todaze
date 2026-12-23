"use client";

import { useMemo } from "react";
import { useRecurringTasks } from "@/app/(app)/habits/RecurringTasks";
import { useApp } from "@/lib/app-context";
import { checkStats, type CheckStats } from "@/lib/checklist-stats";
import { formatDate, type ISODate } from "@/lib/dates";
import { useRows } from "@/lib/use-rows";

/** A round gauge: the share of the window that the item was checked. */
function Ring({ fraction }: { fraction: number }) {
  const pct = Math.min(Math.max(fraction, 0), 1);
  const circumference = 2 * Math.PI * 15.5;
  return (
    <svg viewBox="0 0 36 36" className="size-12 shrink-0 -rotate-90" aria-hidden>
      <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="3" className="stroke-border" />
      <circle
        cx="18"
        cy="18"
        r="15.5"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-primary"
        strokeDasharray={`${pct * circumference} ${circumference}`}
      />
    </svg>
  );
}

function StatCard({ children }: { children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg bg-surface p-4">{children}</div>;
}

/** One checklist item's numbers: times checked with a ring, and the average gap between checks. */
function ChecklistStats({ stats }: { stats: CheckStats }) {
  const shortDate = (iso: ISODate) => formatDate(iso, { day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <StatCard>
        <div className="min-w-0">
          <p className="text-subheading font-semibold text-text">
            {stats.times}/{stats.window || 0}
          </p>
          <p className="text-body text-text">Times checked</p>
          {stats.last && (
            <p className="text-secondary text-text-secondary">
              Last checked:
              <br />
              {shortDate(stats.last)}
            </p>
          )}
        </div>
        <Ring fraction={stats.window ? stats.times / stats.window : 0} />
      </StatCard>
      <StatCard>
        <div className="min-w-0">
          <p className="text-subheading font-semibold text-text">{stats.gap === null ? "—" : `${stats.gap} days`}</p>
          <p className="text-body text-text">Between checks</p>
        </div>
      </StatCard>
    </div>
  );
}

/** Checklists on the overview: each item with its own stats. */
export function ChecklistOverview() {
  const { categories, today } = useApp();
  const { items, loading } = useRecurringTasks();
  const { rows: tasks } = useRows("tasks");

  // Days each checklist item was checked (completed tasks made from it).
  const daysByItem = useMemo(() => {
    const map: Record<string, ISODate[]> = {};
    for (const t of tasks) {
      if (!t.list_task_id || !t.is_completed || t.deleted_at || !t.scheduled_date) continue;
      (map[t.list_task_id] ??= []).push(t.scheduled_date);
    }
    return map;
  }, [tasks]);

  if (loading || items.length === 0) return null;

  return (
    <section aria-labelledby="checklists-overview" className="border-b border-border py-6">
      <h2 id="checklists-overview" className="mb-4 text-subheading">
        Checklists
      </h2>
      {items.map((item) => (
        <div key={item.id} className="mb-6 last:mb-0">
          <h3 className="mb-2 text-body font-semibold break-words">
            {item.title}
            {categories.some((c) => c.id === item.category_id) && (
              <span className="ml-2 font-normal text-text-secondary">
                {categories.find((c) => c.id === item.category_id)?.name}
              </span>
            )}
          </h3>
          <ChecklistStats stats={checkStats(daysByItem[item.id] ?? [], today)} />
        </div>
      ))}
    </section>
  );
}
