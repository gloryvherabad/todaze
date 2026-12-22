import { NextResponse } from "next/server";
import { endSession } from "@/lib/supabase/end-session";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs out: revokes the session with Supabase and clears its cookies.
 * Other open tabs notice on their next focus and go to the sign-in page.
 */
export async function POST(request: Request) {
  await endSession(await createClient());
  const res = NextResponse.redirect(new URL("/login", request.url), { status: 303 });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
