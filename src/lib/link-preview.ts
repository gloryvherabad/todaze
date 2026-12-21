/**
 * Reads a product page and pulls out its name, price and photo. Server only.
 *
 * Uses what shops publish for link previews: Open Graph and product meta tags,
 * and schema.org Product data (JSON-LD). Shops that build the page with
 * JavaScript, or block automated visits, give back little or nothing; the
 * person then fills the form in by hand.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type LinkPreview = {
  title: string | null;
  image: string | null;
  price: number | null;
  currency: string | null;
};

const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 4;

export class PreviewError extends Error {}

/** True for addresses that must never be fetched: this machine, private networks, cloud metadata. */
function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::") return true;
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

async function assertPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new PreviewError("Only web links work.");
  if (url.username || url.password) throw new PreviewError("That link can't be read.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new PreviewError("That site couldn't be found.");
  if (addresses.some(isPrivateAddress)) throw new PreviewError("That link can't be read.");
}

/** Fetches the page's HTML, checking every redirect, with a size and time limit. */
async function fetchHtml(start: string): Promise<{ html: string; url: URL }> {
  let url = new URL(start);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: {
        // A browser-like request: many shops refuse anything else.
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (!res.ok) throw new PreviewError("The store didn't let us read that page.");
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("html")) throw new PreviewError("That link isn't a web page.");
    const reader = res.body?.getReader();
    if (!reader) throw new PreviewError("The page was empty.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    void reader.cancel().catch(() => {});
    return { html: new TextDecoder().decode(Buffer.concat(chunks)), url };
  }
  throw new PreviewError("That link redirects too many times.");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

/** Every <meta> tag's property/name → content, first one wins. */
function metaTags(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
    const key = attr("property") ?? attr("name") ?? attr("itemprop");
    const content = attr("content");
    if (!key || !content) continue;
    const k = (key[2] ?? key[3]).toLowerCase();
    if (!out.has(k)) out.set(k, decode(content[2] ?? content[3]));
  }
  return out;
}

type Json = Record<string, unknown>;

/** The first schema.org Product in the page's JSON-LD, if any. */
function jsonLdProduct(html: string): Json | null {
  const scripts = html.match(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ?? [];
  const found: Json[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const o = node as Json;
    const type = o["@type"];
    if (type === "Product" || (Array.isArray(type) && type.includes("Product"))) found.push(o);
    if (o["@graph"]) walk(o["@graph"]);
  };
  for (const s of scripts) {
    try {
      walk(JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/gi, "")));
    } catch {
      // Ignore broken JSON-LD.
    }
  }
  return found[0] ?? null;
}

const asString = (v: unknown): string | null => {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return asString(v[0]);
  if (v && typeof v === "object") return asString((v as Json).url ?? (v as Json).contentUrl);
  return null;
};

/** "₱1,299.00", "1299", 1299 → 1299. */
function toPrice(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/[^\d.,]/g, "");
  // "1.299,00" (comma decimals) vs "1,299.00".
  const normalized = /,\d{1,2}$/.test(cleaned) ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
  const n = Number(normalized);
  return normalized && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export async function previewLink(link: string): Promise<LinkPreview> {
  const { html, url } = await fetchHtml(link);
  const meta = metaTags(html);
  const product = jsonLdProduct(html);
  const offers = product?.offers;
  const offer = (Array.isArray(offers) ? offers[0] : offers) as Json | undefined;

  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const title =
    asString(product?.name) ??
    meta.get("og:title") ??
    meta.get("twitter:title") ??
    (titleTag ? decode(titleTag) : null);

  const rawImage = asString(product?.image) ?? meta.get("og:image") ?? meta.get("og:image:url") ?? meta.get("twitter:image");
  let image: string | null = null;
  if (rawImage) {
    try {
      const u = new URL(rawImage, url);
      if (u.protocol === "https:" || u.protocol === "http:") image = u.toString();
    } catch {
      // Ignore a broken image link.
    }
  }

  const price =
    toPrice(offer?.price ?? offer?.lowPrice) ??
    toPrice(meta.get("product:price:amount")) ??
    toPrice(meta.get("og:price:amount")) ??
    toPrice(meta.get("price"));
  const currency =
    asString(offer?.priceCurrency) ??
    meta.get("product:price:currency") ??
    meta.get("og:price:currency") ??
    meta.get("pricecurrency") ??
    null;

  return {
    title: title ? decode(title).slice(0, 200) : null,
    image: image && image.length <= 2000 ? image : null,
    price,
    currency: currency && /^[A-Z]{3}$/i.test(currency) ? currency.toUpperCase() : null,
  };
}
