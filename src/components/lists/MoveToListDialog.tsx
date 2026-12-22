"use client";

import { useState } from "react";
import { Check, ListChecks, Plus } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { cn } from "@/lib/cn";
import type { Project } from "@/lib/types";
import { NewListDialog } from "./NewListDialog";

/** Pick the list a task belongs to, or none. */
export function MoveToListDialog({
  open,
  current,
  lists,
  onClose,
  onSave,
}: {
  open: boolean;
  current: string | null;
  lists: Project[];
  onClose: () => void;
  onSave: (listId: string | null) => void;
}) {
  const [adding, setAdding] = useState(false);
  const row = "flex min-h-touch items-center gap-3 rounded-md px-2 text-left text-body hover:bg-hover";
  return (
    <>
      <Dialog open={open && !adding} onClose={() => !adding && onClose()} title="Move to a list">
        <div role="radiogroup" aria-label="List" className="-mx-1 flex max-h-[60dvh] flex-col overflow-y-auto">
          {[{ id: null, name: "No list" }, ...lists].map((l) => {
            const selected = l.id === current;
            return (
              <button
                key={l.id ?? "none"}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onSave(l.id)}
                className={cn(row, selected && "font-medium")}
              >
                <ListChecks className={cn("size-4 shrink-0", l.id ? "text-text-secondary" : "invisible")} aria-hidden />
                <span className="flex-1 truncate">{l.name}</span>
                {selected && <Check className="size-4" aria-hidden />}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => setAdding(true)} className={cn(row, "-mx-1 w-full text-text-secondary")}>
          <Plus className="size-4 shrink-0" aria-hidden />
          Add list
        </button>
      </Dialog>
      <NewListDialog open={adding} onClose={() => setAdding(false)} onCreated={(l) => onSave(l.id)} />
    </>
  );
}
