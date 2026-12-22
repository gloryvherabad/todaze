"use client";

import { useEffect } from "react";
import { APP_SCHEME, isNativeApp } from "@/lib/native";

/**
 * In the iOS app: when the sign-in sheet sends us back (todaze://auth/callback?code=…),
 * close the sheet and finish signing in here, where the session belongs.
 */
export function NativeAuthListener() {
  useEffect(() => {
    if (!isNativeApp()) return;
    let remove: (() => void) | undefined;
    void (async () => {
      const [{ App }, { Browser }] = await Promise.all([import("@capacitor/app"), import("@capacitor/browser")]);
      const handle = await App.addListener("appUrlOpen", ({ url }) => {
        if (!url.startsWith(`${APP_SCHEME}://auth/callback`)) return;
        void Browser.close().catch(() => {});
        const query = url.split("?")[1] ?? "";
        const params = new URLSearchParams(query);
        window.location.href = params.get("code")
          ? `/auth/callback?${query}`
          : "/login?error=signin";
      });
      remove = () => void handle.remove();
    })();
    return () => remove?.();
  }, []);
  return null;
}
