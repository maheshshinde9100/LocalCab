self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open("cab-v1")
      .then((c) => c.add("/offline.html"))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (
    e.request.mode === "navigate" &&
    new URL(e.request.url).origin === location.origin &&
    !new URL(e.request.url).pathname.startsWith("/track/")
  )
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
