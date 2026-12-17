import { NextResponse } from "next/server";
import { GoogleAuthError, isGoogleConfigured } from "@/lib/google/oauth";
import { syncUser } from "@/lib/google/sync";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** "Sync now": imports the signed-in person's selected Google calendars. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!isGoogleConfigured()) return NextResponse.json({ error: "Google Calendar isn't set up on this site." }, { status: 503 });

  try {
    const result = await syncUser(createAdminClient(), user.id);
    return NextResponse.json(result);
  } catch (err) {
    const reconnect = err instanceof GoogleAuthError && err.reconnect;
    return NextResponse.json(
      {
        error: reconnect
          ? "Google stopped giving todaze access. Reconnect Google Calendar."
          : "Couldn't sync with Google Calendar. Try again in a moment.",
        reconnect,
      },
      { status: reconnect ? 409 : 502 },
    );
  }
}
