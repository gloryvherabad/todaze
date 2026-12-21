"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { CircleCheck, Ellipsis, ListChecks, Pencil, Plus, Trash2, X } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TaskListSkeleton } from "@/components/tasks/TaskListSkeleton";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { Menu } from "@/components/ui/Menu";
import { TaskCheck } from "@/components/ui/TaskCheck";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import type { Checklist, ChecklistItem } from "@/lib/types";

const byOrder = <T extends { sort_order: number; created_at: string }>(a: T, b: T) =>
  a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);

/**
 * Lists: give a list a title, add tasks to it, and tick them off inside the
 * list. Each list is a card; open tasks come first, done ones sink below.
 */
export function ListsView() {
  const { supabase } = useApp();
  const toast = useToast();
  const [lists, setLists] = useState<Checklist[]>([]);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [naming, setNaming] = useState<Checklist | null | undefined>(undefined); // undefined = closed, null = new
  const [deleting, setDeleting] = useState<Checklist | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    const [l, i] = await Promise.all([
      supabase.from("checklists").select("*").order("sort_order"),
      supabase.from("checklist_items").select("*").order("sort_order"),
    ]);
    setLoading(false);
    const error = l.error ?? i.error;
    if (error) {
      // 42P01 / PGRST205: the tables don't exist yet.
      if (error.code === "42P01" || error.code === "PGRST205") setSetupNeeded(true);
      else toast({ message: "Couldn't load your lists. Try refreshing.", tone: "error" });
      return;
    }
    setLists(l.data as Checklist[]);
    setItems(i.data as ChecklistItem[]);
  }, [supabase, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Create or rename a list. Returns an error message, or null on success. */
  const saveList = async (title: string): Promise<string | null> => {
    const { data, error } = naming
      ? await supabase.from("checklists").update({ title }).eq("id", naming.id).select().single()
      : await supabase.from("checklists").insert({ title, sort_order: Date.now() }).select().single();
    if (error) return "Couldn't save the list. Try again.";
    const saved = data as Checklist;
    setLists((ls) => [...ls.filter((x) => x.id !== saved.id), saved].sort(byOrder));
    toast({ message: naming ? "List renamed" : `Created "${saved.title}"` });
    setNaming(undefined);
    return null;
  };

  const deleteList = async () => {
    if (!deleting) return;
    const gone = deleting;
    setDeleteBusy(true);
    const { error } = await supabase.from("checklists").delete().eq("id", gone.id);
    setDeleteBusy(false);
    if (error) {
      toast({ message: "Couldn't delete the list. Try again.", tone: "error" });
      return;
    }
    setLists((ls) => ls.filter((x) => x.id !== gone.id));
    setItems((xs) => xs.filter((x) => x.checklist_id !== gone.id));
    toast({ message: `Deleted "${gone.title}"` });
    setDeleting(null);
  };

  /** Adds a task to a list. Returns false when it couldn't be saved. */
  const addItem = async (list: Checklist, title: string) => {
    const { data, error } = await supabase
      .from("checklist_items")
      .insert({ checklist_id: list.id, title, sort_order: Date.now() })
      .select()
      .single();
    if (error) {
      toast({ message: "Couldn't add the task. Try again.", tone: "error" });
      return false;
    }
    setItems((xs) => [...xs, data as ChecklistItem]);
    return true;
  };

  const toggleItem = async (item: ChecklistItem, is_done: boolean) => {
    setItems((xs) => xs.map((x) => (x.id === item.id ? { ...x, is_done } : x)));
    const { error } = await supabase.from("checklist_items").update({ is_done }).eq("id", item.id);
    if (error) {
      setItems((xs) => xs.map((x) => (x.id === item.id ? { ...x, is_done: item.is_done } : x)));
      toast({ message: "Couldn't update the task. Try again.", tone: "error" });
    }
  };

  const removeItem = async (item: ChecklistItem) => {
    setItems((xs) => xs.filter((x) => x.id !== item.id));
    const { error } = await supabase.from("checklist_items").delete().eq("id", item.id);
    if (error) {
      setItems((xs) => [...xs, item]);
      toast({ message: "Couldn't delete the task. Try again.", tone: "error" });
    }
  };

  /** Deletes a list's done tasks. */
  const clearDone = async (list: Checklist) => {
    const done = items.filter((x) => x.checklist_id === list.id && x.is_done);
    if (done.length === 0) return;
    setItems((xs) => xs.filter((x) => !done.includes(x)));
    const { error } = await supabase.from("checklist_items").delete().eq("checklist_id", list.id).eq("is_done", true);
    if (error) {
      setItems((xs) => [...xs, ...done]);
      toast({ message: "Couldn't clear the done tasks. Try again.", tone: "error" });
      return;
    }
    toast({ message: `Cleared ${done.length} done ${done.length === 1 ? "task" : "tasks"}` });
  };

  return (
    <>
      <PageHeader
        title="Lists"
        subtitle="Make a list, add tasks to it, and tick them off as you go."
        actions={
          !setupNeeded && (
            <Button variant="primary" size="sm" onClick={() => setNaming(null)}>
              <Plus className="size-4" aria-hidden />
              New list
            </Button>
          )
        }
      />

      {loading ? (
        <TaskListSkeleton />
      ) : setupNeeded ? (
        <p role="alert" className="text-body text-text-secondary">
          Lists need a one-time database update. In Supabase, run{" "}
          <code className="text-text">supabase/migrations/0020_checklists.sql</code> in the SQL Editor, then refresh.
        </p>
      ) : lists.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="size-8" />}
          title="No lists yet"
          description="Make a list like “Packing for Baguio” or “Groceries”, add what needs doing, and tick each one off."
          action={
            <Button variant="primary" onClick={() => setNaming(null)}>
              Create a list
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {lists.map((l) => (
            <ListCard
              key={l.id}
              list={l}
              items={items.filter((x) => x.checklist_id === l.id).sort(byOrder)}
              onAdd={(title) => addItem(l, title)}
              onToggle={toggleItem}
              onRemove={removeItem}
              onRename={() => setNaming(l)}
              onClearDone={() => void clearDone(l)}
              onDelete={() => setDeleting(l)}
            />
          ))}
        </div>
      )}

      <ListNameDialog list={naming} onClose={() => setNaming(undefined)} onSave={saveList} />

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.title ?? ""}"?`}
        description="The list and all its tasks are deleted."
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" loading={deleteBusy} onClick={deleteList}>
              Delete list
            </Button>
          </>
        }
      />
    </>
  );
}

