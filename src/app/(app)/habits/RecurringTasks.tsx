"use client";

import { useMemo, useState, type ReactNode } from "react";
import { CalendarDays, CalendarPlus, Ellipsis, History, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { RescheduleDialog } from "@/components/tasks/RescheduleDialog";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { Menu } from "@/components/ui/Menu";
import { QuickAddCard } from "@/components/ui/QuickAddCard";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { dotPaint } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatDate, shortDateLabel, type ISODate } from "@/lib/dates";
import type { ListTask, Task } from "@/lib/types";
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
  const items = useMemo(() => [...rows].sort((a, b) => a.title.localeCompare(b.title)), [rows]);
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
 * The "Recurring tasks" block of the Habits page: its rows (laid out by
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
}) {
  const { db, categories, today } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [deleting, setDeleting] = useState<ListTask | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [scheduling, setScheduling] = useState<ListTask | null>(null);
  const [history, setHistory] = useState<ListTask | null>(null);

  const save = async (title: string, category_id: string | null): Promise<string | null> => {
    const { row: saved, error } = editing
      ? await db.update<ListTask>("list_tasks", editing.id, { title, category_id })
      : await db.insert<ListTask>("list_tasks", { title, category_id });
    if (error) return error === "duplicate" ? "You already have a recurring task with that name." : STORAGE_ERROR;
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

  /** Quick add from the "Add recurring task" row. Returns false when it couldn't be saved. */
  const quickAdd = async (title: string, category_id: string | null) => {
    const { error } = await db.insert("list_tasks", { title, category_id });
    if (error) {
      toast({
        message: error === "duplicate" ? `You already have a recurring task called "${title}".` : STORAGE_ERROR,
        tone: "error",
      });
      return false;
    }
    return true;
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
    toast({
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

  /** One task row. */
  const renderTask = (t: ListTask) => {
    const category = categories.find((c) => c.id === t.category_id);
    const paint = category ? dotPaint(category.color) : null;
    return (
      <li key={t.id} className="group/task flex min-h-touch items-center gap-3">
        <span
          aria-hidden
          className={cn("size-3 shrink-0 rounded-full", paint ? paint.className : "border border-text-disabled")}
          style={paint?.style}
        />
        <button
          type="button"
          onClick={() => setHistory(t)}
          title="View its history"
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
        <IconButton
          label="Add on a date"
          icon={<CalendarPlus className="size-4" />}
          onClick={() => setScheduling(t)}
          className="pointer-fine:opacity-0 pointer-fine:group-hover/task:opacity-100 pointer-fine:focus-visible:opacity-100"
        />
        <Menu
          items={[
            { label: "Add to today", icon: <CalendarPlus className="size-4" />, onSelect: () => void addOnDate(t, today) },
            { label: "Add on a date…", icon: <CalendarDays className="size-4" />, onSelect: () => setScheduling(t) },
            { label: "View history", icon: <History className="size-4" />, onSelect: () => setHistory(t) },
            { label: "Edit task", icon: <Pencil className="size-4" />, onSelect: () => setEditing(t) },
            { label: "Delete task", icon: <Trash2 className="size-4" />, destructive: true, onSelect: () => setDeleting(t) },
          ]}
          trigger={(p) => (
            <button
              {...p}
              type="button"
              aria-label={`Actions for "${t.title}"`}
              className="relative tap inline-flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
            >
              <Ellipsis className="size-4" aria-hidden />
            </button>
          )}
        />
      </li>
    );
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
          {shown.length === 0 ? (
            <p className="py-1.5 text-secondary text-text-secondary">
              {items.length === 0 ? "None yet. Save tasks you do now and then, like “Deep clean the fridge”." : "None in this group yet"}
            </p>
          ) : (
            renderRows(shown, renderTask)
          )}
          <QuickAddCard
            label="Add recurring task"
            place="recurring"
            placeholder="Task name"
            defaultCategoryId={defaultCategoryId}
            onAdd={quickAdd}
          />
        </>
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
