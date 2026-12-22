"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronsUpDown, LogOut, Settings } from "lucide-react";
import { Menu } from "@/components/ui/Menu";
import { Spinner } from "@/components/ui/Spinner";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { NAV_ITEMS } from "./nav";
import { SyncIndicator } from "./SyncIndicator";
import { useSignOut } from "./useSignOut";

/**
 * Desktop sidebar: the app name, the main links, and your profile at the
 * bottom with Settings and Sign out. Tablets get a compact icon rail. Hidden on phones.
 */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { profile } = useApp();
  const { signOut, busy: signingOut, dialog } = useSignOut();
  const name = profile.full_name?.trim() || profile.email?.split("@")[0] || "You";
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const linkClass = (active: boolean) =>
    cn(
      "flex h-10 pointer-coarse:h-touch items-center gap-3 rounded-md px-2.5 text-body transition-colors duration-150 ease-out",
      "max-lg:justify-center",
      active ? "bg-active font-medium text-text" : "text-text-secondary hover:bg-hover hover:text-text",
    );
  const label = "max-lg:sr-only";

  return (
    <nav
      aria-label="Main"
      className={cn(
        "sticky top-0 hidden h-dvh self-start shrink-0 flex-col border-r border-border bg-surface md:flex",
        "w-sidebar-compact lg:w-sidebar",
      )}
    >
      {/* App name */}
      <div className={cn("flex h-16 items-center gap-2 px-3", "max-lg:justify-center lg:px-4.5")}>
        <span className={cn("text-heading tracking-tight", "max-lg:hidden")}>todaze</span>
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

      {/* Sync status, then the profile with Settings and Sign out */}
      <div className="border-t border-border p-2">
        <SyncIndicator place="sidebar" />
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
              aria-label={signingOut ? "Signing out" : `Account: ${name}`}
              aria-busy={signingOut || undefined}
              disabled={signingOut}
              className={cn(
                "flex h-12 w-full items-center gap-3 rounded-md px-2 text-left hover:bg-hover",
                "max-lg:justify-center",
              )}
            >
              {signingOut ? (
                <span className="inline-flex size-8 shrink-0 items-center justify-center">
                  <Spinner />
                </span>
              ) : (
                <Avatar name={name} url={profile.avatar_url} />
              )}
              <span className={cn("min-w-0 flex-1 truncate text-body font-medium", "max-lg:hidden")}>{signingOut ? "Signing out" : name}</span>
              <ChevronsUpDown className={cn("size-4 shrink-0 text-text-secondary", "max-lg:hidden")} aria-hidden />
            </button>
          )}
        />
      </div>
      {dialog}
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
