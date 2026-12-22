import type { WishlistItem } from "./types";

export const WISHLIST_BUCKET = "wishlist-images";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const CURRENCIES = ["PHP", "USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF", "INR", "SGD", "MXN", "BRL"];

/** Calendar date ("YYYY-MM-DD") of a timestamp in the given timezone. */
export function dateIn(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

const dayNumber = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;

/**
 * Whole days an item has been (or was) on the wishlist, counted in calendar days
 * in the user's timezone. Added 1 Dec, bought 10 Dec = 9 days.
 * Active items count up to today; purchased items stop at the purchase date.
 */
export function daysOnWishlist(item: WishlistItem, today: string, timeZone: string): number {
  const end = item.status === "purchased" && item.purchased_at ? dateIn(item.purchased_at, timeZone) : today;
  return Math.max(0, dayNumber(end) - dayNumber(dateIn(item.created_at, timeZone)));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "3 days", "2 weeks", "3 months", "1 year". */
function durationText(days: number): string {
  if (days < 14) return plural(days, "day");
  if (days < 60) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.floor(days / 30), "month");
  return plural(Math.floor(days / 365), "year");
}

/** Label for an active item: "Added today", "Added 3 days ago", "On wishlist for 2 weeks". */
export function activeLabel(days: number): string {
  if (days === 0) return "Added today";
  if (days === 1) return "Added yesterday";
  if (days < 14) return `Added ${days} days ago`;
  return `On wishlist for ${durationText(days)}`;
}

/** Label for a purchased item: "Purchased after 12 days on your wishlist". */
export function purchasedLabel(days: number): string {
  if (days === 0) return "Purchased the day you added it";
  return `Purchased after ${durationText(days)} on your wishlist`;
}

/** True for an http(s) link with a real host. */
export function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s);
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes(".");
  } catch {
    return false;
  }
}

/** Adds "https://" when a link was typed without it. */
export function normalizeUrl(s: string): string {
  const t = s.trim();
  if (!t) return "";
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export function formatPrice(price: WishlistItem["price"], currency: string): string | null {
  if (price === null || price === "") return null;
  const n = typeof price === "string" ? Number(price) : price;
  if (!Number.isFinite(n)) return null;
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

/** Path of an image in our storage bucket, or null for an outside image link. */
export function storagePathOf(url: string | null): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${WISHLIST_BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}

export type WishlistSort = "recent" | "oldest" | "purchased" | "longest" | "alpha";

export const SORT_LABELS: Record<WishlistSort, string> = {
  recent: "Recently added",
  oldest: "Oldest added",
  purchased: "Recently purchased",
  longest: "Longest on wishlist",
  alpha: "Alphabetical",
};

export function sortItems(items: WishlistItem[], sort: WishlistSort, days: (i: WishlistItem) => number): WishlistItem[] {
  const byCreated = (a: WishlistItem, b: WishlistItem) => b.created_at.localeCompare(a.created_at);
  const list = [...items];
  switch (sort) {
    case "recent":
      return list.sort(byCreated);
    case "oldest":
      return list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    case "purchased":
      return list.sort((a, b) => (b.purchased_at ?? "").localeCompare(a.purchased_at ?? "") || byCreated(a, b));
    case "longest":
      return list.sort((a, b) => days(b) - days(a) || a.created_at.localeCompare(b.created_at));
    case "alpha":
      return list.sort((a, b) => a.item_name.localeCompare(b.item_name, undefined, { sensitivity: "base" }));
  }
}
