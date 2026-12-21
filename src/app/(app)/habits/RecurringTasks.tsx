"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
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
import type { ListTask } from "@/lib/types";
import { RecurringTaskFormDialog } from "./RecurringTaskFormDialog";

const sortByTitle = (xs: ListTask[]) => [...xs].sort((a, b) => a.title.localeCompare(b.title));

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
  const { supabase } = useApp();
  const toast = useToast();
  const [items, setItems] = useState<ListTask[]>([]);
  const [lastDone, setLastDone] = useState<Record<string, ISODate>>({});
  const [loading, setLoading] = useState(true);
  const [setupNeeded, setSetupNeeded] = useState(false);

  const load = useCallback(async () => {
    const [{ data, error }, done] = await Promise.all([
      supabase.from("list_tasks").select("*").order("title"),
      supabase
        .from("tasks")
        .select("list_task_id, scheduled_date")
        .eq("is_completed", true)
        .is("deleted_at", null)
        .not("list_task_id", "is", null)
        .not("scheduled_date", "is", null)
        .order("scheduled_date", { ascending: false }),
    ]);
    setLoading(false);
    if (error) {
      // 42P01 / PGRST205: the list_tasks table doesn't exist yet.
      if (error.code === "42P01" || error.code === "PGRST205") setSetupNeeded(true);
      else toast({ message: "Couldn't load your recurring tasks. Try refreshing.", tone: "error" });
      return;
    }
    setItems(data as ListTask[]);
    // Newest first, so the first row seen for a task is when it was last done.
    const latest: Record<string, ISODate> = {};
    for (const r of (done.data ?? []) as Array<{ list_task_id: string; scheduled_date: ISODate }>) {
      latest[r.list_task_id] ??= r.scheduled_date;
    }
    setLastDone(latest);
  }, [supabase, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  return { items, setItems, lastDone, loading, setupNeeded };
}

/**
 * The "Recurring tasks" block of the Habits page: its rows (laid out by
 * `renderRows`), a quick add row, and the edit, delete, schedule and history dialogs.
 */
export function RecurringTasksSection({
  items,
  shown,
  setItems,
  lastDone,
  setupNeeded,
  editing,
  setEditing,
  defaultCategoryId,
  renderRows,
}: {
  /** All recurring tasks, for updates. */
  items: ListTask[];
  /** The ones the open tab shows. */
  shown: ListTask[];
  setItems: (xs: ListTask[]) => void;
  lastDone: Record<string, ISODate>;
  setupNeeded: boolean;
  /** undefined = form closed, null = new task */
  editing: ListTask | null | undefined;
  setEditing: (t: ListTask | null | undefined) => void;
  defaultCategoryId: string | null;
  renderRows: (xs: ListTask[], row: (t: ListTask) => ReactNode) => ReactNode;
}) {
  const { supabase, categories, today } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [deleting, setDeleting] = useState<ListTask | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [scheduling, setScheduling] = useState<ListTask | null>(null);
  const [history, setHistory] = useState<ListTask | null>(null);

  const save = async (title: string, category_id: string | null): Promise<string | null> => {
    const { data, error } = editing
      ? await supabase.from("list_tasks").update({ title, category_id }).eq("id", editing.id).select().single()
      : await supabase.from("list_tasks").insert({ title, category_id }).select().single();
    if (error) {
      return error.code === "23505" ? "You already have a recurring task with that name." : "Couldn't save the task. Try again.";
    }
    const saved = data as ListTask;
    setItems(sortByTitle([...items.filter((x) => x.id !== saved.id), saved]));
    if (editing && (editing.title !== saved.title || editing.category_id !== saved.category_id)) {
      // Keep tasks added from it in step: today, upcoming and undated ones. Past days stay as they were.
      await supabase
        .from("tasks")
        .update({ title: saved.title, category_id: saved.category_id })
        .eq("list_task_id", saved.id)
        .is("deleted_at", null)
        .or(`scheduled_date.is.null,scheduled_date.gte.${today}`);
    }
    toast({ message: editing ? "Task updated" : `Added "${saved.title}"` });
    setEditing(undefined);
    return null;
  };

  /** Quick add from the "Add recurring task" row. Returns false when it couldn't be saved. */
  const quickAdd = async (title: string, category_id: string | null) => {
    const { data, error } = await supabase.from("list_tasks").insert({ title, category_id }).select().single();
    if (error) {
      toast({
        message: error.code === "23505" ? `You already have a recurring task called "${title}".` : "Couldn't save the task. Try again.",
        tone: "error",
      });
      return false;
    }
    setItems(sortByTitle([...items, data as ListTask]));
    return true;
  };

  const addOnDate = async (t: ListTask, date: ISODate) => {
    const categoryId = t.category_id && categories.some((c) => c.id === t.category_id) ? t.category_id : null;
    const row = { title: t.title, scheduled_date: date, category_id: categoryId };
    let { error } = await supabase.from("tasks").insert({ ...row, list_task_id: t.id });
    // Before migration 0016 there's no list_task_id column: add the task without the link.
    if (error?.code === "PGRST204") ({ error } = await supabase.from("tasks").insert(row));
    if (error) {
      toast({ message: `Couldn't add it to ${date === today ? "today" : "that date"}. Try again.`, tone: "error" });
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
    const { error } = await supabase.from("list_tasks").delete().eq("id", deleting.id);
    setDeleteBusy(false);
    if (error) {
      toast({ message: "Couldn't delete the task. Try again.", tone: "error" });
      return;
    }
    setItems(items.filter((x) => x.id !== deleting.id));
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
          className="min-w-0 flex-1 truncate text-left text-body underline-offset-2 hover:underline"
        >
          {t.title}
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
              className="inline-flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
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
  const { supabase } = useApp();
  const toast = useToast();
  const [dates, setDates] = useState<ISODate[] | null>(null);
  // Keep the last task shown so the title doesn't blank out while the dialog closes.
  const [shown, setShown] = useState<ListTask | null>(null);

  useEffect(() => {
    if (!task) return;
    setShown(task);
    setDates(null);
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("scheduled_date")
        .eq("list_task_id", task.id)
        .eq("is_completed", true)
        .is("deleted_at", null)
        .not("scheduled_date", "is", null)
        .order("scheduled_date", { ascending: false })
        .limit(200);
      if (cancelled) return;
      if (error) {
        toast({ message: "Couldn't load the history. Try again.", tone: "error" });
        onClose();
        return;
      }
      setDates([...new Set((data as Array<{ scheduled_date: ISODate }>).map((r) => r.scheduled_date))]);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, supabase]);

  return (
    <Dialog
      open={task !== null}
      onClose={onClose}
      title={shown ? `History: ${shown.title}` : "History"}
      description="When you did this task, most recent first."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      {dates === null ? (
        <p className="text-secondary text-text-secondary">Loading…</p>
      ) : dates.length === 0 ? (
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
