"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { canGoBack, clearPages } from "@/lib/back-stack";

/**
 * Where a page goes when todaze has no earlier page to return to (for example, a page
 * opened from a link or a sign-in redirect).
 */
function parentOf(pathname: string): string {
  if (pathname.startsWith("/projects/")) return "/projects";
  if (pathname.startsWith("/habits/")) return "/habits";
  if (pathname.startsWith("/recurring/")) return "/recurring";
  // Wishlist and Settings are opened from the More page on phones.
  if (pathname === "/wishlist" || pathname === "/settings") return "/more";
  return "/today";
}

/** Phone header back button: the previous todaze page, or the section the current page belongs to. */
export function BackButton() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const back = () => {
    if (canGoBack()) {
      router.back();
      return;
    }
    // Nothing earlier in todaze: go up a level and replace this entry, so back does not
    // return to a page outside the app.
    clearPages();
    router.replace(parentOf(pathname));
  };
  return (
    <button
      type="button"
      onClick={back}
      aria-label="Back"
      className="inline-flex size-touch items-center justify-center rounded-full text-text-secondary hover:bg-hover hover:text-text"
    >
      <ArrowLeft className="size-5" aria-hidden />
    </button>
  );
}
