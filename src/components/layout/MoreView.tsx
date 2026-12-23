"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { NAV_ITEMS } from "./nav";
import { SettingsView } from "@/app/(app)/settings/SettingsView";

/** How the tabs are grouped on the More page. Tabs not listed here go under "Other". */
const GROUPS: { heading: string; hrefs: string[] }[] = [
  { heading: "Your tasks", hrefs: ["/today", "/inbox", "/projects", "/habits", "/recurring"] },
  { heading: "Find and keep", hrefs: ["/search", "/wishlist"] },
];

/** Pages shown on this page in another form, so they are not listed as links. */
const SHOWN_HERE = new Set(["/settings"]);

/**
 * Phone only: every page on one full page, with a search to find one, then the
 * settings. Opened from the menu icon at the top left, and from the Profile tab.
 */
export function MoreView() {
  const [query, setQuery] = useState("");

  const listed = new Set([...GROUPS.flatMap((g) => g.hrefs), ...SHOWN_HERE]);
  const pages = NAV_ITEMS.filter((i) => !SHOWN_HERE.has(i.href));
  const needle = query.trim().toLowerCase();
  const groups = [
    ...GROUPS.map((g) => ({ heading: g.heading, items: pages.filter((i) => g.hrefs.includes(i.href)) })),
    { heading: "Other", items: pages.filter((i) => !listed.has(i.href)) },
  ]
    .map((g) => ({ ...g, items: g.items.filter((i) => i.label.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <h1 className="mb-6 text-title">More</h1>

      <div className="relative mb-8">
        <label htmlFor="more-search" className="sr-only">
          Find a page
        </label>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-secondary" aria-hidden />
        <input
          id="more-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a page"
          autoComplete="off"
          className="h-10 max-md:h-touch w-full rounded-md border border-border-strong bg-bg pr-3 pl-9 text-body focus:border-primary focus:outline-none"
        />
      </div>

      {groups.map(({ heading, items }) => {
        const headingId = `more-${heading.toLowerCase().replace(/\W+/g, "-")}`;
        return (
          <section key={heading} aria-labelledby={headingId} className="mb-8">
            <h2 id={headingId} className="mb-2 text-subheading">
              {heading}
            </h2>
            <ul className="border-t border-border">
              {items.map(({ href, label, icon: Icon }) => (
                <li key={href} className="border-b border-border">
                  <Link href={href} className="flex h-touch items-center gap-3 hover:bg-hover">
                    <Icon className="size-5 shrink-0 text-text-secondary" strokeWidth={1.75} aria-hidden />
                    <span className="flex-1 text-body">{label}</span>
                    <ChevronRight className="size-4 shrink-0 text-text-secondary" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {groups.length === 0 && <p className="text-body text-text-secondary">No pages match your search.</p>}

      <section aria-labelledby="more-settings" className="mb-8">
        <h2 id="more-settings" className="mb-2 text-subheading">
          Settings
        </h2>
        <SettingsView embedded />
      </section>
    </>
  );
}
