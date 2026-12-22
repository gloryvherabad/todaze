/**
 * Date helpers. Calendar dates are plain "YYYY-MM-DD" strings so they never
 * shift with the browser's timezone. "Today" is always computed in the
 * user's chosen timezone (from their profile).
 */

export type ISODate = string;

export function todayIn(timeZone: string): ISODate {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const toUTC = (iso: ISODate) => new Date(`${iso}T00:00:00Z`);
const fromUTC = (d: Date): ISODate => d.toISOString().slice(0, 10);

export function addDays(iso: ISODate, n: number): ISODate {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}

/** 0 = Sunday ... 6 = Saturday */
export function dayOfWeek(iso: ISODate): number {
  return toUTC(iso).getUTCDay();
}

export function startOfWeek(iso: ISODate, weekStartsOn: 0 | 1): ISODate {
  return addDays(iso, -((dayOfWeek(iso) - weekStartsOn + 7) % 7));
}

export function startOfMonth(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

export function addMonths(iso: ISODate, n: number): ISODate {
  const d = toUTC(startOfMonth(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return fromUTC(d);
}

export function endOfMonth(iso: ISODate): ISODate {
  return addDays(addMonths(iso, 1), -1);
}

export function isValidISODate(s: string | null | undefined): s is ISODate {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s).getTime()) && fromUTC(toUTC(s)) === s;
}

// Formatters are reused: building one is slow, and lists format many dates at once.
const formatters = new Map<string, Intl.DateTimeFormat>();

export function formatDate(iso: ISODate, options: Intl.DateTimeFormatOptions): string {
  const key = JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });
    formatters.set(key, formatter);
  }
  return formatter.format(toUTC(iso));
}

/** Short relative label for a task's date, e.g. "Today", "Tomorrow", "Mon, 2 Nov". */
export function shortDateLabel(iso: ISODate, today: ISODate): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, 1)) return "Tomorrow";
  if (iso === addDays(today, -1)) return "Yesterday";
  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return formatDate(iso, { weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

