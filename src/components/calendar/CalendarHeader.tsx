"use client";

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
