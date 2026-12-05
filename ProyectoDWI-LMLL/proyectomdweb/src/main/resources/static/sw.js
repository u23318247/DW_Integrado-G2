// Service worker RETIRADO.
// Las vistas Thymeleaf registraban un service worker (PWA) en /sw.js. La tienda ahora es la SPA
// Angular y ese worker podía servir respuestas antiguas en cache. Este archivo solo existe para que
// los navegadores que ya lo tenían instalado lo reemplacen por esta versión, que borra su cache y se
// desregistra sola. La SPA no registra ningún service worker.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const claves = await caches.keys();
    await Promise.all(claves.map((clave) => caches.delete(clave)));
    await self.registration.unregister();
    const ventanas = await self.clients.matchAll({ type: 'window' });
    ventanas.forEach((ventana) => ventana.navigate(ventana.url));
  })());
});
