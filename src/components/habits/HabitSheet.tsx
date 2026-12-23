"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { ActionRow } from "@/components/tasks/TaskSheet";
import type { Habit } from "@/lib/types";
import { X } from "lucide-react";

export type HabitSheetItem = { label: string; icon: ReactNode; destructive?: boolean; onSelect: () => void };

/**
 * The drawer that opens when a habit is tapped. It shows the habit and everything you can
 * do with it. Each option closes the drawer first, then runs.
 */
export function HabitSheet({
  habit,
  groupName,
  items,
  onClose,
}: {
  habit: Habit;
  groupName: string | null;
  items: HabitSheetItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Close first, so a dialog the option opens (reschedule, edit, delete) shows on its own.
  const run = (item: HabitSheetItem) => {
    onClose();
    item.onSelect();
  };

  const main = items.filter((i) => !i.destructive);
  const danger = items.filter((i) => i.destructive);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (pressedBackdrop.current && e.target === ref.current) onClose();
        pressedBackdrop.current = false;
      }}
      aria-label="Habit options"
      className="ui-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-visible rounded-t-2xl border-0 bg-bg p-0 text-text shadow-popover"
    >
      <div className="flex flex-col gap-3 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div aria-hidden className="mx-auto h-1 w-10 rounded-full bg-border-strong" />

        <div className="flex items-center justify-between">
          <IconButton label="Close" size="sm" icon={<X className="size-5" />} onClick={onClose} />
        </div>

        <div className="rounded-lg bg-surface px-4 py-3">
          <div className="flex min-h-touch items-center gap-3">
            {habit.icon && <span aria-hidden className="text-xl">{habit.icon}</span>}
            <h2 className="min-w-0 flex-1 break-words text-subheading font-semibold text-text">{habit.title}</h2>
          </div>
          {groupName && <p className="pb-2 text-secondary text-text-secondary">{groupName}</p>}
        </div>

        <div className="rounded-lg bg-surface px-4">
          {main.map((item) => (
            <ActionRow key={item.label} icon={item.icon} label={item.label} onSelect={() => run(item)} />
          ))}
        </div>

        {danger.length > 0 && (
          <div className="rounded-lg bg-surface px-4">
            {danger.map((item) => (
              <ActionRow key={item.label} icon={item.icon} label={item.label} destructive onSelect={() => run(item)} />
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}
