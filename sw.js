const SHELL_CACHE = "dolomiti-viewer-shell-v9";
const TILE_CACHE = "dolomiti-viewer-tiles-v2";

const SHELL_ASSETS = ["./", "./index.html"];
const OPTIONAL_ASSETS = ["./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then(async (cache) => {
        await cache.addAll(SHELL_ASSETS).catch(() => {});
        await Promise.all(OPTIONAL_ASSETS.map((a) => cache.add(a).catch(() => {})));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== TILE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "FLUSH_SHELL_CACHE") {
    event.waitUntil(
      caches.delete(SHELL_CACHE).then(() => self.skipWaiting())
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Cache visited & preloaded vector/DEM/raster map tiles, TileJSON & fonts for offline mountain use
  if (
    url.hostname.includes("openfreemap.org") ||
    url.hostname.includes("elevation-tiles-prod") ||
    url.hostname.includes("arcgisonline.com") ||
    url.hostname.includes("opentopomap.org") ||
    url.hostname.includes("openstreetmap.org")
  ) {
    event.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreVary: true });
        if (cached) return cached;
        try {
          const resp = await fetch(req);
          if (resp.ok || resp.type === "opaque") {
            cache.put(req, resp.clone());
          }
          return resp;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // App shell: network-first for navigation/assets with cache fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        try {
          const resp = await fetch(req);
          if (resp.ok) {
            cache.put(req, resp.clone());
          }
          return resp;
        } catch {
          return (
            (await cache.match(req, { ignoreSearch: true })) ||
            (await cache.match("./index.html")) ||
            Response.error()
          );
        }
      })
    );
  }
});
