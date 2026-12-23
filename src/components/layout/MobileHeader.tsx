"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { BackButton } from "./BackButton";
import { MoreLink, SearchLink, ViewPicker } from "./MobileActions";
import { SyncIndicator } from "./SyncIndicator";

/** The five tabs in the bottom bar. */
const MAIN_PAGES = ["/today", "/inbox", "/projects", "/habits", "/recurring"];

/**
 * Phone header. The main tabs show the menu (hamburger) top left, with search on the
 * right (To do adds the view picker). Other pages show only a back button top left.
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
        {main ? <MoreLink /> : <BackButton />}
      </div>
      <div className="flex items-center gap-1">
        <SyncIndicator place="header" quiet />
        {main && <SearchLink />}
        {pathname === "/today" && <ViewPicker />}
      </div>
    </header>
  );
}
