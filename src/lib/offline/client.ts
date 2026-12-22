import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 120_000;

/** Gives up on a request that hangs, as they do on a weak connection, so it can be tried again. */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const ms = url.includes("/storage/v1/") ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(new DOMException("Timed out", "TimeoutError")), ms);
  init?.signal?.addEventListener("abort", () => stop.abort(init.signal?.reason), { once: true });
  return fetch(input, { ...init, signal: stop.signal }).finally(() => clearTimeout(timer));
};

/**
 * Supabase client for syncing. It only ever sends requests as this person: with
 * no valid session the request fails, instead of going out signed out and
 * coming back empty (which would look like everything was deleted).
 */
export function createSyncClient(auth: SupabaseClient["auth"], userId: string): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { fetch: fetchWithTimeout },
    accessToken: async () => {
      const { data } = await auth.getSession();
      if (!data.session || data.session.user.id !== userId) throw new TypeError("No session");
      return data.session.access_token;
    },
  });
}
