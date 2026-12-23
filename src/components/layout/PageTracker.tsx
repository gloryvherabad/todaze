"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { clearPages, recordPage } from "@/lib/back-stack";

/** Set once per page load, so only the first page of a fresh load is checked. */
let firstPageChecked = false;

/**
 * Keeps the back button's page list up to date. A page opened by typing or following a
 * link (a fresh load, not a reload or a browser back) starts a new list, because the
 * browser's previous page may be outside todaze.
 */
export function PageTracker() {
  const pathname = usePathname() ?? "";

  useEffect(() => {
    if (!firstPageChecked) {
      firstPageChecked = true;
      const [nav] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      if (nav?.type === "navigate") clearPages();
    }
    recordPage(pathname);
  }, [pathname]);

  return null;
}
