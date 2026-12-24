"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { CATEGORY_COLORS, dotPaint, isHexColor } from "@/lib/categories";
import { cn } from "@/lib/cn";
import type { Category, CategoryColor } from "@/lib/types";
import { STORAGE_ERROR } from "@/lib/use-rows";

/** Name of a color as the picker shows it: a preset label, or the hex code for a custom color. */
function colorName(color: CategoryColor): string {
  if (color in CATEGORY_COLORS) return CATEGORY_COLORS[color as keyof typeof CATEGORY_COLORS].label;
  return isHexColor(color) ? `Custom ${color.toUpperCase()}` : "Custom";
}

/**
 * Add Habit Group drawer: a title, a habit name, then a color chosen from a
 * picker that opens when "Select color" is tapped. Submitting creates the group
 * and hands it back so the caller can select it.
 */
export function AddHabitGroupDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (category: Category) => void;
}) {
  const { db } = useApp();
  const toast = useToast();
  const [name, setName] = useState("");
  const [color, setColor] = useState<CategoryColor | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [colorError, setColorError] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameId = useId();
  const errorId = useId();
  const colorLabelId = useId();
  const pickerId = useId();
  const colorErrorId = useId();

  // Start fresh each time the drawer opens.
  useEffect(() => {
    if (!open) return;
    setName("");
    setColor(null);
    setPickerOpen(false);
    setError(null);
    setColorError(false);
  }, [open]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the habit group a name.");
      return;
    }
    if (!color) {
      setColorError(true);
      return;
    }
    setSaving(true);
    const { row: saved, error: dbError } = await db.insert<Category>("categories", { name: trimmed, color });
    setSaving(false);
    if (dbError) {
      setError(dbError === "duplicate" ? "You already have a habit group with that name." : STORAGE_ERROR);
      return;
    }
    toast({ message: `Created "${saved.name}"` });
    onCreated(saved);
    onClose();
  };

  const swatch = color ? dotPaint(color) : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add Habit Group"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={save}>
            Add habit group
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label htmlFor={nameId} className="block text-label text-text-secondary">
          Habit name
        </label>
        <input
          id={nameId}
          autoFocus
          value={name}
          maxLength={50}
          placeholder="e.g. Morning routine"
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          className="mt-1 h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg px-3 text-body focus:border-primary focus:outline-none aria-invalid:border-error"
        />
        {error && (
          <p id={errorId} role="alert" className="mt-1 text-secondary text-error">
            {error}
          </p>
        )}

        <p id={colorLabelId} className="mt-4 text-label text-text-secondary">
          Color
        </p>
        <button
          type="button"
          aria-expanded={pickerOpen}
          aria-controls={pickerId}
          aria-labelledby={`${colorLabelId} ${colorLabelId}-value`}
          onClick={() => setPickerOpen((o) => !o)}
          aria-describedby={colorError ? colorErrorId : undefined}
          className={cn(
            "mt-1 flex h-10 max-md:h-touch w-full items-center gap-3 rounded-md border bg-bg px-3 text-body hover:bg-hover focus:border-primary focus:outline-none",
            colorError ? "border-error" : "border-border-strong",
          )}
        >
          <span
            aria-hidden
            className={cn("size-4 shrink-0 rounded-full", swatch?.className ?? "border border-text-disabled")}
            style={swatch?.style}
          />
          <span id={`${colorLabelId}-value`} className={cn("flex-1 text-left", !color && "text-text-secondary")}>
            {color ? colorName(color) : "Select color"}
          </span>
          <ChevronDown className={cn("size-4 transition-transform", pickerOpen && "rotate-180")} aria-hidden />
        </button>
        {colorError && (
          <p id={colorErrorId} role="alert" className="mt-1 text-secondary text-error">
            Select a color for the habit group.
          </p>
        )}

        {pickerOpen && (
          <div id={pickerId} className="mt-3 rounded-md border border-border p-3">
            <ColorPicker
              value={color}
              label="Choose a color"
              onChange={(c) => {
                setColor(c);
                setColorError(false);
                setPickerOpen(false);
              }}
            />
          </div>
        )}
      </form>
    </Dialog>
  );
}
