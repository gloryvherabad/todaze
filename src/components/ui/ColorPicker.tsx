"use client";

import { useId } from "react";
import { Check, Pipette } from "lucide-react";
import { cn } from "@/lib/cn";
import { CATEGORY_COLORS, PRESET_COLORS, isHexColor } from "@/lib/categories";
import type { CategoryColor } from "@/lib/types";

/** Preset swatches plus a custom color from the device's color picker. */
export function ColorPicker({
  value,
  onChange,
  label = "Color",
  className,
}: {
  /** null = nothing selected yet */
  value: CategoryColor | null;
  onChange: (color: CategoryColor) => void;
  label?: string;
  className?: string;
}) {
  const labelId = useId();
  const custom = value && isHexColor(value) ? value : null;

  return (
    <div className={className}>
      <p className="text-label text-text-secondary" id={labelId}>
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={labelId} className="mt-2 flex flex-wrap gap-2">
        {PRESET_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value === c}
            aria-label={CATEGORY_COLORS[c].label}
            onClick={() => onChange(c)}
            className={cn(
              "relative tap inline-flex size-9 items-center justify-center rounded-full border",
              value === c ? "border-primary" : "border-transparent hover:border-border-strong",
            )}
          >
            <span className={cn("inline-flex size-6 items-center justify-center rounded-full text-text", CATEGORY_COLORS[c].dot)}>
              {value === c && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
            </span>
          </button>
        ))}

        {/* Any color: opens the device's color picker. */}
        <label
          className={cn(
            "relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full border focus-within:outline focus-within:outline-1 focus-within:outline-offset-2 focus-within:outline-primary",
            custom ? "border-primary" : "border-transparent hover:border-border-strong",
          )}
          title="Pick any color"
        >
          <span
            className={cn(
              "inline-flex size-6 items-center justify-center rounded-full ring-1 ring-inset ring-border-strong",
              custom ? (lightOn(custom) ? "text-text" : "text-on-primary") : "bg-surface text-text-secondary",
            )}
            style={custom ? { backgroundColor: custom } : undefined}
          >
            {custom ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <Pipette className="size-3.5" aria-hidden />}
          </span>
          <input
            type="color"
            role="radio"
            aria-checked={!!custom}
            aria-label={custom ? `Custom color ${custom.toUpperCase()}` : "Pick any color"}
            value={custom ?? "#a3c4f3"}
            onChange={(e) => onChange(e.target.value as CategoryColor)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
      {custom && <p className="mt-2 text-secondary text-text-secondary">Custom color {custom.toUpperCase()}</p>}
    </div>
  );
}

/** True when dark text reads well on this color. */
function lightOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.5;
}
