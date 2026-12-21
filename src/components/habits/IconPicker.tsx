"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

/** Icons a habit can have. Each is an emoji with a name for screen readers. */
export const HABIT_ICONS: Array<{ icon: string; label: string }> = [
  { icon: "💪", label: "Strength" },
  { icon: "🏃", label: "Running" },
  { icon: "📚", label: "Books" },
  { icon: "💧", label: "Water" },
  { icon: "🧘", label: "Meditation" },
  { icon: "🍎", label: "Apple" },
  { icon: "✍️", label: "Writing" },
  { icon: "🎯", label: "Target" },
  { icon: "📖", label: "Reading" },
  { icon: "🎨", label: "Art" },
  { icon: "🎵", label: "Music" },
  { icon: "🏋️", label: "Weights" },
  { icon: "🧠", label: "Brain" },
  { icon: "😴", label: "Sleep" },
  { icon: "☀️", label: "Sun" },
  { icon: "🌱", label: "Growth" },
  { icon: "📝", label: "Notes" },
  { icon: "🎪", label: "Fun" },
  { icon: "🚀", label: "Rocket" },
  { icon: "⭐", label: "Star" },
  { icon: "🔥", label: "Fire" },
  { icon: "💡", label: "Idea" },
  { icon: "🌈", label: "Rainbow" },
  { icon: "🎁", label: "Gift" },
  { icon: "🏆", label: "Trophy" },
  { icon: "💎", label: "Gem" },
  { icon: "🌙", label: "Moon" },
  { icon: "☕", label: "Coffee" },
  { icon: "🍃", label: "Leaf" },
  { icon: "🎬", label: "Film" },
];

/** A grid of icons. Click the selected one again to clear it. */
export function IconPicker({
  value,
  onChange,
  className,
}: {
  value: string | null;
  onChange: (icon: string | null) => void;
  className?: string;
}) {
  const labelId = useId();
  return (
    <div className={className}>
      <p className="text-label text-text-secondary" id={labelId}>
        Icon <span className="font-normal">(optional)</span>
      </p>
      <div role="radiogroup" aria-labelledby={labelId} className="mt-2 grid grid-cols-6 gap-2">
        {HABIT_ICONS.map(({ icon, label }) => {
          const selected = value === icon;
          return (
            <button
              key={icon}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={label}
              title={label}
              onClick={() => onChange(selected ? null : icon)}
              className={cn(
                "inline-flex aspect-square items-center justify-center rounded-lg border text-2xl transition-colors duration-150 ease-out",
                selected ? "border-primary bg-active ring-2 ring-primary" : "border-border hover:bg-hover",
              )}
            >
              <span aria-hidden>{icon}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
