import { NextResponse } from "next/server";
import { ACCOUNT_KEY, isNewAccount } from "@/lib/new-account";
import { isSafePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

/** Google sends the user back here with a one-time code, which we swap for a session. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/today";
  const next = isSafePath(nextParam) ? nextParam : "/today";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // First time here: the middleware sends them to /welcome until they answer.
      if (isNewAccount(data.user)) await supabase.auth.updateUser({ data: { [ACCOUNT_KEY]: "pending" } });
      const forwardedHost = request.headers.get("x-forwarded-host");
      const base = process.env.NODE_ENV !== "development" && forwardedHost ? `https://${forwardedHost}` : origin;
      return NextResponse.redirect(`${base}${next}`);
    }
  }

  // A reset link that failed or was already used: ask for a new one.
  if (next.startsWith("/reset-password")) return NextResponse.redirect(`${origin}/forgot-password?error=link`);
  return NextResponse.redirect(`${origin}/login?error=signin`);
}
