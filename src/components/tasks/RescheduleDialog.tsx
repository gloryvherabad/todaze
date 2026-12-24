"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { cn } from "@/lib/cn";
import { addDays, addMonths, formatDate, isValidISODate, startOfMonth, startOfWeek, type ISODate } from "@/lib/dates";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * Pick a date from a calendar shown in the middle of the screen. Tapping a date
 * saves it straight away, so there is no drawer and no save button.
 */
export function RescheduleDialog({
  open,
  current,
  today,
  onClose,
  onSave,
  title,
  allowInbox = true,
}: {
  open: boolean;
  current: ISODate | null;
  today: ISODate;
  onClose: () => void;
  onSave: (date: ISODate | null) => void;
  /** Read by screen readers. */
  title?: string;
  /** Shows "Move to Inbox" under the calendar for a task that has a date. */
  allowInbox?: boolean;
  /** Kept for callers that still pass it; the calendar saves on tap. */
  verb?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const [view, setView] = useState<ISODate>(() => startOfMonth(current ?? today));

  // Open centered each time, showing the task's month (or this month).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      setView(startOfMonth(current ?? today));
      el.showModal();
    }
    if (!open && el.open) el.close();
  }, [open, current, today]);

  const monthStart = startOfMonth(view);
  const gridStart = startOfWeek(monthStart, 0);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const shown = days.slice(35).every((d) => d.slice(0, 7) !== monthStart.slice(0, 7)) ? days.slice(0, 35) : days;
  const monthLabel = formatDate(monthStart, { month: "long", year: "numeric" });

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (pressedBackdrop.current && e.target === ref.current) onClose();
        pressedBackdrop.current = false;
      }}
      aria-label={title ?? "Choose a date"}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border-0 bg-bg p-0 text-text shadow-popover backdrop:bg-black/30"
    >
      <div className="p-4">
        <div className="flex items-center justify-between gap-2">
          <IconButton label="Previous month" size="sm" icon={<ChevronLeft className="size-5" />} onClick={() => setView(addMonths(monthStart, -1))} />
          <h2 className="text-body font-semibold" aria-live="polite">
            {monthLabel}
          </h2>
          <div className="flex items-center gap-1">
            <IconButton label="Next month" size="sm" icon={<ChevronRight className="size-5" />} onClick={() => setView(addMonths(monthStart, 1))} />
            <IconButton label="Close" size="sm" icon={<X className="size-5" />} onClick={onClose} />
          </div>
        </div>

        <div className="mt-3 grid grid-cols-7 text-center text-secondary text-text-secondary" aria-hidden>
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="py-1">
              {w}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center" role="grid" aria-label={monthLabel}>
          {shown.map((d) => {
            const inMonth = d.slice(0, 7) === monthStart.slice(0, 7);
            const selected = d === current;
            const isToday = d === today;
            return (
              <button
                key={d}
                type="button"
                onClick={() => isValidISODate(d) && onSave(d)}
                aria-label={formatDate(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                aria-pressed={selected}
                className={cn(
                  "mx-auto flex size-10 items-center justify-center rounded-full text-body hover:bg-hover",
                  !inMonth && "text-text-disabled",
                  selected && "bg-primary text-on-primary hover:bg-primary-hover",
                  !selected && isToday && "ring-1 ring-inset ring-primary font-semibold",
                )}
              >
                {Number(d.slice(8, 10))}
              </button>
            );
          })}
        </div>

        {allowInbox && current !== null && (
          <button
            type="button"
            onClick={() => onSave(null)}
            className="mt-3 w-full rounded-md py-2 text-body text-text-secondary hover:bg-hover"
          >
            Move to Inbox
          </button>
        )}
      </div>
    </dialog>
  );
}
