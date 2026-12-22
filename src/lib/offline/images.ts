import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_IMAGE_BYTES, WISHLIST_BUCKET } from "@/lib/wishlist";
import type { StoredImage } from "./types";

/**
 * Pictures picked on this device are saved here first and uploaded when the
 * change syncs. Until then the row holds a "local-image:<id>.<ext>" reference.
 */
const PREFIX = "local-image:";
export { MAX_IMAGE_BYTES };

export const isLocalImage = (url: unknown): url is `local-image:${string}` => typeof url === "string" && url.startsWith(PREFIX);
export const localImageId = (url: string) => url.slice(PREFIX.length);

export async function prepareImage(file: File): Promise<{ url: string; image: StoredImage }> {
  const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const id = `${crypto.randomUUID()}.${ext}`;
  return { url: PREFIX + id, image: { id, type: file.type, data: await file.arrayBuffer() } };
}

/**
 * Uploads a saved picture to the person's own folder and returns its link.
 * The path comes from the picture's id, so sending it twice can't make two copies.
 */
export async function uploadImage(
  supabase: SupabaseClient,
  userId: string,
  image: StoredImage,
): Promise<{ url: string } | { error: { message: string; status: number } }> {
  const path = `${userId}/${image.id}`;
  const bucket = supabase.storage.from(WISHLIST_BUCKET);
  const { error } = await bucket.upload(path, new Blob([image.data], { type: image.type }), {
    contentType: image.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    const e = error as { message: string; status?: number | string; statusCode?: number | string };
    const status = Number(e.statusCode ?? e.status ?? 0) || 0;
    // Already there from an earlier try whose answer got lost.
    const exists = status === 409 || /already exists|duplicate/i.test(e.message);
    if (!exists) return { error: { message: e.message, status } };
  }
  return { url: bucket.getPublicUrl(path).data.publicUrl };
}

type WithImage = { id: string; image_url?: string | null };

/**
 * Works out what to save when a form with a picture is submitted: a new file,
 * another link, no picture, or the same one as before.
 */
export async function imageChange(
  /** The row as it is right now, or null for a new one. */
  now: WithImage | null | undefined,
  /** The row as it was when the form opened. */
  opened: WithImage | null,
  url: string | null,
  file: File | null,
): Promise<{ fields: { image_url?: string | null }; opts: { images?: StoredImage[]; removeImages?: string[] } }> {
  // Unchanged: leave it out. The picture may have finished uploading while the form was open.
  if (!file && opened && url === (opened.image_url ?? null)) return { fields: {}, opts: {} };
  const picked = file ? await prepareImage(file) : null;
  return {
    fields: { image_url: picked ? picked.url : url },
    opts: { images: picked ? [picked.image] : undefined, removeImages: now?.image_url ? [now.image_url] : undefined },
  };
}
