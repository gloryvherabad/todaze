import { NextResponse } from "next/server";
import { ACCOUNT_KEY, isPendingAccount } from "@/lib/new-account";
import { isSafePath } from "@/lib/safe-path";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** The answer to "Create an account?" on /welcome. */
export async function POST(request: Request) {
  const go = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.url), { status: 303 });
    res.headers.set("Cache-Control", "no-store");
    return res;
  };

  const form = await request.formData();
  const nextField = form.get("next");
  const next = typeof nextField === "string" && isSafePath(nextField) ? nextField : "/today";

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return go("/login");
  // Already answered, for example in another tab. Never touch an account that's in use.
  if (!isPendingAccount(data.user)) return go(next);

  if (form.get("choice") === "create") {
    const { error } = await supabase.auth.updateUser({ data: { [ACCOUNT_KEY]: "created" } });
    return go(error ? `/welcome?error=create&next=${encodeURIComponent(next)}` : next);
  }

  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: "local" });
  // Remove the empty account Google sign-in made. Without the key it stays pending,
  // so the same question comes back if they sign in with it again.
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { error: failed } = await createAdminClient().auth.admin.deleteUser(data.user.id);
    if (failed) console.error("Couldn't remove a declined account:", failed.message);
  }
  return go("/login");
}
