import { cn } from "@/lib/cn";
import { dotPaint } from "@/lib/categories";
import type { CategoryColor } from "@/lib/types";

/** Category label with a colored dot. The name is always shown, so color is never the only signal. */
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
      className={cn(
        "inline-flex items-center gap-1.5 text-secondary text-text-secondary",
        // Phones: a light yellow pill.
        "max-md:rounded-full max-md:border max-md:border-yellow max-md:bg-yellow-light max-md:px-2 max-md:py-0.5 max-md:text-yellow-darkest",
        className,
      )}
    >
      {/* Phones: the yellow pill is enough, so no dot. */}
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full max-md:hidden", dot.className)} style={dot.style} />
      <span className="min-w-0 truncate">{name}</span>
    </span>
  );
}
