"use client";

import { useMemo, useState, type ReactNode } from "react";
import { CalendarDays, CalendarPlus, ChartNoAxesColumn, CircleCheck, Ellipsis, ChevronRight, Pencil, Repeat, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CategoryFormDialog } from "@/components/categories/CategoryFormDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { TaskCheck } from "@/components/ui/TaskCheck";
import { Menu } from "@/components/ui/Menu";
import { PillTabs, panelId, tabId } from "@/components/ui/PillTabs";
import { TaskInput } from "@/components/ui/TaskInput";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { dotPaint, PRESET_COLORS } from "@/lib/categories";
import { cn } from "@/lib/cn";
import type { Category, CategoryColor, Habit, ListTask, Task } from "@/lib/types";
import { addHabitDone } from "@/lib/use-habit-history";
import { STORAGE_ERROR, useRows } from "@/lib/use-rows";
import { RescheduleDialog } from "@/components/tasks/RescheduleDialog";
import { shortDateLabel, type ISODate } from "@/lib/dates";
import { isPhoneWidth } from "@/lib/date-picker";
import { HabitFormDialog } from "./HabitFormDialog";
import { ItemSheet, type SheetItem } from "@/components/ui/ItemSheet";
import { RecurringTasksSection, useRecurringTasks } from "./RecurringTasks";


/**
 * Two kinds of repeating tasks, each on its own page: daily habits (Habits;
 * also in the "/" menu, with an overview) and recurring tasks you do now and
 * then (Recurring; with when you last did them). Groups are the same
 * categories your tasks use; the pills filter by group.
 */
/**
 * `groupId` opens one checklist group on its own page (/recurring/[id]):
 * the group's name is the title and its tasks are the list.
 */
