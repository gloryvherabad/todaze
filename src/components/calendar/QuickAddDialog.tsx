"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SlashMenu, useSlashMenu, type SlashOption } from "@/components/ui/SlashMenu";
import { useApp } from "@/lib/app-context";
import { formatDate, type ISODate } from "@/lib/dates";

/**
 * Adds one task to a date, from the month view. Open it with a date; `null` closes it.
 * Type "/" to pick a habit (added at once), a group, or a saved task.
 */
export function QuickAddDialog({
  date,
  onClose,
  onAdd,
}: {
  date: ISODate | null;
  onClose: () => void;
  onAdd: (title: string, date: ISODate, categoryId: string | null, habitId?: string) => void;
}) {
  const { categories, habits, loadSuggestions } = useApp();
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const slash = useSlashMenu({ value: title, categories, habits, loadSuggestions });

  // Each time it opens, start with an empty field.
  useEffect(() => {
    if (date) {
      setTitle("");
      setCategoryId(null);
    }
  }, [date]);

  const knownCategory = (id: string | null) => (id && categories.some((c) => c.id === id) ? id : null);

  const pick = (o: SlashOption) => {
    if (o.kind === "habit") {
      if (!date) return;
      onAdd(o.habit.title, date, knownCategory(o.habit.category_id), o.habit.id);
      onClose();
    } else if (o.kind === "category") {
      setCategoryId(o.category.id);
      setTitle("");
    } else {
      setTitle(o.task.title);
      setCategoryId(knownCategory(o.task.category_id));
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = title.trim().replace(/^\//, "").trim();
    if (!text || !date) return;
    onAdd(text, date, categoryId);
    onClose();
  };

  const selected = categories.find((c) => c.id === categoryId);

  return (
    <Dialog
      open={date !== null}
      onClose={onClose}
      title="Add a task"
      description={date ? formatDate(date, { weekday: "long", day: "numeric", month: "long" }) : undefined}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="relative">
          <label className="flex flex-col gap-1.5">
            <span className="text-label text-text-secondary">Task</span>
            <input
              {...slash.inputProps}
              value={title}
              maxLength={500}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (slash.onArrowKey(e)) return;
                if (e.key === "Enter" && slash.activeOption) {
                  e.preventDefault();
                  pick(slash.activeOption);
                }
              }}
              placeholder="What needs doing? Type / to find one"
              className="h-10 w-full rounded-md border border-border-strong bg-bg px-3 text-body placeholder:text-text-disabled focus:border-primary focus:outline-none"
            />
          </label>
          <SlashMenu
            {...slash.menuProps}
            onPick={pick}
            emptyHint={(text) => `Nothing matches. Press Enter to add “${text}”.`}
          />
        </div>
        {selected && <p className="text-secondary text-text-secondary">Group: {selected.name}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={!title.trim()}>
            Add task
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
