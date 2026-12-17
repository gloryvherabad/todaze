import { NextResponse } from "next/server";
import { isGoogleConfigured, revokeToken } from "@/lib/google/oauth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Disconnects Google Calendar. Imported events that aren't done yet are removed
 * from todaze; completed ones stay as history. Nothing changes in Google Calendar.
 */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!isGoogleConfigured()) return NextResponse.json({ error: "Google Calendar isn't set up on this site." }, { status: 503 });

  const admin = createAdminClient();
  const { data: account } = await admin.from("google_accounts").select("refresh_token").eq("user_id", user.id).maybeSingle();
  if (account?.refresh_token) await revokeToken(account.refresh_token as string);

  const { error: tasksError } = await admin
    .from("tasks")
    .update({ deleted_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("source", "google")
    .eq("is_completed", false)
    .is("deleted_at", null);
  const { error } = await admin.from("google_accounts").delete().eq("user_id", user.id);
  await admin.from("google_calendars").delete().eq("user_id", user.id);
  if (error || tasksError) return NextResponse.json({ error: "Couldn't disconnect. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
