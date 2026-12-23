"use client";

import { readLocal } from "@/lib/local-store";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft } from "lucide-react";
import { CategoryOverview, HabitOverview } from "@/components/habits/HabitOverview";
import { ChecklistOverview } from "@/components/habits/ChecklistOverview";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useApp } from "@/lib/app-context";

type By = "habit" | "category";
const BY_KEY = "todaze.habits.overviewBy";

/**
 * Every habit's history, one heatmap each, in the same order as the Habits
 * page; or one heatmap per category with its habits combined.
 */
export function HabitOverviewView() {
  const { categories, habits } = useApp();
  // Category view by default.
  const [by, setBy] = useState<By>("category");

  // Remember the choice on this device. A link to one habit (#habit-…) always shows habits.
  useEffect(() => {
    if (location.hash.startsWith("#habit-") || readLocal(BY_KEY) === "habit") setBy("habit");
  }, []);
  // A link to one habit: once the Habit view is showing, scroll to it and drop the hash.
  useEffect(() => {
    if (by !== "habit" || !location.hash.startsWith("#habit-")) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
    history.replaceState(history.state, "", location.pathname + location.search);
  }, [by]);
  const choose = (next: By) => {
    setBy(next);
    localStorage.setItem(BY_KEY, next);
  };

  const groups = [
    ...categories.map((c) => ({ id: c.id, category: c, name: c.name, habits: habits.filter((h) => h.category_id === c.id) })),
    {
      id: "none",
      category: undefined,
      name: "Ungrouped",
      habits: habits.filter((h) => !h.category_id || !categories.some((c) => c.id === h.category_id)),
    },
  ].filter((g) => g.habits.length > 0);
  const ordered = groups.flatMap((g) => g.habits);

  return (
    <>
      <Link href="/habits" className="max-md:hidden relative tap mb-4 inline-flex items-center gap-1 text-secondary text-text-secondary hover:text-text">
        <ChevronLeft className="size-4" aria-hidden />
        Habits
      </Link>
      <PageHeader
        title="Habit Overview"
        actions={
          ordered.length > 0 && (
            <label className="flex items-center gap-2 text-secondary text-text-secondary">
              <span className="max-sm:sr-only">View by</span>
              <span className="relative">
                <select
                  value={by}
                  onChange={(e) => choose(e.target.value as By)}
                  className="h-9 appearance-none rounded-md border border-border-strong bg-bg pr-8 pl-3 text-secondary font-medium text-text hover:bg-hover focus:border-primary focus:outline-none"
                >
                  <option value="habit">Habit</option>
                  <option value="category">Group</option>
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" aria-hidden />
              </span>
            </label>
          )
        }
      />
      {ordered.length === 0 ? (
        <EmptyState title="No habits yet" description="Add a habit on the Habits page to see its history here." />
      ) : by === "habit" ? (
        ordered.map((h) => (
          <section
            key={h.id}
            id={`habit-${h.id}`}
            aria-label={h.title}
            className="scroll-mt-6 border-b border-border py-6 first:pt-0 last:border-b-0"
          >
            <HabitOverview habit={h} heading={<h2 className="min-w-0 text-subheading break-words">{h.title}</h2>} />
          </section>
        ))
      ) : (
        groups.map((g) => (
          <section key={g.id} aria-label={g.name} className="border-b border-border py-6 first:pt-0 last:border-b-0">
            <CategoryOverview
              category={g.category}
              habits={g.habits}
              heading={
                <div className="min-w-0">
                  <h2 className="text-subheading break-words">{g.name}</h2>
                  <p className="line-clamp-2 text-secondary text-text-secondary">{g.habits.map((h) => h.title).join(", ")}</p>
                </div>
              }
            />
          </section>
        ))
      )}
      <ChecklistOverview />
    </>
  );
}
