"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { BackButton } from "./BackButton";
import { BackToToday, OverviewLink, SearchLink, ViewPicker } from "./MobileActions";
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
  // Once the page scrolls under the header, it gets a soft edge: a slight blur and a fade.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header
      className={cn(
        "sticky top-0 z-20 flex h-[calc(3rem+env(safe-area-inset-top))] items-center justify-between px-4 pt-[env(safe-area-inset-top)] transition-[background-color,backdrop-filter] duration-200 md:hidden",
        scrolled ? "bg-bg/85 backdrop-blur-md" : "bg-bg",
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-full h-6 bg-linear-to-b from-bg to-transparent transition-opacity duration-200",
          scrolled ? "opacity-100" : "opacity-0",
        )}
      />
      <div className="flex min-w-0 items-center gap-2">
        {main ? (pathname === "/today" && <Suspense fallback={null}><BackToToday /></Suspense>) : pathname !== "/more" && <BackButton />}
      </div>
      <div className="flex items-center gap-1">
        <SyncIndicator place="header" quiet />
        {pathname === "/habits" && <OverviewLink />}
        {main && <SearchLink />}
        {pathname === "/today" && <ViewPicker />}
      </div>
    </header>
  );
}
