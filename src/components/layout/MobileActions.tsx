"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Ellipsis, List } from "lucide-react";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { cn } from "@/lib/cn";

type View = "day" | "week" | "month";

/** The To do views, in the order they appear in the menu. */
const VIEW_OPTIONS: { view: View; label: string; href: string }[] = [
  { view: "day", label: "Today", href: "/today" },
  { view: "week", label: "This week", href: "/today?view=week" },
  { view: "month", label: "This month", href: "/today?view=month" },
];

const iconButton =
  "inline-flex size-touch items-center justify-center rounded-full text-text-secondary hover:bg-hover hover:text-text";

/**
 * Phone header, top right: a list icon (To do only, to pick Today, This week or
 * This month) and a link to the More page, which lists every tab. Both sit in a
 * pill on other tabs and bare on the To do tab.
 */
export function MobileActions() {
  const pathname = usePathname();
  const bare = pathname === "/today";
  return (
    <div className={cn("inline-flex items-center rounded-full", !bare && "border border-border bg-surface")}>
      {bare && (
        <Suspense fallback={<ViewMenu current="day" />}>
          <CurrentView />
        </Suspense>
      )}
      <MoreLink />
    </div>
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
    // A check marks the open view; the same icon space is kept for the others.
    icon: <Check className={cn("size-4", o.view !== current && "invisible")} aria-hidden />,
    onSelect: () => router.push(o.href),
  }));
  return (
    <Menu
      items={items}
      trigger={(props) => (
        <button type="button" aria-label="Change view" className={iconButton} {...props}>
          <List className="size-5" aria-hidden />
        </button>
      )}
    />
  );
}

/** Opens the More page, with every tab and Settings. */
function MoreLink() {
  return (
    <Link href="/more" aria-label="More" className={iconButton}>
      <Ellipsis className="size-5" aria-hidden />
    </Link>
  );
}
