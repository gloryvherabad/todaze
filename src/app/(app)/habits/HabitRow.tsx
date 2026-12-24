"use client";

import { TaskCheck } from "@/components/ui/TaskCheck";
import { dotPaint } from "@/lib/categories";
import { cn } from "@/lib/cn";
import type { Category, Habit } from "@/lib/types";

/** One habit row: tap the name for its drawer; the checkbox marks it done today. */
export function HabitRow({
  habit,
  group,
  done,
  onOpen,
  onToggle,
}: {
  habit: Habit;
  group: Category | undefined;
  done: boolean;
  onOpen: () => void;
  onToggle: (checked: boolean) => void;
}) {
  const dot = habit.color ?? group?.color;
  const paint = dot ? dotPaint(dot) : null;
  return (
    <li className="group/habit flex min-h-touch items-center gap-3">
      {habit.icon ? (
        // Just the emoji: the habit's color shows in the tracker and calendars.
        <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center text-xl">
          {habit.icon}
        </span>
      ) : (
        <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center">
          <span className={cn("size-3 rounded-full", paint ? paint.className : "border border-text-disabled")} style={paint?.style} />
        </span>
      )}
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-touch min-w-0 flex-1 items-center py-1.5 text-left text-body underline-offset-2 hover:underline"
      >
        {/* Long names wrap on phones, where there's less room beside the button. */}
        <span className="min-w-0 break-words md:truncate">{habit.title}</span>
      </button>
      <TaskCheck label={habit.title} checked={done} onChange={onToggle} />
    </li>
  );
}
