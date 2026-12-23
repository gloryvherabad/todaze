"use client";

import { useEffect, useRef, type FocusEvent, type ReactNode } from "react";
import { AlignLeft, CalendarDays, Clock, Ellipsis, ListChecks, Tag, Trash2, X } from "lucide-react";
import { useApp } from "@/lib/app-context";
import { useRows } from "@/lib/use-rows";
import { useGroupSections } from "@/components/categories/GroupOptions";
import { IconButton } from "@/components/ui/IconButton";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { TaskCheck } from "@/components/ui/TaskCheck";
import { GroupDot, ListBullet } from "@/components/ui/MenuIcons";
import { isValidISODate, shortDateLabel } from "@/lib/dates";
import { formatTimeOfDay, parseLeadingTime } from "@/lib/time";
import type { Task } from "@/lib/types";
import type { TaskActions, TaskPatch } from "@/lib/use-tasks";

/** A value you can tap on: group, list, date or time. */
const valueClass = "relative inline-flex min-h-9 items-center gap-2 rounded-md px-1 text-body hover:bg-hover";
const clearClass =
  "inline-flex size-touch shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text";

/** One line of the sheet: an icon, then its values. */
function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-touch items-center gap-3 border-t border-border">
      <span aria-hidden className="inline-flex size-5 shrink-0 items-center justify-center text-text-secondary">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 py-1">{children}</div>
    </div>
  );
}

/**
 * The sheet that opens when a task is tapped on a phone. It edits the task's own
 * fields (title, group, list, date, time, description) and offers the row's actions
 * under "...". Every change is saved as soon as it's made.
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
  const { categories, projects, today } = useApp();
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

  const patch = (p: TaskPatch) => void actions.update(task, p);

  const saveTitle = (e: FocusEvent<HTMLInputElement>) => {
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

  const saveDescription = (e: FocusEvent<HTMLTextAreaElement>) => {
    const next = e.currentTarget.value.trim() || null;
    if (next !== (task.description ?? null)) patch({ description: next });
  };

  const groupItems: MenuItem[] = [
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

  const listItems: MenuItem[] = [
    ...(task.project_id
      ? [{ label: "No list", onSelect: () => patch({ project_id: null }) }]
      : []),
    ...projects.map((p) => ({
      label: p.name,
      icon: <ListBullet />,
      onSelect: () => patch({ project_id: p.id }),
    })),
  ];

  // Each action closes the sheet first, so a dialog it opens (reschedule, change group…) shows on its own.
  const menu: MenuItem[] = [
    {
      label: task.scheduled_date === null ? "Schedule" : "Reschedule",
      icon: <CalendarDays className="size-4" />,
      onSelect: () => {
        onClose();
        onReschedule(task);
      },
    },
    ...menuFor(task).map((item) => ({
      ...item,
      onSelect: () => {
        onClose();
        item.onSelect?.();
      },
    })),
    {
      label: "Delete",
      icon: <Trash2 className="size-4" />,
      destructive: true,
      onSelect: () => {
        onClose();
        void actions.remove(task);
      },
    },
  ];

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
          <Menu
            items={menu}
            panelClassName="w-56 max-h-[55dvh] overflow-y-auto"
            trigger={(p) => (
              <button
                {...p}
                type="button"
                aria-label={`Actions for "${task.title}"`}
                className="inline-flex size-touch items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
              >
                <Ellipsis className="size-5" aria-hidden />
              </button>
            )}
          />
        </div>

        <div className="rounded-lg bg-surface px-4 pb-1">
          <div className="flex min-h-touch items-center gap-3">
            <TaskCheck
              checked={task.is_completed}
              onChange={(is_completed) => patch({ is_completed })}
              label={task.title}
            />
            <input
              key={task.id}
              defaultValue={task.title}
              aria-label="Task title"
              maxLength={500}
              onBlur={saveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              className="min-w-0 flex-1 bg-transparent text-subheading font-semibold text-text outline-none"
            />
          </div>

          <Row icon={<Tag className="size-5" />}>
            <Menu
              items={groupItems}
              align="start"
              panelClassName="w-64 max-h-[55dvh] overflow-y-auto"
              trigger={(p) => (
                <button {...p} type="button" className={valueClass}>
                  {group && <GroupDot color={group.color} />}
                  <span className={group ? "text-text" : "text-text-secondary"}>{group ? group.name : "Add group"}</span>
                </button>
              )}
            />
          </Row>

          <Row icon={<ListChecks className="size-5" />}>
            <Menu
              items={listItems}
              align="start"
              panelClassName="w-64 max-h-[55dvh] overflow-y-auto"
              trigger={(p) => (
                <button {...p} type="button" className={valueClass}>
                  <span className={list ? "text-text" : "text-text-secondary"}>{list ? list.name : "Add to a list"}</span>
                </button>
              )}
            />
          </Row>

          <Row icon={<CalendarDays className="size-5" />}>
            <label className={valueClass}>
              <span className={task.scheduled_date ? "text-text" : "text-text-secondary"}>
                {task.scheduled_date ? shortDateLabel(task.scheduled_date, today) : "Add date"}
              </span>
              <input
                type="date"
                aria-label="Date"
                value={task.scheduled_date ?? ""}
                onChange={(e) => {
                  if (isValidISODate(e.target.value)) patch({ scheduled_date: e.target.value });
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
            {task.scheduled_date && (
              <button type="button" aria-label="Remove date" onClick={() => patch({ scheduled_date: null })} className={clearClass}>
                <X className="size-4" aria-hidden />
              </button>
            )}
          </Row>

          <Row icon={<Clock className="size-5" />}>
            <label className={valueClass}>
              <span className={task.start_time ? "text-text" : "text-text-secondary"}>
                {task.start_time ? formatTimeOfDay(task.start_time) : "Add time"}
              </span>
              <input
                type="time"
                aria-label="Time"
                value={task.start_time ? task.start_time.slice(0, 5) : ""}
                onChange={(e) => patch({ start_time: e.target.value || null })}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
            {task.start_time && (
              <button type="button" aria-label="Remove time" onClick={() => patch({ start_time: null })} className={clearClass}>
                <X className="size-4" aria-hidden />
              </button>
            )}
          </Row>

          <Row icon={<AlignLeft className="size-5" />}>
            <textarea
              key={`${task.id}-description`}
              defaultValue={task.description ?? ""}
              aria-label="Description"
              placeholder="Add description"
              maxLength={8000}
              rows={2}
              onBlur={saveDescription}
              className="w-full resize-none bg-transparent py-2 text-body text-text outline-none placeholder:text-text-disabled"
            />
          </Row>
        </div>
      </div>
    </dialog>
  );
}
