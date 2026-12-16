const CACHE = "pageflow-v5";
const PRECACHE = [
  "/",
  "/index.html",
  "/css/app.css",
  "/js/app.js",
  "/js/db.js",
  "/js/parse.js",
  "/js/cover.js",
  "/js/backup.js",
  "/js/guide.js",
  "/js/fonts.js",
  "/manifest.webmanifest",
  "/apple-touch-icon.png",
  "/icons/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

const CDN_PREFIXES = [
  "https://esm.sh/",
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@",
  "https://cdn.jsdelivr.net/gh/justfont/open-huninn-font@",
  "https://cdn.jsdelivr.net/gh/ButTaiwan/genyo-font@",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/index.html")));
    return;
  }
  const url = req.url;
  const cacheable =
    url.startsWith(self.location.origin) || CDN_PREFIXES.some((p) => url.startsWith(p));
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetched = fetch(req)
        .then((res) => {
          if (res.ok && cacheable) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});
