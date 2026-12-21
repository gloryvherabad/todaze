import { Calendar, Gift, ListChecks, Repeat, Search, Settings, Trophy, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; mobile: boolean };

export const NAV_ITEMS: NavItem[] = [
  // To do also holds the Week and Month calendar views, and unplanned (undated) tasks.
  { href: "/today", label: "To do", icon: Calendar, mobile: true },
  { href: "/projects", label: "Goals", icon: Trophy, mobile: true },
  { href: "/habits", label: "Habits", icon: Repeat, mobile: true },
  { href: "/lists", label: "Lists", icon: ListChecks, mobile: true },
  { href: "/search", label: "Search", icon: Search, mobile: true },
  // On phones, the Wishlist link sits in the top header (the bottom bar is full).
  { href: "/wishlist", label: "Wishlist", icon: Gift, mobile: false },
  { href: "/settings", label: "Settings", icon: Settings, mobile: false },
];
