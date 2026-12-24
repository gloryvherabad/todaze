"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/** Circular checkbox for tasks. Status is shown by shape (empty vs. check), not color alone. */
export function TaskCheck({
  checked,
  onChange,
  disabled,
  label,
  size = "md",
  tinted = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Accessible label, e.g. the task title. */
  label: string;
  /** "sm" is 15% smaller, for compact views like the week board. */
  size?: "sm" | "md";
  /** Inside a "tone-chip": a white circle with the task's own color for the check. */
  tinted?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={checked ? `Mark "${label}" as not done` : `Mark "${label}" as done`}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "group/check relative inline-flex shrink-0 items-center justify-center rounded-full border",
        size === "sm" ? "size-[17px]" : "size-5",
        "transition-colors duration-150 ease-out",
        "after:absolute after:top-1/2 after:left-1/2 after:size-touch after:-translate-1/2 after:content-['']", // 44px hit area
        tinted
          ? checked
            ? "border-[var(--tone)] bg-[var(--tone)] text-white"
            : "border-white bg-white text-transparent pointer-fine:hover:text-[var(--ink)]"
          : checked
            ? "border-primary bg-primary text-on-primary"
            : "border-text-secondary text-transparent pointer-fine:hover:text-text-secondary",
        "disabled:cursor-not-allowed disabled:opacity-60",
      )}
    >
      <Check className={size === "sm" ? "size-2.5" : "size-3"} strokeWidth={3} aria-hidden />
    </button>
  );
}
