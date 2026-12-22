"use client";

import { GroupOptions } from "@/components/categories/GroupOptions";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ADD_CATEGORY, NewCategoryDialog } from "@/components/categories/NewCategoryDialog";
import type { Category, ListTask } from "@/lib/types";

/** Add a recurring task, or edit one. Only the name is required. */
export function RecurringTaskFormDialog({
  open,
  task,
  categories,
  defaultCategoryId = null,
  onClose,
  onSave,
}: {
  open: boolean;
  /** null = create a new task */
  task: ListTask | null;
  categories: Category[];
  defaultCategoryId?: string | null;
  onClose: () => void;
  /** Returns an error message to show, or null on success. */
  onSave: (title: string, categoryId: string | null) => Promise<string | null>;
}) {
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const titleId = useId();
  const categoryFieldId = useId();
  const errorId = useId();

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? "");
    setCategoryId(task ? task.category_id : defaultCategoryId);
    setError(null);
    // Only reset when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task]);

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Give the task a name.");
      return;
    }
    setSaving(true);
    const err = await onSave(trimmed, categoryId);
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={task ? "Edit recurring task" : "New recurring task"}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={save}>
              {task ? "Save changes" : "Create task"}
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
            Task name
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
            <GroupOptions categories={categories} place={"recurring"} selected={categoryId} />
            <option value={ADD_CATEGORY}>+ Add group</option>
          </select>
        </form>
      </Dialog>
      <NewCategoryDialog
        open={addingCategory}
        onClose={() => setAddingCategory(false)}
        onCreated={(c) => setCategoryId(c.id)}
      />
    </>
  );
}
