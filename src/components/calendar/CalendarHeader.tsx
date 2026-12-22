"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/cn";

export type CalendarViewName = "day" | "week" | "month";

const VIEWS: Array<[CalendarViewName, string]> = [
  ["day", "Day"],
  ["week", "Week"],
  ["month", "Month"],
];

/** Day / Week / Month switcher. */
export function ViewSwitch({ view, onChange }: { view: CalendarViewName; onChange: (v: CalendarViewName) => void }) {
  return (
    <div role="group" aria-label="View" className="flex rounded-md border border-border p-0.5 max-sm:w-full">
      {VIEWS.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => onChange(v)}
          className={cn(
            "relative tap h-9 flex-1 rounded-sm px-3 text-secondary font-medium sm:h-8",
            view === v ? "bg-primary text-on-primary" : "text-text-secondary hover:bg-hover hover:text-text",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

const navButton = "relative tap inline-flex size-9 items-center justify-center text-text-secondary hover:bg-hover hover:text-text";

/** Previous / Today / Next for the week and month views, with optional year jumps. */
export function CalendarNav({
  unit,
  onPrev,
  onNext,
  onToday,
  onPrevYear,
  onNextYear,
}: {
  unit: "week" | "month";
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onPrevYear?: () => void;
  onNextYear?: () => void;
}) {
  return (
    <div className="flex items-center rounded-md border border-border">
      {onPrevYear && (
        <button type="button" onClick={onPrevYear} aria-label="Previous year" className={cn(navButton, "rounded-l-md border-r border-border")}>
          <ChevronsLeft className="size-4" aria-hidden />
        </button>
      )}
      <button type="button" onClick={onPrev} aria-label={`Previous ${unit}`} className={cn(navButton, !onPrevYear && "rounded-l-md")}>
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <button type="button" onClick={onToday} className="h-9 border-x border-border px-3 text-secondary font-medium hover:bg-hover">
        Today
      </button>
      <button type="button" onClick={onNext} aria-label={`Next ${unit}`} className={cn(navButton, !onNextYear && "rounded-r-md")}>
        <ChevronRight className="size-4" aria-hidden />
      </button>
      {onNextYear && (
        <button type="button" onClick={onNextYear} aria-label="Next year" className={cn(navButton, "rounded-r-md border-l border-border")}>
          <ChevronsRight className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