export function HabitsView({ kind = "habits", groupId }: { kind?: "habits" | "recurring"; groupId?: string }) {
  const isHabits = kind === "habits";
  const { db, categories, habits, today } = useApp();
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Habit | null | undefined>(undefined); // undefined = closed, null = new
  const [deleting, setDeleting] = useState<Habit | null>(null);
  const [scheduling, setScheduling] = useState<Habit | null>(null);
  // The habit whose drawer is open.
  const [sheetHabit, setSheetHabit] = useState<Habit | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null | undefined>(undefined); // undefined = closed, null = new
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [categoryDeleteBusy, setCategoryDeleteBusy] = useState(false);
  // Each kind has its own group tabs: ALL, UNCAT, or a category id.
  const [taskTab, setTaskTab] = useState<string>(groupId ?? ALL);
  const recurring = useRecurringTasks();
  const [editingTask, setEditingTask] = useState<ListTask | null | undefined>(undefined); // undefined = closed, null = new

  const saveCategory = async (name: string, color: CategoryColor): Promise<string | null> => {
    const { row: saved, error } = editingCategory
      ? await db.update<Category>("categories", editingCategory.id, { name, color })
      : await db.insert<Category>("categories", { name, color });
    if (error) return error === "duplicate" ? "You already have a group with that name." : STORAGE_ERROR;
    toast({ message: editingCategory ? "Group updated" : `Created "${saved.name}"` });
    setEditingCategory(undefined);
    return null;
  };

  /** Checklists page: the name typed in "Add list", until its form is saved or closed. */
  const [newListName, setNewListName] = useState<string | null>(null);
  /** A new list is a group. Saving opens it, so its add bar shows where tasks go. */
  const saveNewList = async (name: string, color: CategoryColor): Promise<string | null> => {
    const { row: saved, error } = await db.insert<Category>("categories", { name, color });
    if (error) return error === "duplicate" ? `You already have a list called "${name}".` : STORAGE_ERROR;
    setNewListName(null);
    router.push(`/recurring/${saved.id}`);
    return null;
  };
  const unusedColor = (): CategoryColor => {
    const used = new Set<string>(categories.map((c) => c.color));
    return PRESET_COLORS.find((c) => !used.has(c)) ?? PRESET_COLORS[0];
  };

  const deleteCategory = async () => {
    if (!deletingCategory) return;
    const gone = deletingCategory;
    setCategoryDeleteBusy(true);
    // Its habits and tasks become ungrouped, here and in the database.
    const { error } = await db.remove("categories", gone.id);
    setCategoryDeleteBusy(false);
    if (error) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return;
    }
    if (groupId === gone.id) {
      router.replace("/recurring");
      setDeletingCategory(null);
      return;
    }
    if (taskTab === gone.id) setTaskTab(ALL);
    if (habitTab === gone.id) setHabitTab(ALL);
    toast({ message: `Deleted "${gone.name}". Its habits and tasks are now ungrouped.` });
    setDeletingCategory(null);
  };

  const saveHabit = async (
    title: string,
    color: CategoryColor | null,
    category_id: string | null,
    icon: string | null,
  ): Promise<string | null> => {
    const values = { title, category_id, color, icon };
    const { row: saved, error } = editing
      ? await db.update<Habit>("habits", editing.id, values)
      : await db.insert<Habit>("habits", values);
    if (error) return error === "duplicate" ? "You already have a habit with that name." : STORAGE_ERROR;
    let synced = 0;
    if (editing && (editing.title !== saved.title || editing.category_id !== saved.category_id)) {
      // Keep tasks added from this habit in step: today, upcoming and undated ones.
      // Past days stay as they were.
      const linked = db
        .rows<Task>("tasks")
        .filter((t) => t.habit_id === saved.id && !t.deleted_at && (!t.scheduled_date || t.scheduled_date >= today));
      for (const t of linked) await db.update("tasks", t.id, { title: saved.title, category_id: saved.category_id });
      synced = linked.length;
    }
    toast({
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
    // Ungrouped stays its own view even when it's empty, so a group page never falls back to the All list.
    const onUncat = !activeGroup && active === UNCAT;
    return {
      activeGroup,
      onUncat,
      tab: activeGroup ? activeGroup.id : onUncat ? UNCAT : ALL,
      shown: activeGroup ? xs.filter((x) => x.category_id === activeGroup.id) : onUncat ? uncat : active === ALL ? xs : [],
      tabs: [
        { id: ALL, name: "All", count: xs.length },
        ...groupsInUse.map((c) => ({ id: c.id, name: c.name, count: countIn(c.id), color: c.color })),
        ...(showUncatTab ? [{ id: UNCAT, name: "Ungrouped", count: uncat.length }] : []),
      ],
    };
  };
  // Habits have one general list, grouped by section; no group filter.
  const [habitTab, setHabitTab] = useState<string>(ALL);
  // Habits done today, from their task rows (the checkbox on each row shows it).
  const { rows: habitTaskRows } = useRows("tasks");
  const doneHabitIds = useMemo(() => {
    const ids = new Set<string>();
    for (const x of habitTaskRows) {
      if (x.habit_id && x.is_completed && x.scheduled_date === today && !x.deleted_at) ids.add(x.habit_id);
    }
    return ids;
  }, [habitTaskRows, today]);
  const habitTabs = groupTabs(habits, habitTab);
  const taskTabs = groupTabs(tasks, taskTab);
  // The group a checklist page is for (null on the main list and on Ungrouped).
  const pageGroup = groupId ? (categories.find((c) => c.id === groupId) ?? null) : null;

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
    // Checklists: every group as a simple list, even an empty one. Tapping one opens its tasks.
    if (!isHabits) {
      const listRows = [
        ...(xs.some(isUncat) ? [{ id: UNCAT, name: "Ungrouped", items: xs.filter(isUncat) }] : []),
        // Habit-only groups stay on the Habits page. Empty groups (new lists) show here.
        ...categories
          .filter((c) => xs.some((x) => x.category_id === c.id) || !habits.some((h) => h.category_id === c.id))
          .map((c) => ({ id: c.id, name: c.name, items: xs.filter((x) => x.category_id === c.id) })),
      ];
      return (
        <ul className="border-t border-border">
          {listRows.map((g) => {
            return (
              <li key={g.id} className="border-b border-border">
                <button
                  type="button"
                  onClick={() => router.push(`/recurring/${g.id}`)}
                  className="flex min-h-touch w-full items-center gap-3 text-left text-body hover:bg-hover"
                >
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                  <span className="shrink-0 text-secondary text-text-secondary">{g.items.length}</span>
                  <ChevronRight className="size-5 shrink-0 text-text-secondary" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      );
    }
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

  /** The group's edit and delete menu. */
  const groupMenu = (group: Category) => (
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
          className="relative tap inline-flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
        >
          <Ellipsis className="size-4" aria-hidden />
        </button>
      )}
    />
  );

  /** The open group's name, with its edit and delete menu. */
  const groupHeader = (group: Category | null) =>
    group && (
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-secondary font-medium text-text-secondary">{group.name}</h3>
        {groupMenu(group)}
      </div>
    );

  /** A habit's place on the overview page. */
  const overviewHref = (h: Habit) => `/habits/overview#habit-${h.id}`;

  /** Quick add from a category's "Add habit" row. Returns false when it couldn't be saved. */
  const createHabit = async (title: string, category_id: string | null) => {
    const { error } = await db.insert("habits", { title, category_id });
    if (error) {
      toast({ message: error === "duplicate" ? `You already have a habit called "${title}".` : STORAGE_ERROR, tone: "error" });
      return false;
    }
    return true;
  };

  /** Adds a task from the habit on a date. Returns false when it couldn't be saved. */
  const addOnDate = async (h: Habit, date: ISODate) => {
    const { error } = await db.insert("tasks", {
      title: h.title,
      scheduled_date: date,
      category_id: categories.some((c) => c.id === h.category_id) ? h.category_id : null,
      habit_id: h.id,
    });
    if (error) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return false;
    }
    const href = date === today ? "/today" : `/today?date=${date}`;
    if (!isPhoneWidth()) toast({
      message: `Added "${h.title}" to ${date === today ? "today" : shortDateLabel(date, today)}`,
      action: { label: "View", onClick: () => router.push(href) },
    });
    return true;
  };

  /** Adds the habit to today already completed. If today already has a task from it, completes that one. */
  /** Unticks a habit done today. */
  const undoHabitToday = async (h: Habit) => {
    const rows = db
      .rows<Task>("tasks")
      .filter((t) => t.habit_id === h.id && t.scheduled_date === today && t.is_completed && !t.deleted_at);
    for (const r of rows) await db.update("tasks", r.id, { is_completed: false });
  };

  const doneToday = async (h: Habit) => {
    const rows = db
      .rows<Task>("tasks")
      .filter((t) => t.habit_id === h.id && t.scheduled_date === today && !t.deleted_at);
    if (rows.some((r) => r.is_completed)) {
      toast({ message: `"${h.title}" is already done today` });
      return;
    }
    const ok =
      rows.length > 0
        ? !(await db.update("tasks", rows[0].id, { is_completed: true })).error
        : await addHabitDone(db, h, today, categories);
    if (!ok) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return;
    }
    toast({ message: `Done today: "${h.title}"`, action: { label: "View", onClick: () => router.push("/today") } });
  };

  const deleteHabit = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    const { error } = await db.remove("habits", deleting.id);
    setDeleteBusy(false);
    if (error) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return;
    }
    toast({ message: `Deleted "${deleting.title}". Tasks you added from it stay.` });
    setDeleting(null);
  };

  /** One habit row: tap the name for its drawer; the checklist icon marks it done today. */
  const renderHabit = (h: Habit) => {
    const group = categories.find((c) => c.id === h.category_id);
    const dot = h.color ?? group?.color;
    const paint = dot ? dotPaint(dot) : null;
    return (
      <li key={h.id} className="group/habit flex min-h-touch items-center gap-3">
        {h.icon ? (
          // Just the emoji: the habit's color shows in the tracker and calendars.
          <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center text-xl">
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
        <button
          type="button"
          onClick={() => setSheetHabit(h)}
          className="flex min-h-touch min-w-0 flex-1 items-center py-1.5 text-left text-body underline-offset-2 hover:underline"
        >
          {/* Long names wrap on phones, where there's less room beside the button. */}
          <span className="min-w-0 break-words md:truncate">{h.title}</span>
        </button>
        <TaskCheck
          label={h.title}
          checked={doneHabitIds.has(h.id)}
          onChange={(checked) => void (checked ? doneToday(h) : undoHabitToday(h))}
        />
      </li>
    );
  };

  const checklistBody = recurring.loading ? (
    <p className="py-1.5 text-secondary text-text-secondary">Loading…</p>
  ) : (
          <>
            {!groupId && groupHeader(taskTabs.activeGroup)}
            <RecurringTasksSection
              items={tasks}
              shown={taskTabs.shown}
              lastDone={recurring.lastDone}
              setupNeeded={recurring.setupNeeded}
              editing={editingTask}
              setEditing={setEditingTask}
              defaultCategoryId={pageGroup?.id ?? null}
              onAddList={groupId ? undefined : (name) => setNewListName(name)}
              renderRows={(xs, row) => renderRows(taskTabs, xs, row)}
            />
          </>
  );

  return (
    <div>
      <PageHeader
        title={
          isHabits ? "Habits" : groupId ? (pageGroup?.name ?? (groupId === UNCAT ? "Ungrouped" : "Checklists")) : "Checklists"
        }
        subtitle={
          groupId ? undefined : isHabits
            ? "Things you do every day. Type / when adding a task to add one in a step."
            : "Things you do now and then. See when you last did each one."
        }
        actions={
          isHabits ? (
          <>
            <Link
              href="/habits/overview"
              className="relative tap max-md:hidden inline-flex h-8 items-center gap-2 rounded-md border border-border-strong bg-bg px-3 text-secondary font-medium whitespace-nowrap hover:bg-hover"
            >
              <ChartNoAxesColumn className="size-4" aria-hidden />
              <span className="max-sm:sr-only">View overview</span>
            </Link>
          </>
          ) : pageGroup ? (
            groupMenu(pageGroup)
          ) : undefined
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
              <PillTabs label="Habit groups" prefix="habits" active={habitTabs.tab} onSelect={setHabitTab} tabs={habitTabs.tabs} />
            }
            panel={{ id: panelId("habits", habitTabs.tab), labelledBy: tabId("habits", habitTabs.tab) }}
          >
            {groupHeader(habitTabs.activeGroup)}
            {habitTabs.shown.length === 0 ? (
              <p className="py-1.5 text-secondary text-text-secondary">
                {habits.length === 0 ? "None yet. Save tasks you repeat daily, like “Walk the dog”." : "None in this group yet"}
              </p>
            ) : (
              renderRows(habitTabs, habitTabs.shown, renderHabit)
            )}
            <TaskInput
              label="Add habit"
              placeholder="Habit name"
              categories={categories}
              defaultCategoryId={habitTabs.activeGroup?.id ?? null}
              dated
              docked
              onCreate={(title, categoryId) => void createHabit(title, categoryId)}
            />
            <div aria-hidden className="h-20 md:hidden" />
          </KindSection>
          )}

          {!isHabits && groupId && checklistBody}
          {!isHabits && !groupId && (
          <KindSection
            title="Checklists"
            description="Things you do now and then. See when you last did each one."
            count={recurring.loading ? null : tasks.length}
            pills={null}
            panel={{ id: "", labelledBy: "" }}
          >
            {checklistBody}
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
      <CategoryFormDialog
        open={newListName !== null}
        category={null}
        onClose={() => setNewListName(null)}
        onSave={saveNewList}
        noun="list"
        initialName={newListName ?? ""}
        initialColor={unusedColor()}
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

      {sheetHabit && (
        <ItemSheet
          title={sheetHabit.title}
          icon={sheetHabit.icon}
          label="Habit options"
          groupName={categories.find((c) => c.id === sheetHabit.category_id)?.name ?? null}
          onClose={() => setSheetHabit(null)}
          items={
            [
              { label: "Done today", icon: <CircleCheck className="size-4" />, onSelect: () => void doneToday(sheetHabit) },
              { label: "Add to today", icon: <CalendarPlus className="size-4" />, onSelect: () => void addOnDate(sheetHabit, today) },
              { label: "Add on a date…", icon: <CalendarDays className="size-4" />, onSelect: () => setScheduling(sheetHabit) },
              { label: "View history", icon: <ChartNoAxesColumn className="size-4" />, onSelect: () => router.push(overviewHref(sheetHabit)) },
              { label: "Edit habit", icon: <Pencil className="size-4" />, onSelect: () => setEditing(sheetHabit) },
              { label: "Delete habit", icon: <Trash2 className="size-4" />, destructive: true, onSelect: () => setDeleting(sheetHabit) },
            ] satisfies SheetItem[]
          }
        />
      )}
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
