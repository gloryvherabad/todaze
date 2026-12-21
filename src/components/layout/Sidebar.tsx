"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronsUpDown, LogOut, PanelLeft, Settings } from "lucide-react";
import { Menu } from "@/components/ui/Menu";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { readLocal } from "@/lib/local-store";
import { NAV_ITEMS } from "./nav";

const COLLAPSED_KEY = "todaze.sidebar.collapsed";

/**
 * Desktop sidebar: the app name with a collapse button, the main links, and
 * your profile at the bottom with Settings and Sign out.
 * Tablets, and desktops with it collapsed, get a compact icon rail. Hidden on phones.
 */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { profile } = useApp();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(readLocal(COLLAPSED_KEY) === "1");
  }, []);

  const toggleCollapsed = () => {
    setCollapsed(!collapsed);
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
  };

  // "wide" classes apply only when the full sidebar shows: desktop and not collapsed.
  const wide = !collapsed;
  const name = profile.full_name?.trim() || profile.email?.split("@")[0] || "You";
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const linkClass = (active: boolean) =>
    cn(
      "flex h-10 items-center gap-3 rounded-md px-2.5 text-body transition-colors duration-150 ease-out",
      wide ? "max-lg:justify-center" : "justify-center",
      active ? "bg-active font-medium text-text" : "text-text-secondary hover:bg-hover hover:text-text",
    );
  const label = wide ? "max-lg:sr-only" : "sr-only";

  return (
    <nav
      aria-label="Main"
      className={cn(
        "sticky top-0 hidden h-dvh self-start shrink-0 flex-col border-r border-border bg-surface md:flex",
        wide ? "w-sidebar-compact lg:w-sidebar" : "w-sidebar-compact",
      )}
    >
      {/* App name and collapse button */}
      <div className={cn("flex h-16 items-center gap-2 px-3", wide ? "max-lg:justify-center lg:px-4" : "justify-center")}>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden size-9 shrink-0 items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text lg:inline-flex"
        >
          <PanelLeft className="size-5" aria-hidden />
        </button>
        <span className={cn("text-heading tracking-tight", wide ? "max-lg:hidden" : "hidden")}>todaze</span>
        <span className="text-heading tracking-tight lg:hidden" aria-hidden>
          t
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2">
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.filter((i) => i.href !== "/settings").map(({ href, label: text, icon: Icon }) => (
            <li key={href}>
              <Link href={href} aria-current={isActive(href) ? "page" : undefined} title={text} className={linkClass(isActive(href))}>
                <Icon className="size-5 shrink-0" aria-hidden />
                <span className={label}>{text}</span>
              </Link>
            </li>
          ))}
        </ul>

      </div>

      {/* Profile, with Settings and Sign out */}
      <div className="border-t border-border p-2">
        <Menu
          side="top"
          align="start"
          items={[
            { label: "Settings", icon: <Settings className="size-4" />, onSelect: () => router.push("/settings") },
            { label: "Sign out", icon: <LogOut className="size-4" />, onSelect: signOut },
          ]}
          trigger={(p) => (
            <button
              {...p}
              type="button"
              aria-label={`Account: ${name}`}
              className={cn(
                "flex h-12 w-full items-center gap-3 rounded-md px-2 text-left hover:bg-hover",
                wide ? "max-lg:justify-center" : "justify-center",
              )}
            >
              <Avatar name={name} url={profile.avatar_url} />
              <span className={cn("min-w-0 flex-1 truncate text-body font-medium", wide ? "max-lg:hidden" : "hidden")}>{name}</span>
              <ChevronsUpDown className={cn("size-4 shrink-0 text-text-secondary", wide ? "max-lg:hidden" : "hidden")} aria-hidden />
            </button>
          )}
        />
      </div>
    </nav>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="size-8 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-active text-secondary font-semibold text-text">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

/** Posts to the sign-out route, which clears the session and goes to the sign-in page. */
function signOut() {
  const form = document.createElement("form");
  form.method = "post";
  form.action = "/auth/signout";
  document.body.append(form);
  form.submit();
}
