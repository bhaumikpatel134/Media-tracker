const CACHE_NAME = "media-tracker-v0.9.68";
const IMAGE_CACHE_NAME = "media-tracker-images-v1";
const FIREBASE_SDK = ["app", "auth", "firestore"].map(
  (name) => `https://www.gstatic.com/firebasejs/10.12.2/firebase-${name}.js`
);
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=0.9.68",
  "./script.js?v=0.9.68",
  "./appearance.js?v=0.9.68",
  "./manifest.json",
  "./logo.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-192.png",
  "./icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => Promise.all([
    cache.addAll(ASSETS).catch(() => {}),
    cache.addAll(FIREBASE_SDK).catch(() => {})
  ])));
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

  // Firebase SDK files are versioned and needed to start the app offline
  if (url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) {
    event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      }
      return response;
    })));
    return;
  }

  if (url.origin !== location.origin) {
    if (event.request.destination === "image") {
      // Never serve cached opaque responses to CORS canvas image requests
      if (event.request.mode === "cors") return;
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
    if (response && response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match(event.request)));
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
