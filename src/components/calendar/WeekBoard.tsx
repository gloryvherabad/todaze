"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { cn } from "@/lib/cn";
import { tonePaint } from "@/lib/categories";
import { addDays, formatDate, type ISODate } from "@/lib/dates";
import { formatTimeOfDay } from "@/lib/time";
import { useApp } from "@/lib/app-context";
import { TaskCheck } from "@/components/ui/TaskCheck";
import { CategoryBadge } from "@/components/ui/CategoryBadge";
import { TaskInput } from "@/components/ui/TaskInput";
import { GoogleIndicator } from "@/components/ui/GoogleMark";
import { SlashMenu, useSlashMenu, type SlashOption } from "@/components/ui/SlashMenu";
import type { Task } from "@/lib/types";
import type { TaskActions } from "@/lib/use-tasks";

/**
 * The week's tasks, day by day. Tick tasks off right here; click a day's
 * heading to open that day and add or edit tasks.
 * Phones: one add bar sits above the bottom nav. Tapping a day's row adds to that day.
 * Wide screens show the days side by side, one column each. Phones and
 * tablets show them as a list, one day under the next, with the date on the left.
 * On wide screens the previous / next week arrows sit at both ends of the day headings.
 */
export function WeekBoard({
  weekStart,
  today,
  tasks,
  actions,
  onOpenDay,
  onPrev,
  onNext,
}: {
  weekStart: ISODate;
  today: ISODate;
  tasks: Task[];
  actions: TaskActions;
  onOpenDay: (d: ISODate) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const { categories, habits, loadSuggestions } = useApp();
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  // Phones: the day chosen for the add bar, and a counter that opens it when a day is tapped.
  const [addDay, setAddDay] = useState<ISODate | null>(null);
  const [addRound, setAddRound] = useState(0);
  const openAdd = (d: ISODate) => {
    setAddDay(d);
    setAddRound((n) => n + 1);
  };
  // The day the add bar adds to: the chosen one, else today, else the first day of the week.
  const target = addDay && days.includes(addDay) ? addDay : days.includes(today) ? today : weekStart;

  return (
    <div className="mb-6 lg:flex lg:items-start lg:gap-1">
      <button type="button" onClick={onPrev} aria-label="Previous week" className={weekArrow}>
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <div className="flex flex-col lg:grid lg:min-w-0 lg:flex-1 lg:grid-cols-7 lg:gap-1.5">
        {days.map((d, i) => {
          const isToday = d === today;
          const list = tasks.filter((t) => t.scheduled_date === d);
          const ordered = [...list.filter((t) => !t.is_completed), ...list.filter((t) => t.is_completed)];
          return (
            <section
              key={d}
              aria-label={formatDate(d, { weekday: "long", day: "numeric", month: "long" })}
              onClick={(e) => {
                // Phones: a tap on the day's row (not its date, a task or a button) adds a task to that day.
                if (!window.matchMedia("(max-width: 767px)").matches) return;
                if ((e.target as HTMLElement).closest("button, input, label, a")) return;
                openAdd(d);
              }}
              className={cn(
                "group/day grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-3 border-b border-border py-3 last:border-b-0",
                "lg:block lg:min-h-48 lg:border-b-0 lg:py-0",
              )}
            >
              <button
                type="button"
                // Phones: picking a date sets the day for the add bar. Wide screens open the day.
                onClick={() => (window.matchMedia("(max-width: 767px)").matches ? openAdd(d) : onOpenDay(d))}
                aria-current={isToday ? "date" : undefined}
                className={cn(
                  "flex w-full min-h-touch flex-col items-center justify-center rounded-md hover:bg-hover",
                  d < today ? "text-text-disabled" : "text-text",
                )}
              >
                <span className={cn("text-label uppercase", isToday && "font-semibold")}>
                  {formatDate(d, { weekday: "short" })}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center justify-center text-body",
                    isToday ? "size-7 rounded-full bg-primary font-semibold text-on-primary" : "min-w-6 rounded-sm px-1",
                  )}
                >
                  {formatDate(d, { day: "numeric" })}
                </span>
              </button>

              <div className="min-w-0">
                <ul className="flex flex-col gap-1 lg:mt-2">
                  {ordered.map((t) => {
                    const c = categories.find((cat) => cat.id === t.category_id);
                    return (
                      <li
                        key={t.id}
                        className={cn("flex items-start gap-1.5 p-2", c ? "tone-chip rounded-2xl" : "rounded-md bg-surface p-1.5")}
                        style={c ? tonePaint(c.color) : undefined}
                      >
                        {/* Taller rows where the days are stacked, so tasks are easy to tap. */}
                        <span className="inline-flex max-lg:pt-1.5">
                          <TaskCheck
                            checked={t.is_completed}
                            onChange={(v) => void actions.update(t, { is_completed: v })}
                            label={t.title}
                            size="sm"
                            tinted={!!c}
                          />
                        </span>
                        <button
                          type="button"
                          // Phones: a tap on a task's title picks the day for the add bar, like the rest of the row.
                          onClick={() => (window.matchMedia("(max-width: 767px)").matches ? openAdd(d) : onOpenDay(d))}
                          className={cn(
                            "relative tap min-w-0 flex-1 text-left text-secondary break-words max-lg:py-1.5",
                            t.is_completed
                              ? cn(c ? "opacity-60" : "text-text-disabled")
                              : !c && "text-text",
                          )}
                        >
                          {t.source === "google" && <GoogleIndicator className="mr-1 align-[-1px]" />}
                          {t.start_time && <span className="font-medium tabular-nums">{formatTimeOfDay(t.start_time)} </span>}
                          {t.title}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {/* Phones use the add bar above the bottom nav instead. */}
                <div className="max-md:hidden">
                  <AddTask
                    alignRight={i >= 4}
                    onAdd={(title, categoryId, habitId) => actions.create(title, d, categoryId, null, habitId ?? null)}
                  />
                </div>
              </div>
            </section>
          );
        })}
      </div>
      <button type="button" onClick={onNext} aria-label="Next week" className={weekArrow}>
        <ChevronRight className="size-5" aria-hidden />
      </button>
      {/* Phones: one add bar above the bottom nav, for the chosen day. */}
      <div className="md:hidden">
        <TaskInput
          key={addRound}
          defaultOpen={addRound > 0}
          docked
          dated
          categories={categories}
          habits={habits}
          loadSuggestions={loadSuggestions}
          placeholder={`Task for ${formatDate(target, { weekday: "short", day: "numeric", month: "short" })}`}
          onCreate={(title, categoryId, habitId) => actions.create(title, target, categoryId, null, habitId ?? null)}
        />
      </div>
      <div aria-hidden className="h-20 md:hidden" />
    </div>
  );
}

/** Week arrows beside the day headings. Wide screens only: smaller screens have them by the title. */
const weekArrow =
  "hidden size-touch shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text lg:inline-flex";

/** "Add task" under a day's tasks: shows on hover (always on touch), turns into a field when clicked. */
/** Small add field for one day. Type "/" to pick a habit, category or saved task. */
function AddTask({
  onAdd,
  alignRight,
}: {
  onAdd: (title: string, categoryId: string | null, habitId?: string) => void | Promise<void>;
  /** Open the "/" menu towards the left (for the last columns). */
  alignRight: boolean;
}) {
  const { categories, habits, loadSuggestions } = useApp();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const slash = useSlashMenu({ value, categories, habits, loadSuggestions });
  const category = categories.find((c) => c.id === categoryId);
  const known = (id: string | null) => (id && categories.some((c) => c.id === id) ? id : null);

  const submit = () => {
    const title = value.replace(/^\//, "").trim();
    if (title) void onAdd(title, categoryId);
    setValue("");
    setCategoryId(null);
  };

  const pick = (o: SlashOption) => {
    if (o.kind === "habit") {
      void onAdd(o.habit.title, known(o.habit.category_id), o.habit.id);
      setValue("");
      setCategoryId(null);
    } else if (o.kind === "category") {
      setCategoryId(o.category.id);
      setValue("");
    } else {
      setValue(o.task.title);
      setCategoryId(known(o.task.category_id));
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "mt-1 flex w-full items-center gap-1.5 rounded-md p-1.5 max-lg:min-h-touch text-secondary text-text-secondary hover:bg-hover hover:text-text",
          "pointer-fine:opacity-0 pointer-fine:group-hover/day:opacity-100 pointer-fine:focus-visible:opacity-100",
        )}
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        Add task
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="relative mt-1"
    >
      {category && <CategoryBadge name={category.name} color={category.color} className="mb-1" />}
      <input
        autoFocus
        {...slash.inputProps}
        aria-label="New task"
        value={value}
        maxLength={500}
        placeholder="Task name, or /"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (slash.onArrowKey(e)) return;
          if (e.key === "Enter" && slash.activeOption) {
            e.preventDefault();
            pick(slash.activeOption);
          } else if (e.key === "Escape") {
            e.preventDefault();
            if (slash.open) return setValue(value.slice(1));
            setValue("");
            setCategoryId(null);
            setOpen(false);
          }
        }}
        onBlur={() => {
          submit();
          setOpen(false);
        }}
        className="w-full rounded-md border border-border-strong bg-bg p-1.5 text-secondary focus:border-primary focus:outline-none"
      />
      <SlashMenu
        {...slash.menuProps}
        onPick={pick}
        emptyHint={(text) => `Nothing matches. Press Enter to add “${text}”.`}
        position={alignRight ? "left-0 w-72 max-w-full lg:left-auto lg:right-0 lg:max-w-none" : "left-0 w-72 max-w-full lg:max-w-none"}
      />
    </form>
  );
}
