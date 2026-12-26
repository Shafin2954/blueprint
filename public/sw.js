// Blueprint service worker: makes the app open offline and install as an app.
// Pages: network first (so updates arrive), falling back to the cached copy.
// Hashed build assets and icons: cache first (they never change under the same URL).
const VERSION = "v2";
const CACHE = `blueprint-${VERSION}`;
const scope = new URL(self.registration.scope);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([scope.pathname])).then(() => self.skipWaiting()));
});

// The page lists what it already loaded before this worker existed (its JS and CSS),
// so a single online visit is enough for the app to open offline.
self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || msg.type !== "precache" || !Array.isArray(msg.urls)) return;
  const urls = msg.urls.filter((u) => {
    try {
      const url = new URL(u);
      return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
    } catch {
      return false;
    }
  });
  // Cache what this page uses, then drop build files from older versions it no longer needs
  // (they're hashed, so each deploy would otherwise leave its whole build behind).
  const keep = new Set(urls.map((u) => new URL(u).pathname));
  event.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await Promise.all(urls.map((u) => c.add(u).catch(() => {})));
      for (const req of await c.keys()) {
        const path = new URL(req.url).pathname;
        if (path.includes("/_next/static/chunks/") && !keep.has(path)) await c.delete(req);
      }
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("blueprint-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  // The on-device sorter keeps its own copy of these big files.
  if (/\/sorter\/(?!worker\.mjs)/.test(url.pathname)) return;

  const put = (res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  };

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then(put)
        .catch(() => caches.match(req).then((r) => r || caches.match(scope.pathname))),
    );
    return;
  }

  if (url.pathname.includes("/_next/static/") || url.pathname.includes("/icons/")) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(put)));
    return;
  }

  // Everything else (RSC payloads, manifest…): network, then cache.
  event.respondWith(fetch(req).then(put).catch(() => caches.match(req)));
});
