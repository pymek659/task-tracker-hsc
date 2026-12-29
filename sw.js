/* Orbit service worker: offline shell + notifications.
   Pages and scripts are fetched fresh when online, and served from the cache when offline. */
const CACHE = "orbit-v11";
const SHELL = [
  "./", "./index.html", "./auth.html", "./app.html", "./manifest.webmanifest",
  "./assets/orbit.css?v=11", "./assets/app.css?v=11", "./assets/app.js?v=11", "./assets/life-plus.js?v=11",
  "./assets/finance.js?v=11", "./assets/notify.js?v=11", "./assets/glass.js?v=11",
  "./assets/favicon.svg", "./assets/icons/icon-192.png", "./assets/icons/icon-512.png", "./assets/icons/badge-96.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const staticCdn = url.hostname === "www.gstatic.com" || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!sameOrigin && !staticCdn) return;            // never touch Firebase/Firestore traffic
  if (staticCdn) {                                  // versioned libraries and fonts: cache first
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith(fetch(req).then(res => {            // our own files: network first
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: req.mode === "navigate" }).then(hit => hit || caches.match("./app.html"))));
});

/* Push from the reminder sender */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: "Orbit", body: e.data ? e.data.text() : "" }; }
  const badge = typeof d.badge === "number" && "setAppBadge" in self.navigator
    ? (d.badge > 0 ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge()).catch(() => {})
    : Promise.resolve();
  e.waitUntil(badge.then(() => self.registration.showNotification(d.title || "Orbit", {
    body: d.body || "", tag: d.tag || undefined, data: { url: d.url || "./app.html" },
    icon: "assets/icons/icon-192.png", badge: "assets/icons/badge-96.png", renotify: false
  })));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "./app.html", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope)) { c.focus(); if ("navigate" in c) c.navigate(target); return; } }
    return self.clients.openWindow(target);
  }));
});
