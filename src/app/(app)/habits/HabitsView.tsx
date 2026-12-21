"use client";

import { useState, type ReactNode } from "react";
import { CalendarDays, CalendarPlus, ChartNoAxesColumn, CircleCheck, Ellipsis, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CategoryFormDialog } from "@/components/categories/CategoryFormDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { Menu } from "@/components/ui/Menu";
import { PillTabs, panelId, tabId } from "@/components/ui/PillTabs";
import { QuickAddCard } from "@/components/ui/QuickAddCard";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { dotPaint, tonePaint } from "@/lib/categories";
import { cn } from "@/lib/cn";
import type { Category, CategoryColor, Habit, ListTask } from "@/lib/types";
import { RescheduleDialog } from "@/components/tasks/RescheduleDialog";
import { shortDateLabel, type ISODate } from "@/lib/dates";
import { HabitFormDialog } from "./HabitFormDialog";
import { RecurringTasksSection, useRecurringTasks } from "./RecurringTasks";


const sortByTitle = (hs: Habit[]) => [...hs].sort((a, b) => a.title.localeCompare(b.title));

/**
 * Two kinds of repeating tasks, each on its own page: daily habits (Habits;
 * also in the "/" menu, with an overview) and recurring tasks you do now and
 * then (Recurring; with when you last did them). Groups are the same
 * categories your tasks use; the pills filter by group.
 */
