"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/lib/app-context";
import { ArrowLeft, ChartNoAxesColumn, Menu as HamburgerIcon, Search } from "lucide-react";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { cn } from "@/lib/cn";
import { DayIcon, MonthIcon, WeekIcon } from "./ViewIcons";

type View = "day" | "week" | "month";

/** The To do views, in the order they appear in the menu. */
const VIEW_OPTIONS = [
  { view: "day", label: "Today", href: "/today", Icon: DayIcon },
  { view: "week", label: "This week", href: "/today?view=week", Icon: WeekIcon },
  { view: "month", label: "This month", href: "/today?view=month", Icon: MonthIcon },
] as const;

const iconButton =
  "inline-flex size-touch items-center justify-center rounded-full text-text-secondary hover:bg-hover hover:text-text";

/** Opens the More page, with every tab and Settings. The menu is always the hamburger, top left. */
export function MoreLink() {
  return (
    <Link href="/more" aria-label="More" className={iconButton}>
      <HamburgerIcon className="size-5" aria-hidden />
    </Link>
  );
}

/** Opens the Search page. Top right on the main tabs. */
/** To do, top left on phones: a back arrow to today, shown only when a day other than today is open. */
export function BackToToday() {
  const { today } = useApp();
  const params = useSearchParams();
  const date = params.get("date");
  const view = params.get("view") ?? "day";
  // A day opened from the month view: back returns to that month.
  if (view === "day" && params.get("from") === "month" && date) {
    return (
      <Link href={`/today?view=month&date=${date}`} aria-label="Back to calendar" className="inline-flex size-touch items-center justify-center rounded-full text-text-secondary hover:bg-hover hover:text-text">
        <ArrowLeft className="size-5" aria-hidden />
      </Link>
    );
  }
  if (view !== "day" || !date || date === today) return null;
  return (
    <Link href="/today" aria-label="Back to today" className="inline-flex size-touch items-center justify-center rounded-full text-text-secondary hover:bg-hover hover:text-text">
      <ArrowLeft className="size-5" aria-hidden />
    </Link>
  );
}

/** Habits, top right on phones: the overview, to the left of search. */
export function OverviewLink() {
  return (
    <Link href="/habits/overview" aria-label="Overview" className={iconButton}>
      <ChartNoAxesColumn className="size-5" aria-hidden />
    </Link>
  );
}

export function SearchLink() {
  return (
    <Link href="/search" aria-label="Search" className={iconButton}>
      <Search className="size-5" aria-hidden />
    </Link>
  );
}

/** To do tab, top right: shows the icon of the open view and picks Today, This week or This month. */
export function ViewPicker() {
  return (
    <Suspense fallback={<ViewMenu current="day" />}>
      <CurrentView />
    </Suspense>
  );
}

/** Reads the view from the address, so the menu can show which one is open. */
function CurrentView() {
  const raw = useSearchParams().get("view");
  return <ViewMenu current={raw === "week" || raw === "month" ? raw : "day"} />;
}

function ViewMenu({ current }: { current: View }) {
  const router = useRouter();
  const items: MenuItem[] = VIEW_OPTIONS.map((o) => ({
    label: o.label,
    // The open view's icon is dark; the others are grey.
    icon: <o.Icon className={cn("size-5", o.view === current ? "text-text" : "text-text-secondary")} />,
    onSelect: () => router.push(o.href),
  }));
  // The trigger shows the icon of the view that is open.
  const CurrentIcon = (VIEW_OPTIONS.find((o) => o.view === current) ?? VIEW_OPTIONS[0]).Icon;
  return (
    <Menu
      items={items}
      trigger={(props) => (
        <button type="button" aria-label="Change view" className={iconButton} {...props}>
          <CurrentIcon className="size-5" aria-hidden />
        </button>
      )}
    />
  );
}
