"use client";

import { useEffect, useId, useState } from "react";
import { ExternalLink, MapPin } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { isValidISODate } from "@/lib/dates";
import type { Task } from "@/lib/types";
import type { TaskPatch } from "@/lib/use-tasks";

const inputClass =
  "mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none aria-invalid:border-error";
const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");

/**
 * Details of a task imported from Google Calendar. Changes here only update
 * the todaze task; the Google Calendar event is never changed.
 */
export function EventDetailsDialog({
  task,
  calendarName,
  onClose,
  onSave,
  onRemove,
}: {
  task: Task | null;
  calendarName?: string;
  onClose: () => void;
  onSave: (patch: TaskPatch) => Promise<boolean>;
  onRemove: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const ids = { title: useId(), description: useId(), date: useId(), start: useId(), end: useId() };

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description ?? "");
    setDate(task.scheduled_date ?? "");
    setStart(hhmm(task.start_time));
    setEnd(hhmm(task.end_time));
    setError(null);
  }, [task]);

  const save = async () => {
    if (!task || saving) return;
    if (!title.trim()) return setError("Give the event a title.");
    if (!isValidISODate(date)) return setError("Pick a date.");
    if (end && !start) return setError("Add a start time, or clear the end time.");
    if (start && end && end <= start) return setError("The end time must be after the start time.");
    setSaving(true);
    const ok = await onSave({
      title: title.trim(),
      description: description.trim() || null,
      scheduled_date: date,
      start_time: start || null,
      end_time: end || null,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog
      open={task !== null}
      onClose={onClose}
      title="Event details"
      footer={
        <>
          <Button variant="ghost" className="mr-auto !text-error" onClick={onRemove}>
            Remove from todaze
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            Save changes
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex max-h-[60dvh] flex-col gap-4 overflow-y-auto px-0.5 pb-0.5"
      >
        <p className="flex items-start gap-2 rounded-md bg-surface px-3 py-2 text-secondary text-text-secondary">
          <GoogleMark className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Imported from {calendarName ? <strong className="font-medium text-text">{calendarName}</strong> : "Google Calendar"}.
            Changes here only update todaze. Your Google Calendar stays as it is.
          </span>
        </p>

        <div>
          <label htmlFor={ids.title} className="block text-label text-text-secondary">
            Title
          </label>
          <input
            id={ids.title}
            value={title}
            maxLength={500}
            onChange={(e) => {
              setTitle(e.target.value);
              setError(null);
            }}
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div>
            <label htmlFor={ids.date} className="block text-label text-text-secondary">
              Date
            </label>
            <input id={ids.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor={ids.start} className="block text-label text-text-secondary">
                Start
              </label>
              <input id={ids.start} type="time" value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor={ids.end} className="block text-label text-text-secondary">
                End
              </label>
              <input id={ids.end} type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor={ids.description} className="block text-label text-text-secondary">
            Description
          </label>
          <textarea
            id={ids.description}
            value={description}
            maxLength={8000}
            rows={4}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-body focus:border-primary focus:outline-none"
          />
        </div>

        {task?.location && (
          <p className="flex items-start gap-2 text-secondary text-text-secondary">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span className="break-words">{task.location}</span>
          </p>
        )}

        {task?.google_event_url && (
          <a
            href={task.google_event_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 text-secondary font-medium text-text underline-offset-2 hover:underline"
          >
            <ExternalLink className="size-4" aria-hidden />
            Open in Google Calendar
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}

        {error && (
          <p role="alert" className="text-secondary text-error">
            {error}
          </p>
        )}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}
