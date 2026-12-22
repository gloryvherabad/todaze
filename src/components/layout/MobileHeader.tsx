"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { MoreLink, SearchLink, ViewPicker } from "./MobileActions";
import { SyncIndicator } from "./SyncIndicator";

/** The five tabs in the bottom bar. */
const MAIN_PAGES = ["/today", "/inbox", "/projects", "/habits", "/recurring"];

/**
 * Phone header, the same on every page. The menu (hamburger) is always top left.
 * The main tabs are bare: search on the right, and To do adds the view picker.
 * Other pages show the wordmark next to the menu, with a line underneath.
 * The sync icon appears only when something needs attention.
 */
export function MobileHeader() {
  const pathname = usePathname() ?? "";
  const main = MAIN_PAGES.includes(pathname);
  return (
    <header
      className={cn(
        "sticky top-0 z-20 flex h-[calc(3rem+env(safe-area-inset-top))] items-center justify-between bg-bg px-4 pt-[env(safe-area-inset-top)] md:hidden",
        !main && "border-b border-border",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <MoreLink />
        {!main && <span className="text-subheading tracking-tight">todaze</span>}
      </div>
      <div className="flex items-center gap-1">
        <SyncIndicator place="header" quiet />
        {main && <SearchLink />}
        {pathname === "/today" && <ViewPicker />}
      </div>
    </header>
  );
}
