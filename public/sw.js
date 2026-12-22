/*
 * todaze service worker: opens the app without a connection.
 *
 * It keeps the app itself (pages, scripts, styles, fonts) and pictures. The
 * person's data is not here: that's in IndexedDB (see src/lib/offline). The
 * pages hold no personal data, so nothing private is cached.
 *
 * Pages come from the network when it answers, and from the device when it
 * doesn't. All pages and files of a version are saved together, so the saved
 * copy always fits together.
 */

const PAGES = "todaze-pages";
const FILES = "todaze-files";
const IMAGES = "todaze-images";
const MAX_IMAGES = 60;
/** On a weak connection, open the saved page after this long. */
const PATIENCE_MS = 3500;

const ROUTES = ["/today", "/inbox", "/projects", "/habits", "/habits/overview", "/recurring", "/search", "/wishlist", "/settings"];
/** Pages with an id in the address are saved once, with this id swapped for the real one when opened. */
const ANY_ID = "00000000-0000-4000-8000-000000000000";
const WITH_ID = /^\/(projects|habits)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  const keep = [PAGES, FILES, IMAGES];
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("todaze-") && !keep.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "save-app") event.waitUntil(saveApp().catch(() => {}));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    if (request.destination === "image" && url.protocol === "https:") event.respondWith(image(event));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(file(event));
  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") return event.respondWith(file(event));

  const kind = request.mode === "navigate" ? "html" : request.headers.get("RSC") === "1" ? "rsc" : null;
  if (!kind) return;
  // Next asks for parts of a page this way. Those aren't saved.
  if (request.headers.has("Next-Router-Segment-Prefetch")) return;
  event.respondWith(page(request, url.pathname.replace(/(.)\/$/, "$1"), kind));
});

// --- Pages -------------------------------------------------------------------

const pageKey = (kind, path) => `${self.location.origin}/__saved/${kind}${path}`;

async function savedPage(kind, path) {
  const cache = await caches.open(PAGES);
  const id = WITH_ID.exec(path);
  if (!id) return cache.match(pageKey(kind, path));
  const shell = await cache.match(pageKey(kind, `/${id[1]}/${ANY_ID}`));
  if (!shell) return undefined;
  const body = (await shell.text()).replaceAll(ANY_ID, id[2]);
  return new Response(body, { headers: { "Content-Type": shell.headers.get("Content-Type") ?? "text/html" } });
}

async function page(request, path, kind) {
  const network = fetch(request);
  network.catch(() => {});
  try {
    const slow = new Promise((resolve) => setTimeout(() => resolve(null), PATIENCE_MS));
    const res = await Promise.race([network, slow]);
    if (res && res.status < 500) return res;
    return (await savedPage(kind, path)) ?? (await network);
  } catch {
    const saved = await savedPage(kind, path);
    if (saved) return saved;
    // No saved copy: Next then loads the whole page, which lands below.
    if (kind === "rsc") return Response.error();
    const known = await savedPage("html", "/today");
    if (known && !/^\/(login|auth|api)(\/|$)/.test(path)) return Response.redirect("/today", 302);
    return offlinePage();
  }
}

function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Offline · todaze</title><style>body{margin:0;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;text-align:center;font:15px/1.6 ui-sans-serif,system-ui,sans-serif;color:#000}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 20px;color:#3d3d3d}a{color:#fff;background:#191919;border-radius:8px;padding:10px 16px;text-decoration:none;font-weight:500}</style></head><body><h1>You're offline</h1><p>This page needs the internet.</p><a href="/today">Open todaze</a></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

// --- Files -------------------------------------------------------------------

/** The same file can be asked for with or without %28 style characters or ?dpl=. */
const fileKey = (href) => self.location.origin + decodeURIComponent(new URL(href, self.location.origin).pathname);

/** File names hold a hash of their contents, so a saved one is never out of date. */
async function file(event) {
  const key = fileKey(event.request.url);
  const saved = await caches.match(key, { cacheName: FILES, ignoreVary: true });
  if (saved) return saved;
  const res = await fetch(event.request);
  if (res.ok) {
    const copy = res.clone();
    event.waitUntil(caches.open(FILES).then((c) => c.put(key, copy)));
  }
  return res;
}

// --- Pictures ----------------------------------------------------------------

async function image(event) {
  const { request } = event;
  const cache = await caches.open(IMAGES);
  const saved = await cache.match(request.url, { ignoreVary: true });
  if (saved) return saved;
  // Our own pictures allow a normal request, which takes far less space to save.
  const open = /\/storage\/v1\/object\/public\/|\.googleusercontent\.com\//.test(request.url);
  const res = open
    ? await fetch(request.url, { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" }).catch(() => fetch(request))
    : await fetch(request);
  if (res.ok || res.type === "opaque") {
    const copy = res.clone();
    event.waitUntil(
      cache
        .put(request.url, copy)
        .then(() => cache.keys())
        .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_IMAGES)).map((k) => cache.delete(k))))
        .catch(() => {}),
    );
  }
  return res;
}

// --- Saving the app for offline use --------------------------------------------

const BUILD_KEY = `${self.location.origin}/__saved/build`;
let saving = null;

function saveApp() {
  saving ??= save().finally(() => (saving = null));
  return saving;
}

async function load(path, kind) {
  const res = await fetch(path, { cache: "no-store", credentials: "same-origin", headers: kind === "rsc" ? { RSC: "1" } : {} });
  // Redirected means signed out: keep what's already saved.
  if (!res.ok || res.redirected) throw new Error(`Couldn't save ${path}`);
  return { path, kind, type: res.headers.get("Content-Type"), body: await res.text() };
}

/** Scripts and styles a page needs. */
function filesIn(text) {
  const found = text.match(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\\\s?&]+\.(?:js|css|woff2?)/g) ?? [];
  return found.map((f) => (f.startsWith("/_next/") ? f : `/_next/${f}`));
}

async function save() {
  const pages = await caches.open(PAGES);
  const files = await caches.open(FILES);

  const first = await load("/today", "html");
  const build = [...new Set(filesIn(first.body))].sort().join("\n");
  const have = await pages.match(BUILD_KEY);
  if (have && (await have.text()) === build) return;

  const paths = [...ROUTES, `/projects/${ANY_ID}`, `/habits/${ANY_ID}`];
  const loaded = await Promise.all(paths.flatMap((p) => [p === "/today" ? first : load(p, "html"), load(p, "rsc")]));

  const wanted = new Map();
  const want = (href) => wanted.set(fileKey(href), href);
  loaded.forEach((p) => filesIn(p.body).forEach(want));
  want("/manifest.webmanifest");
  const get = async (key, href) => {
    const saved = await files.match(key);
    if (saved) return saved;
    const res = await fetch(href);
    if (!res.ok) throw new Error(`Couldn't save ${href}`);
    await files.put(key, res.clone());
    return res;
  };
  for (const [key, href] of [...wanted]) {
    const res = await get(key, href);
    if (!href.endsWith(".css")) continue;
    // Fonts are named inside the styles.
    for (const [, ref] of (await res.text()).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (ref.startsWith("data:")) continue;
      const font = new URL(ref, new URL(href, self.location.origin)).href;
      want(font);
      await get(fileKey(font), font);
    }
  }

  // Every file is here: switch the saved pages to this version.
  for (const p of loaded) await pages.put(pageKey(p.kind, p.path), new Response(p.body, { headers: { "Content-Type": p.type } }));
  await pages.put(BUILD_KEY, new Response(build));
  for (const req of await files.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/_next/static/") && !wanted.has(fileKey(req.url))) await files.delete(req);
  }
}
