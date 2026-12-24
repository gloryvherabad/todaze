"use client";

import { useState } from "react";

/**
 * True from the first time `open` is true onward. A dialog can then load
 * on its first open and stay mounted, so its open and close animations are unchanged.
 */
export function useEverOpened(open: boolean): boolean {
  const [ever, setEver] = useState(open);
  if (open && !ever) setEver(true);
  return open || ever;
}
