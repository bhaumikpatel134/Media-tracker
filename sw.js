const CACHE_NAME = "media-tracker-v2.0.9e";
const IMAGE_CACHE_NAME = "media-tracker-images-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=2.0.9e",
  "./script.js?v=2.0.9e",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== IMAGE_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);

  if (url.origin !== location.origin) {
    if (event.request.destination === "image") {
      event.respondWith(
        caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
          const cached = await cache.match(event.request);
          if (cached) return cached;
          try {
            const res = await fetch(event.request);
            if (res && (res.ok || res.type === "opaque")) {
              cache.put(event.request, res.clone());
            }
            return res;
          } catch {
            return cached || Response.error();
          }
        })
      );
    }
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
