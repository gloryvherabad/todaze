import { Calendar, CircleUser, Gift, Inbox, ListChecks, Repeat, RotateCw, Search, Settings, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; mobile: boolean };

export const NAV_ITEMS: NavItem[] = [
  // To do also holds the Week and Month calendar views.
  { href: "/today", label: "To do", icon: Calendar, mobile: true },
  { href: "/inbox", label: "Inbox", icon: Inbox, mobile: true },
  { href: "/projects", label: "Goals", icon: ListChecks, mobile: false },
  { href: "/habits", label: "Habits", icon: Repeat, mobile: true },
  { href: "/recurring", label: "Checklists", icon: RotateCw, mobile: true },
  { href: "/search", label: "Search", icon: Search, mobile: false },
  // On phones, the top-left menu holds the tabs that are not in the bottom bar.
  { href: "/wishlist", label: "Wishlist", icon: Gift, mobile: false },
  // Settings sits in the profile menu at the bottom of the sidebar, and in the phone menu.
  { href: "/settings", label: "Settings", icon: Settings, mobile: false },
];

/** The last tab in the phone bottom bar. Opens Settings, which also lists the profile. */
export const PROFILE_TAB: NavItem = { href: "/settings", label: "Profile", icon: CircleUser, mobile: true };
