/* CardioSense offline. What this keeps, and what it never keeps:
 *  - the site's own files (scripts, styles, fonts, the drawn heart, the light model, the atlas) are kept as they are fetched;
 *  - a page is fetched from the network first and kept for next time; offline, the kept copy opens, else /offline;
 *  - nothing from the reading server (another origin: readings, CardioBot, share links) and no shared page (/r/...) is ever
 *    kept: those are a person's health data, and the server is the only place they may come from.
 * A new version takes over at the next visit; old caches are removed then. */
const VERSION = "cs-2026-12-22";
const PAGES = `${VERSION}-pages`, FILES = `${VERSION}-files`;
const FIRST = ["/offline", "/", "/my-heart", "/learn", "/learn/playground", "/limits", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(FIRST)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const isFile = (u) => u.pathname.startsWith("/_next/static/") || /\.(?:js|css|woff2?|png|svg|webp|json|onnx|wasm|mjs)$/.test(u.pathname);
const isPrivate = (u) => u.pathname.startsWith("/r/") || u.pathname.startsWith("/api/");

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin || isPrivate(u)) return;
  if (r.mode === "navigate") {
    e.respondWith(
      fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(PAGES).then((c) => c.put(u.pathname, copy)); } return res; })
        .catch(async () => (await caches.match(u.pathname, { ignoreSearch: true })) || (await caches.match("/offline")) || Response.error()),
    );
    return;
  }
  if (isFile(u)) {
    e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then((res) => { if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(FILES).then((c) => c.put(r, copy)); } return res; })));
  }
});
