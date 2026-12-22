"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { formatDate, type ISODate } from "@/lib/dates";

/** Adds one task to a date, from the month view. Open it with a date; `null` closes it. */
export function QuickAddDialog({
  date,
  onClose,
  onAdd,
}: {
  date: ISODate | null;
  onClose: () => void;
  onAdd: (title: string, date: ISODate) => void;
}) {
  const [title, setTitle] = useState("");

  // Each time it opens, start with an empty field.
  useEffect(() => {
    if (date) setTitle("");
  }, [date]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = title.trim();
    if (!text || !date) return;
    onAdd(text, date);
    onClose();
  };

  return (
    <Dialog
      open={date !== null}
      onClose={onClose}
      title="Add a task"
      description={date ? formatDate(date, { weekday: "long", day: "numeric", month: "long" }) : undefined}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-label text-text-secondary">Task</span>
          <input
            value={title}
            maxLength={500}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs doing?"
            className="h-10 w-full rounded-md border border-border-strong bg-bg px-3 text-body placeholder:text-text-disabled focus:border-primary focus:outline-none"
          />
        </label>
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
