"use client";

import { useId, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { dotPaint } from "@/lib/categories";
import type { Category, Habit } from "@/lib/types";
import { ADD_CATEGORY, NewCategoryDialog } from "@/components/categories/NewCategoryDialog";
import { SlashMenu, useSlashMenu, type SlashOption, type TaskSuggestion } from "./SlashMenu";

export type { TaskSuggestion };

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
  defaultCategoryId = null,
  loadSuggestions,
  placeholder,
}: {
  /** habitId is set when the task was picked from a habit. */
  onCreate: (title: string, categoryId: string | null, habitId?: string) => void | Promise<void>;
  categories?: Category[];
  habits?: Habit[];
  defaultCategoryId?: string | null;
  loadSuggestions?: () => Promise<TaskSuggestion[]>;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(defaultCategoryId);
  const [addingCategory, setAddingCategory] = useState(false);
  // True when the category was filled in by a "/" suggestion, so it applies to that task only.
  const [categoryFromSuggestion, setCategoryFromSuggestion] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectId = useId();

  const slash = useSlashMenu({ value, categories, habits, loadSuggestions });
  const slashMode = slash.open;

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

  const chooseCategory = (c: Category, rest = "") => {
    setCategoryId(c.id);
    setCategoryFromSuggestion(false);
    setValue(rest);
    inputRef.current?.focus();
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
    await onCreate(title, chosenCategory);
    inputRef.current?.focus();
  };

  /** Picking a habit adds the task straight away. */
  const addHabit = async (h: Habit) => {
    setValue("");
    await onCreate(h.title, h.category_id && findCategory(h.category_id) ? h.category_id : null, h.id);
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
    setCategoryFromSuggestion(false);
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  };

  if (!open) {
    return (
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        className="group/add flex min-h-touch w-full items-center gap-3 rounded-md text-left text-body text-text-secondary hover:text-text"
      >
        <span className="inline-flex size-5 items-center justify-center rounded-full border-[1.5px] border-primary text-primary group-hover/add:bg-primary group-hover/add:text-on-primary">
          <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
        </span>
        Add task
      </button>
    );
  }

  const selected = findCategory(categoryId);

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="relative rounded-lg border border-border-strong p-2 focus-within:border-primary"
      >
        <input
          ref={inputRef}
          autoFocus
          {...slash.inputProps}
          aria-label="New task"
          value={value}
          maxLength={500}
          placeholder={placeholder ?? (loadSuggestions ? "Task name, or / for a habit, group or saved task" : "Task name")}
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
          className="h-9 w-full bg-transparent px-1 text-body outline-none placeholder:text-text-disabled"
        />

        <SlashMenu
          {...slash.menuProps}
          onPick={pick}
          emptyHint={(text) => `Nothing matches. Press Enter to add “${text}”.`}
        />

        <div className="mt-2 flex items-center justify-between gap-2">
          {categories.length > 0 ? (
            <div className="relative flex min-w-0 items-center">
              <label htmlFor={selectId} className="sr-only">
                Group
              </label>
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none absolute left-2.5 size-2 rounded-full",
                  selected ? dotPaint(selected.color).className : "border border-text-disabled",
                )}
                style={selected ? dotPaint(selected.color).style : undefined}
              />
              <select
                id={selectId}
                value={categoryId ?? ""}
                onChange={(e) => {
                  if (e.target.value === ADD_CATEGORY) return setAddingCategory(true);
                  setCategoryId(e.target.value || null);
                  setCategoryFromSuggestion(false);
                }}
                className="h-8 max-w-44 truncate rounded-md border border-border bg-bg pr-2 pl-6 text-secondary text-text-secondary hover:border-border-strong focus:border-primary focus:outline-none"
              >
                <option value="">No group</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value={ADD_CATEGORY}>+ Add group</option>
              </select>
            </div>
          ) : (
            <span />
          )}
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={close}
              className="h-8 rounded-md px-3 text-secondary font-medium text-text hover:bg-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!value.replace(/^\//, "").trim()}
              className={cn(
                "h-8 rounded-md bg-primary px-3 text-secondary font-medium text-on-primary hover:bg-primary-hover",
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
          setCategoryFromSuggestion(false);
        }}
      />
    </>
  );
}
