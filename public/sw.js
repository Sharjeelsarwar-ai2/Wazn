/* Wazn service worker — app shell precache + runtime cache.
   Quran Foundation content (via /api/quran proxy) is cached at most
   7 days per the Quran Foundation Developer Terms, then re-fetched. */
const SHELL = "wazn-shell-v2";
const RUNTIME = "wazn-runtime-v2";
const QF_CACHE = "wazn-qf-v1";
const QF_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // Developer Terms: cache ≤1 week
const SHELL_URLS = ["/", "/index.html", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== SHELL && k !== RUNTIME && k !== QF_CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // audio/fonts go straight to network

  // Quran Foundation content via proxy: cache-first while fresh (≤7 days),
  // then network refresh; stale copy only as offline fallback.
  if (url.pathname === "/api/quran") {
    event.respondWith(
      caches.open(QF_CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        const cachedAt = hit ? Number(hit.headers.get("x-wazn-cached-at") || 0) : 0;
        if (hit && Date.now() - cachedAt < QF_MAX_AGE_MS) return hit;
        try {
          const res = await fetch(request);
          if (res.ok) {
            const headers = new Headers(res.headers);
            headers.set("x-wazn-cached-at", String(Date.now()));
            const stamped = new Response(await res.clone().arrayBuffer(), {
              status: res.status, statusText: res.statusText, headers,
            });
            cache.put(request, stamped);
          }
          return res;
        } catch {
          if (hit) return hit; // offline: previously synced copy may be retained
          throw new Error("offline and no cached Quran data");
        }
      }),
    );
    return;
  }

  const isStatic = url.pathname.startsWith("/data/roots-") ||
    url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/");

  if (isStatic) {
    // cache-first: corpus roots + imagery are immutable, attributed assets
    event.respondWith(
      caches.open(RUNTIME).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      }),
    );
    return;
  }

  // app shell + built assets: stale-while-revalidate, SPA fallback offline
  event.respondWith(
    caches.open(SHELL).then(async (cache) => {
      const hit = await cache.match(request);
      const network = fetch(request)
        .then((res) => {
          if (res.ok) cache.put(request, res.clone());
          return res;
        })
        .catch(() => hit || (request.mode === "navigate" ? cache.match("/index.html") : undefined));
      return hit || network;
    }),
  );
});
