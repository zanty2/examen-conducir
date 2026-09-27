// Service worker: la práctica sigue funcionando sin conexión.
//
// - Código y datos (navegación, JS, CSS, JSON): RED PRIMERO. Si la red
//   responde, se usa y se actualiza la copia; si falla o tarda más de
//   TOPE_RED_MS, se usa la copia guardada. Así no hay que versionar nada
//   para publicar: con conexión, siempre llega lo último.
// - Imágenes (img/): CACHÉ PRIMERO. Cada señal queda guardada la primera
//   vez que se ve (o con "Guardar las señales…" del pie).
// - Solo GET del mismo origen y respuestas 200; la copia se guarda sin ?v.
//
// Si se corrige una imagen conservando su nombre, subir VERSION_IMAGENES.
// Apagado de emergencia: ver "Interruptor de apagado" en CLAUDE.md.
'use strict';

const VERSION_ARMAZON = 1;
const VERSION_IMAGENES = 1;
const PREFIJO = 'examen-conducir-';
const ARMAZON = `${PREFIJO}armazon-v${VERSION_ARMAZON}`;
const IMAGENES = `${PREFIJO}imagenes-v${VERSION_IMAGENES}`;
const TOPE_RED_MS = 3500;

// Lo que hace falta para abrir la app sin conexión. test/test-offline.mjs
// comprueba que coincida con index.html, el grafo de imports de js/app.js,
// los JSON de data/ y los íconos del manifest.
const PRECACHE = [
  './',
  'css/styles.css',
  'data/estacionamiento.json',
  'data/preguntas.json',
  'data/senales.json',
  'img/iconos/apple-touch-icon.png',
  'img/iconos/favicon-32.png',
  'img/iconos/icono-192.png',
  'img/iconos/icono-512.png',
  'img/iconos/icono-maskable-512.png',
  'img/volante.png',
  'js/app.js',
  'js/data.js',
  'js/dom.js',
  'js/estacionamiento/config.js',
  'js/estacionamiento/dibujo.js',
  'js/estacionamiento/escenarios.js',
  'js/estacionamiento/evaluacion.js',
  'js/estacionamiento/fisica.js',
  'js/estacionamiento/fotogramas-guia.js',
  'js/estacionamiento/guia.js',
  'js/estacionamiento/simulador.js',
  'js/estacionamiento/teoria.js',
  'js/progreso.js',
  'js/quiz.js',
  'js/repaso.js',
  'js/ruta.js',
  'js/tema.js',
  'manifest.webmanifest',
];

const base = self.registration.scope;
const dirImagenes = new URL('img/', base).href;

// Clave sin ?v ni #: una sola copia por archivo.
function clave(url) {
  const u = new URL(url);
  return u.origin + u.pathname;
}

function guardable(res) {
  return res && res.status === 200 && res.type === 'basic';
}

self.addEventListener('install', event => {
  event.waitUntil(caches.open(ARMAZON)
    .then(cache => cache.addAll(PRECACHE.map(ruta => new Request(new URL(ruta, base).href, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(nombres => Promise.all(nombres
      .filter(n => n.startsWith(PREFIJO) && n !== ARMAZON && n !== IMAGENES)
      .map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

function desdeCache(request) {
  return caches.match(clave(request.url), { ignoreSearch: true }).then(res => {
    if (res || request.mode !== 'navigate') return res;
    return caches.match(base, { ignoreSearch: true }); // p. ej. /index.html → la copia de ./
  });
}

function redPrimero(event) {
  const request = event.request;
  let terminar;
  event.waitUntil(new Promise(resolver => { terminar = resolver; }));
  const red = fetch(request).then(res => {
    if (guardable(res)) {
      const copia = res.clone();
      caches.open(ARMAZON).then(cache => cache.put(clave(request.url), copia)).then(terminar, terminar);
    } else {
      terminar();
    }
    return res;
  }, err => {
    terminar();
    throw err;
  });
  return new Promise(resolver => {
    let listo = false;
    const responder = res => {
      if (res && !listo) {
        listo = true;
        resolver(res);
      }
    };
    const espera = setTimeout(() => { desdeCache(request).then(responder); }, TOPE_RED_MS);
    red.then(res => {
      clearTimeout(espera);
      responder(res);
    }, () => {
      clearTimeout(espera);
      desdeCache(request).then(res => responder(res || Response.error()));
    });
  });
}

function cachePrimero(event) {
  const request = event.request;
  return caches.match(clave(request.url), { ignoreSearch: true }).then(guardada => guardada || fetch(request).then(res => {
    if (guardable(res)) {
      const copia = res.clone();
      event.waitUntil(caches.open(IMAGENES).then(cache => cache.put(clave(request.url), copia)));
    }
    return res;
  }));
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.headers.has('range')) return;
  event.respondWith(url.href.startsWith(dirImagenes) ? cachePrimero(event) : redPrimero(event));
});
