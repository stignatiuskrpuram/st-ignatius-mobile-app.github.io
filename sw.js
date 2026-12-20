/* Service worker: app shell cache-first (versioned), data network-first.
   Admin pages and backend API calls are never cached. */
const VERSION = "pc-1.6.1";
const SHELL = ["./", "index.html", "css/app.css?v=1.6.1", "js/config.js?v=1.6.1", "js/icons.js?v=1.6.1", "js/art.js?v=1.6.1", "js/core.js?v=1.6.1", "js/app.js?v=1.6.1",
  "manifest.webmanifest", "assets/img/patron-hero.jpg", "assets/img/church-hero.jpg", "assets/img/icon-192.png", "assets/img/upi-qr-display.jpg", "assets/img/school-logo.png",
  "assets/fonts/crimson-pro-latin-600-normal.woff2", "assets/fonts/crimson-pro-latin-700-normal.woff2",
  "assets/fonts/source-sans-3-latin-400-normal.woff2", "assets/fonts/source-sans-3-latin-600-normal.woff2", "assets/fonts/source-sans-3-latin-700-normal.woff2",
  "assets/fonts/manjari-malayalam-400-normal.woff2", "assets/fonts/manjari-malayalam-700-normal.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.pathname.endsWith("admin.html") || u.pathname.includes("/js/admin") || u.pathname.includes("/css/admin")) return;   // never cache admin
  if (u.origin !== location.origin) return;                                     // backend API / external links: network only
  if (u.pathname.includes("/api") || u.searchParams.has("action")) return;      // same-origin API (local test server or proxy): never cached
  if (u.pathname.includes("/data/")) {                                          // data: network first, cache fallback
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) { const c = res.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); } return res; })));
});