export function HabitsView({ kind = "habits" }: { kind?: "habits" | "recurring" }) {
  const isHabits = kind === "habits";
  const { supabase, categories, setCategories, habits, setHabits, today } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Habit | null | undefined>(undefined); // undefined = closed, null = new
  const [deleting, setDeleting] = useState<Habit | null>(null);
  const [scheduling, setScheduling] = useState<Habit | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null | undefined>(undefined); // undefined = closed, null = new
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [categoryDeleteBusy, setCategoryDeleteBusy] = useState(false);
  // Each kind has its own group tabs: ALL, UNCAT, or a category id.
  const [habitTab, setHabitTab] = useState<string>(ALL);
  const [taskTab, setTaskTab] = useState<string>(ALL);
  const recurring = useRecurringTasks();
  const [editingTask, setEditingTask] = useState<ListTask | null | undefined>(undefined); // undefined = closed, null = new

  const saveCategory = async (name: string, color: CategoryColor): Promise<string | null> => {
    const req = editingCategory
      ? supabase.from("categories").update({ name, color }).eq("id", editingCategory.id).select().single()
      : supabase.from("categories").insert({ name, color }).select().single();
    const { data, error } = await req;
    if (error) {
      return error.code === "23505" ? "You already have a group with that name." : error.code === "23514" ? "Custom colors need a one-time database update (migration 0008). Pick a preset for now." : "Couldn't save the group. Try again.";
    }
    const saved = data as Category;
    setCategories([...categories.filter((c) => c.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
    toast({ message: editingCategory ? "Group updated" : `Created "${saved.name}"` });
    setEditingCategory(undefined);
    return null;
  };

  const deleteCategory = async () => {
    if (!deletingCategory) return;
    const gone = deletingCategory;
    setCategoryDeleteBusy(true);
    const { error } = await supabase.from("categories").delete().eq("id", gone.id);
    setCategoryDeleteBusy(false);
    if (error) {
      toast({ message: "Couldn't delete the group. Try again.", tone: "error" });
      return;
    }
    setCategories(categories.filter((c) => c.id !== gone.id));
    setHabits(habits.map((h) => (h.category_id === gone.id ? { ...h, category_id: null } : h)));
    recurring.setItems(recurring.items.map((t) => (t.category_id === gone.id ? { ...t, category_id: null } : t)));
    if (habitTab === gone.id) setHabitTab(ALL);
    if (taskTab === gone.id) setTaskTab(ALL);
    toast({ message: `Deleted "${gone.name}". Its habits and tasks are now ungrouped.` });
    setDeletingCategory(null);
  };

  const saveHabit = async (
    title: string,
    color: CategoryColor | null,
    category_id: string | null,
    icon: string | null,
  ): Promise<string | null> => {
    const write = (row: Record<string, unknown>) =>
      editing
        ? supabase.from("habits").update(row).eq("id", editing.id).select().single()
        : supabase.from("habits").insert(row).select().single();
    let { data, error } = await write({ title, category_id, color, icon });
    // Before migration 0020 there's no icon column, and before 0015 no color column:
    // save the habit without them.
    let iconSkipped = false;
    let colorSkipped = false;
    if (error?.code === "PGRST204") {
      iconSkipped = icon !== null;
      ({ data, error } = await write({ title, category_id, color }));
    }
    if (error?.code === "PGRST204") {
      colorSkipped = true;
      ({ data, error } = await write({ title, category_id }));
    }
    if (error) {
      return error.code === "23505"
        ? "You already have a habit with that name."
        : "Couldn't save the habit. Try again.";
    }
    const saved = data as Habit;
    setHabits(sortByTitle([...habits.filter((h) => h.id !== saved.id), saved]));
    let synced = 0;
    if (editing && (editing.title !== saved.title || editing.category_id !== saved.category_id)) {
      // Keep tasks added from this habit in step: today, upcoming and undated ones.
      // Past days stay as they were.
      const { data: rows } = await supabase
        .from("tasks")
        .update({ title: saved.title, category_id: saved.category_id })
        .eq("habit_id", saved.id)
        .is("deleted_at", null)
        .or(`scheduled_date.is.null,scheduled_date.gte.${today}`)
        .select("id");
      synced = rows?.length ?? 0;
    }
    if (colorSkipped) {
      toast({ message: "Saved without the color. Run migration 0015 in Supabase to turn on habit colors.", tone: "error" });
    } else if (iconSkipped) {
      toast({ message: "Saved without the icon. Run migration 0020 in Supabase to turn on habit icons.", tone: "error" });
    } else toast({
      message: editing
        ? synced > 0
          ? `Habit updated, along with ${synced} ${synced === 1 ? "task" : "tasks"} from it`
          : "Habit updated"
        : `Created "${saved.title}"`,
    });
    setEditing(undefined);
    return null;
  };

  const tasks = recurring.items;
  const isUncat = (x: { category_id: string | null }) => !x.category_id || !categories.some((c) => c.id === x.category_id);
  const isEmpty = isHabits ? habits.length === 0 && categories.length === 0 : false;

  /**
   * Group tabs for one kind: All, one per group it uses, then Ungrouped last.
   * A group with none of its items is hidden. If the open tab empties out, fall back to All.
   */
  const groupTabs = <T extends { category_id: string | null }>(xs: T[], active: string) => {
    const countIn = (id: string) => xs.filter((x) => x.category_id === id).length;
    const uncat = xs.filter(isUncat);
    const groupsInUse = categories.filter((c) => countIn(c.id) > 0);
    const showUncatTab = uncat.length > 0 && groupsInUse.length > 0;
    const activeGroup = groupsInUse.find((c) => c.id === active) ?? null;
    const onUncat = !activeGroup && active === UNCAT && showUncatTab;
    return {
      activeGroup,
      onUncat,
      tab: activeGroup ? activeGroup.id : onUncat ? UNCAT : ALL,
      shown: activeGroup ? xs.filter((x) => x.category_id === activeGroup.id) : onUncat ? uncat : xs,
      tabs: [
        { id: ALL, name: "All", count: xs.length },
        ...groupsInUse.map((c) => ({ id: c.id, name: c.name, count: countIn(c.id), color: c.color })),
        ...(showUncatTab ? [{ id: UNCAT, name: "Ungrouped", count: uncat.length }] : []),
      ],
    };
  };
  const habitTabs = groupTabs(habits, habitTab);
  const taskTabs = groupTabs(tasks, taskTab);

  /**
   * Rows of one kind. On the All tab they're laid out by group (ungrouped
   * first, then groups in name order); on a group's tab, as one list.
   */
  const renderRows = <T extends { id: string; category_id: string | null }>(
    t: { activeGroup: Category | null; onUncat: boolean },
    xs: T[],
    row: (x: T) => ReactNode,
  ) => {
    if (t.activeGroup || t.onUncat) return <ul>{xs.map(row)}</ul>;
    const sections = [
      { id: UNCAT, name: "Ungrouped", color: undefined as CategoryColor | undefined, items: xs.filter(isUncat) },
      ...categories.map((c) => ({ id: c.id, name: c.name, color: c.color as CategoryColor | undefined, items: xs.filter((x) => x.category_id === c.id) })),
    ].filter((g) => g.items.length > 0);
    return sections.map((g) => {
      return (
        <div key={g.id} role="group" aria-label={g.name} className="mt-4 first:mt-1">
          <h3
            className={cn(
              "flex items-center gap-1.5 text-label uppercase tracking-wide text-text-secondary",
              sections.length === 1 && g.id === UNCAT && "sr-only",
            )}
          >
            <span className="truncate">{g.name}</span>
            <span className="shrink-0 font-normal">({g.items.length})</span>
          </h3>
          <ul>{g.items.map(row)}</ul>
        </div>
      );
    });
  };

  /** The open group's name, with its edit and delete menu. */
  const groupHeader = (group: Category | null) =>
    group && (
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-secondary font-medium text-text-secondary">{group.name}</h3>
        <Menu
          items={[
            { label: "Edit name and color", icon: <Pencil className="size-4" />, onSelect: () => setEditingCategory(group) },
            { label: "Delete group", icon: <Trash2 className="size-4" />, destructive: true, onSelect: () => setDeletingCategory(group) },
          ]}
          trigger={(p) => (
            <button
              {...p}
              type="button"
              aria-label={`Actions for group "${group.name}"`}
              className="inline-flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
            >
              <Ellipsis className="size-4" aria-hidden />
            </button>
          )}
        />
      </div>
    );

  /** A habit's place on the overview page. */
  const overviewHref = (h: Habit) => `/habits/overview#habit-${h.id}`;

  /** Quick add from a category's "Add habit" row. Returns false when it couldn't be saved. */
  const createHabit = async (title: string, category_id: string | null) => {
    const { data, error } = await supabase.from("habits").insert({ title, category_id }).select().single();
    if (error) {
      toast({
        message: error.code === "23505" ? `You already have a habit called "${title}".` : "Couldn't save the habit. Try again.",
        tone: "error",
      });
      return false;
    }
    setHabits(sortByTitle([...habits, data as Habit]));
    return true;
  };

  /** Adds the habit as a task on today's list. */
  /** Adds a task from the habit on a date. Returns false when it couldn't be saved. */
  const addOnDate = async (h: Habit, date: ISODate) => {
    const categoryId = h.category_id && categories.some((c) => c.id === h.category_id) ? h.category_id : null;
    const row = { title: h.title, scheduled_date: date, category_id: categoryId };
    let { error } = await supabase.from("tasks").insert({ ...row, habit_id: h.id });
    // Before migration 0009 there's no habit_id column: add the task without the link.
    if (error?.code === "PGRST204") ({ error } = await supabase.from("tasks").insert(row));
    if (error) {
      toast({ message: `Couldn't add it to ${date === today ? "today" : "that date"}. Try again.`, tone: "error" });
      return false;
    }
    const href = date === today ? "/today" : `/today?date=${date}`;
    toast({
      message: `Added "${h.title}" to ${date === today ? "today" : shortDateLabel(date, today)}`,
      action: { label: "View", onClick: () => router.push(href) },
    });
    return true;
  };

  /** Adds the habit to today already completed. If today already has a task from it, completes that one. */
  const doneToday = async (h: Habit) => {
    const { data: existing, error: lookupError } = await supabase
      .from("tasks")
      .select("id, is_completed")
      .eq("habit_id", h.id)
      .eq("scheduled_date", today)
      .is("deleted_at", null);
    // 42703: no habit_id column yet (before migration 0009): nothing to look up.
    const rows = lookupError ? [] : ((existing ?? []) as Array<{ id: string; is_completed: boolean }>);
    if (rows.some((r) => r.is_completed)) {
      toast({ message: `"${h.title}" is already done today` });
      return;
    }
    let error: { code?: string } | null = null;
    if (rows.length > 0) {
      ({ error } = await supabase.from("tasks").update({ is_completed: true }).eq("id", rows[0].id));
    } else {
      const categoryId = h.category_id && categories.some((c) => c.id === h.category_id) ? h.category_id : null;
      const row = { title: h.title, scheduled_date: today, category_id: categoryId, is_completed: true };
      ({ error } = await supabase.from("tasks").insert({ ...row, habit_id: h.id }));
      // Before migration 0009 there's no habit_id column: add the task without the link.
      if (error?.code === "PGRST204") ({ error } = await supabase.from("tasks").insert(row));
    }
    if (error) {
      toast({ message: "Couldn't mark it done. Try again.", tone: "error" });
      return;
    }
    toast({ message: `Done today: "${h.title}"`, action: { label: "View", onClick: () => router.push("/today") } });
  };

  const deleteHabit = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    const { error } = await supabase.from("habits").delete().eq("id", deleting.id);
    setDeleteBusy(false);
    if (error) {
      toast({ message: "Couldn't delete the habit. Try again.", tone: "error" });
      return;
    }
    setHabits(habits.filter((h) => h.id !== deleting.id));
    toast({ message: `Deleted "${deleting.title}". Tasks you added from it stay.` });
    setDeleting(null);
  };

  /** One habit row. */
  const renderHabit = (h: Habit) => {
        const group = categories.find((c) => c.id === h.category_id);
        const dot = h.color ?? group?.color;
        const paint = dot ? dotPaint(dot) : null;
        return (
          <li key={h.id} className="group/habit flex min-h-touch items-center gap-3">
            {h.icon ? (
              <span
                aria-hidden
                className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-md text-lg", dot ? "tone-chip" : "bg-surface")}
                style={dot ? tonePaint(dot) : undefined}
              >
                {h.icon}
              </span>
            ) : (
              <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center">
                <span
                  className={cn("size-3 rounded-full", paint ? paint.className : "border border-text-disabled")}
                  style={paint?.style}
                />
              </span>
            )}
            <Link
              href={overviewHref(h)}
              title="View its history"
              className="min-w-0 flex-1 truncate text-body underline-offset-2 hover:underline"
            >
              {h.title}
            </Link>
            <IconButton
              label="Done today"
              icon={<CircleCheck className="size-4" />}
              onClick={() => void doneToday(h)}
              className="pointer-fine:opacity-0 pointer-fine:group-hover/habit:opacity-100 pointer-fine:focus-visible:opacity-100"
            />
            <IconButton
              label="Add on a date"
              icon={<CalendarPlus className="size-4" />}
              onClick={() => setScheduling(h)}
              className="pointer-fine:opacity-0 pointer-fine:group-hover/habit:opacity-100 pointer-fine:focus-visible:opacity-100"
            />
            <Menu
              items={[
                { label: "Done today", icon: <CircleCheck className="size-4" />, onSelect: () => void doneToday(h) },
                { label: "Add to today", icon: <CalendarPlus className="size-4" />, onSelect: () => void addOnDate(h, today) },
                { label: "Add on a date…", icon: <CalendarDays className="size-4" />, onSelect: () => setScheduling(h) },
                { label: "View history", icon: <ChartNoAxesColumn className="size-4" />, onSelect: () => router.push(overviewHref(h)) },
                { label: "Edit habit", icon: <Pencil className="size-4" />, onSelect: () => setEditing(h) },
                { label: "Delete habit", icon: <Trash2 className="size-4" />, destructive: true, onSelect: () => setDeleting(h) },
              ]}
              trigger={(p) => (
                <button
                  {...p}
                  type="button"
                  aria-label={`Actions for habit "${h.title}"`}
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
    <div data-wide>
      <PageHeader
        title={isHabits ? "Habits" : "Recurring"}
        subtitle={
          isHabits
            ? "Things you do every day. Type / when adding a task to add one in a step."
            : "Things you do now and then. See when you last did each one."
        }
        actions={
          isHabits ? (
          <>
            <Link
              href="/habits/overview"
              className="inline-flex h-8 items-center gap-2 rounded-md border border-border-strong bg-bg px-3 text-secondary font-medium whitespace-nowrap hover:bg-hover"
            >
              <ChartNoAxesColumn className="size-4" aria-hidden />
              <span className="max-sm:sr-only">View overview</span>
            </Link>
            <Button variant="primary" size="sm" onClick={() => setEditing(null)}>
              <Plus className="size-4" aria-hidden />
              New habit
            </Button>
          </>
          ) : (
            !recurring.setupNeeded && (
              <Button variant="primary" size="sm" onClick={() => setEditingTask(null)}>
                <Plus className="size-4" aria-hidden />
                New task
              </Button>
            )
          )
        }
      />

      {isEmpty ? (
        <EmptyState
          icon={<Repeat className="size-8" />}
          title="No habits yet"
          description="Save something you do every day, like “Walk the dog”."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => setEditing(null)}>
                Create a daily habit
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {isHabits && (
          <KindSection
            title="Daily habits"
            description="Things you do every day. Type / when adding a task to add one in a step."
            count={habits.length}
            pills={
              <PillTabs label="Daily habit groups" prefix="habit" active={habitTabs.tab} onSelect={setHabitTab} tabs={habitTabs.tabs} />
            }
            panel={{ id: panelId("habit", habitTabs.tab), labelledBy: tabId("habit", habitTabs.tab) }}
          >
            {groupHeader(habitTabs.activeGroup)}
            {habitTabs.shown.length === 0 ? (
              <p className="py-1.5 text-secondary text-text-secondary">
                {habits.length === 0 ? "None yet. Save tasks you repeat daily, like “Walk the dog”." : "None in this group yet"}
              </p>
            ) : (
              renderRows(habitTabs, habitTabs.shown, renderHabit)
            )}
            <QuickAddCard
              label="Add daily habit"
              placeholder="Habit name"
              defaultCategoryId={habitTabs.activeGroup?.id ?? null}
              onAdd={createHabit}
            />
          </KindSection>
          )}

          {!isHabits && (
          <KindSection
            title="Recurring tasks"
            description="Things you do now and then. See when you last did each one."
            count={recurring.loading ? null : tasks.length}
            pills={
              !recurring.loading &&
              !recurring.setupNeeded && (
                <PillTabs label="Recurring task groups" prefix="recurring" active={taskTabs.tab} onSelect={setTaskTab} tabs={taskTabs.tabs} />
              )
            }
            panel={{ id: panelId("recurring", taskTabs.tab), labelledBy: tabId("recurring", taskTabs.tab) }}
          >
            {recurring.loading ? (
              <p className="py-1.5 text-secondary text-text-secondary">Loading…</p>
            ) : (
              <>
                {groupHeader(taskTabs.activeGroup)}
                <RecurringTasksSection
                  items={tasks}
                  shown={taskTabs.shown}
                  setItems={recurring.setItems}
                  lastDone={recurring.lastDone}
                  setupNeeded={recurring.setupNeeded}
                  editing={editingTask}
                  setEditing={setEditingTask}
                  defaultCategoryId={taskTabs.activeGroup?.id ?? null}
                  renderRows={(xs, row) => renderRows(taskTabs, xs, row)}
                />
              </>
            )}
          </KindSection>
          )}
        </>
      )}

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

      <CategoryFormDialog
        open={editingCategory !== undefined}
        category={editingCategory ?? null}
        onClose={() => setEditingCategory(undefined)}
        onSave={saveCategory}
        noun="group"
      />

      <Dialog
        open={deletingCategory !== null}
        onClose={() => setDeletingCategory(null)}
        title={`Delete "${deletingCategory?.name ?? ""}"?`}
        description="Its habits and tasks become ungrouped. Nothing is deleted."
        footer={
          <>
            <Button onClick={() => setDeletingCategory(null)}>Cancel</Button>
            <Button variant="danger" loading={categoryDeleteBusy} onClick={deleteCategory}>
              Delete group
            </Button>
          </>
        }
      />

      <HabitFormDialog
        open={editing !== undefined}
        habit={editing ?? null}
        categories={categories}
        defaultCategoryId={habitTabs.activeGroup?.id ?? null}
        onClose={() => setEditing(undefined)}
        onSave={saveHabit}
      />

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={`Delete "${deleting?.title ?? ""}"?`}
        description="It will no longer show in the / menu. Tasks you already added from it are not deleted."
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" loading={deleteBusy} onClick={deleteHabit}>
              Delete habit
            </Button>
          </>
        }
      />
    </div>
  );
}

/** One kind of task on the page: its heading, its own group pills, then the open tab's panel. */
function KindSection({
  title,
  description,
  count,
  pills,
  panel,
  children,
}: {
  title: string;
  description: string;
  count: number | null;
  pills: ReactNode;
  panel: { id: string; labelledBy: string };
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mt-10 first:mt-0">
      {/* The page title already names the kind, so its heading is for screen readers only. */}
      <h2 className="sr-only">
        {title}
        {count !== null && ` (${count})`}
      </h2>
      <p className="sr-only">{description}</p>
      {pills && <div>{pills}</div>}
      <div role={pills ? "tabpanel" : undefined} id={pills ? panel.id : undefined} aria-labelledby={pills ? panel.labelledBy : undefined} className="mt-3 min-w-0">
        {children}
      </div>
    </section>
  );
}

const ALL = "all";
const UNCAT = "uncategorized";
