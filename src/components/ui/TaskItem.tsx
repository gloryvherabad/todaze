"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { CalendarDays, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Category, Habit } from "@/lib/types";
import { formatTimeOfDay } from "@/lib/time";
import { isPhone } from "@/lib/media";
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
  /** Cross out the title when completed. Off for tasks on past days. */
  strike?: boolean;
  onToggle?: (completed: boolean) => void;
  onRename?: (title: string) => void;
  onReschedule?: () => void;
  rescheduleLabel?: string;
  onDelete?: () => void;
  /** Phones: a tap on the row opens the task's sheet. */
  onOpen?: () => void;
  /** Extra menu items (e.g. "Change group"). */
  menuItems?: MenuItem[];
  /** False hides the "..." menu; the sheet on phones has the same actions. */
  showMenu?: boolean;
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

/** How far a row slides left to show Remove. */
const REVEAL = 88;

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
  strike = true,
  onToggle,
  onRename,
  onReschedule,
  rescheduleLabel = "Reschedule",
  onDelete,
  onOpen,
  menuItems = [],
  showMenu = true,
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
    if (!onRename) return;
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
    ...(onRename ? [{ label: "Edit", icon: <Pencil className="size-4" />, onSelect: startEditing }] : []),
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

  // Touch: swipe the row left to reveal Remove.
  const canSwipe = !!onDelete && !editing;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; base: number; id: number; moved: boolean } | null>(null);
  const swiped = useRef(false);

  const onSwipeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canSwipe || e.pointerType === "mouse") return;
    drag.current = { x: e.clientX, y: e.clientY, base: offset, id: e.pointerId, moved: false };
  };
  const onSwipeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      // Only a mostly sideways move counts as a swipe; a small wobble is a tap.
      const dy = e.clientY - d.y;
      if (Math.abs(dx) < 8 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
      d.moved = true;
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setOffset(Math.min(0, Math.max(-REVEAL, d.base + dx)));
  };
  const onSwipeUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    setDragging(false);
    if (!d.moved) return;
    swiped.current = true;
    setOffset((o) => (o < -REVEAL / 2 ? -REVEAL : 0));
  };

  return (
    <div className="relative overflow-hidden">
      {canSwipe && (
        <button
          type="button"
          onClick={() => {
            setOffset(0);
            onDelete?.();
          }}
          aria-label={`Remove ${title}`}
          tabIndex={offset < 0 ? 0 : -1}
          className="absolute inset-y-0 right-0 flex items-center justify-center gap-1.5 bg-error text-white"
          style={{ width: REVEAL }}
        >
          <Trash2 className="size-4" aria-hidden />
          <span className="text-secondary font-medium">Remove</span>
        </button>
      )}
    <div
      className="group/task relative flex gap-3 border-b border-border bg-bg py-2.5 touch-pan-y"
      style={{ transform: canSwipe ? `translateX(${offset}px)` : undefined, transition: dragging ? "none" : "transform 180ms ease-out" }}
      onPointerDown={onSwipeDown}
      onPointerMove={onSwipeMove}
      onPointerUp={onSwipeUp}
      onPointerCancel={onSwipeUp}
      onClickCapture={(e) => {
        // A tap on a revealed row slides it back instead of opening it.
        if (offset < 0) {
          setOffset(0);
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // A swipe must not also open the row.
        if (!swiped.current) return;
        swiped.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      // Double-click anywhere on the row (except the checkbox and menu) to edit. On phones a tap opens the sheet instead.
      onDoubleClick={(e) => {
        if (isPhone() || (e.target as HTMLElement).closest("button, input")) return;
        startEditing();
      }}
      onClick={(e) => {
        if (!onOpen || editing || !isPhone()) return;
        // The checkbox, menus and fields keep their own taps.
        if ((e.target as HTMLElement).closest("button, input, textarea, a, [role=menu]")) return;
        onOpen();
      }}
    >
      <div className="pt-0.5">
        <TaskCheck
          checked={completed}
          onChange={(c) => onToggle?.(c)}
          disabled={!onToggle}
          label={title}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          {time && (
            <span
              className={cn(
                "shrink-0 text-body font-medium tabular-nums",
                completed ? "text-text-disabled" : "text-text-secondary",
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
                  !onRename ? "cursor-default" : "cursor-text",
                  completed && strike && "line-through",
                  completed ? "text-text-disabled" : "text-text",
                )}
                title={!onRename ? undefined : "Double-click to edit"}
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
            // Beside the title, on the right. On phones it is a yellow pill.
            <CategoryBadge name={category.name} color={category.color} className="max-w-[40%] shrink-0 pt-0.5" />
          )}
          {!editing && (onRename || onReschedule) && (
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
          {items.length > 0 && showMenu && (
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

        {meta && (
          <p className="mt-0.5 text-secondary text-text-secondary">{meta}</p>
        )}
      </div>
    </div>
    </div>
  );
}
