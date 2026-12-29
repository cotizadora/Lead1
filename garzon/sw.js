/* Primero la red, para tener siempre la última versión; si no hay internet, la copia guardada. */
const COPIA = 'garzon-2';
const BASE = ['./', '../estilo.css?v=11', '../carta.js?v=11', '../qrcode.js', '../comun.js?v=11', '../equipo.js?v=11', '../admin.js?v=11', '../img/logo.webp', '../img/emblema.webp'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(COPIA).then(c => c.addAll(BASE))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(COPIA).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request).then(r => r || Response.error())));
});
