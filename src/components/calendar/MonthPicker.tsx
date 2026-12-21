"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { addDays, addMonths, dayOfWeek, endOfMonth, formatDate, startOfMonth, type ISODate } from "@/lib/dates";

const navButton =
  "inline-flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text";

/**
 * The month view's title: "This month" or "December 2026" that opens a drop-down month calendar. Step through months with the
 * arrows (the dot jumps back to this month) and pick any day to open its month.
 */
export function MonthPicker({
  date,
  today,
  onSelect,
}: {
  date: ISODate;
  today: ISODate;
  onSelect: (d: ISODate) => void;
}) {
  const { profile } = useApp();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(() => startOfMonth(date)); // first day of the month in the popover
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  // Each time it opens, start on the month being viewed.
  useEffect(() => {
    if (open) setShown(startOfMonth(date));
  }, [open, date]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const weekStartsOn = profile.week_starts_on;
  const lead = (dayOfWeek(shown) - weekStartsOn + 7) % 7; // blank cells before the 1st
  const last = Number(endOfMonth(shown).slice(8, 10));
  const weekdays = Array.from({ length: 7 }, (_, i) => formatDate(addDays("2024-01-07", weekStartsOn + i), { weekday: "narrow" }));

  return (
    <div ref={root} className="relative inline-block">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="-ml-2 inline-flex items-center gap-2 rounded-md px-2 text-left hover:bg-hover"
      >
        {date.slice(0, 7) === today.slice(0, 7) ? (
          "This month"
        ) : (
          <>
            {/* A shorter title on phones so it stays on one line next to the switcher. */}
            <span className="sm:hidden">{formatDate(date, { month: "short", year: "numeric" })}</span>
            <span className="max-sm:hidden">{formatDate(date, { month: "long", year: "numeric" })}</span>
          </>
        )}
        <ChevronDown className={cn("size-5 text-text-secondary transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose a date"
          className="absolute left-0 top-full z-40 mt-1 w-[19rem] max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-bg p-3 shadow-popover"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="pl-1 text-subheading">{formatDate(shown, { month: "short", year: "numeric" })}</p>
            <div className="flex items-center">
              <button type="button" aria-label="Previous month" onClick={() => setShown(addMonths(shown, -1))} className={navButton}>
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="This month"
                title="This month"
                onClick={() => setShown(startOfMonth(today))}
                className={navButton}
              >
                <span aria-hidden className="size-2.5 rounded-full border-2 border-current" />
              </button>
              <button type="button" aria-label="Next month" onClick={() => setShown(addMonths(shown, 1))} className={navButton}>
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center">
            {weekdays.map((w, i) => (
              <span key={i} aria-hidden className="flex h-8 items-center justify-center text-label text-text-secondary">
                {w}
              </span>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {Array.from({ length: last }, (_, i) => {
              const d = addDays(shown, i);
              const isToday = d === today;
              const isSelected = d === date;
              return (
                <button
                  key={d}
                  type="button"
                  aria-label={formatDate(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                  aria-current={isToday ? "date" : undefined}
                  aria-pressed={isSelected}
                  onClick={() => {
                    onSelect(d);
                    setOpen(false);
                  }}
                  className={cn(
                    "mx-auto inline-flex size-9 items-center justify-center rounded-full text-body",
                    isToday
                      ? "bg-primary font-semibold text-on-primary"
                      : cn("hover:bg-hover", d < today ? "text-text-disabled" : "text-text"),
                    isSelected && !isToday && "ring-1 ring-inset ring-border-strong",
                  )}
                >
                  {Number(d.slice(8, 10))}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
