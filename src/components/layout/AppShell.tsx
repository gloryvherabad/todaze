import Link from "next/link";
import type { ReactNode } from "react";
import { Gift, Settings } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { BottomNav } from "./BottomNav";
import { SyncIndicator } from "./SyncIndicator";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    // The side insets keep content clear of the notch when a phone is held sideways.
    <div className="flex min-h-dvh pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-20 flex h-[calc(3rem+env(safe-area-inset-top))] items-center justify-between border-b border-border bg-bg px-4 pt-[env(safe-area-inset-top)] md:hidden">
          <span className="text-subheading tracking-tight">todaze</span>
          <div className="-mr-2 flex items-center">
            <SyncIndicator place="header" />
            <Link
              href="/wishlist"
              aria-label="Wishlist"
              className="inline-flex size-touch items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
            >
              <Gift className="size-5" aria-hidden />
            </Link>
            <Link
              href="/settings"
              aria-label="Settings"
              className="inline-flex size-touch items-center justify-center rounded-md text-text-secondary hover:bg-hover hover:text-text"
            >
              <Settings className="size-5" aria-hidden />
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-content flex-1 has-[[data-wide]]:max-w-7xl px-4 pt-6 pb-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom)+2rem)] sm:px-6 md:pt-10 md:pb-16 lg:px-8 lg:pt-12">
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
