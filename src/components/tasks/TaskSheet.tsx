"use client";

import { useEffect, useRef, type FocusEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { CalendarDays, Trash2, X } from "lucide-react";
import { useApp } from "@/lib/app-context";
import { useRows } from "@/lib/use-rows";
import { useGroupSections } from "@/components/categories/GroupOptions";
import { IconButton } from "@/components/ui/IconButton";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { TaskCheck } from "@/components/ui/TaskCheck";
import { CategoryBadge } from "@/components/ui/CategoryBadge";
import { GroupDot, ListBullet } from "@/components/ui/MenuIcons";
import { parseLeadingTime } from "@/lib/time";
import type { Task } from "@/lib/types";
import type { TaskActions, TaskPatch } from "@/lib/use-tasks";

/** A value you can tap on: group, list, date or time. */
/** Row actions that already have a row in the sheet (the group row), so they aren't listed again. */
const ROW_ACTIONS = new Set(["Change group", "Change goal"]);

/** One action in the sheet, listed under the task's details. */
export function ActionRow({
  icon,
  label,
  destructive,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  destructive?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex min-h-touch w-full items-center gap-3 border-t border-border text-left text-body first:border-t-0 hover:bg-hover",
        destructive ? "text-error" : "text-text",
      )}
    >
      <span
        aria-hidden
        className={cn("inline-flex size-5 shrink-0 items-center justify-center", destructive ? "text-error" : "text-text-secondary")}
      >
        {icon}
      </span>
      {label}
    </button>
  );
}

/** One line of the sheet: an icon, then its values. */
/**
 * The sheet that opens when a task is tapped on a phone. It edits the task's own
 * fields (title, group, list, date) and lists the row's actions, also under "...".
 * Every change is saved as soon as it's made.
 * Mounted only while open; it shows as a modal straight away.
 */
