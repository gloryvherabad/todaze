"use client";

import { useMemo, useState, type ReactNode } from "react";
import { closestCenter, DndContext, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { SortableRow } from "@/components/tasks/TaskList";
import { CalendarDays, CalendarPlus, History, ListChecks, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { RescheduleDialog } from "@/components/tasks/RescheduleDialog";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { TaskCheck } from "@/components/ui/TaskCheck";
import { ItemSheet, type SheetItem } from "@/components/ui/ItemSheet";
import { TaskInput } from "@/components/ui/TaskInput";
import { AddListBar } from "@/components/lists/AddListBar";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { formatDate, shortDateLabel, type ISODate } from "@/lib/dates";
import { isPhone } from "@/lib/media";
import type { CategoryColor, ListTask, Task } from "@/lib/types";
import { STORAGE_ERROR, useRows } from "@/lib/use-rows";
import { RecurringTaskFormDialog } from "./RecurringTaskFormDialog";

/** "today", "3 days ago", "2 weeks ago", "5 months ago". */
function agoLabel(date: ISODate, today: ISODate) {
  const days = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 730) return `${Math.round(days / 30)} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

/**
 * Recurring tasks: things you do now and then, not every day (stored in the
 * list_tasks table), and the date each was last done.
 */
export function useRecurringTasks() {
  const { rows, loading, setupNeeded } = useRows("list_tasks");
  const { rows: tasks } = useRows("tasks");
  const items = useMemo(
    () => [...rows].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.title.localeCompare(b.title)),
    [rows],
  );
  const lastDone = useMemo(() => {
    const latest: Record<string, ISODate> = {};
    for (const t of tasks) {
      if (!t.list_task_id || !t.is_completed || t.deleted_at || !t.scheduled_date) continue;
      if (t.scheduled_date > (latest[t.list_task_id] ?? "")) latest[t.list_task_id] = t.scheduled_date;
    }
    return latest;
  }, [tasks]);
  return { items, lastDone, loading, setupNeeded };
}

/**
 * The "Checklists" block of the Habits page: its rows (laid out by
 * `renderRows`), a quick add row, and the edit, delete, schedule and history dialogs.
 */
export function RecurringTasksSection({
  items,
  shown,
  lastDone,
  setupNeeded,
  editing,
  setEditing,
  defaultCategoryId,
  renderRows,
  onAddList,
  onReorder,
}: {
  /** All recurring tasks. */
  items: ListTask[];
  /** The ones the open tab shows. */
  shown: ListTask[];
  lastDone: Record<string, ISODate>;
  setupNeeded: boolean;
  /** undefined = form closed, null = new task */
  editing: ListTask | null | undefined;
  setEditing: (t: ListTask | null | undefined) => void;
  defaultCategoryId: string | null;
  renderRows: (xs: ListTask[], row: (t: ListTask) => ReactNode) => ReactNode;
  /** Set on the Checklists list: the bar adds a list instead of a checklist. */
  onAddList?: (name: string, color: CategoryColor) => Promise<string | null>;
  /** Set on a group's page: rows get a drag handle, and the new order is saved. */
  onReorder?: (xs: ListTask[]) => Promise<void>;
}) {
  const { db, categories, today } = useApp();
  const { rows: taskRows } = useRows("tasks");
  // Checklist items completed today, so their checkbox shows as done.
  const doneTodayIds = useMemo(() => {
    const ids = new Set<string>();
    for (const x of taskRows) {
      if (x.list_task_id && x.is_completed && x.scheduled_date === today && !x.deleted_at) ids.add(x.list_task_id);
    }
    return ids;
  }, [taskRows, today]);

  /** Unticks an item done today: the completed task from today is marked not done again. */
  const undoToday = async (t: ListTask) => {
    const rows = db
      .rows<Task>("tasks")
      .filter((x) => x.list_task_id === t.id && x.scheduled_date === today && x.is_completed && !x.deleted_at);
    for (const r of rows) await db.update("tasks", r.id, { is_completed: false });
  };
  const router = useRouter();
  const toast = useToast();
  const [deleting, setDeleting] = useState<ListTask | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [scheduling, setScheduling] = useState<ListTask | null>(null);
  const [history, setHistory] = useState<ListTask | null>(null);
  // The checklist item whose drawer is open.
  const [sheetTask, setSheetTask] = useState<ListTask | null>(null);

  const save = async (title: string, category_id: string | null): Promise<string | null> => {
    const { row: saved, error } = editing
      ? await db.update<ListTask>("list_tasks", editing.id, { title, category_id })
      : await db.insert<ListTask>("list_tasks", { title, category_id });
    if (error) return error === "duplicate" ? "You already have a checklist with that name." : STORAGE_ERROR;
    if (editing && (editing.title !== saved.title || editing.category_id !== saved.category_id)) {
      // Keep tasks added from it in step: today, upcoming and undated ones. Past days stay as they were.
      const linked = db
        .rows<Task>("tasks")
        .filter((t) => t.list_task_id === saved.id && !t.deleted_at && (!t.scheduled_date || t.scheduled_date >= today));
      for (const t of linked) await db.update("tasks", t.id, { title: saved.title, category_id: saved.category_id });
    }
    toast({ message: editing ? "Task updated" : `Added "${saved.title}"` });
    setEditing(undefined);
    return null;
  };

  /** Renames a checklist item from its drawer, and keeps the tasks added from it in step. */
  const renameTask = async (t: ListTask, title: string) => {
    const { row: saved, error } = await db.update<ListTask>("list_tasks", t.id, { title });
    if (error) {
      toast({
        message: error === "duplicate" ? `You already have a checklist called "${title}".` : STORAGE_ERROR,
        tone: "error",
      });
      return;
    }
    const linked = db
      .rows<Task>("tasks")
      .filter((x) => x.list_task_id === saved.id && !x.deleted_at && (!x.scheduled_date || x.scheduled_date >= today));
    for (const x of linked) await db.update("tasks", x.id, { title: saved.title });
    toast({ message: "Task updated" });
  };

  /** Quick add from the "Add checklist" row. Returns false when it couldn't be saved. */
  const quickAdd = async (title: string, category_id: string | null) => {
    const { error } = await db.insert("list_tasks", { title, category_id });
    if (error) {
      toast({
        message: error === "duplicate" ? `You already have a checklist called "${title}".` : STORAGE_ERROR,
        tone: "error",
      });
      return false;
    }
    return true;
  };

  /** Records the item as done today. If today already has a task from it, completes that one. */
  const doneToday = async (t: ListTask) => {
    const rows = db
      .rows<Task>("tasks")
      .filter((x) => x.list_task_id === t.id && x.scheduled_date === today && !x.deleted_at);
    if (rows.some((r) => r.is_completed)) {
      toast({ message: `"${t.title}" is already done today` });
      return;
    }
    const category_id = categories.some((c) => c.id === t.category_id) ? t.category_id : null;
    const { error } =
      rows.length > 0
        ? await db.update("tasks", rows[0].id, { is_completed: true })
        : await db.insert("tasks", { title: t.title, scheduled_date: today, is_completed: true, category_id, list_task_id: t.id });
    if (error) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return;
    }
    toast({ message: "Done today!", action: { label: "View", onClick: () => router.push("/today") } });
  };

  const addOnDate = async (t: ListTask, date: ISODate) => {
    const { error } = await db.insert("tasks", {
      title: t.title,
      scheduled_date: date,
      category_id: categories.some((c) => c.id === t.category_id) ? t.category_id : null,
      list_task_id: t.id,
    });
    if (error) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return false;
    }
    if (!isPhone()) toast({
      message: `Added "${t.title}" to ${date === today ? "today" : shortDateLabel(date, today)}`,
      action: { label: "View", onClick: () => router.push(date === today ? "/today" : `/today?date=${date}`) },
    });
    return true;
  };

  const remove = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    const { error } = await db.remove("list_tasks", deleting.id);
    setDeleteBusy(false);
    if (error) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return;
    }
    toast({ message: `Deleted "${deleting.title}". Tasks you already added from it stay.` });
    setDeleting(null);
  };

  /** One checklist row: the round checkbox on the left; tap the name for its drawer. */
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || !onReorder) return;
    const from = shown.findIndex((t) => t.id === active.id);
    const to = shown.findIndex((t) => t.id === over.id);
    if (from < 0 || to < 0) return;
    void onReorder(arrayMove(shown, from, to));
  };
  /** The rows, draggable on a group's page. */
  const rowList = () =>
    onReorder ? (
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={shown.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {renderRows(shown, renderTask)}
        </SortableContext>
      </DndContext>
    ) : (
      renderRows(shown, renderTask)
    );

  const renderTask = (t: ListTask) => {
    const row = (
      <div className="group/task flex min-h-touch items-center gap-3">
        <TaskCheck
          label={t.title}
          checked={doneTodayIds.has(t.id)}
          onChange={(checked) => void (checked ? doneToday(t) : undoToday(t))}
        />
        <button
          type="button"
          onClick={() => setSheetTask(t)}
          className="group/name flex min-h-touch min-w-0 flex-1 flex-col justify-center py-1.5 text-left text-body"
        >
          <span className="max-w-full break-words underline-offset-2 group-hover/name:underline md:truncate">{t.title}</span>
          {lastDone[t.id] && (
            <span className="text-secondary text-text-secondary sm:hidden">Last done {agoLabel(lastDone[t.id], today)}</span>
          )}
        </button>
        {lastDone[t.id] && (
          <span className="hidden shrink-0 text-secondary text-text-secondary sm:inline">
            Last done {agoLabel(lastDone[t.id], today)}
          </span>
        )}
      </div>
    );
    return <li key={t.id}>{onReorder ? <SortableRow id={t.id} disabled={false}>{row}</SortableRow> : row}</li>;
  };

  return (
    <>
      {setupNeeded ? (
        <p role="alert" className="py-1.5 text-secondary text-text-secondary">
          Recurring tasks need a one-time database update. In Supabase, run{" "}
          <code className="text-text">supabase/migrations/0016_lists.sql</code> in the SQL Editor, then refresh.
        </p>
      ) : (
        <>
          {onAddList ? (
            categories.length === 0 && shown.length === 0 ? (
              <p className="py-1.5 text-secondary text-text-secondary">No lists yet. Add one below.</p>
            ) : (
              rowList()
            )
          ) : shown.length === 0 ? (
            <div className="py-3">
              <p className="text-body font-medium text-text">
                {items.length === 0 ? "This list is empty" : "No tasks in this list yet"}
              </p>
              <p className="mt-1 text-secondary text-text-secondary">
                {items.length === 0
                  ? "Add the tasks you repeat here, like “Deep clean the fridge”. Use the bar below."
                  : "Add another task below to keep this list going."}
              </p>
            </div>
          ) : (
            rowList()
          )}
          {onAddList ? (
            <AddListBar usedColors={categories.map((c) => c.color)} onCreate={onAddList} />
          ) : (
            <TaskInput
              label="Add checklist"
              placeholder="Task name"
              categories={categories}
              defaultCategoryId={defaultCategoryId}
              dated
              docked
              onCreate={(title, categoryId) => void quickAdd(title, categoryId)}
            />
          )}
            <div aria-hidden className="h-20 md:hidden" />
        </>
      )}

      {sheetTask && (
        <ItemSheet
          title={sheetTask.title}
          group={categories.find((c) => c.id === sheetTask.category_id) ?? null}
          label="Checklist options"
          onClose={() => setSheetTask(null)}
          onRename={(title) => void renameTask(sheetTask, title)}
          items={
            [
              { label: "Done today", icon: <ListChecks className="size-4" />, onSelect: () => void doneToday(sheetTask) },
              { label: "Add to today", icon: <CalendarPlus className="size-4" />, onSelect: () => void addOnDate(sheetTask, today) },
              { label: "Add on a date…", icon: <CalendarDays className="size-4" />, onSelect: () => setScheduling(sheetTask) },
              { label: "View history", icon: <History className="size-4" />, onSelect: () => setHistory(sheetTask) },
              { label: "Delete task", icon: <Trash2 className="size-4" />, destructive: true, onSelect: () => setDeleting(sheetTask) },
            ] satisfies SheetItem[]
          }
        />
      )}
      <RecurringTaskFormDialog
        open={editing !== undefined}
        task={editing ?? null}
        categories={categories}
        defaultCategoryId={defaultCategoryId}
        onClose={() => setEditing(undefined)}
        onSave={save}
      />

      <RescheduleDialog
        open={scheduling !== null}
        current={today}
        today={today}
        title={scheduling ? `Add "${scheduling.title}" on a date` : "Add on a date"}
        verb="Add to"
        allowInbox={false}
        onClose={() => setScheduling(null)}
        onSave={async (date) => {
          if (scheduling && date && (await addOnDate(scheduling, date))) setScheduling(null);
        }}
      />

      <HistoryDialog task={history} today={today} onClose={() => setHistory(null)} />

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.title ?? ""}"?`}
        description="Tasks you already added from it are not deleted."
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" loading={deleteBusy} onClick={remove}>
              Delete task
            </Button>
          </>
        }
      />
    </>
  );
}

/** The dates a task was done, newest first. */
function HistoryDialog({ task, today, onClose }: { task: ListTask | null; today: ISODate; onClose: () => void }) {
  const { rows: tasks } = useRows("tasks");
  // Keep the last task shown so the title doesn't blank out while the dialog closes.
  const [shown, setShown] = useState<ListTask | null>(null);
  if (task && task !== shown) setShown(task);

  const dates = useMemo(() => {
    const done = tasks.filter((t) => t.list_task_id === shown?.id && t.is_completed && !t.deleted_at && t.scheduled_date);
    return [...new Set(done.map((t) => t.scheduled_date!))].sort().reverse();
  }, [tasks, shown]);

  return (
    <Dialog
      open={task !== null}
      onClose={onClose}
      title={shown ? `History: ${shown.title}` : "History"}
      description="When you did this task, most recent first."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      {dates.length === 0 ? (
        <p className="text-secondary text-text-secondary">Not done yet. Tick it off on a day to start its history.</p>
      ) : (
        <ul className="max-h-72 overflow-y-auto">
          {dates.map((d) => (
            <li key={d} className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-b-0">
              <span className="text-body">{formatDate(d, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
              <span className="shrink-0 text-secondary text-text-secondary">{agoLabel(d, today)}</span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
