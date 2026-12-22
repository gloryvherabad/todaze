/**
 * Layout of the month view's day cells. A cell is as tall as the screen allows,
 * so it can only show so many task bars; the rest are counted as "+N".
 */

/** Bars that fit in a space of `height` pixels, with bars of `bar` pixels and `gap` between them. */
export function barsFit(height: number, bar: number, gap: number): number {
  return Math.max(0, Math.floor((height + gap) / (bar + gap)));
}

/**
 * How many of `total` bars to draw in a cell that fits `fit`. When they don't all
 * fit, the last line becomes "+N" for the rest.
 */
export function barsToShow(total: number, fit: number): { shown: number; more: number } {
  if (total <= fit) return { shown: total, more: 0 };
  const shown = Math.max(0, fit - 1);
  return { shown, more: total - shown };
}
