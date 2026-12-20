const CACHE_NAME = "media-tracker-v2.0.12-hybrid";
const IMAGE_CACHE_NAME = "media-tracker-images-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=2.0.12",
  "./script.js?v=2.0.10",
  "./appearance.js?v=1",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key !== CACHE_NAME && key !== IMAGE_CACHE_NAME).map((key) => caches.delete(key))
  )));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);

  if (url.origin !== location.origin) {
    if (event.request.destination === "image") {
      event.respondWith(caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        try {
          const response = await fetch(event.request);
          if (response && (response.ok || response.type === "opaque")) cache.put(event.request, response.clone());
          return response;
        } catch { return cached || Response.error(); }
      }));
    }
    return;
  }

  event.respondWith(fetch(event.request).then((response) => {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
    return response;
  }).catch(() => caches.match(event.request)));
});
