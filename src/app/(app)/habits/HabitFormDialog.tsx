"use client";

import { GroupOptions } from "@/components/categories/GroupOptions";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { IconPicker } from "@/components/habits/IconPicker";
import { Dialog } from "@/components/ui/Dialog";
import { ADD_CATEGORY } from "@/components/categories/NewCategoryDialog";
import { AddHabitGroupDialog } from "@/components/habits/AddHabitGroupDialog";
import type { Category, CategoryColor, Habit } from "@/lib/types";

/** Create a habit (name, icon, color, optional group), or edit an existing one. */
export function HabitFormDialog({
  open,
  habit,
  categories,
  defaultCategoryId = null,
  onClose,
  onSave,
}: {
  open: boolean;
  /** null = create a new habit */
  habit: Habit | null;
  /** Groups to pick from. */
  categories: Category[];
  /** Group preselected for a new habit, e.g. the tab it was created from. */
  defaultCategoryId?: string | null;
  onClose: () => void;
  /** Returns an error message to show, or null on success. */
  onSave: (title: string, color: CategoryColor | null, categoryId: string | null, icon: string | null) => Promise<string | null>;
}) {
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<CategoryColor | null>("blue");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [icon, setIcon] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const titleId = useId();
  const categoryFieldId = useId();
  const errorId = useId();

  useEffect(() => {
    if (!open) return;
    setTitle(habit?.title ?? "");
    // New habits start on blue; existing ones keep their color (or none).
    setColor(habit ? (habit.color ?? null) : "blue");
    setCategoryId(habit ? habit.category_id : defaultCategoryId);
    setIcon(habit?.icon ?? null);
    setError(null);
    // Only reset when the dialog opens, not when the default changes underneath it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, habit]);

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Give the habit a name.");
      return;
    }
    setSaving(true);
    const err = await onSave(trimmed, color, categoryId, icon);
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={habit ? "Edit habit" : "New habit"}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={save}>
              {habit ? "Save changes" : "Create habit"}
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label htmlFor={titleId} className="block text-label text-text-secondary">
            Name
          </label>
          <input
            id={titleId}
            autoFocus
            value={title}
            maxLength={500}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            className="mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none aria-invalid:border-error"
          />
          {error && (
            <p id={errorId} role="alert" className="mt-1 text-secondary text-error">
              {error}
            </p>
          )}

          <IconPicker value={icon} onChange={setIcon} className="mt-4" />

          <ColorPicker value={color} onChange={setColor} className="mt-4" />

          <label htmlFor={categoryFieldId} className="mt-4 block text-label text-text-secondary">
            Group <span className="font-normal">(optional)</span>
          </label>
          <select
            id={categoryFieldId}
            value={categoryId ?? ""}
            onChange={(e) => {
              if (e.target.value === ADD_CATEGORY) setAddingCategory(true);
              else setCategoryId(e.target.value || null);
            }}
            className="mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none"
          >
            <option value="">No group</option>
            <GroupOptions categories={categories} place={"habits"} />
            <option value={ADD_CATEGORY}>+ Add habit group</option>
          </select>
        </form>
      </Dialog>
      <AddHabitGroupDialog
        open={addingCategory}
        onClose={() => setAddingCategory(false)}
        onCreated={(c) => setCategoryId(c.id)}
      />
    </>
  );
}
