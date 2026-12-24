"use client";

import { readLocal } from "@/lib/local-store";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { CategoryOverview } from "@/components/habits/HabitOverview";
import { ChecklistOverview } from "@/components/habits/ChecklistOverview";
import { HabitMonthCard, HabitYearCard } from "@/components/habits/HabitMonthCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { cn } from "@/lib/cn";
import { useApp } from "@/lib/app-context";
import { addMonths, formatDate, startOfMonth, type ISODate } from "@/lib/dates";

type By = "habit" | "category";
const BY_KEY = "todaze.habits.overviewBy";

/**
 * Every habit's history, one heatmap each, in the same order as the Habits
 * page; or one heatmap per category with its habits combined.
 */
export function HabitOverviewView() {
  const { categories, habits, today } = useApp();
  // Category view by default.
  const [by, setBy] = useState<By>("category");
  // The month the habit cards show; one for all of them.
  const [month, setMonth] = useState<ISODate>(startOfMonth(today));
  // Habit cards: one month of tiles, or the whole year.
  const [span, setSpan] = useState<"month" | "year">("month");
  const year = month.slice(0, 4);
  const step = (dir: 1 | -1) => setMonth(addMonths(month, span === "year" ? dir * 12 : dir));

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
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Span" className="flex rounded-md border border-border p-0.5">
              {(["month", "year"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={span === v}
                  onClick={() => setSpan(v)}
                  className={cn(
                    "relative tap h-8 rounded-sm px-3 text-secondary font-medium",
                    span === v ? "bg-primary text-on-primary" : "text-text-secondary hover:bg-hover hover:text-text",
                  )}
                >
                  {v === "year" ? "Year" : "Month"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <IconButton label={span === "year" ? "Previous year" : "Previous month"} icon={<ChevronLeft className="size-4" />} onClick={() => step(-1)} />
              <span className="min-w-36 text-center text-subheading tabular-nums" aria-live="polite">
                {span === "year" ? year : formatDate(month, { month: "long", year: "numeric" })}
              </span>
              <IconButton label={span === "year" ? "Next year" : "Next month"} icon={<ChevronRight className="size-4" />} onClick={() => step(1)} />
            </div>
          </div>
          {span === "year" ? (
            <div className="flex flex-col gap-3">
              {ordered.map((h) => (
                <section key={h.id} id={`habit-${h.id}`} aria-label={h.title} className="scroll-mt-6 min-w-0">
                  <HabitYearCard habit={h} year={year} />
                </section>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {ordered.map((h) => (
                <section key={h.id} id={`habit-${h.id}`} aria-label={h.title} className="scroll-mt-6 min-w-0">
                  <HabitMonthCard habit={h} month={month} />
                </section>
              ))}
            </div>
          )}
        </>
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
