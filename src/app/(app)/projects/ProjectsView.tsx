"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Ellipsis, ImageOff, ListChecks, Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { TaskListSkeleton } from "@/components/tasks/TaskListSkeleton";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Menu } from "@/components/ui/Menu";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { daysLeftLabel, saveProject, type ProjectFormValues } from "@/lib/projects";
import { useImageUrl } from "@/lib/use-image-url";
import { STORAGE_ERROR, useRows } from "@/lib/use-rows";
import { dateIn } from "@/lib/wishlist";
import type { Project } from "@/lib/types";
import { ProjectFormDialog } from "./ProjectFormDialog";

const formatShort = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

/** A due date, without the year when it is this year, so the row stays short. */
const formatDue = (iso: string, today: string) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));

type Counts = Record<string, { open: number; done: number }>;

/** The person's lists. Open one to add and tick off its tasks. */
export function ProjectsView() {
  const { db, projects, profile, today } = useApp();
  const toast = useToast();
  const { loading, setupNeeded } = useRows("projects");
  const { rows: tasks } = useRows("tasks");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);

  const counts = useMemo(() => {
    const c: Counts = {};
    for (const t of tasks) {
      if (!t.project_id || t.deleted_at) continue;
      c[t.project_id] ??= { open: 0, done: 0 };
      c[t.project_id][t.is_completed ? "done" : "open"]++;
    }
    return c;
  }, [tasks]);

  /** Returns an error message to show, or null when it's saved. */
  const save = async (project: Project | null, values: ProjectFormValues): Promise<string | null> => {
    const { row, error } = await saveProject(db, project, values);
    if (error) return error === "duplicate" ? "You already have a list with that name." : STORAGE_ERROR;
    if (!project) toast({ message: `Created "${row.name}"` });
    setCreating(false);
    setEditing(null);
    return null;
  };

  const removeImage = async (project: Project) => {
    const { error } = await db.update("projects", project.id, { image_url: null }, { removeImages: [project.image_url!] });
    toast(error ? { message: STORAGE_ERROR, tone: "error" } : { message: "Image removed" });
  };

  return (
    <>
      <PageHeader
        title="My Lists"
        actions={
          !setupNeeded && (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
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
          <code className="text-text">supabase/migrations/0007_projects.sql</code> in the SQL Editor, then refresh.
        </p>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="size-8" />}
          title="No lists yet"
          description="Create a list, then add its tasks. Each task records when you created it and when you completed it."
          action={
            <Button variant="primary" onClick={() => setCreating(true)}>
              Create a list
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {projects.map((p) => {
            const c = counts[p.id] ?? { open: 0, done: 0 };
            const total = c.open + c.done;
            const pct = total === 0 ? 0 : Math.round((c.done / total) * 100);
            const left = p.target_date ? daysLeftLabel(p.target_date, today) : null;
            return (
              <li key={p.id} className="relative">
                <Link
                  href={`/projects/${p.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-bg p-2.5 pr-12 hover:bg-hover"
                >
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-hover text-text-secondary">
                    <Cover url={p.image_url} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-subheading">{p.name}</h2>
                    <p className={cn("mt-0.5 truncate text-secondary text-text-secondary", left?.overdue && "text-error")}>
                      {p.target_date && left
                        ? `Due ${formatDue(p.target_date, today)} · ${left.text}`
                        : `Created ${formatShort(dateIn(p.created_at, profile.timezone))}`}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div
                        role="progressbar"
                        aria-label={`${p.name} progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover"
                      >
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-9 shrink-0 text-right text-secondary text-text-secondary">{pct}%</span>
                    </div>
                  </div>
                </Link>
                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                  <Menu
                    items={[
                      { label: "Edit list", icon: <Pencil className="size-4" />, onSelect: () => setEditing(p) },
                      ...(p.image_url
                        ? [{ label: "Remove image", icon: <ImageOff className="size-4" />, onSelect: () => void removeImage(p) }]
                        : []),
                    ]}
                    trigger={(t) => (
                      <button
                        {...t}
                        type="button"
                        aria-label={`Actions for ${p.name}`}
                        className="relative tap inline-flex size-9 items-center justify-center rounded-full text-text-secondary hover:bg-active"
                      >
                        <Ellipsis className="size-4" aria-hidden />
                      </button>
                    )}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ProjectFormDialog
        open={!!editing}
        project={editing}
        onClose={() => setEditing(null)}
        onSave={(values) => save(editing, values)}
      />
      <ProjectFormDialog open={creating} project={null} onClose={() => setCreating(false)} onSave={(values) => save(null, values)} />
    </>
  );
}

function Cover({ url }: { url: string | null | undefined }) {
  const src = useImageUrl(url);
  if (!src) return <ListChecks className="size-6" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="size-full object-cover" />;
}
