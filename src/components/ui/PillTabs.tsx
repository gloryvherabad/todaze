"use client";

import { useRef } from "react";
import { cn } from "@/lib/cn";
import { dotFillPaint } from "@/lib/categories";
import type { CategoryColor } from "@/lib/types";

export type PillTab = { id: string; name: string; count: number; color?: CategoryColor };

/** Element ids, so a tab panel can point at its tab and back. */
export const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
export const panelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/**
 * Pill tabs in a row: "All", then one per group. The row scrolls sideways when
 * there are more tabs than fit. Give the matching panel `role="tabpanel"` with
 * `id={panelId(prefix, active)}` and `aria-labelledby={tabId(prefix, active)}`.
 */
export function PillTabs({
  tabs,
  active,
  onSelect,
  label,
  prefix,
}: {
  tabs: PillTab[];
  active: string;
  onSelect: (id: string) => void;
  label: string;
  prefix: string;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Arrow keys move between tabs; only the selected one is in the tab order.
  const onKeyDown = (e: React.KeyboardEvent) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    const i = tabs.findIndex((t) => t.id === active);
    let next = keys[e.key] !== undefined ? (i + keys[e.key] + tabs.length) % tabs.length : -1;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onSelect(tabs[next].id);
    refs.current[tabs[next].id]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      // The space above and below leaves room for the 44px tap area.
      className="-mt-1 flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((t) => {
        const selected = t.id === active;
        const paint = t.color ? dotFillPaint(t.color) : null;
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={tabId(prefix, t.id)}
            aria-selected={selected}
            aria-controls={panelId(prefix, t.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(t.id)}
            className={cn(
              "relative tap inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-secondary font-medium",
              selected
                ? "border-primary bg-primary text-on-primary"
                : "border-border bg-bg text-text-secondary hover:bg-hover hover:text-text",
            )}
          >
            {paint && <span aria-hidden className={cn("size-3 shrink-0 rounded-full", paint.className)} style={paint.style} />}
            {t.name}
            <span className={cn("font-normal", selected ? "opacity-70" : "text-text-disabled")}>{t.count}</span>
          </button>
        );
      })}
    </div>
  );
}
