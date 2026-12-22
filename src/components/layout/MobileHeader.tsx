"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { MobileActions, MoreLink, SearchLink, ViewPicker } from "./MobileActions";
import { SyncIndicator } from "./SyncIndicator";

/** The main tabs. Their phone header is bare: the hamburger on the left. */
const MAIN_PAGES = ["/today", "/inbox", "/projects", "/habits", "/recurring"];

/**
 * Phone header. The main tabs are bare: no wordmark, no line and no sync icon.
 * The hamburger (More) is on the left, and To do also has the view picker on the right.
 * The other pages keep the full header.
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
      {main ? (
        <>
          <MoreLink hamburger />
          {pathname === "/today" && (
            <div className="flex items-center gap-1">
              <SearchLink />
              <ViewPicker />
            </div>
          )}
        </>
      ) : (
        <>
          <span className="text-subheading tracking-tight">todaze</span>
          <div className="ml-auto flex items-center gap-2">
            <SyncIndicator place="header" />
            <MobileActions />
          </div>
        </>
      )}
    </header>
  );
}
