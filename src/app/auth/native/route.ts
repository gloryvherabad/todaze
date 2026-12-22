import { isSafePath } from "@/lib/safe-path";
import { APP_SCHEME } from "@/lib/native";

/**
 * Google sign-in from the iOS app runs in an in-app browser sheet, which can't
 * see the app's session. Google sends it here, and this page hands the one-time
 * code back to the app (todaze://auth/callback), which finishes signing in.
 */
export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const params = new URLSearchParams();
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  if (code) params.set("code", code);
  if (next && isSafePath(next)) params.set("next", next);
  if (!code) params.set("error", "signin");
  const target = `${APP_SCHEME}://auth/callback?${params}`;
  const safe = target.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Back to todaze</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;display:flex;min-height:100dvh;margin:0;align-items:center;justify-content:center;text-align:center;padding:1rem}
a{display:inline-block;margin-top:1rem;background:#1a1a1a;color:#fff;padding:.75rem 1.25rem;border-radius:.5rem;text-decoration:none}</style>
</head><body><div><p>Signed in. Taking you back to todaze…</p><a href="${safe}">Open todaze</a></div>
<script>location.replace(${JSON.stringify(target)});</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
