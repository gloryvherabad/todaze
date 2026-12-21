"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Category, Habit } from "@/lib/types";
import { formatTimeOfDay } from "@/lib/time";
import { TaskCheck } from "./TaskCheck";
import { CategoryBadge } from "./CategoryBadge";
import { Menu, type MenuItem } from "./Menu";
import { SlashMenu, useSlashMenu, type SlashOption, type TaskSuggestion } from "./SlashMenu";

export type TaskItemProps = {
  title: string;
  /** Time of day ("HH:MM"), shown to the left of the title. */
  time?: string | null;
  completed: boolean;
  category?: Pick<Category, "name" | "color"> | null;
  /** Optional meta shown on the left of the bottom line, e.g. a date. */
  meta?: string;
  /** Locked tasks are read-only (their day has ended). */
  locked?: boolean;
  /** Cross out the title when completed. Off for tasks on past days. */
  strike?: boolean;
  onToggle?: (completed: boolean) => void;
  onRename?: (title: string) => void;
  onReschedule?: () => void;
  rescheduleLabel?: string;
  onDelete?: () => void;
  /** Extra menu items (e.g. "Change group"). */
  menuItems?: MenuItem[];
  /** Small marker next to the title, e.g. for tasks from Google Calendar. */
  indicator?: ReactNode;
  /** Typing "/" while editing picks a habit, category or saved task. */
  slash?: {
    categories: Category[];
    habits: Habit[];
    loadSuggestions: () => Promise<TaskSuggestion[]>;
    onPick: (o: SlashOption) => void;
  };
};

const quickAction = cn(
  "inline-flex size-7 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text",
  "opacity-0 group-hover/task:opacity-100 focus-visible:opacity-100",
);

/**
 * One row in a task list: circle check, title (click to edit), and the
 * category label on the right of the second line.
 */
export function TaskItem({
  title,
  time,
  completed,
  category,
  meta,
  locked = false,
  strike = true,
  onToggle,
  onRename,
  onReschedule,
  rescheduleLabel = "Reschedule",
  onDelete,
  menuItems = [],
  slash,
  indicator,
}: TaskItemProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    // Wait a tick so a closing menu can't take focus back from the field.
    const id = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => clearTimeout(id);
  }, [editing]);

  const startEditing = () => {
    if (locked || !onRename) return;
    setDraft(title);
    setEditing(true);
  };

  const slashMenu = useSlashMenu({
    value: editing ? draft : "",
    categories: slash?.categories ?? [],
    habits: slash?.habits ?? [],
    loadSuggestions: slash?.loadSuggestions,
  });

  /** A category keeps the field open; a habit or saved task replaces the task right away. */
  const pick = (o: SlashOption) => {
    if (o.kind === "category") setDraft(title);
    else setEditing(false);
    slash?.onPick(o);
  };

  const save = () => {
    const next = draft.replace(/^\//, "").trim();
    setEditing(false);
    if (next && next !== title) onRename?.(next);
  };

  const items: MenuItem[] = [
    ...(onRename && !locked
      ? [{ label: "Edit", icon: <Pencil className="size-4" />, onSelect: startEditing }]
      : []),
    ...(onReschedule
      ? [
          {
            label: rescheduleLabel,
            icon: <CalendarDays className="size-4" />,
            onSelect: onReschedule,
          },
        ]
      : []),
    ...menuItems,
    ...(onDelete
      ? [
          {
            label: "Delete",
            icon: <Trash2 className="size-4" />,
            onSelect: onDelete,
            destructive: true,
          },
        ]
      : []),
  ];

  return (
    <div
      className="group/task flex gap-3 border-b border-border py-2.5"
      // Double-click anywhere on the row (except the checkbox and menu) to edit.
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest("button, input")) return;
        startEditing();
      }}
    >
      <div className="pt-0.5">
        <TaskCheck
          checked={completed}
          onChange={(c) => onToggle?.(c)}
          disabled={locked || !onToggle}
          label={title}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          {time && (
            <span
              className={cn(
                "shrink-0 text-body font-medium tabular-nums",
                completed || locked ? "text-text-disabled" : "text-text-secondary",
              )}
            >
              {formatTimeOfDay(time)}
            </span>
          )}
          <div className="relative min-w-0 flex-1">
            {editing ? (
              <input
                ref={inputRef}
                {...slashMenu.inputProps}
                aria-label="Task title"
                value={draft}
                maxLength={500}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={save}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (slashMenu.onArrowKey(e)) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (slashMenu.activeOption) pick(slashMenu.activeOption);
                    else save();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    if (slashMenu.open) {
                      setDraft(draft.slice(1));
                      return;
                    }
                    setDraft(title);
                    setEditing(false);
                  }
                }}
                className="-mx-1 w-full rounded-sm bg-transparent px-1 text-body outline-none ring-1 ring-border-strong focus:ring-primary"
              />
            ) : (
              <p
                className={cn(
                  "text-body break-words select-none",
                  locked || !onRename ? "cursor-default" : "cursor-text",
                  completed && strike && "line-through",
                  completed || locked ? "text-text-disabled" : "text-text",
                )}
                title={locked || !onRename ? undefined : "Double-click to edit"}
              >
                {title}
              </p>
            )}
            {editing && (
              <SlashMenu
                {...slashMenu.menuProps}
                onPick={pick}
                emptyHint={(text) => `Nothing matches. Press Enter to rename to “${text}”.`}
              />
            )}
          </div>
          {indicator && !editing && <span className="shrink-0 pt-1">{indicator}</span>}
          {category && !editing && (
            // Beside the title from tablet width up; under it on phones (below).
            <CategoryBadge name={category.name} color={category.color} className="max-w-[40%] shrink-0 pt-0.5 max-md:hidden" />
          )}
          {!locked && !editing && (onRename || onReschedule) && (
            // Quick actions, like Todoist: shown on hover with a mouse; on touch they stay in the menu.
            <div className="flex shrink-0 gap-0.5 pointer-coarse:hidden">
              {onRename && (
                <button type="button" aria-label={`Edit "${title}"`} title="Edit" onClick={startEditing} className={quickAction}>
                  <Pencil className="size-4" aria-hidden />
                </button>
              )}
              {onReschedule && (
                <button type="button" aria-label={`${rescheduleLabel} "${title}"`} title={rescheduleLabel} onClick={onReschedule} className={quickAction}>
                  <CalendarDays className="size-4" aria-hidden />
                </button>
              )}
            </div>
          )}
          {!locked && items.length > 0 && (
            <Menu
              items={items}
              trigger={(p) => (
                <button
                  {...p}
                  type="button"
                  aria-label={`Actions for "${title}"`}
                  className={cn(
                    "relative inline-flex size-7 shrink-0 items-center justify-center rounded-md text-text-secondary",
                    "hover:bg-hover hover:text-text after:absolute after:-inset-2 after:content-['']",
                    // Always visible on touch; fades in on hover/focus with a mouse.
                    "pointer-fine:opacity-0 pointer-fine:group-hover/task:opacity-100 pointer-fine:focus-visible:opacity-100",
                    "pointer-fine:aria-expanded:opacity-100",
                  )}
                >
                  <Ellipsis className="size-4" aria-hidden />
                </button>
              )}
            />
          )}
        </div>

        {category && !editing && (
          <CategoryBadge name={category.name} color={category.color} className="mt-0.5 max-w-full md:hidden" />
        )}
        {meta && (
          <p className={cn("mt-0.5 text-secondary", locked ? "text-text-disabled" : "text-text-secondary")}>{meta}</p>
        )}
      </div>
    </div>
  );
}
