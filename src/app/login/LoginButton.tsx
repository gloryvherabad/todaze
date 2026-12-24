"use client";

import { useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/Button";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { createClient } from "@/lib/supabase/client";
import { isNativeApp } from "@/lib/native";

/** Always show Google's account list, even when only one account is signed in. */
const CHOOSE_ACCOUNT = { prompt: "select_account" };

export function LoginButton({ next, variant = "primary" }: { next?: string; variant?: ButtonProps["variant"] }) {
  const [loading, setLoading] = useState(false);

  const signIn = async () => {
    setLoading(true);
    const supabase = createClient();
    const query = next ? `?next=${encodeURIComponent(next)}` : "";

    if (isNativeApp()) {
      // Google doesn't allow sign-in inside an app's web view, so open it in an
      // in-app browser sheet; /auth/native sends the result back to the app.
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/native${query}`,
          skipBrowserRedirect: true,
          queryParams: CHOOSE_ACCOUNT,
        },
      });
      if (error || !data.url) {
        setLoading(false);
        window.location.href = "/login?error=signin";
        return;
      }
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: data.url, presentationStyle: "popover" });
      // The sheet can be closed without signing in.
      const { remove } = await Browser.addListener("browserFinished", () => {
        setLoading(false);
        void remove();
      });
      return;
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback${query}`,
        queryParams: CHOOSE_ACCOUNT,
      },
    });
    if (error) {
      setLoading(false);
      window.location.href = "/login?error=signin";
    }
  };

  return (
    <Button variant={variant} className="h-touch w-full" loading={loading} onClick={signIn}>
      {!loading && <GoogleMark />}
      Continue with Google
    </Button>
  );
}
