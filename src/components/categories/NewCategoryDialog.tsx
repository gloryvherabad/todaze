"use client";

import { useApp } from "@/lib/app-context";
import { useToast } from "@/components/ui/Toast";
import type { Category, CategoryColor } from "@/lib/types";
import { STORAGE_ERROR } from "@/lib/use-rows";
import { CategoryFormDialog } from "./CategoryFormDialog";

/** Value of the "+ Add group" option in category selects. */
export const ADD_CATEGORY = "__add_category__";

/** Creates a category from anywhere (name and color), then hands it back so the caller can select it. */
export function NewCategoryDialog({
  open,
  onClose,
  onCreated,
  noun = "group",
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (category: Category) => void;
  noun?: string;
}) {
  const { db } = useApp();
  const toast = useToast();

  const save = async (name: string, color: CategoryColor): Promise<string | null> => {
    const { row: saved, error } = await db.insert<Category>("categories", { name, color });
    if (error) return error === "duplicate" ? `You already have a ${noun} with that name.` : STORAGE_ERROR;
    toast({ message: `Created "${saved.name}"` });
    onCreated(saved);
    onClose();
    return null;
  };

  return <CategoryFormDialog open={open} category={null} onClose={onClose} onSave={save} noun={noun} />;
}
