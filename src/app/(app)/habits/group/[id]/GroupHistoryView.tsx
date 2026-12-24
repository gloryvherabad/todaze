"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight as Next } from "lucide-react";
import { useState } from "react";
import { GroupMonthCard } from "@/components/habits/HabitMonthCard";
import { IconButton } from "@/components/ui/IconButton";
import { useApp } from "@/lib/app-context";
import { addMonths, formatDate, startOfMonth, type ISODate } from "@/lib/dates";
import { dotPaint } from "@/lib/categories";

/** A habit group's month, with the habits in it listed below. */
export function GroupHistoryView({ id }: { id: string }) {
  const { categories, habits, today } = useApp();
  const [month, setMonth] = useState<ISODate>(startOfMonth(today));
  const category = categories.find((c) => c.id === id);
  const groupHabits = habits.filter((h) => h.category_id === id);

  return (
    <>
      <Link href="/habits/overview" className="max-md:hidden relative tap mb-4 inline-flex items-center gap-1 text-secondary text-text-secondary hover:text-text">
        <ChevronLeft className="size-4" aria-hidden />
        Habit Overview
      </Link>
      {category ? (
        <>
          <div className="mb-5 flex items-center justify-between gap-3">
            <h1 className="min-w-0 text-heading break-words">{category.name}</h1>
            <div className="flex shrink-0 items-center gap-1">
              <IconButton label="Previous month" icon={<ChevronLeft className="size-4" />} onClick={() => setMonth(addMonths(month, -1))} />
              <span className="min-w-36 text-center text-subheading tabular-nums" aria-live="polite">
                {formatDate(month, { month: "long", year: "numeric" })}
              </span>
              <IconButton label="Next month" icon={<Next className="size-4" />} onClick={() => setMonth(addMonths(month, 1))} />
            </div>
          </div>

          <div className="max-w-xl">
            <GroupMonthCard name={category.name} category={category} habits={groupHabits} month={month} />
          </div>

          <h2 className="mt-8 mb-2 text-label uppercase tracking-wide text-text-secondary">
            Habits <span className="font-normal">({groupHabits.length})</span>
          </h2>
          {groupHabits.length === 0 ? (
            <p className="text-body text-text-secondary">No habits in this group yet.</p>
          ) : (
            <ul className="border-t border-border">
              {groupHabits.map((h) => {
                const paint = dotPaint(h.color ?? category.color);
                return (
                  <li key={h.id} className="border-b border-border">
                    <Link href={`/habits/${h.id}`} className="flex min-h-touch items-center gap-3 text-left text-body hover:bg-hover">
                      {h.icon ? (
                        <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center text-xl">
                          {h.icon}
                        </span>
                      ) : (
                        <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center">
                          <span className={paint.className} style={paint.style} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1 break-words">{h.title}</span>
                      <Next className="size-5 shrink-0 text-text-secondary" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <p className="text-body text-text-secondary">This group doesn&apos;t exist or was deleted.</p>
      )}
    </>
  );
}
