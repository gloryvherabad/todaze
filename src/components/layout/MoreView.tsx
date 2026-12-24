"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { NAV_ITEMS } from "./nav";
import { SettingsView } from "@/app/(app)/settings/SettingsView";
import { useApp } from "@/lib/app-context";

/** How the tabs are grouped on the More page. Tabs not listed here go under "Other". */
const GROUPS: { heading: string; hrefs: string[] }[] = [
  { heading: "Your tasks", hrefs: ["/today", "/inbox", "/projects", "/habits", "/recurring"] },
  { heading: "Find and keep", hrefs: ["/search", "/wishlist"] },
];

/** Pages shown on this page in another form, so they are not listed as links. */
const SHOWN_HERE = new Set(["/settings"]);

/**
 * Phone only: the profile at the top, then every page, then the settings. Opened from the Profile tab.
 */
export function MoreView() {
  const { profile } = useApp();
  const name = profile.full_name?.trim() || profile.email?.split("@")[0] || "You";

  const listed = new Set([...GROUPS.flatMap((g) => g.hrefs), ...SHOWN_HERE]);
  const pages = NAV_ITEMS.filter((i) => !SHOWN_HERE.has(i.href));
  const groups = [
    ...GROUPS.map((g) => ({ heading: g.heading, items: pages.filter((i) => g.hrefs.includes(i.href)) })),
    { heading: "Other", items: pages.filter((i) => !listed.has(i.href)) },
  ]
    .filter((g) => g.items.length > 0);

  return (
    <>
      <h1 className="mb-6 text-title">Profile</h1>

      <div className="mb-8 flex items-center gap-4 rounded-2xl border border-border p-4">
        {profile.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatar_url} alt="" className="size-14 rounded-full" referrerPolicy="no-referrer" />
        ) : (
          <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-title text-on-primary">
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-subheading">{name}</p>
          {profile.email && <p className="truncate text-secondary text-text-secondary">{profile.email}</p>}
        </div>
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

      <section aria-labelledby="more-settings" className="mb-8">
        <h2 id="more-settings" className="mb-2 text-subheading">
          Settings
        </h2>
        <SettingsView embedded />
      </section>
    </>
  );
}
