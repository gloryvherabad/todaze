"use client";

import { useMemo, useState } from "react";
import { CalendarDays, CalendarPlus, ChartNoAxesColumn, CircleCheck, Pencil, Repeat, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CategoryFormDialog } from "@/components/categories/CategoryFormDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PillTabs, panelId, tabId } from "@/components/ui/PillTabs";
import { TaskInput } from "@/components/ui/TaskInput";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import type { Category, CategoryColor, Habit, ListTask, Task } from "@/lib/types";
import { addHabitDone } from "@/lib/use-habit-history";
import { STORAGE_ERROR, useRows } from "@/lib/use-rows";
import { RescheduleDialog } from "@/components/tasks/RescheduleDialog";
import { shortDateLabel, type ISODate } from "@/lib/dates";
import { isPhone } from "@/lib/media";
import { HabitFormDialog } from "./HabitFormDialog";
import { ItemSheet, type SheetItem } from "@/components/ui/ItemSheet";
import { RecurringTasksSection, useRecurringTasks } from "./RecurringTasks";
import { ALL, groupTabs, UNCAT } from "./group-tabs";
import { GroupedRows } from "./GroupedRows";
import { GroupMenu } from "./GroupMenu";
import { HabitRow } from "./HabitRow";
import { KindSection } from "./KindSection";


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
  const { db, categories, habits, today, profile } = useApp();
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

  /** A new list is a group. Saving opens it, so its add bar shows where tasks go. */
  const saveNewList = async (name: string): Promise<string | null> => {
    // Checklist groups are always gray.
    const { row: saved, error } = await db.insert<Category>("categories", { name, color: "gray" });
    if (error) return error === "duplicate" ? `You already have a list called "${name}".` : STORAGE_ERROR;
    router.push(`/recurring/${saved.id}`);
    return null;
  };

  /** Saves a checklist group's new order: items become 0, 1000, 2000, ... (only the changed ones are written). */
  const saveListOrder = async (xs: ListTask[]) => {
    await Promise.all(
      xs.map((t, i) => ((t.sort_order ?? 0) === i * 1000 ? null : db.update("list_tasks", t.id, { sort_order: i * 1000 }))),
    );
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
  const isEmpty = isHabits ? habits.length === 0 && categories.length === 0 : false;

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
  const habitTabs = groupTabs(habits, habitTab, categories);
  const taskTabs = groupTabs(tasks, taskTab, categories);
  // The group a checklist page is for (null on the main list and on Ungrouped).
  const pageGroup = groupId ? (categories.find((c) => c.id === groupId) ?? null) : null;

  /** The group's "..." menu, on a group's page or header. */
  const groupMenu = (group: Category) => (
    <GroupMenu
      group={group}
      onEdit={() => setEditingCategory(group)}
      onDelete={() => setDeletingCategory(group)}
      editLabel={isHabits ? undefined : "Edit"}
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
    if (!isPhone()) toast({
      message: `Added "${h.title}" to ${date === today ? "today" : shortDateLabel(date, today)}`,
      action: { label: "View", onClick: () => router.push(href) },
    });
    return true;
  };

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
    toast({ message: "Done today!", action: { label: "View", onClick: () => router.push("/today") } });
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
              onAddList={groupId ? undefined : saveNewList}
              onReorder={groupId ? saveListOrder : undefined}
              renderRows={(xs, row) => (
                <GroupedRows isHabits={false} tab={taskTabs} xs={xs} categories={categories} habits={habits} renderRow={row} />
              )}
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
          groupId
            ? pageGroup?.created_at
              ? `Created ${new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: profile.timezone }).format(new Date(pageGroup.created_at))}`
              : undefined
            : isHabits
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
              <GroupedRows
                isHabits
                tab={habitTabs}
                xs={habitTabs.shown}
                categories={categories}
                habits={habits}
                renderRow={(h) => (
                  <HabitRow
                    key={h.id}
                    habit={h}
                    group={categories.find((c) => c.id === h.category_id)}
                    done={doneHabitIds.has(h.id)}
                    onOpen={() => setSheetHabit(h)}
                    onToggle={(checked) => void (checked ? doneToday(h) : undoHabitToday(h))}
                  />
                )}
              />
            )}
            <TaskInput
              label="Add habit"
              placeholder="Habit name"
              groupPlace="habits"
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
        showColor={isHabits}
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
          group={categories.find((c) => c.id === sheetHabit.category_id) ?? null}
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
