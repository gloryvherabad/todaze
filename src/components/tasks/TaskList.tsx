"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, Inbox, ExternalLink, GripVertical, Info, Trophy, Tag } from "lucide-react";
import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { MoveToListDialog } from "@/components/lists/MoveToListDialog";
import { cn } from "@/lib/cn";
import { TaskInput } from "@/components/ui/TaskInput";
import { TaskItem } from "@/components/ui/TaskItem";
import type { MenuItem } from "@/components/ui/Menu";
import { GoogleIndicator } from "@/components/ui/GoogleMark";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import {
  formatDate,
  shortDateLabel,
  type ISODate,
} from "@/lib/dates";
import type { Task } from "@/lib/types";
import { formatTimeOfDay, parseLeadingTime } from "@/lib/time";
import type { TaskActions } from "@/lib/use-tasks";
import { CategoryDialog } from "./CategoryDialog";
import { EventDetailsDialog } from "./EventDetailsDialog";
import { TaskInfoDialog } from "./TaskInfoDialog";
import { RescheduleDialog } from "./RescheduleDialog";
import { openDatePicker } from "@/lib/date-picker";
import { isPhone } from "@/lib/media";
import { TaskSheet } from "./TaskSheet";

/**
 * One draggable row. Dragging starts after a long press on touch screens,
 * or after a small mouse movement, so taps and clicks still work as usual.
 */
export function SortableRow({
  id,
  disabled,
  children,
}: {
  id: string;
  disabled: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } =
    useSortable({ id, disabled });
  // Never start a drag from a text field or an open menu.
  const guarded = Object.fromEntries(
    Object.entries(listeners ?? {}).map(([name, handler]) => [
      name,
      (e: React.SyntheticEvent) => {
        if (
          (e.target as HTMLElement).closest(
            "input, select, textarea, [role=menu]",
          )
        )
          return;
        (handler as (e: React.SyntheticEvent) => void)(e);
      },
    ]),
  );
  return (
    <div
      ref={setNodeRef}
      {...guarded}
      style={{
        transform: transform
          ? `translate3d(0, ${Math.round(transform.y)}px, 0)`
          : undefined,
        transition,
      }}
      className={cn(
        "group/sortable relative touch-manipulation select-none [-webkit-touch-callout:none]",
        isDragging && "z-20 -mx-2 rounded-md bg-bg px-2 shadow-popover",
      )}
    >
      {/* Drag handle, like Todoist: just outside the row, on hover with a mouse. */}
      <GripVertical
        aria-hidden
        className="pointer-events-none absolute top-3.5 -left-6 size-4 text-text-secondary opacity-0 pointer-fine:group-hover/sortable:opacity-100"
      />
      {children}
    </div>
  );
}

/**
 * Flat list of tasks: open tasks first, then completed ones.
 * Open tasks can be dragged into any order when `actions.reorder` is given.
 */
