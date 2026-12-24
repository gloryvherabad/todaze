"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Category, Habit } from "@/lib/types";
import { isUncat, UNCAT, type GroupTabs } from "./group-tabs";

/**
 * Rows of one kind. On the All tab they're laid out by group (ungrouped first,
 * then groups in name order); on a group's tab, as one list. Checklists show
 * their groups as a simple list instead, and each one opens its page.
 */
export function GroupedRows<T extends { id: string; category_id: string | null }>({
  isHabits,
  tab,
  xs,
  categories,
  habits,
  renderRow,
}: {
  isHabits: boolean;
  tab: GroupTabs;
  xs: T[];
  categories: Category[];
  habits: Habit[];
  renderRow: (x: T) => ReactNode;
}) {
  const router = useRouter();

  if (tab.activeGroup || tab.onUncat) return <ul>{xs.map(renderRow)}</ul>;

  // Checklists: every group as a simple list, even an empty one.
  if (!isHabits) {
    const listRows = [
      ...(xs.some((x) => isUncat(x, categories)) ? [{ id: UNCAT, name: "Ungrouped", items: xs.filter((x) => isUncat(x, categories)) }] : []),
      // Habit-only groups stay on the Habits page. Empty groups (new lists) show here.
      ...categories
        .filter((c) => xs.some((x) => x.category_id === c.id) || !habits.some((h) => h.category_id === c.id))
        .map((c) => ({ id: c.id, name: c.name, items: xs.filter((x) => x.category_id === c.id) })),
    ];
    return (
      <ul className="border-t border-border">
        {listRows.map((g) => (
          <li key={g.id} className="border-b border-border">
            <button
              type="button"
              onClick={() => router.push(`/recurring/${g.id}`)}
              className="flex min-h-touch w-full items-center gap-3 text-left text-body hover:bg-hover"
            >
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              <span className="shrink-0 text-secondary text-text-secondary">{g.items.length}</span>
              <ChevronRight className="size-5 shrink-0 text-text-secondary" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    );
  }

  // Habits: one section per group, ungrouped first.
  const sections = [
    { id: UNCAT, name: "Ungrouped", items: xs.filter((x) => isUncat(x, categories)) },
    ...categories.map((c) => ({ id: c.id, name: c.name, items: xs.filter((x) => x.category_id === c.id) })),
  ].filter((g) => g.items.length > 0);

  return sections.map((g) => (
    <div key={g.id} role="group" aria-label={g.name} className="mt-4 first:mt-1">
      <h3
        className={cn(
          "flex items-center gap-1.5 text-label uppercase tracking-wide text-text-secondary",
          sections.length === 1 && g.id === UNCAT && "sr-only",
        )}
      >
        <span className="truncate">{g.name}</span>
        <span className="shrink-0 font-normal">({g.items.length})</span>
      </h3>
      <ul>{g.items.map(renderRow)}</ul>
    </div>
  ));
}
