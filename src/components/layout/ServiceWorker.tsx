"use client";

import { useEffect } from "react";

/**
 * Installs the service worker (public/sw.js), which keeps the app's pages and
 * files on the device so it opens without a connection. Only in production:
 * in development it would serve old code.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // Save the current version for offline use, now and whenever the connection is back.
    const save = () => {
      if (!navigator.onLine) return;
      void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "save-app" }));
    };
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(save, (e) => console.error("Offline mode isn't available", e));
    window.addEventListener("online", save);
    return () => window.removeEventListener("online", save);
  }, []);
  return null;
}
