/*
  EB Staff Hub service worker.
  Caches only the app's static files (scripts, styles, fonts, icons) so it opens fast
  and can be installed. Client data is never cached: every Supabase request goes to the network.
*/
const CACHE = "eb-hub-static-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isStatic =
    (sameOrigin && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/") || /\.(png|ico|svg|woff2?)$/.test(url.pathname))) ||
    url.hostname === "fonts.gstatic.com" ||
    url.hostname === "fonts.googleapis.com";
  if (!isStatic) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }),
  );
});
