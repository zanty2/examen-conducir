// Service worker: la práctica sigue funcionando sin conexión.
//
// - Código y datos (navegación, JS, CSS, JSON): RED PRIMERO. Si la red
//   responde, se usa y se actualiza la copia; si falla o da un error del
//   servidor (5xx), se usa la copia guardada. Así no hay que versionar nada
//   para publicar: si la página responde antes del tope, llega lo último.
// - Solo la navegación tiene tope (TOPE_RED_MS). Si la página sale de la
//   copia, el resto de esa carga también: los imports entre módulos no llevan
//   ?v y mezclar un módulo nuevo con uno viejo rompe el enlace de exports. Por
//   lo mismo, la respuesta tardía de esa página no se guarda: la versión nueva
//   llega entera en la próxima visita con buena conexión.
// - Imágenes (img/): CACHÉ PRIMERO. Cada señal queda guardada la primera
//   vez que se ve (o con "Guardar las señales…" del pie). Si falta la copia,
//   se pide con cache: 'no-cache', para no guardar la versión vieja que el
//   navegador tenga en su caché HTTP (el _headers de Cloudflare deja img/ un
//   día y más; ver herramientas/encabezados.mjs).
// - Solo GET del mismo origen y respuestas 200; la copia se guarda sin ?v.
//
// Si se corrige una imagen conservando su nombre, subir VERSION_IMAGENES.
// Apagado de emergencia: ver "Interruptor de apagado" en CLAUDE.md.
'use strict';

const VERSION_ARMAZON = 1;
const VERSION_IMAGENES = 1;
// Desde la mudanza a sacaelregistro.com.ar (2026-12): en el dominio viejo las
// cachés se llamaban examen-conducir-* (las borra dominio-viejo/sw.js).
const PREFIJO = 'sacaelregistro-';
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
  'data/explicaciones.json',
  'data/preguntas.json',
  'data/senales.json',
  'fuentes/bricolage-grotesque.woff2',
  'img/iconos/apple-touch-icon.png',
  'img/iconos/favicon-32.png',
  'img/iconos/icono-192.png',
  'img/iconos/icono-512.png',
  'img/iconos/icono-maskable-512.png',
  'img/volante-96.png',
  'js/app.js',
  'js/aviso-carga.js',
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
  'js/iconos.js',
  'js/medicion.js',
  'js/progreso.js',
  'js/quiz.js',
  'js/repaso.js',
  'js/ruta.js',
  'js/tema-inicial.js',
  'js/tema.js',
  'js/traspaso.js',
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

// Clientes (pestañas) cuya página salió de la copia guardada: sus JS, CSS y
// JSON también salen de la copia, para que la carga sea de una sola versión.
const cargasDesdeCopia = new Set();

function redPrimero(event) {
  const request = event.request;
  const navegacion = request.mode === 'navigate';
  if (!navegacion && event.clientId && cargasDesdeCopia.has(event.clientId)) {
    return desdeCache(request).then(res => res || fetch(request));
  }
  let terminar;
  event.waitUntil(new Promise(resolver => { terminar = resolver; }));
  const red = fetch(request);
  return new Promise(resolver => {
    let listo = false;
    // Se responde una sola vez. La copia se actualiza solo con la respuesta
    // de la red que se usó: si la página ya salió de la copia, una respuesta
    // tardía no se guarda (dejaría un index.html nuevo junto a módulos viejos).
    const responder = (res, deLaCopia) => {
      if (!res || listo) return false;
      listo = true;
      if (deLaCopia && navegacion && event.resultingClientId) cargasDesdeCopia.add(event.resultingClientId);
      if (!deLaCopia && guardable(res)) {
        const copia = res.clone();
        caches.open(ARMAZON).then(cache => cache.put(clave(request.url), copia)).then(terminar, terminar);
      } else {
        terminar();
      }
      resolver(res);
      return true;
    };
    const copiaO = alternativa => desdeCache(request).then(res => {
      if (responder(res, true) || !alternativa) return; // sin copia al vencer el tope: se sigue esperando la red
      if (!responder(alternativa, false)) terminar();
    });
    // Sin tope para JS, CSS y JSON: si tardan, se espera (como sin service worker).
    const espera = navegacion ? setTimeout(() => { copiaO(null); }, TOPE_RED_MS) : null;
    red.then(res => {
      clearTimeout(espera);
      if (res.status >= 500) copiaO(res); // caída del servidor: mejor la copia
      else if (!responder(res, false)) terminar();
    }, () => {
      clearTimeout(espera);
      copiaO(Response.error());
    });
  });
}

function cachePrimero(event) {
  const request = event.request;
  return caches.match(clave(request.url), { ignoreSearch: true }).then(guardada => guardada || fetch(request, { cache: 'no-cache' }).then(res => {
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
