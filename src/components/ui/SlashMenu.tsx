"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Repeat } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Category, Habit } from "@/lib/types";
import { CategoryBadge } from "./CategoryBadge";

/** A saved task, with the place it lives: a recurring task, a list task, or any other saved task. */
export type TaskSuggestion = {
  title: string;
  category_id: string | null;
  place: "recurring" | "lists" | "tasks";
  /** The list the task is in, for list tasks. */
  list?: string;
};

export type SlashOption =
  | { kind: "habit"; habit: Habit }
  | { kind: "category"; category: Category }
  | { kind: "task"; task: TaskSuggestion };

const MAX_SUGGESTIONS = 8;
const MAX_PER_PLACE = 5;

/** Matches the start of the text or of any word in it: "t" finds "Take out the bins". */
function startsWithWord(text: string, filter: string): boolean {
  const t = text.toLowerCase();
  return !filter || t.startsWith(filter) || t.split(/\s+/).some((w) => w.startsWith(filter));
}

/** The heading an option sits under in the "/" menu. */
function sectionOf(o: SlashOption): string {
  if (o.kind === "habit") return "Habits";
  if (o.kind === "category") return "Groups";
  if (o.task.place === "recurring") return "Checklists";
  if (o.task.place === "lists") return "Goals";
  return "Inbox";
}

/**
 * The "/" menu shared by the add and edit fields: habits, recurring tasks, list tasks,
 * groups and saved tasks that match what's typed after the "/", under a heading per place.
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
  // Saved tasks, split by where they live. Each place matches what is typed after the "/".
  const placeMatches = (place: TaskSuggestion["place"], max: number) =>
    open
      ? (suggestions ?? []).filter((s) => s.place === place && startsWithWord(s.title, filter)).slice(0, max)
      : [];
  const recurringMatches = placeMatches("recurring", MAX_PER_PLACE);
  const listMatches = placeMatches("lists", MAX_PER_PLACE);
  const taskMatches = placeMatches("tasks", MAX_SUGGESTIONS);
  // "/d" lists habits whose name (or any word in it) starts with "d".
  const habitMatches = open
    ? habits
        .filter((h) => startsWithWord(h.title, filter))
        .slice(0, 5)
    : [];
  const matches: SlashOption[] = [
    ...habitMatches.map((habit) => ({ kind: "habit" as const, habit })),
    ...recurringMatches.map((task) => ({ kind: "task" as const, task })),
    ...listMatches.map((task) => ({ kind: "task" as const, task })),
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
  // On phones, opens above the field when there's no room below it, clear of the bottom nav.
  const [above, setAbove] = useState(false);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    // The field the menu hangs off is the element just before it.
    const field = menu?.previousElementSibling ?? menu?.parentElement;
    if (!open || !menu || !field) return;
    const rect = field.getBoundingClientRect();
    const nav = document.querySelector("[data-bottom-nav]")?.getBoundingClientRect();
    const floor = nav && nav.height > 0 ? nav.top : window.innerHeight;
    const height = menu.offsetHeight + 4;
    setAbove(rect.bottom + height > floor && rect.top - height > 0);
  }, [open, menuRef, matches.length, suggestions]);

  if (!open) return null;
  const findCategory = (id: string | null) => categories.find((c) => c.id === id);

  return (
    <div
      ref={menuRef}
      className={cn(
        `absolute ${position} z-30 max-h-72 scroll-mb-[calc(var(--spacing-bottom-nav)+1rem)] overflow-y-auto rounded-lg bg-bg p-1 shadow-[0_4px_16px_rgb(0_0_0/0.12)] md:scroll-mb-4 md:top-full md:mt-1`,
        above ? "max-md:bottom-full max-md:mb-1 max-md:top-auto" : "top-full mt-1",
      )}
    >
      {suggestions === null && matches.length === 0 ? (
        <p className="px-2 py-2 text-secondary text-text-secondary">Loading saved tasks…</p>
      ) : matches.length === 0 ? (
        <p className="px-2 py-2 text-secondary text-text-secondary">
          {filter ? emptyHint(value.slice(1).trim()) : "Nothing saved yet. Type a name and press Enter."}
        </p>
      ) : (
        <ul id={listId} role="listbox" aria-label="Habits, checklists, goals, groups and saved tasks">
          {matches.map((o, i) => {
            const section = sectionOf(o);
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
            // A heading above the first option of each section.
            const heading =
              i === 0 || sectionOf(matches[i - 1]) !== section ? (
                <li role="presentation" className="px-2 pt-2 pb-1 text-label text-text-secondary">
                  {section}
                </li>
              ) : null;
            if (o.kind === "habit") {
              const hc = findCategory(o.habit.category_id);
              return (
                <Fragment key={`habit-${o.habit.id}`}>
                  {heading}
                  <li {...common}>
                    <span className="flex min-w-0 items-center gap-2">
                      <Repeat className="size-4 shrink-0 text-text-secondary" aria-hidden />
                      <span className="truncate">{o.habit.title}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {hc && <CategoryBadge name={hc.name} color={hc.color} />}
                      <span className="text-label text-text-secondary">Habit</span>
                    </span>
                  </li>
                </Fragment>
              );
            }
            if (o.kind === "category") {
              return (
                <Fragment key={`cat-${o.category.id}`}>
                  {heading}
                  <li {...common}>
                    <CategoryBadge name={o.category.name} color={o.category.color} className="text-body text-text" />
                    <span className="shrink-0 text-label text-text-secondary">Group</span>
                  </li>
                </Fragment>
              );
            }
            const c = findCategory(o.task.category_id);
            return (
              <Fragment key={`task-${o.task.place}-${o.task.title}-${i}`}>
                {heading}
                <li {...common}>
                  <span className="min-w-0 truncate">{o.task.title}</span>
                  {(c || o.task.list) && (
                    <span className="flex min-w-0 shrink-1 items-center gap-2">
                      {c && <CategoryBadge name={c.name} color={c.color} className="shrink-0" />}
                      {o.task.list && <span className="min-w-0 truncate text-label text-text-secondary">{o.task.list}</span>}
                    </span>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
}
