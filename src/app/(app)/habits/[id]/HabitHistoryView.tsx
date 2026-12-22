"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { HabitOverview } from "@/components/habits/HabitOverview";
import { useApp } from "@/lib/app-context";

/** A habit's own history page. */
export function HabitHistoryView({ id }: { id: string }) {
  const { habits } = useApp();
  const habit = habits.find((h) => h.id === id);

  return (
    <>
      <Link href="/habits" className="max-md:hidden relative tap mb-4 inline-flex items-center gap-1 text-secondary text-text-secondary hover:text-text">
        <ChevronLeft className="size-4" aria-hidden />
        Habits
      </Link>
      {habit ? (
        <HabitOverview habit={habit} heading={<h1 className="min-w-0 text-heading break-words">{habit.title}</h1>} />
      ) : (
        <p className="text-body text-text-secondary">This habit doesn&apos;t exist or was deleted.</p>
      )}
    </>
  );
}
