"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

/** Where a page goes when there is no earlier page to return to (for example, a page opened from a link). */
function parentOf(pathname: string): string {
  if (pathname.startsWith("/projects/")) return "/projects";
  if (pathname.startsWith("/habits/")) return "/habits";
  return "/today";
}

/** Phone header back button: the previous page, or the section the current page belongs to. */
export function BackButton() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const back = () => (window.history.length > 1 ? router.back() : router.push(parentOf(pathname)));
  return (
    <button
      type="button"
      onClick={back}
      aria-label="Back"
      className="inline-flex size-touch items-center justify-center rounded-full text-text-secondary hover:bg-hover hover:text-text"
    >
      <ChevronLeft className="size-5" aria-hidden />
    </button>
  );
}
