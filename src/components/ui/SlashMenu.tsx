"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Repeat } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Category, Habit } from "@/lib/types";
import { CategoryBadge } from "./CategoryBadge";

export type TaskSuggestion = { title: string; category_id: string | null };

export type SlashOption =
  | { kind: "habit"; habit: Habit }
  | { kind: "category"; category: Category }
  | { kind: "task"; task: TaskSuggestion };

const MAX_SUGGESTIONS = 8;

/**
 * The "/" menu shared by the add and edit fields: habits, categories and saved tasks
 * that match what's typed after the "/".
 */
export function useSlashMenu({
  value,
  categories,
  habits,
  loadSuggestions,
}: {
  value: string;
  categories: Category[];
  habits: Habit[];
  loadSuggestions?: () => Promise<TaskSuggestion[]>;
}) {
  const [suggestions, setSuggestions] = useState<TaskSuggestion[] | null>(null);
  const [active, setActive] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const open = !!loadSuggestions && value.startsWith("/");
  const filter = open ? value.slice(1).trim().toLowerCase() : "";
  // "/wo" lists matching categories first, then matching saved tasks.
  const categoryMatches =
    open && !filter.includes(" ")
      ? categories.filter((c) => c.name.toLowerCase().startsWith(filter)).slice(0, 4)
      : [];
  const taskMatches = open
    ? (suggestions ?? []).filter((s) => s.title.toLowerCase().includes(filter)).slice(0, MAX_SUGGESTIONS)
    : [];
  // "/d" lists habits whose name (or any word in it) starts with "d".
  const habitMatches = open
    ? habits
        .filter((h) => {
          const t = h.title.toLowerCase();
          return !filter || t.startsWith(filter) || t.split(/\s+/).some((w) => w.startsWith(filter));
        })
        .slice(0, 5)
    : [];
  const matches: SlashOption[] = [
    ...habitMatches.map((habit) => ({ kind: "habit" as const, habit })),
    ...categoryMatches.map((category) => ({ kind: "category" as const, category })),
    ...taskMatches.map((task) => ({ kind: "task" as const, task })),
  ];

  // Fetch saved tasks each time the menu opens, so it includes the latest ones.
  useEffect(() => {
    if (!open || !loadSuggestions) {
      setSuggestions(null);
      return;
    }
    if (suggestions !== null) return;
    let cancelled = false;
    void loadSuggestions().then((s) => !cancelled && setSuggestions(s));
    return () => {
      cancelled = true;
    };
  }, [open, loadSuggestions, suggestions]);

  useEffect(() => setActive(0), [filter]);

  // Keep the menu visible above the mobile bottom navigation.
  useEffect(() => {
    if (open) menuRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, suggestions]);

  /** Arrow keys move through the options. Returns true when the key was used. */
  const onArrowKey = (e: React.KeyboardEvent) => {
    if (!open || matches.length === 0) return false;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % matches.length);
      return true;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a - 1 + matches.length) % matches.length);
      return true;
    }
    return false;
  };

  /** Props for the text input that drives the menu. */
  const inputProps = loadSuggestions
    ? {
        role: "combobox" as const,
        "aria-autocomplete": "list" as const,
        "aria-expanded": open,
        "aria-controls": open ? listId : undefined,
        "aria-activedescendant": open && matches[active] ? `${listId}-${active}` : undefined,
      }
    : {};

  return {
    open,
    filter,
    matches,
    activeOption: open ? matches[active] : undefined,
    onArrowKey,
    inputProps,
    menuProps: { open, filter, value, matches, suggestions, active, setActive, menuRef, listId, categories },
  };
}

/** The dropdown list for useSlashMenu. Render it inside a `relative` container. */
export function SlashMenu({
  open,
  filter,
  value,
  matches,
  suggestions,
  active,
  setActive,
  menuRef,
  listId,
  categories,
  onPick,
  emptyHint,
  position = "inset-x-0",
}: ReturnType<typeof useSlashMenu>["menuProps"] & {
  onPick: (o: SlashOption) => void;
  /** Shown when nothing matches the typed text. */
  emptyHint: (text: string) => string;
  /** Horizontal placement and width. Defaults to the width of the container. */
  position?: string;
}) {
  if (!open) return null;
  const findCategory = (id: string | null) => categories.find((c) => c.id === id);

  return (
    <div
      ref={menuRef}
      className={`absolute ${position} top-full z-30 mt-1 max-h-72 scroll-mb-[calc(var(--spacing-bottom-nav)+1rem)] overflow-y-auto rounded-lg bg-bg p-1 shadow-popover md:scroll-mb-4`}
    >
      {suggestions === null && matches.length === 0 ? (
        <p className="px-2 py-2 text-secondary text-text-secondary">Loading saved tasks…</p>
      ) : matches.length === 0 ? (
        <p className="px-2 py-2 text-secondary text-text-secondary">
          {filter ? emptyHint(value.slice(1).trim()) : "No groups or saved tasks yet. Type a name and press Enter."}
        </p>
      ) : (
        <ul id={listId} role="listbox" aria-label="Habits, groups and saved tasks">
          {matches.map((o, i) => {
            const common = {
              id: `${listId}-${i}`,
              role: "option" as const,
              "aria-selected": i === active,
              onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
              onClick: () => onPick(o),
              onMouseEnter: () => setActive(i),
              className: cn(
                "flex min-h-9 pointer-coarse:min-h-touch cursor-pointer items-center justify-between gap-3 rounded-sm px-2 text-body",
                i === active && "bg-hover",
              ),
            };
            if (o.kind === "habit") {
              const hc = findCategory(o.habit.category_id);
              return (
                <li key={`habit-${o.habit.id}`} {...common}>
                  <span className="flex min-w-0 items-center gap-2">
                    <Repeat className="size-4 shrink-0 text-text-secondary" aria-hidden />
                    <span className="truncate">{o.habit.title}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {hc && <CategoryBadge name={hc.name} color={hc.color} />}
                    <span className="text-label text-text-secondary">Habit</span>
                  </span>
                </li>
              );
            }
            if (o.kind === "category") {
              return (
                <li key={`cat-${o.category.id}`} {...common}>
                  <CategoryBadge name={o.category.name} color={o.category.color} className="text-body text-text" />
                  <span className="shrink-0 text-label text-text-secondary">Group</span>
                </li>
              );
            }
            const c = findCategory(o.task.category_id);
            return (
              <li key={`task-${o.task.title}-${i}`} {...common}>
                <span className="truncate">{o.task.title}</span>
                {c && <CategoryBadge name={c.name} color={c.color} className="shrink-0" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
