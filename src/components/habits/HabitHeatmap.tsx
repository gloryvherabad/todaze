"use client";

import { cn } from "@/lib/cn";
import { addDays, dayOfWeek, endOfMonth, formatDate, type ISODate } from "@/lib/dates";

export type DayLevel = "done" | "partial" | "none";

type Props = {
  /** First day of the month, "YYYY-MM-01". */
  month: ISODate;
  today: ISODate;
  weekStartsOn: 0 | 1;
  levelOf: (date: ISODate) => DayLevel;
  /** Leave out for a read-only heatmap. */
  onToggle?: (date: ISODate) => void;
  /** Extra words for a day's label, e.g. "2 of 3 habits". */
  describe?: (date: ISODate) => string | undefined;
};

/** Days of a month, with empty slots before the 1st so weekdays line up in columns. */
export function cells(month: ISODate, weekStartsOn: 0 | 1): Array<ISODate | null> {
  const lead = (dayOfWeek(month) - weekStartsOn + 7) % 7;
  const last = endOfMonth(month);
  const out: Array<ISODate | null> = Array.from({ length: lead }, () => null);
  for (let d = month; d <= last; d = addDays(d, 1)) out.push(d);
  return out;
}

function Day({
  date,
  today,
  level,
  onToggle,
  detail,
  className,
  children,
}: {
  date: ISODate;
  today: ISODate;
  level: DayLevel;
  onToggle?: (date: ISODate) => void;
  detail?: string;
  className: string;
  children?: React.ReactNode;
}) {
  const future = date > today;
  const label = formatDate(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const state = future ? "upcoming" : detail ?? (level === "done" ? "done" : level === "partial" ? "partly done" : "not done");
  const classes = cn(
    "flex items-center justify-center transition-colors duration-150 ease-out",
    future ? "habit-future" : level === "done" ? "habit-done" : level === "partial" ? "habit-partial" : "habit-missed",
    date === today && "outline outline-1 outline-offset-1 outline-text-secondary",
    className,
  );
  const title = detail && !future ? `${label}: ${detail}` : label;

  // Read-only (category view): a plain cell with its label.
  if (!onToggle) {
    return (
      <span role="img" aria-label={`${label}: ${state}`} title={title} className={classes}>
        {children}
      </span>
    );
  }
  return (
    <button
      type="button"
      disabled={future}
      aria-pressed={future ? undefined : level === "done"}
      aria-label={`${label}: ${state}`}
      title={title}
      onClick={() => onToggle(date)}
      className={cn(classes, future ? "cursor-default" : level !== "done" && "hover:brightness-95")}
    >
      {children}
    </button>
  );
}

/** One month as a small grid of rounded squares, with its name beside it (year view). */
export function MonthHeatmap({ month, today, weekStartsOn, levelOf, onToggle, describe, onOpen }: Props & { onOpen: () => void }) {
  return (
    <div className="flex items-start gap-2">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${formatDate(month, { month: "long" })}`}
        className="relative tap w-8 shrink-0 rounded-sm text-left text-label text-text-secondary hover:text-text"
      >
        {formatDate(month, { month: "short" }).slice(0, 3)}
      </button>
      <div role="group" aria-label={formatDate(month, { month: "long", year: "numeric" })} // Squares are 14px, and shrink when the column is narrower than that.
        className="grid min-w-0 max-w-[7.625rem] flex-1 grid-cols-7 gap-1">
        {cells(month, weekStartsOn).map((d, i) =>
          d ? (
            <Day key={d} date={d} today={today} level={levelOf(d)} onToggle={onToggle} detail={describe?.(d)} className="aspect-square w-full rounded-[4px]" />
          ) : (
            <span key={`pad-${i}`} aria-hidden />
          ),
        )}
      </div>
    </div>
  );
}

/** One month, larger, with weekday initials and day numbers (month view). */
export function MonthHeatmapLarge({ month, today, weekStartsOn, levelOf, onToggle, describe }: Props) {
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    // 4 Jan 1970 was a Sunday.
    formatDate(addDays("1970-01-04", (i + weekStartsOn) % 7), { weekday: "narrow" }),
  );
  return (
    <div className="grid w-full max-w-[22.25rem] grid-cols-7 gap-x-2 gap-y-2.5 sm:gap-x-3 sm:gap-y-3">
      {weekdays.map((w, i) => (
        <span key={i} aria-hidden className="text-center text-label text-text-secondary">
          {w}
        </span>
      ))}
      {cells(month, weekStartsOn).map((d, i) =>
        d ? (
          <Day
            key={d}
            date={d}
            today={today}
            level={levelOf(d)}
            onToggle={onToggle}
            detail={describe?.(d)}
            className={cn(
              "aspect-square w-full rounded-full text-secondary tabular-nums",
              levelOf(d) === "none" && "text-text-secondary",
              d > today && "text-text-disabled",
            )}
          >
            {Number(d.slice(8))}
          </Day>
        ) : (
          <span key={`pad-${i}`} aria-hidden />
        ),
      )}
    </div>
  );
}
