"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TaskList } from "@/components/tasks/TaskList";
import { TaskListSkeleton } from "@/components/tasks/TaskListSkeleton";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { saveProject, type ProjectFormValues } from "@/lib/projects";
import type { Project } from "@/lib/types";
import { STORAGE_ERROR, useRows } from "@/lib/use-rows";
import { useTasks } from "@/lib/use-tasks";
import { ProjectFormDialog } from "../ProjectFormDialog";

/**
 * One list's tasks. Each shows when it was created and completed.
 * Completed tasks stay here instead of moving to a day.
 */
export function ProjectView({ id }: { id: string }) {
  const { db, projects } = useApp();
  const router = useRouter();
  const toast = useToast();
  const { loading: projectsLoading } = useRows("projects");
  // undefined = loading, null = not found. The id can change when the same list was made on two devices.
  const project = projects.find((p) => p.id === db.resolveId(id)) ?? (projectsLoading ? undefined : null);
  // The list as it was when the form opened, so a sync in the background can't reset what's being typed.
  const [renaming, setRenaming] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { tasks, loading, create, update, remove, reorder } = useTasks({ kind: "project", projectId: project?.id ?? id });

  const actions = {
    // New tasks always go in this list.
    create: (...[title, date, categoryId = null, , habitId = null]: Parameters<typeof create>) =>
      create(title, date, categoryId, project?.id ?? id, habitId),
    update,
    remove,
    reorder,
  };
  const open = tasks.filter((t) => !t.is_completed).length;
  const done = tasks.length - open;

  const rename = async (values: ProjectFormValues): Promise<string | null> => {
    if (!renaming) return null;
    const { error } = await saveProject(db, renaming, values);
    if (error) return error === "duplicate" ? "You already have a list with that name." : STORAGE_ERROR;
    setRenaming(null);
    return null;
  };

  const deleteProject = async () => {
    setDeleteBusy(true);
    // Render nothing from here on: the list is gone from the device before the page changes.
    setLeaving(true);
    const { error } = await db.remove("projects", id, { removeImages: project?.image_url ? [project.image_url] : [] });
    setDeleteBusy(false);
    if (error) {
      setLeaving(false);
      toast({ message: STORAGE_ERROR, tone: "error" });
      return;
    }
    toast({ message: `Deleted "${project?.name ?? "list"}". Its tasks moved to the Inbox.` });
    // Replace, so Back does not return to the deleted list.
    router.replace("/projects");
  };

  const back = (
    <Link
      href="/projects"
      className="max-md:hidden relative tap mb-4 inline-flex items-center gap-1 text-secondary text-text-secondary hover:text-text"
    >
      <ChevronLeft className="size-4" aria-hidden />
      My Lists
    </Link>
  );

  if (leaving) return null;
  if (project === null) {
    return (
      <>
        {back}
        <p className="text-body text-text-secondary">This list doesn&apos;t exist or was deleted.</p>
      </>
    );
  }

  return (
    <>
      {back}
      <PageHeader
        title={project?.name ?? "List"}
        subtitle={!loading && `${open} open · ${done} done`}
        actions={
          project && (
            <Menu
              items={[
                { label: "Edit list", icon: <Pencil className="size-4" />, onSelect: () => setRenaming(project) },
                { label: "Delete list", icon: <Trash2 className="size-4" />, destructive: true, onSelect: () => setDeleting(true) },
              ]}
              trigger={(p) => (
                <button
                  {...p}
                  type="button"
                  aria-label="List actions"
                  className="relative tap inline-flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
                >
                  <Ellipsis className="size-4" aria-hidden />
                </button>
              )}
            />
          )
        }
      />

      {loading || project === undefined ? (
        <TaskListSkeleton />
      ) : (
        <TaskList inList addTo={null} tasks={tasks} actions={actions} showTimestamps emptyText="No tasks yet. Add the first one below." />
      )}

      <ProjectFormDialog open={renaming !== null} project={renaming} onClose={() => setRenaming(null)} onSave={rename} />

      <Dialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Delete "${project?.name ?? ""}"?`}
        description={
          tasks.length > 0
            ? `Its ${tasks.length} ${tasks.length === 1 ? "task moves" : "tasks move"} to the Inbox. No tasks are deleted.`
            : "This list has no tasks."
        }
        footer={
          <>
            <Button onClick={() => setDeleting(false)}>Cancel</Button>
            <Button variant="danger" loading={deleteBusy} onClick={deleteProject}>
              Delete list
            </Button>
          </>
        }
      />
    </>
  );
}
