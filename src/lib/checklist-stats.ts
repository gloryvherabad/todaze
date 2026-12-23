import type { ISODate } from "./dates";

const DAY = 86_400_000;

export type CheckStats = {
  /** Days the item was checked (each day counts once). */
  times: number;
  /** Days from the first check to today, both included. The ring's total. */
  window: number;
  /** The latest day it was checked, or null. */
  last: ISODate | null;
  /** Average days between checks, or null with fewer than two checks. */
  gap: number | null;
};

/** Stats for one checklist item from the days it was checked. */
export function checkStats(dates: ISODate[], today: ISODate): CheckStats {
  const days = [...new Set(dates)].sort();
  if (days.length === 0) return { times: 0, window: 0, last: null, gap: null };
  const first = Date.parse(days[0]);
  const last = days[days.length - 1];
  const window = Math.round((Date.parse(today) - first) / DAY) + 1;
  const gap = days.length > 1 ? Math.round((Date.parse(last) - first) / DAY / (days.length - 1)) : null;
  return { times: days.length, window: Math.max(window, days.length), last, gap };
}
