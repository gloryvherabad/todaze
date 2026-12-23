import { cn } from "@/lib/cn";
import { dotPaint, tonePaint } from "@/lib/categories";
import type { CategoryColor } from "@/lib/types";

/**
 * Category label. Desktop: a dot in the group's color, then the name. Phones: a pill tinted
 * in the group's color. The name is always shown, so color is never the only signal.
 */
export function CategoryBadge({
  name,
  color,
  className,
}: {
  name: string;
  color: CategoryColor;
  className?: string;
}) {
  const dot = dotPaint(color);
  return (
    <span
      style={tonePaint(color)}
      className={cn(
        "tone-pill inline-flex items-center gap-1.5 text-secondary md:text-text-secondary",
        // Phones: a pill in the group's color (see .tone-pill in globals.css).
        "max-md:rounded-full max-md:px-2 max-md:py-0.5",
        className,
      )}
    >
      {/* Phones: the tinted pill is enough, so no dot. */}
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full max-md:hidden", dot.className)} style={dot.style} />
      <span className="min-w-0 truncate">{name}</span>
    </span>
  );
}
