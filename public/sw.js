/* Browser-local offline support. No answers, backups or account requests enter a cache. */
const VERSION = "loopi-v7-20261123-complete-content";
const PAGE_CACHE = `${VERSION}-pages`;
const ASSET_CACHE = `${VERSION}-assets`;
const DATA_CACHE = `${VERSION}-catalog`;
const CURRENT_CACHES = [PAGE_CACHE, ASSET_CACHE, DATA_CACHE];
const CORE = ["/", "/manifest.webmanifest", "/icon.svg", "/brand/loopi-original.svg", "/brand/loopi-black.svg", "/brand/loopi-white.svg", "/icon-192.png", "/icon-512.png", "/data/catalog.json", "/data/knowledge.json"];

async function trimCache(name, limit) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
}

function isCacheable(response) {
  return response && response.ok && response.type === "basic" && !/no-store|private/i.test(response.headers.get("cache-control") || "");
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PAGE_CACHE);
    await Promise.allSettled(CORE.map(async (url) => {
      const response = await fetch(new Request(url, { cache: "reload" }));
      if (!isCacheable(response)) return;
      if (url === "/") {
        // Cache the exported page's startup bundles even on the first visit, before control begins.
        const html = await response.clone().text();
        const assetUrls = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
          .map((match) => new URL(match[1], self.location.origin))
          .filter((asset) => asset.origin === self.location.origin && asset.pathname.startsWith("/_next/static/"));
        const assets = await caches.open(ASSET_CACHE);
        await Promise.allSettled(assetUrls.map(async (asset) => {
          const result = await fetch(new Request(asset.href, { cache: "reload" }));
          if (isCacheable(result)) await assets.put(asset.href, result);
        }));
      }
      const destination = url.startsWith("/data/") ? await caches.open(DATA_CACHE) : cache;
      await destination.put(url, response);
    }));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("nhip-hoc-") && !CURRENT_CACHES.includes(name)).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function networkFirst(request, cacheName, fallbackUrl, limit) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(new Request(request, {cache: "no-cache"}));
    if (isCacheable(response)) {
      await cache.put(request, response.clone());
      await trimCache(cacheName, limit);
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl);
      if (fallback) return fallback;
    }
    return new Response("Nội dung này chưa được lưu ngoại tuyến. Hãy kết nối mạng rồi mở lại Loopi.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const updated = fetch(request).then(async (response) => {
    if (isCacheable(response)) {
      await cache.put(request, response.clone());
      await trimCache(ASSET_CACHE, 140);
    }
    return response;
  });
  if (cached) {
    event.waitUntil(updated.catch(() => undefined));
    return cached;
  }
  try { return await updated; }
  catch { return new Response("", { status: 503 }); }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (/\/(?:api|auth|oauth|account|login|logout)(?:\/|$)/i.test(url.pathname)) return;
  // App Router flight responses are not complete HTML documents and must never use the page cache.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGE_CACHE, "/", 12));
    return;
  }
  if (/^\/data\/.+\.json$/i.test(url.pathname)) {
    event.respondWith(networkFirst(request, DATA_CACHE, undefined, 12));
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || /\.(?:js|css|woff2?|svg|png|jpe?g|webp|ico|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, event));
  }
});
