"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { ColorPicker } from "@/components/ui/ColorPicker";
import type { Category, CategoryColor } from "@/lib/types";


/** Create a category, or rename / recolor an existing one. */
export function CategoryFormDialog({
  open,
  category,
  onClose,
  onSave,
  noun = "group",
  initialName = "",
  initialColor = "blue",
  showColor = true,
}: {
  open: boolean;
  /** null = create a new category */
  category: Category | null;
  onClose: () => void;
  /** Returns an error message to show, or null on success. */
  onSave: (name: string, color: CategoryColor) => Promise<string | null>;
  /** What to call it in the dialog: "group" (default) or "category". */
  noun?: string;
  /** Pre-filled name and color for a new one, e.g. the text typed in an add bar. */
  initialName?: string;
  initialColor?: CategoryColor;
  /** Hide the color picker, e.g. when a group's color is not editable. */
  showColor?: boolean;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<CategoryColor>("blue");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameId = useId();
  const errorId = useId();

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? initialName);
    setColor(category?.color ?? initialColor);
    setError(null);
  }, [open, category, initialName, initialColor]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(`Give the ${noun} a name.`);
      return;
    }
    setSaving(true);
    const err = await onSave(trimmed, color);
    setSaving(false);
    if (err) setError(err);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={category ? `Edit ${noun}` : `New ${noun}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} onClick={save}>
            {category ? "Save changes" : `Create ${noun}`}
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
        {showColor && <ColorPicker value={color} onChange={setColor} />}

        <label htmlFor={nameId} className="mt-4 block text-label text-text-secondary">
          Name
        </label>
        <input
          id={nameId}
          autoFocus
          value={name}
          maxLength={50}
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
      </form>
    </Dialog>
  );
}
