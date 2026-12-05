/* GullyArc service worker. Caches ONLY same-origin static assets (shell, bundles, icons).
   Never caches: cross-origin requests (RPC, explorer, fonts API), /api/*, wallet or admin responses.
   Network config lives in the JS bundle, which is versioned by hashed filenames and the CACHE name below,
   so an old cached config cannot survive a deploy. */
const CACHE = "gullyarc-shell-v1";
const SHELL = ["/", "/favicon.svg", "/manifest.webmanifest", "/offline.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("/").then((r) => r || caches.match("/offline.html"))));
    return;
  }
  // hashed build assets and icons: cache-first
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
