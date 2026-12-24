"use client";

import { Ellipsis, Pencil, Trash2 } from "lucide-react";
import { Menu } from "@/components/ui/Menu";
import type { Category } from "@/lib/types";

/** A group's "..." menu: edit its name and color, or delete it. Checklist groups say just "Edit". */
export function GroupMenu({
  group,
  onEdit,
  onDelete,
  editLabel = "Edit name and color",
}: {
  group: Category;
  onEdit: () => void;
  onDelete: () => void;
  editLabel?: string;
}) {
  return (
    <Menu
      items={[
        { label: editLabel, icon: <Pencil className="size-4" />, onSelect: onEdit },
        { label: "Delete group", icon: <Trash2 className="size-4" />, destructive: true, onSelect: onDelete },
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
}