export function TaskSheet({
  taskId,
  actions,
  menuFor,
  onClose,
  onReschedule,
}: {
  taskId: string;
  actions: Pick<TaskActions, "update" | "remove">;
  /** The task's other actions, the same as in its row menu. */
  menuFor: (t: Task) => MenuItem[];
  onClose: () => void;
  /** Opens the reschedule dialog for the task. */
  onReschedule: (t: Task) => void;
}) {
  const { categories, projects } = useApp();
  // Read live, so the sheet follows the task even when a change moves it out of the list it was opened from.
  const { rows } = useRows("tasks");
  const task = rows.find((t) => t.id === taskId && !t.deleted_at) ?? null;
  const gone = task === null;
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const sections = useGroupSections(categories);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);

  if (!task) return null;

  const group = categories.find((c) => c.id === task.category_id) ?? null;
  const list = projects.find((p) => p.id === task.project_id) ?? null;
  // A task added from a checklist takes its group from the checklist, so the group is shown but can't be changed here.
  const fromChecklist = task.list_task_id != null;

  const patch = (p: TaskPatch) => void actions.update(task, p);

  const saveTitle = (e: FocusEvent<HTMLInputElement>) => {
    if (fromChecklist) return;
    const next = e.currentTarget.value.trim();
    if (!next) {
      e.currentTarget.value = task.title;
      return;
    }
    if (next === task.title) return;
    // Typing "9am gym" sets the time too, the same as renaming a row.
    const parsed = parseLeadingTime(next);
    patch(parsed ? { title: parsed.title, start_time: parsed.time } : { title: next });
  };

  // Under "Add group": the groups, then the lists, with a line between them.
  const groupEntries: MenuItem[] = [
    ...(task.category_id
      ? [
          {
            label: "No group",
            icon: <span aria-hidden className="size-4" />,
            onSelect: () => patch({ category_id: null }),
          },
        ]
      : []),
    ...sections
      .filter(({ items }) => items.length > 0)
      .flatMap(({ label, items }) => [
        { label, heading: true },
        ...items.map((c) => ({ label: c.name, icon: <GroupDot color={c.color} />, onSelect: () => patch({ category_id: c.id }) })),
      ]),
  ];
  const listEntries: MenuItem[] = [
    ...(task.project_id ? [{ label: "No goal", onSelect: () => patch({ project_id: null }) }] : []),
    ...projects.map((p) => ({
      label: p.name,
      icon: <ListBullet />,
      onSelect: () => patch({ project_id: p.id }),
    })),
  ];
  const groupItems: MenuItem[] = [
    ...groupEntries,
    ...listEntries.map((item, i) => ({ ...item, divider: i === 0 && groupEntries.length > 0 })),
  ];


  // The row's actions, listed in the sheet too. Change group and list already have rows above.
  // A checklist task can only be rescheduled: no other actions (inbox, goal, delete).
  const optionItems = fromChecklist ? [] : menuFor(task).filter((item) => !ROW_ACTIONS.has(item.label));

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
      aria-label="Task details"
      className="ui-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-visible rounded-t-2xl border-0 bg-bg p-0 text-text shadow-popover"
    >
      <div className="flex flex-col gap-3 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div aria-hidden className="mx-auto h-1 w-10 rounded-full bg-border-strong" />

        <div className="flex items-center justify-between">
          <IconButton label="Close" size="sm" icon={<X className="size-5" />} onClick={onClose} />
        </div>

        {/* Looks like the add task bar: the same rounded card, field and group pill. */}
        <div className="rounded-3xl border border-border bg-surface p-4 shadow-popover">
          <div className="flex items-center gap-3">
            <TaskCheck
              checked={task.is_completed}
              onChange={(is_completed) => patch({ is_completed })}
              label={task.title}
            />
            <input
              key={task.id}
              defaultValue={task.title}
              aria-label="Task title"
              readOnly={fromChecklist}
              maxLength={500}
              onBlur={saveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="h-9 min-w-0 flex-1 bg-transparent px-1 text-body text-text outline-none placeholder:text-text-disabled"
            />
          </div>

          {fromChecklist ? (
            <div className="mt-3 flex h-11 items-center justify-between gap-3 rounded-full bg-hover px-4">
              <span className="text-body text-text-secondary">Group</span>
              {group ? (
                <CategoryBadge name={group.name} color={group.color} className="max-w-[60%] shrink-0" />
              ) : (
                <span className="text-body text-text-secondary">No group</span>
              )}
            </div>
          ) : (
            <div className="mt-3">
              <Menu
                items={groupItems}
                align="start"
                panelClassName="w-64 max-h-[55dvh] overflow-y-auto"
                trigger={(p) => (
                  <button
                    {...p}
                    type="button"
                    className="inline-flex h-11 w-full items-center gap-2 rounded-full bg-hover px-4 text-body hover:bg-border"
                  >
                    {group && <GroupDot color={group.color} />}
                    {list && <ListBullet />}
                    <span className={group || list ? "text-text" : "text-text-secondary"}>
                      {[group?.name, list?.name].filter(Boolean).join(" · ") || "Add group"}
                    </span>
                  </button>
                )}
              />
            </div>
          )}
        </div>

        <div className="rounded-lg bg-surface px-4">
          <ActionRow
            icon={<CalendarDays className="size-5" />}
            label={task.scheduled_date === null ? "Schedule" : "Reschedule"}
            onSelect={() => {
              onClose();
              onReschedule(task);
            }}
          />
          {optionItems.map((item) => (
            <ActionRow
              key={item.label}
              icon={item.icon}
              label={item.label}
              onSelect={() => {
                onClose();
                item.onSelect?.();
              }}
            />
          ))}
          {!fromChecklist && (
            <ActionRow
              icon={<Trash2 className="size-5" />}
              label="Delete"
              destructive
              onSelect={() => {
                onClose();
                void actions.remove(task);
              }}
            />
          )}
        </div>
      </div>
    </dialog>
  );
}
