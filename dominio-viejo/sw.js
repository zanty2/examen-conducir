// Service worker del dominio viejo (examen-conducir.vercel.app) desde la mudanza a
// sacaelregistro.com.ar. Reemplaza al que guardaba la app sin conexión: borra sus
// cachés (examen-conducir-*) y se desregistra. Es el «interruptor de apagado» de
// CLAUDE.md. Tiene que quedar en esta misma dirección (/sw.js) y no redirigir:
// el navegador busca acá la versión nueva y no sigue redirecciones para un
// service worker. Sin `fetch`: no intercepta nada.
'use strict';
const PREFIJO = 'examen-conducir-';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(nombres => Promise.all(nombres.filter(n => n.startsWith(PREFIJO)).map(n => caches.delete(n))))
    .then(() => self.registration.unregister()));
});
