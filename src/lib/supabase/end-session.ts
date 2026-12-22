import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { withinLimit } from "@/lib/time-limit";

/** Supabase gets this long to confirm. After that, this device is signed out anyway. */
const LIMIT_MS = 4000;

/**
 * Signs out: asks Supabase to end the session, then always removes its cookies
 * from this device, also when Supabase is slow, failing or can't be reached.
 */
export async function endSession(supabase: SupabaseClient) {
  const store = await cookies();
  const names = store.getAll().map((c) => c.name).filter((n) => /^sb-.+-auth-token(\.\d+)?$/.test(n));
  const revoke = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: "local" });
  };
  await withinLimit(revoke(), LIMIT_MS);
  names.forEach((name) => store.set(name, "", { path: "/", maxAge: 0, sameSite: "lax" }));
}
