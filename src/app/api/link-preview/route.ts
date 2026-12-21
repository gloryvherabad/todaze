import { NextResponse } from "next/server";
import { PreviewError, previewLink } from "@/lib/link-preview";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** Wishlist: reads a product link and returns its name, price and photo for the form. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const url = typeof body?.url === "string" ? body.url.trim() : "";
  if (!url || url.length > 2000) return NextResponse.json({ error: "Enter a product link." }, { status: 400 });

  try {
    return NextResponse.json(await previewLink(url));
  } catch (err) {
    const message =
      err instanceof PreviewError
        ? err.message
        : err instanceof Error && err.name === "TimeoutError"
          ? "The store took too long to answer."
          : "Couldn't read that page.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
