"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronsUpDown, LogOut, PanelLeft, Settings } from "lucide-react";
import { Menu } from "@/components/ui/Menu";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { readLocal } from "@/lib/local-store";
import type { Project } from "@/lib/types";
import { NAV_ITEMS } from "./nav";

const COLLAPSED_KEY = "todaze.sidebar.collapsed";
const GOALS_OPEN_KEY = "todaze.sidebar.goalsOpen";

/**
 * Desktop sidebar: the app name with a collapse button, the main links, your
 * goals (folds up), and your profile at the bottom with Settings and Sign out.
 * Tablets, and desktops with it collapsed, get a compact icon rail. Hidden on phones.
 */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { supabase, profile } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(true);
  const [goals, setGoals] = useState<Project[]>([]);

  useEffect(() => {
    setCollapsed(readLocal(COLLAPSED_KEY) === "1");
    setGoalsOpen(readLocal(GOALS_OPEN_KEY) !== "0");
  }, []);

  // Goals list. Refreshed when the page changes, so new or renamed goals show up.
  useEffect(() => {
    let live = true;
    void supabase
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (live && data) setGoals(data as Project[]);
      });
    return () => {
      live = false;
    };
  }, [supabase, pathname]);

  const toggleCollapsed = () => {
    setCollapsed(!collapsed);
    localStorage.setItem(COLLAPSED_KEY, collapsed ? "0" : "1");
  };
  const toggleGoals = () => {
    setGoalsOpen(!goalsOpen);
    localStorage.setItem(GOALS_OPEN_KEY, goalsOpen ? "0" : "1");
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

        {/* Your goals, like a "Recents" list. Full sidebar only. */}
        {wide && goals.length > 0 && (
          <div className="mt-6 max-lg:hidden">
            <button
              type="button"
              onClick={toggleGoals}
              aria-expanded={goalsOpen}
              className="flex h-8 items-center gap-1 rounded-md px-2.5 text-secondary font-medium text-text-secondary hover:text-text"
            >
              Goals
              <ChevronDown className={cn("size-4 transition-transform", !goalsOpen && "-rotate-90")} aria-hidden />
            </button>
            {goalsOpen && (
              <ul className="mt-1 flex flex-col gap-0.5">
                {goals.map((g) => {
                  const href = `/projects/${g.id}`;
                  const active = pathname === href;
                  return (
                    <li key={g.id}>
                      <Link
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex h-9 items-center rounded-md px-2.5 text-body transition-colors duration-150 ease-out",
                          active ? "bg-active font-medium text-text" : "text-text hover:bg-hover",
                        )}
                      >
                        <span className="truncate">{g.name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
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
