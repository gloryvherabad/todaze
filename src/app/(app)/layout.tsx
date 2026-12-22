import { AppShell } from "@/components/layout/AppShell";
import { ServiceWorker } from "@/components/layout/ServiceWorker";
import { AppProvider } from "@/lib/app-context";

/**
 * The same page for everyone, with no personal data in it, so it can be kept on
 * the device and opened offline. The middleware checks the session, and
 * AppProvider loads the person's data from this device and syncs it.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ServiceWorker />
      <AppProvider>
        <AppShell>{children}</AppShell>
      </AppProvider>
    </>
  );
}
