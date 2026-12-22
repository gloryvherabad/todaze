"use client";

import { GroupOptions, type GroupPlace } from "@/components/categories/GroupOptions";
import { useEffect, useId, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { ADD_CATEGORY, NewCategoryDialog } from "@/components/categories/NewCategoryDialog";
import { useApp } from "@/lib/app-context";
import { dotPaint } from "@/lib/categories";
import { cn } from "@/lib/cn";

/**
 * An "Add …" row that opens a small card: a name field, an optional group
 * picker, Cancel and Add. Enter adds it and keeps the card open for the next one.
 */
export function QuickAddCard({
  label,
  placeholder,
  defaultCategoryId = null,
  place,
  onAdd,
}: {
  /** Where the new item goes, so its groups are listed first. */
  place: GroupPlace;
  /** Row and button text, e.g. "Add habit". */
  label: string;
  placeholder: string;
  /** Group preselected each time the card opens, e.g. the open tab. */
  defaultCategoryId?: string | null;
  /** Returns false when it couldn't be saved (the text stays so nothing is lost). */
  onAdd: (title: string, categoryId: string | null) => Promise<boolean>;
}) {
  const { categories } = useApp();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(defaultCategoryId);
  const [addingCategory, setAddingCategory] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectId = useId();

  // Follow the open tab while the card is closed.
  useEffect(() => {
    if (!open) setCategoryId(defaultCategoryId);
  }, [defaultCategoryId, open]);

  const close = () => {
    setValue("");
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  };

  const submit = async () => {
    const title = value.trim();
    if (!title || busy) return;
    setBusy(true);
    const ok = await onAdd(title, categoryId);
    setBusy(false);
    if (ok) {
      setValue("");
      inputRef.current?.focus();
    }
  };

  if (!open) {
    return (
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-touch w-full items-center gap-3 rounded-md text-left text-body text-text-secondary hover:text-text"
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        {label}
      </button>
    );
  }

  const selected = categories.find((c) => c.id === categoryId);

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="mt-1 rounded-lg border border-border-strong p-2 focus-within:border-primary"
      >
        <input
          ref={inputRef}
          autoFocus
          aria-label={label}
          value={value}
          maxLength={500}
          placeholder={placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") {
              e.preventDefault();
              close();
            }
          }}
          className="h-9 w-full bg-transparent px-1 text-body outline-none placeholder:text-text-disabled placeholder-shown:text-ellipsis"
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
                }}
                className="h-8 max-w-44 min-w-0 truncate rounded-md border border-border bg-bg pr-2 pl-6 text-secondary text-text-secondary hover:border-border-strong focus:border-primary focus:outline-none"
              >
                <option value="">No group</option>
                <GroupOptions categories={categories} place={place} selected={categoryId} />
                <option value={ADD_CATEGORY}>+ Add group</option>
              </select>
            </div>
          ) : (
            <span />
          )}
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={close} className="h-8 max-md:h-touch rounded-md px-3 text-secondary font-medium text-text hover:bg-hover">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!value.trim() || busy}
              className={cn(
                "h-8 max-md:h-touch rounded-md bg-primary px-3 text-secondary font-medium text-on-primary hover:bg-primary-hover",
                "disabled:cursor-not-allowed disabled:opacity-40",
              )}
            >
              {label}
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
        onCreated={(c) => setCategoryId(c.id)}
      />
    </>
  );
}
