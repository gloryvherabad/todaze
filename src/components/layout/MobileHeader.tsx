"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { MobileActions } from "./MobileActions";
import { SyncIndicator } from "./SyncIndicator";

/**
 * Phone header. On the To do tab it is bare: no wordmark, no line and no sync
 * icon, just the view and More icons. The other tabs keep the full header.
 */
export function MobileHeader() {
  const bare = usePathname() === "/today";
  return (
    <header
      className={cn(
        "sticky top-0 z-20 flex h-[calc(3rem+env(safe-area-inset-top))] items-center justify-between bg-bg px-4 pt-[env(safe-area-inset-top)] md:hidden",
        !bare && "border-b border-border",
      )}
    >
      {!bare && <span className="text-subheading tracking-tight">todaze</span>}
      <div className="ml-auto flex items-center gap-2">
        {!bare && <SyncIndicator place="header" />}
        <MobileActions />
      </div>
    </header>
  );
}
