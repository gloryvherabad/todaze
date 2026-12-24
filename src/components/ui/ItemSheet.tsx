"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { ActionRow } from "@/components/tasks/TaskSheet";
import { X } from "lucide-react";
import { CategoryBadge } from "@/components/ui/CategoryBadge";
import type { Category } from "@/lib/types";

export type SheetItem = { label: string; icon: ReactNode; destructive?: boolean; onSelect: () => void };

/**
 * The drawer that opens when a habit or checklist item is tapped. It shows the item and
 * everything you can do with it. Each option closes the drawer first, then runs.
 */
export function ItemSheet({
  title,
  icon,
  group,
  label,
  items,
  onClose,
  onRename,
}: {
  title: string;
  icon?: string | null;
  /** The habit or task's group, shown as a pill on the right of the title. */
  group: Category | null;
  /** What the drawer is for, read by screen readers, e.g. "Habit options". */
  label: string;
  items: SheetItem[];
  onClose: () => void;
  /** When set, the title can be edited in place and this saves the new name. */
  onRename?: (title: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  // Close first, so a dialog the option opens (reschedule, edit, delete) shows on its own.
  const run = (item: SheetItem) => {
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
      aria-label={label}
      className="ui-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-visible rounded-t-2xl border-0 bg-bg p-0 text-text shadow-popover"
    >
      <div className="flex flex-col gap-3 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div aria-hidden className="mx-auto h-1 w-10 rounded-full bg-border-strong" />

        <div className="flex items-center justify-between">
          <IconButton label="Close" size="sm" icon={<X className="size-5" />} onClick={onClose} />
        </div>

        <div className="rounded-lg bg-surface px-4 py-3">
          <div className="flex min-h-touch items-center gap-3">
            {icon && <span aria-hidden className="text-xl">{icon}</span>}
            {onRename ? (
              <input
                key={title}
                defaultValue={title}
                aria-label="Task name"
                maxLength={500}
                onBlur={(e) => {
                  const next = e.currentTarget.value.trim();
                  if (!next) {
                    e.currentTarget.value = title;
                    return;
                  }
                  if (next !== title) onRename(next);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className="min-w-0 flex-1 bg-transparent text-subheading font-semibold text-text outline-none"
              />
            ) : (
              <h2 className="min-w-0 flex-1 break-words text-subheading font-semibold text-text">{title}</h2>
            )}
            {group && <CategoryBadge name={group.name} color={group.color} className="shrink-0" />}
          </div>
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
