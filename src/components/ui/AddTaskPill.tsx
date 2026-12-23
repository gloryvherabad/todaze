"use client";

import type { ComponentProps } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/cn";

/** Pinned above the bottom nav on phones. */
export const DOCKED =
  "max-md:fixed max-md:inset-x-3 max-md:bottom-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom)+0.75rem)] max-md:z-30";

/** Phone look: a pill with a filled + on the right. */
export const PILL_PHONE =
  "max-md:h-12 max-md:min-h-0 max-md:justify-between max-md:rounded-full max-md:border max-md:border-border max-md:bg-surface max-md:py-0 max-md:pr-1.5 max-md:pl-4 max-md:shadow-popover";

/** The filled + on the right of the phone pill. */
export function AddPillPlus() {
  return (
    <span
      aria-hidden
      className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary max-md:inline-flex"
    >
      <Plus className="size-5" strokeWidth={2.5} />
    </span>
  );
}

/**
 * "Add a task" entry point. Docked, it is a pill above the bottom nav on phones.
 * Otherwise it is the plain row, which is also what desktop shows.
 */
export function AddTaskPill({ docked = false, className, ...props }: ComponentProps<"button"> & { docked?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "group/add flex min-h-touch w-full items-center gap-3 rounded-md text-left text-body text-text-secondary hover:text-text",
        docked && cn(PILL_PHONE, DOCKED, "max-md:w-auto"),
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "inline-flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-primary text-primary group-hover/add:bg-primary group-hover/add:text-on-primary",
          docked && "max-md:hidden",
        )}
      >
        <Plus className="size-3.5" strokeWidth={2.5} aria-hidden />
      </span>
      Add task
      {docked && <AddPillPlus />}
    </button>
  );
}
