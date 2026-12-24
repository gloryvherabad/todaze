"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import { AddTaskPill, DOCKED } from "@/components/ui/AddTaskPill";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { cn } from "@/lib/cn";
import { dotPaint, PRESET_COLORS } from "@/lib/categories";
import type { CategoryColor } from "@/lib/types";

/** The color a new list starts with: the first preset no list uses yet. */
function firstFreeColor(used: CategoryColor[]): CategoryColor {
  return PRESET_COLORS.find((c) => !used.includes(c)) ?? PRESET_COLORS[0];
}

/**
 * "Add list": a name and a color, in one bar. Enter or the arrow saves it.
 * Returns an error message to show, or null when the list was made.
 */
export function AddListBar({
  usedColors,
  onCreate,
}: {
  usedColors: CategoryColor[];
  onCreate: (name: string, color: CategoryColor) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<CategoryColor>(() => firstFreeColor(usedColors));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The color picker opens from the button beside the close icon.
  const [picking, setPicking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    setName("");
    setError(null);
    setColor(firstFreeColor(usedColors));
    setPicking(false);
  };

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    const err = await onCreate(trimmed, color);
    setSaving(false);
    if (err) setError(err);
  };

  if (!open) {
    return <AddTaskPill docked label="Add list" onClick={() => setOpen(true)} />;
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={cn(
        "rounded-lg border border-border-strong p-2 focus-within:border-primary max-md:rounded-3xl max-md:border-0 max-md:bg-surface max-md:p-4",
        DOCKED,
      )}
    >
      <input
        ref={inputRef}
        value={name}
        maxLength={50}
        aria-label="List name"
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        placeholder="List name"
        onChange={(e) => {
          setName(e.target.value);
          if (error) setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
        className="h-9 w-full min-w-0 bg-transparent px-1 text-body text-text outline-none placeholder:text-text-disabled"
      />

      {picking && (
        <ColorPicker
          value={color}
          label="Color"
          className="mt-3"
          onChange={(c) => {
            setColor(c);
            setPicking(false);
          }}
        />
      )}

      {error && (
        <p id={errorId} role="alert" className="px-1 pt-1 text-secondary text-error">
          {error}
        </p>
      )}

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={close}
            aria-label="Cancel"
            className="flex size-11 items-center justify-center rounded-full bg-hover text-text-secondary hover:text-text focus:outline-none max-md:size-11 md:size-8 md:rounded-md md:bg-transparent md:px-3 md:text-secondary md:font-medium md:text-text md:hover:bg-hover"
          >
            <X className="size-5 md:hidden" aria-hidden />
            <span className="hidden md:inline">Cancel</span>
          </button>
          <button
            type="button"
            onClick={() => setPicking((p) => !p)}
            aria-expanded={picking}
            aria-label={`Color: ${color}`}
            className="flex size-11 items-center justify-center rounded-full bg-hover hover:bg-border md:size-8"
          >
            {(() => {
              const paint = dotPaint(color);
              return <span aria-hidden className={cn("size-5 rounded-full", paint.className)} style={paint.style} />;
            })()}
          </button>
        </div>
        <button
          type="submit"
          aria-label="Create list"
          disabled={!name.trim() || saving}
          className="flex size-11 items-center justify-center rounded-full bg-primary text-on-primary hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40 md:h-8 md:w-auto md:rounded-md md:px-3 md:text-secondary md:font-medium"
        >
          <ArrowUp className="size-5 md:hidden" strokeWidth={2.5} aria-hidden />
          <span className="hidden md:inline">Create list</span>
        </button>
      </div>
    </form>
  );
}