export function TaskList({
  tasks,
  actions,
  addTo,
  defaultCategoryId = null,
  showDate = false,
  showTimestamps = false,
  keepOrder = false,
  inList = false,
  emptyText,
  rowMenu = true,
}: {
  tasks: Task[];
  actions: TaskActions;
  /** Where new tasks go: a date, null for the Inbox, or undefined for no "Add task" row. */
  addTo?: ISODate | null;
  defaultCategoryId?: string | null;
  /** Show each task's date (or "Undated") under its title. */
  showDate?: boolean;
  /** Show when each task was created and completed, with the time. */
  showTimestamps?: boolean;
  /** Keep the given order instead of moving completed tasks to the end. */
  keepOrder?: boolean;
  /** On a list's own page: new tasks go in it, and rows don't repeat its name. */
  inList?: boolean;
  emptyText?: string;
  /** False hides each row's "..." menu (To do: the sheet opens on tap instead). */
  rowMenu?: boolean;
}) {
  const { today, categories, habits, projects, loadSuggestions } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [rescheduling, setRescheduling] = useState<Task | null>(null);
  // On phones the reschedule icon opens the system calendar directly; the dialog is the fallback.
  const reschedule = (t: Task) => {
    if (isPhone() && openDatePicker(t.scheduled_date ?? today, (scheduled_date) => void actions.update(t, { scheduled_date })))
      return;
    setRescheduling(t);
  };
  const [categorizing, setCategorizing] = useState<Task | null>(null);
  const [moving, setMoving] = useState<Task | null>(null);
  const [details, setDetails] = useState<Task | null>(null);
  const [info, setInfo] = useState<Task | null>(null);
  // The task whose sheet is open on a phone.
  const [sheetId, setSheetId] = useState<string | null>(null);

  const canAdd = addTo !== undefined;
  // A day's list (To do): the add bar is pinned above the bottom nav on phones.
  // Every list with an add bar (To do, Inbox, a list) pins it above the keyboard on phones.
  const docked = addTo !== undefined;
  const openTasks = tasks.filter((t) => !t.is_completed);
  const ordered = keepOrder
    ? tasks
    : [...openTasks, ...tasks.filter((t) => t.is_completed)];
  const sortable = !keepOrder && !!actions.reorder;
  // Tasks with a time sit in time order; only the others can be dragged.
  const movable = openTasks.filter((t) => !t.start_time);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 8 },
    }),
  );
  // A drag ends with a click on the row; swallow it so it doesn't open editing.
  const justDragged = useRef(false);

  const moveTo = (task: Task, newIndex: number) => {
    const oldIndex = movable.findIndex((t) => t.id === task.id);
    if (
      oldIndex < 0 ||
      newIndex < 0 ||
      newIndex >= movable.length ||
      newIndex === oldIndex
    )
      return;
    const moved = arrayMove(movable, oldIndex, newIndex);
    void actions.reorder?.(
      task,
      moved[newIndex - 1] ?? null,
      moved[newIndex + 1] ?? null,
    );
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setTimeout(() => (justDragged.current = false), 0);
    if (!over || active.id === over.id) return;
    const task = movable.find((t) => t.id === active.id);
    if (task)
      moveTo(
        task,
        movable.findIndex((t) => t.id === over.id),
      );
  };
  const categoryFor = (t: Task) =>
    categories.find((c) => c.id === t.category_id) ?? null;

  /** "Until 10am · Room 4" for imported events. */
  const eventExtras = (t: Task) =>
    [t.start_time && t.end_time ? `Until ${formatTimeOfDay(t.end_time)}` : null, t.location || null].filter(
      (x): x is string => !!x,
    );

  const metaFor = (t: Task) => {
    const parts: string[] = [...eventExtras(t)];
    const list = !inList && t.project_id ? projects.find((p) => p.id === t.project_id) : null;
    if (list) parts.push(list.name);
    if (showTimestamps) {
      if (t.scheduled_date) parts.push(shortDateLabel(t.scheduled_date, today));
      // Created and completed times are in "Task info" in the task's menu.
      return parts.join(" · ") || undefined;
    }
    if (showDate)
      parts.push(
        t.scheduled_date ? shortDateLabel(t.scheduled_date, today) : "Undated",
      );
    if (showDate && t.is_completed && t.completed_at) {
      parts.push(
        `Done ${formatDate(t.completed_at.slice(0, 10), { day: "numeric", month: "short" })}`,
      );
    }
    return parts.join(" · ") || undefined;
  };

  /** A task's "..." actions, shared by its row and its sheet. */
  /** Habit and checklist tasks can only be done or rescheduled here; their title and group are fixed. */
  const locked = (t: Task) => t.habit_id != null || t.list_task_id != null;

  const menuFor = (t: Task): MenuItem[] => {
    return [
      ...(t.source === "google"
        ? [
            {
              label: "Event details",
              icon: <Info className="size-4" />,
              onSelect: () => setDetails(t),
            },
            ...(t.google_event_url
              ? [
                  {
                    label: "Open in Google Calendar",
                    icon: <ExternalLink className="size-4" />,
                    onSelect: () =>
                      window.open(t.google_event_url!, "_blank", "noopener,noreferrer"),
                  },
                ]
              : []),
          ]
        : []),
      // Put any open task (Inbox, a list, another day) on today's list.
      ...(!t.is_completed && t.scheduled_date !== today
        ? [
            {
              label: "Do today",
              icon: <CalendarCheck className="size-4" />,
              onSelect: async () => {
                if (await actions.update(t, { scheduled_date: today }))
                  if (!isPhone()) toast({ message: `Added "${t.title}" to today` });
              },
            },
          ]
        : []),
      // A dated task with no goal can go back to the Inbox (no date).
      ...(t.scheduled_date !== null && !t.project_id
        ? [
            {
              label: "Move to inbox",
              icon: <Inbox className="size-4" />,
              onSelect: async () => {
                if (await actions.update(t, { scheduled_date: null }))
                  if (!isPhone()) toast({ message: `Moved "${t.title}" to Inbox` });
              },
            },
          ]
        : []),
      ...(showTimestamps
        ? [
            {
              label: "Task info",
              icon: <Info className="size-4" />,
              onSelect: () => setInfo(t),
            },
          ]
        : []),
      {
        label: "Change group",
        icon: <Tag className="size-4" />,
        onSelect: () => setCategorizing(t),
      },
      {
        label: t.project_id ? "Change goal" : "Add to a goal",
        icon: <Trophy className="size-4" />,
        onSelect: () => setMoving(t),
      },
    ];
  };

  return (
    <div>
      {ordered.length === 0 && emptyText && (
        <p className="py-1.5 text-secondary text-text-secondary">
          {emptyText}
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={() => {
          justDragged.current = true;
          navigator.vibrate?.(10);
        }}
        onDragEnd={onDragEnd}
        onDragCancel={() => setTimeout(() => (justDragged.current = false), 0)}
      >
        <SortableContext
          items={sortable ? movable.map((t) => t.id) : []}
          strategy={verticalListSortingStrategy}
        >
          <div
            onClickCapture={(e) => {
              if (justDragged.current) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
          >
            {ordered.map((t) => {
              const canMove = sortable && movable.indexOf(t) >= 0;
              const item = (
                <TaskItem
                  key={t.id}
                  title={t.title}
                  time={t.start_time}
                  completed={t.is_completed}
                  category={categoryFor(t)}
                  meta={metaFor(t)}
                  // Done tasks on past days aren't crossed out.
                  strike={!(t.scheduled_date && t.scheduled_date < today)}
                  onToggle={(is_completed) =>
                    actions.update(t, { is_completed })
                  }
                  onRename={locked(t) ? undefined : (title) => {
                    // Typing "9am gym" while renaming sets the time too.
                    const parsed = parseLeadingTime(title);
                    void actions.update(
                      t,
                      parsed
                        ? { title: parsed.title, start_time: parsed.time }
                        : { title },
                    );
                  }}
                  slash={locked(t) ? undefined : {
                    categories,
                    habits,
                    loadSuggestions,
                    onPick: (o) => {
                      const known = (id: string | null) =>
                        id && categories.some((c) => c.id === id) ? id : null;
                      if (o.kind === "category")
                        void actions.update(t, { category_id: o.category.id });
                      else if (o.kind === "habit")
                        void actions.update(t, {
                          title: o.habit.title,
                          category_id: known(o.habit.category_id),
                          habit_id: o.habit.id,
                        });
                      else
                        void actions.update(t, {
                          title: o.task.title,
                          ...(known(o.task.category_id) ? { category_id: o.task.category_id } : {}),
                        });
                    },
                  }}
                  onReschedule={() => reschedule(t)}
                  rescheduleLabel={
                    t.scheduled_date === null ? "Schedule" : "Reschedule"
                  }
                  onDelete={locked(t) ? undefined : () => actions.remove(t)}
                  indicator={t.source === "google" ? <GoogleIndicator /> : undefined}
                  menuItems={locked(t) ? [] : menuFor(t)}
                  showMenu={rowMenu}
                  onOpen={() => setSheetId(t.id)}
                />
              );
              return canMove ? (
                <SortableRow key={t.id} id={t.id} disabled={false}>
                  {item}
                </SortableRow>
              ) : (
                item
              );
            })}
          </div>
        </SortableContext>
      </DndContext>

      {canAdd && (
        <div className="pt-1">
          <TaskInput
            categories={categories}
            habits={habits}
            defaultCategoryId={defaultCategoryId}
            loadSuggestions={loadSuggestions}
            lists={inList ? undefined : projects}
            dated={!!addTo}
            docked={docked}
            onCreate={async (title, categoryId, habitId, listId, date) => {
              await actions.create(title, date ?? addTo, categoryId, listId ?? null, habitId ?? null);
              // From the Inbox it goes straight to the list, so say where it went.
              const list = addTo === null && projects.find((p) => p.id === listId);
              if (list && !isPhone())
                toast({
                  message: `Added to "${list.name}"`,
                  action: { label: "View", onClick: () => router.push(`/projects/${list.id}`) },
                });
            }}
          />
          {/* Room under the last task for the pinned add bar (phones). */}
          {docked && <div aria-hidden className="h-20 md:hidden" />}
        </div>
      )}

      <RescheduleDialog
        open={rescheduling !== null}
        current={rescheduling?.scheduled_date ?? null}
        today={today}
        onClose={() => setRescheduling(null)}
        onSave={(scheduled_date) => {
          if (rescheduling)
            void actions.update(rescheduling, { scheduled_date });
          setRescheduling(null);
        }}
      />
      <TaskInfoDialog task={info} onClose={() => setInfo(null)} />
      <EventDetailsDialog
        task={details}
        onClose={() => setDetails(null)}
        onSave={(patch) => (details ? actions.update(details, patch) : Promise.resolve(false))}
        onRemove={() => {
          if (details) void actions.remove(details);
          setDetails(null);
        }}
      />
      <MoveToListDialog
        open={moving !== null}
        current={moving?.project_id ?? null}
        lists={projects}
        onClose={() => setMoving(null)}
        onSave={(project_id) => {
          if (moving && project_id !== (moving.project_id ?? null)) void actions.update(moving, { project_id });
          setMoving(null);
        }}
      />
      <CategoryDialog
        open={categorizing !== null}
        current={categorizing?.category_id ?? null}
        categories={categories}
        onClose={() => setCategorizing(null)}
        onSave={(category_id) => {
          if (categorizing && category_id !== categorizing.category_id)
            void actions.update(categorizing, { category_id });
          setCategorizing(null);
        }}
      />
      {sheetId && (
        <TaskSheet
          key={sheetId}
          taskId={sheetId}
          actions={actions}
          menuFor={menuFor}
          onClose={() => setSheetId(null)}
          onReschedule={(t) => setRescheduling(t)}
        />
      )}
    </div>
  );
}
