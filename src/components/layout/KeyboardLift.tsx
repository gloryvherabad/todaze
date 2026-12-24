"use client";

import { useEffect } from "react";

/** Space between the pinned add bar and the top of the keyboard, in px. */
const GAP = 12;
/** Less than this covered and no keyboard is up (browser bar changes, small resizes). */
const MIN_KEYBOARD = 100;

/**
 * Lifts the pinned add bar above the on-screen keyboard. While the keyboard is open,
 * the bar's bottom offset becomes the keyboard's height, and it returns to its place
 * above the bottom nav when the keyboard closes.
 */
export function KeyboardLift() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      // How much of the layout viewport the keyboard (or anything else) covers at the bottom.
      const covered = window.innerHeight - vv.height - vv.offsetTop;
      if (covered > MIN_KEYBOARD) {
        root.style.setProperty("--dock-bottom", `${Math.round(covered) + GAP}px`);
        // Modals sit above the keyboard too.
        root.style.setProperty("--keyboard", `${Math.round(covered)}px`);
      } else {
        root.style.removeProperty("--dock-bottom");
        root.style.removeProperty("--keyboard");
      }
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.style.removeProperty("--dock-bottom");
      root.style.removeProperty("--keyboard");
    };
  }, []);
  return null;
}
