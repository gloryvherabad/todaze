import { dotFillPaint } from "@/lib/categories";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/cn";

/** A group's colour as a plain dot in a menu, with no outline. */
export function GroupDot({ color }: { color: Category["color"] }) {
  const paint = dotFillPaint(color);
  return <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", paint.className)} style={paint.style} />;
}

/** A simple bullet, for lists in a menu. */
export function ListBullet() {
  return <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />;
}
