"use client";

import { GroupOptions, NOT_USED_YET, useGroupSections } from "@/components/categories/GroupOptions";
import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays, ListChecks, Plus, Tag } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate, isValidISODate, type ISODate } from "@/lib/dates";
import { dotPaint } from "@/lib/categories";
import type { Category, Habit, Project } from "@/lib/types";
import { ADD_CATEGORY, NewCategoryDialog } from "@/components/categories/NewCategoryDialog";
import { NewListDialog } from "@/components/lists/NewListDialog";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { SlashMenu, useSlashMenu, type SlashOption, type TaskSuggestion } from "./SlashMenu";
import { AddTaskPill, DOCKED } from "./AddTaskPill";

export type { TaskSuggestion };

/** Values of the list options in the dropdown, next to the group ids. */
const LIST = "list:";
const ADD_LIST = "__add_list__";

/** A group's colour dot. */
function Dot({ color }: { color: Category["color"] }) {
  const paint = dotPaint(color);
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", paint.className)} style={paint.style} />;
}

/**
 * Inline "Add task" row.
 * - Type and press Enter to save; the input stays open for the next task.
 * - Type "/" to pick a habit (adds it right away), a category, or a task you've added before.
 * - Escape closes it.
 */
export function TaskInput({
  onCreate,
  categories = [],
  habits = [],
  lists,
  defaultCategoryId = null,
  loadSuggestions,
  placeholder,
  dated = false,
  docked = false,
  defaultOpen = false,
}: {
  /** habitId is set when the task was picked from a habit, listId when a list was chosen. */
  /** date is the day picked with the Date chip (phones), when one was picked. */
  onCreate: (
    title: string,
    categoryId: string | null,
    habitId?: string,
    listId?: string,
    date?: ISODate | null,
  ) => void | Promise<void>;
  categories?: Category[];
  habits?: Habit[];
  /** Lists the task can go in. Leave out to offer groups only. */
  lists?: Project[];
  defaultCategoryId?: string | null;
  loadSuggestions?: () => Promise<TaskSuggestion[]>;
  placeholder?: string;
  /** The day is already set (the To do tab), so the Date chip is left out. */
  dated?: boolean;
  /** Phones: the add bar is pinned above the bottom nav. */
  docked?: boolean;
  /** Start open (the week view opens it when a day is tapped). */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [value, setValue] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(defaultCategoryId);
  // A task goes in a group or a list: picking one clears the other.
  const [listId, setListId] = useState<string | null>(null);
  const [addingCategory, setAddingCategory] = useState(false);
  const [addingList, setAddingList] = useState(false);
  // True when the category was filled in by a "/" suggestion, so it applies to that task only.
  const [categoryFromSuggestion, setCategoryFromSuggestion] = useState(false);
  // The Date chip (phones): a day for the new tasks, or null for the list's own day.
  const [pickedDate, setPickedDate] = useState<ISODate | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const selectId = useId();

  const slash = useSlashMenu({ value, categories, habits, loadSuggestions });
  const slashMode = slash.open;
  // Groups under their sections, for the phone menu (the desktop select gets them from GroupOptions).
  const groupSections = useGroupSections(categories);

  const list = lists?.find((l) => l.id === listId) ?? null;
  const findCategory = (id: string | null) => categories.find((c) => c.id === id);

  /** "/work buy paper" → the Work category + "buy paper". Longest category name wins. */
  const splitCategoryPrefix = (text: string) => {
    if (!text.startsWith("/")) return null;
    const body = text.slice(1).toLowerCase();
    const c = [...categories]
      .sort((a, b) => b.name.length - a.name.length)
      .find((cat) => body.startsWith(`${cat.name.toLowerCase()} `));
    return c ? { category: c, rest: text.slice(1 + c.name.length + 1) } : null;
  };

  const chooseList = (id: string) => {
    setListId(id);
    setCategoryId(null);
    setCategoryFromSuggestion(false);
  };

  const chooseCategory = (c: Category, rest = "") => {
    setCategoryId(c.id);
    setListId(null);
    setCategoryFromSuggestion(false);
    setValue(rest);
    inputRef.current?.focus();
  };

  /** Picks a group from the phone menu, or clears it. Keeps the task name typed so far. */
  const pickGroup = (id: string | null) => {
    setCategoryId(id);
    setListId(null);
    setCategoryFromSuggestion(false);
  };

  const submit = async () => {
    let title = (inputRef.current?.value ?? value).trim();
    let chosenCategory = categoryId;
    const prefixed = splitCategoryPrefix(`${title} `);
    if (prefixed) {
      chosenCategory = prefixed.category.id;
      title = prefixed.rest.trim();
    } else if (title.startsWith("/")) {
      title = title.slice(1).trim();
    }
    if (!title) return;
    setValue("");
    if (categoryFromSuggestion) {
      setCategoryId(defaultCategoryId);
      setCategoryFromSuggestion(false);
    }
    await onCreate(title, chosenCategory, undefined, prefixed ? undefined : (list?.id ?? undefined), pickedDate);
    inputRef.current?.focus();
  };

  /** Picking a habit adds the task straight away. */
  const addHabit = async (h: Habit) => {
    setValue("");
    await onCreate(h.title, h.category_id && findCategory(h.category_id) ? h.category_id : null, h.id, list?.id);
    inputRef.current?.focus();
  };

  const pick = (o: SlashOption) => {
    if (o.kind === "habit") void addHabit(o.habit);
    else if (o.kind === "category") chooseCategory(o.category);
    else pickTask(o.task);
  };

  const pickTask = (s: TaskSuggestion) => {
    setValue(s.title);
    // Only reuse the category if it still exists.
    setCategoryId(s.category_id && findCategory(s.category_id) ? s.category_id : null);
    setCategoryFromSuggestion(true);
    inputRef.current?.focus();
  };

  const close = () => {
    setValue("");
    setCategoryId(defaultCategoryId);
    setListId(null);
    setCategoryFromSuggestion(false);
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  };

  // Clicking outside the card closes it, the same as Cancel. Clicks inside its
  // dialogs don't count, since those open over the page.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open || addingCategory || addingList) return;
    const onClick = (e: MouseEvent) => {
      // A click on something already gone (such as the button that opened the card) doesn't count.
      const target = e.target as Node;
      if (!target.isConnected || !formRef.current) return;
      if (!formRef.current.contains(target)) closeRef.current();
    };
    // Start listening after the click that opened the card has finished, so it can't close the card again.
    const timer = window.setTimeout(() => document.addEventListener("click", onClick));
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("click", onClick);
    };
  }, [open, addingCategory, addingList]);

  // Phones: the group menu, in the layout of the quick add menu. Groups under their
  // sections, then lists, then the add actions at the bottom.
  const groupMenu: MenuItem[] = [
    ...(categoryId || listId
      ? [
          {
            label: "No group",
            icon: <span aria-hidden className="size-2 rounded-full border border-text-disabled" />,
            onSelect: () => pickGroup(null),
          },
        ]
      : []),
    // Only the groups of habits, recurring tasks and lists. Groups not used yet are left out.
    ...groupSections.filter(({ label }) => label !== NOT_USED_YET).flatMap(({ label, items }) => [
      { label, heading: true },
      ...items.map((c) => ({ label: c.name, icon: <Dot color={c.color} />, onSelect: () => pickGroup(c.id) })),
    ]),
    ...(lists
      ? [
          ...lists.map((l, i) => ({
            label: l.name,
            icon: <ListChecks className="size-4" />,
            // A line separates the lists from the groups above.
            divider: i === 0,
            onSelect: () => chooseList(l.id),
          })),
          { label: "Add list", icon: <Plus className="size-4" />, onSelect: () => setAddingList(true) },
        ]
      : []),
    { label: "Add group", icon: <Plus className="size-4" />, divider: true, onSelect: () => setAddingCategory(true) },
  ];

  if (!open) {
    return <AddTaskPill ref={buttonRef} docked={docked} onClick={() => setOpen(true)} />;
  }

  const selected = findCategory(categoryId);

  return (
    <>
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className={cn(
          "relative rounded-lg border border-border-strong p-2 focus-within:border-primary max-md:rounded-lg max-md:border-0 max-md:bg-surface max-md:p-4 max-md:shadow-popover",
          docked && DOCKED,
        )}
      >
        <input
          ref={inputRef}
          autoFocus
          {...slash.inputProps}
          aria-label="New task"
          value={value}
          maxLength={500}
          placeholder={placeholder ?? "Add task or type / to add habits"}
          onChange={(e) => {
            // Typing "/work " picks the Work category and keeps only the task name.
            const prefixed = splitCategoryPrefix(e.target.value);
            if (prefixed) chooseCategory(prefixed.category, prefixed.rest);
            else setValue(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (slash.onArrowKey(e)) return;
            if (e.key === "Enter") {
              // Handle Enter directly instead of relying on implicit form submission,
              // which browsers skip while the submit button is still disabled.
              e.preventDefault();
              if (slash.activeOption) pick(slash.activeOption);
              else void submit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              if (slashMode) setValue(value.slice(1));
              else close();
            }
          }}
          className="h-9 w-full bg-transparent px-1 text-body outline-none placeholder:text-text-disabled placeholder-shown:text-ellipsis"
        />

        <SlashMenu
          {...slash.menuProps}
          onPick={pick}
          emptyHint={(text) => `Nothing matches. Press Enter to add “${text}”.`}
        />

        <div className="mt-2 flex items-center justify-between gap-2 max-md:justify-start">
          {categories.length > 0 || lists ? (
            <div className="relative flex min-w-0 items-center max-md:hidden">
              <label htmlFor={selectId} className="sr-only">
                {lists ? "Group or list" : "Group"}
              </label>
              {list ? (
                <ListChecks aria-hidden className="pointer-events-none absolute left-1.5 size-3.5 text-text-secondary" />
              ) : (
                <span
                  aria-hidden
                  className={cn(
                    "pointer-events-none absolute left-2.5 size-2 rounded-full",
                    selected ? dotPaint(selected.color).className : "border border-text-disabled",
                  )}
                  style={selected ? dotPaint(selected.color).style : undefined}
                />
              )}
              <select
                id={selectId}
                value={list ? LIST + list.id : (categoryId ?? "")}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === ADD_CATEGORY) return setAddingCategory(true);
                  if (v === ADD_LIST) return setAddingList(true);
                  if (v.startsWith(LIST)) return chooseList(v.slice(LIST.length));
                  setCategoryId(v || null);
                  setListId(null);
                  setCategoryFromSuggestion(false);
                }}
                className="h-8 max-w-44 min-w-0 truncate rounded-md border border-border bg-bg pr-2 pl-6 text-secondary text-text-secondary hover:border-border-strong focus:border-primary focus:outline-none"
              >
                <option value="">{lists ? "No group or list" : "No group"}</option>
                <GroupOptions categories={categories} place={"tasks"} />
                <option value={ADD_CATEGORY}>+ Add group</option>
                {lists && (
                  <optgroup label="Lists">
                    {lists.map((l) => (
                      <option key={l.id} value={LIST + l.id}>
                        {l.name}
                      </option>
                    ))}
                    <option value={ADD_LIST}>+ Add list</option>
                  </optgroup>
                )}
              </select>
            </div>
          ) : (
            <span className="max-md:hidden" />
          )}
          {/* Phones: a pill for the group, which opens the group menu. */}
          <div className="md:hidden">
            <Menu
              side="top"
              align="start"
              panelClassName="w-64 max-h-[60vh] overflow-y-auto"
              items={groupMenu}
              trigger={({ ref, ...props }) => (
                <button
                  ref={ref}
                  {...props}
                  type="button"
                  className="inline-flex h-9 max-w-52 min-w-0 items-center gap-1.5 rounded-full border border-border bg-bg px-3 text-secondary text-text-secondary hover:border-border-strong focus:border-primary focus:outline-none"
                >
                  {list ? (
                    <ListChecks aria-hidden className="size-4 shrink-0" />
                  ) : selected ? (
                    <Dot color={selected.color} />
                  ) : (
                    <Tag aria-hidden className="size-4 shrink-0" />
                  )}
                  <span className="truncate">{list ? list.name : (selected?.name ?? "Add Group")}</span>
                </button>
              )}
            />
          </div>
          {!dated && (
          <label className="relative hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-3 text-secondary text-text-secondary focus-within:border-primary hover:border-border-strong max-md:inline-flex">
            <CalendarDays className="size-4" aria-hidden />
            {pickedDate ? formatDate(pickedDate, { day: "numeric", month: "short" }) : "Date"}
            <input
              type="date"
              aria-label="Date"
              value={pickedDate ?? ""}
              onChange={(e) => setPickedDate(isValidISODate(e.target.value) ? e.target.value : null)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
          )}
          <div className="flex shrink-0 gap-2 max-md:ml-auto">
            <button type="button" onClick={close} className="h-8 max-md:h-touch rounded-md px-3 text-secondary font-medium text-text hover:bg-hover">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!value.replace(/^\//, "").trim()}
              className={cn(
                "h-8 max-md:h-touch rounded-md bg-primary px-3 text-secondary font-medium text-on-primary hover:bg-primary-hover",
                "disabled:cursor-not-allowed disabled:opacity-40",
              )}
            >
              Add task
            </button>
          </div>
        </div>
      </form>
      <NewCategoryDialog
        open={addingCategory}
        onClose={() => {
          setAddingCategory(false);
          inputRef.current?.focus();
        }}
        onCreated={(c) => {
          setCategoryId(c.id);
          setListId(null);
          setCategoryFromSuggestion(false);
        }}
      />
      {lists && (
        <NewListDialog
          open={addingList}
          onClose={() => {
            setAddingList(false);
            inputRef.current?.focus();
          }}
          onCreated={(l) => chooseList(l.id)}
        />
      )}
    </>
  );
}
