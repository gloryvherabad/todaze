"use client";

import { GoogleMark } from "@/components/ui/GoogleMark";
import { cn } from "@/lib/cn";
import { dotPaint, tonePaint } from "@/lib/categories";
import { addDays, formatDate, type ISODate } from "@/lib/dates";
import { formatTimeOfDay } from "@/lib/time";
import { useApp } from "@/lib/app-context";
import type { Category, Task } from "@/lib/types";

const MAX_CHIPS = 3;
const MAX_DOTS = 4;

/** Chip colors: a soft tint of the category color, or neutral when uncategorized. */
const chipColor = (c: Category | undefined) => (c ? "tone-chip" : "bg-active text-text");

/**
 * Full month grid. Each date shows its real tasks colored by category: small
 * dots on phones, chips with time + title from tablet width up.
 * Selecting a date is handled by the parent, which opens the daily view.
 */
export function MonthGrid({
  gridStart,
  month,
  today,
  selected,
  tasks,
  onSelect,
}: {
  gridStart: ISODate;
  /** "YYYY-MM" of the month being shown. */
  month: string;
  today: ISODate;
  selected: ISODate;
  tasks: Task[];
  onSelect: (d: ISODate) => void;
}) {
  const { categories } = useApp();
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  // Drop a trailing week that is entirely in the next month.
  const visible = days.slice(35).every((d) => d.slice(0, 7) !== month) ? days.slice(0, 35) : days;

  // Group tasks by date: open ones first (already in time order), done ones last.
  const byDate = new Map<ISODate, Task[]>();
  for (const t of tasks) {
    if (!t.scheduled_date) continue;
    byDate.set(t.scheduled_date, [...(byDate.get(t.scheduled_date) ?? []), t]);
  }
  for (const [d, list] of byDate) {
    byDate.set(d, [...list.filter((t) => !t.is_completed), ...list.filter((t) => t.is_completed)]);
  }
  const categoryOf = (t: Task) => categories.find((c) => c.id === t.category_id);

  return (
    <div className="mb-6">
      <div className="grid grid-cols-7 pb-2" aria-hidden>
        {visible.slice(0, 7).map((d) => (
          <span key={d} className="text-center text-label text-text-secondary">
            <span className="sm:hidden">{formatDate(d, { weekday: "narrow" })}</span>
            <span className="hidden sm:inline">{formatDate(d, { weekday: "short" })}</span>
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-lg border-t border-l border-border">
        {visible.map((d) => {
          const inMonth = d.slice(0, 7) === month;
          const list = byDate.get(d) ?? [];
          const open = list.filter((t) => !t.is_completed).length;
          const done = list.length - open;
          const isToday = d === today;
          const isSelected = selected === d;
          const extra = list.length - MAX_CHIPS;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelect(d)}
              aria-current={isToday ? "date" : undefined}
              aria-label={`${formatDate(d, { weekday: "long", day: "numeric", month: "long" })}${
                list.length ? `, ${open} open, ${done} done` : ", no tasks"
              }`}
              className={cn(
                "flex min-h-16 min-w-0 flex-col items-stretch gap-1 overflow-hidden border-r border-b border-border p-0.5 text-left",
                "sm:min-h-28 sm:p-1.5",
                "hover:bg-hover",
                !inMonth && "bg-surface",
                isSelected && "bg-primary-light shadow-[inset_0_0_0_2px_var(--color-primary)]",
              )}
            >
              <span
                className={cn(
                  "inline-flex size-6 items-center justify-center self-center rounded-full text-secondary sm:self-start",
                  !inMonth && "text-text-disabled",
                  isToday && "bg-primary font-semibold text-on-primary",
                  isSelected && !isToday && "font-semibold",
                )}
              >
                {formatDate(d, { day: "numeric" })}
              </span>

              {list.length > 0 && (
                // Phones: one dot per task, so the date number stays readable.
                <span aria-hidden className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                  {list.slice(0, MAX_DOTS).map((t) => {
                    const c = categoryOf(t);
                    const dot = c ? dotPaint(c.color) : { className: "bg-text-secondary", style: undefined };
                    return (
                      <span
                        key={t.id}
                        className={cn("size-1.5 rounded-full", dot.className, t.is_completed && "opacity-40")}
                        style={dot.style}
                      />
                    );
                  })}
                  {list.length > MAX_DOTS && <span className="text-label leading-none text-text-secondary">+</span>}
                </span>
              )}
              {list.length > 0 && (
                <span aria-hidden className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                  {list.slice(0, MAX_CHIPS).map((t) => (
                    <span
                      key={t.id}
                      className={cn(
                        "flex min-w-0 items-center gap-1 rounded-sm px-1 text-label",
                        chipColor(categoryOf(t)),
                        t.is_completed && cn("opacity-50", d >= today && "line-through"),
                      )}
                      style={categoryOf(t) ? tonePaint(categoryOf(t)!.color) : undefined}
                    >
                      {t.source === "google" && <GoogleMark className="size-2.5 shrink-0" />}
                      {t.start_time && <span className="shrink-0">{formatTimeOfDay(t.start_time)}</span>}
                      <span className="truncate">{t.title}</span>
                    </span>
                  ))}
                  {extra > 0 && <span className="px-1 text-label text-text-secondary">+{extra}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