/** One list: its title, progress, tasks and an "Add task" field. */
function ListCard({
  list,
  items,
  onAdd,
  onToggle,
  onRemove,
  onRename,
  onClearDone,
  onDelete,
}: {
  list: Checklist;
  items: ChecklistItem[];
  onAdd: (title: string) => Promise<boolean>;
  onToggle: (item: ChecklistItem, done: boolean) => void;
  onRemove: (item: ChecklistItem) => void;
  onRename: () => void;
  onClearDone: () => void;
  onDelete: () => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const open = items.filter((x) => !x.is_done);
  const done = items.filter((x) => x.is_done);
  const allDone = items.length > 0 && open.length === 0;

  const submit = async () => {
    const title = value.trim();
    if (!title || busy) return;
    setBusy(true);
    const ok = await onAdd(title);
    setBusy(false);
    if (ok) setValue("");
  };

  const row = (x: ChecklistItem) => (
    <li key={x.id} className="group/item flex min-h-touch items-center gap-3">
      <TaskCheck checked={x.is_done} onChange={(v) => onToggle(x, v)} label={x.title} />
      <span
        className={cn("min-w-0 flex-1 text-body break-words", x.is_done && "text-text-disabled line-through")}
      >
        {x.title}
      </span>
      <IconButton
        label={`Delete "${x.title}"`}
        icon={<X className="size-4" />}
        size="sm"
        onClick={() => onRemove(x)}
        className="pointer-fine:opacity-0 pointer-fine:group-hover/item:opacity-100 pointer-fine:focus-visible:opacity-100"
      />
    </li>
  );

  return (
    <section aria-labelledby={`${inputId}-title`} className="rounded-lg border border-border bg-bg p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={`${inputId}-title`} className="text-subheading break-words">
            {list.title}
          </h2>
          <p className={cn("text-secondary", allDone ? "text-success" : "text-text-secondary")}>
            {items.length === 0 ? "No tasks yet" : allDone ? "All done" : `${done.length} of ${items.length} done`}
          </p>
        </div>
        <Menu
          items={[
            { label: "Rename list", icon: <Pencil className="size-4" />, onSelect: onRename },
            { label: "Clear done tasks", icon: <CircleCheck className="size-4" />, disabled: done.length === 0, onSelect: onClearDone },
            { label: "Delete list", icon: <Trash2 className="size-4" />, destructive: true, onSelect: onDelete },
          ]}
          trigger={(p) => (
            <button
              {...p}
              type="button"
              aria-label={`Actions for list "${list.title}"`}
              className="-mr-2 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
            >
              <Ellipsis className="size-4" aria-hidden />
            </button>
          )}
        />
      </div>

      {items.length > 0 && <ul className="mt-2">{[...open, ...done].map(row)}</ul>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="mt-2 flex items-center gap-3"
      >
        <Plus className="size-5 shrink-0 text-text-secondary" aria-hidden />
        <label htmlFor={inputId} className="sr-only">
          Add a task to {list.title}
        </label>
        <input
          id={inputId}
          value={value}
          maxLength={500}
          placeholder="Add a task"
          onChange={(e) => setValue(e.target.value)}
          className="h-10 min-w-0 flex-1 rounded-md bg-transparent text-body placeholder:text-text-secondary focus:outline-none"
        />
      </form>
    </section>
  );
}

/** Name a new list, or rename one. */
function ListNameDialog({
  list,
  onClose,
  onSave,
}: {
  /** undefined = closed, null = new list */
  list: Checklist | null | undefined;
  onClose: () => void;
  onSave: (title: string) => Promise<string | null>;
}) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fieldId = useId();
  const errorId = useId();
  const open = list !== undefined;

  useEffect(() => {
    if (!open) return;
    setTitle(list?.title ?? "");
    setError(null);
    // Only reset when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setError("Give the list a title.");
      return;
    }
    setSaving(true);
    const err = await onSave(trimmed);
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={list ? "Rename list" : "New list"}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={save}>
            {list ? "Save title" : "Create list"}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label htmlFor={fieldId} className="block text-label text-text-secondary">
          Title
        </label>
        <input
          id={fieldId}
          autoFocus
          value={title}
          maxLength={200}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          className="mt-1 h-10 w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none aria-invalid:border-error"
        />
        {error && (
          <p id={errorId} role="alert" className="mt-1 text-secondary text-error">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
