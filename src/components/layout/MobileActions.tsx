"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Ellipsis, Menu as HamburgerIcon, Search } from "lucide-react";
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

/** Phone header on the tabs other than To do: a pill holding the link to the More page. */
export function MobileActions() {
  return (
    <div className="inline-flex items-center rounded-full border border-border bg-surface">
      <MoreLink />
    </div>
  );
}

/** Opens the More page, with every tab and Settings. The To do tab shows it as a hamburger. */
export function MoreLink({ hamburger = false }: { hamburger?: boolean }) {
  return (
    <Link href="/more" aria-label="More" className={iconButton}>
      {hamburger ? <HamburgerIcon className="size-5" aria-hidden /> : <Ellipsis className="size-5" aria-hidden />}
    </Link>
  );
}

/** Opens the Search page. The To do tab shows it beside the view picker. */
export function SearchLink() {
  return (
    <Link href="/search" aria-label="Search" className={iconButton}>
      <Search className="size-5" aria-hidden />
    </Link>
  );
}

/** To do tab, top right: the list icon that picks Today, This week or This month. */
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
