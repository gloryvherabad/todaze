import { Calendar, Gift, Inbox, ListChecks, Repeat, RotateCw, Search, Settings, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; mobile: boolean };

export const NAV_ITEMS: NavItem[] = [
  // To do also holds the Week and Month calendar views.
  { href: "/today", label: "To do", icon: Calendar, mobile: true },
  { href: "/inbox", label: "Inbox", icon: Inbox, mobile: true },
  { href: "/projects", label: "Lists", icon: ListChecks, mobile: true },
  { href: "/habits", label: "Habits", icon: Repeat, mobile: true },
  { href: "/recurring", label: "Recurring", icon: RotateCw, mobile: true },
  { href: "/search", label: "Search", icon: Search, mobile: true },
  // On phones, the Wishlist link sits in the top header (the bottom bar is full).
  { href: "/wishlist", label: "Wishlist", icon: Gift, mobile: false },
  // Settings sits in the profile menu at the bottom of the sidebar, and in the phone header.
  { href: "/settings", label: "Settings", icon: Settings, mobile: false },
];
