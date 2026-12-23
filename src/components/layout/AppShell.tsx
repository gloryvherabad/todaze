import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { BottomNav } from "./BottomNav";
import { MobileHeader } from "./MobileHeader";
import { KeyboardLift } from "./KeyboardLift";
import { PageTracker } from "./PageTracker";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    // The side insets keep content clear of the notch when a phone is held sideways.
    <div className="flex min-h-dvh pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <PageTracker />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader />
        <main className="mx-auto w-full max-w-content flex-1 has-[[data-wide]]:max-w-7xl px-4 pt-6 pb-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom)+2rem)] sm:px-6 md:pt-10 md:pb-16 lg:px-8 lg:pt-12">
          {children}
        </main>
      </div>
      <KeyboardLift />
      <BottomNav />
    </div>
  );
}
