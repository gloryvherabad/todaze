"use client";

import { ProjectFormDialog } from "@/app/(app)/projects/ProjectFormDialog";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { saveProject } from "@/lib/projects";
import type { Project } from "@/lib/types";
import { STORAGE_ERROR } from "@/lib/use-rows";

/** Creates a list from anywhere, then hands it back so the caller can select it. */
export function NewListDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (list: Project) => void }) {
  const { db } = useApp();
  const toast = useToast();
  return (
    <ProjectFormDialog
      open={open}
      project={null}
      onClose={onClose}
      onSave={async (values) => {
        const { row, error } = await saveProject(db, null, values);
        if (error) return error === "duplicate" ? "You already have a goal with that name." : STORAGE_ERROR;
        toast({ message: `Created "${row.name}"` });
        onCreated(row);
        onClose();
        return null;
      }}
    />
  );
}
