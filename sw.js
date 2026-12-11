// Service worker: el teórico y el juego siguen funcionando sin conexión.
//
// - Código y datos (navegación, JS, CSS, JSON): RED PRIMERO. Si la red
//   responde, se usa; si falla o da un error del servidor (5xx), se usa la
//   copia guardada. Si la página responde antes del tope, llega lo último.
// - La copia es siempre de una sola versión: se guarda entera al instalar y
//   nada de lo que llega después la toca. Los imports entre módulos no llevan
//   ?v y mezclar un módulo nuevo con uno viejo rompe el enlace de exports. Para
//   renovarla no hay que versionar nada a mano: preparar-publicacion.mjs le
//   pone a VERSION_ARMAZON la huella de lo que se guarda, y si cambió, el
//   navegador instala la copia nueva, que rige al cerrar las pestañas del sitio.
// - Solo la navegación tiene tope (TOPE_RED_MS). Si la página sale de la
//   copia, el resto de esa carga también, para no mezclar versiones.
// - Imágenes (img/): CACHÉ PRIMERO. Cada señal queda guardada la primera
//   vez que se ve (o con "Guardar las señales…" del pie). Si falta la copia,
//   se pide con cache: 'no-cache', para no guardar la versión vieja que el
//   navegador tenga en su caché HTTP (el _headers de Cloudflare deja img/ un
//   día y más; ver herramientas/encabezados.mjs).
// - Las páginas por nivel (/juego/cochera/, también sin la barra final), que
//   existen para compartirlas, no se guardan: se va directo al nivel adentro
//   del juego, que sí está guardado.
// - Solo GET del mismo origen y respuestas 200; la copia se guarda sin ?v.
//
// Si se corrige una imagen conservando su nombre, subir VERSION_IMAGENES.
// Apagado de emergencia: ver "Interruptor de apagado" en CLAUDE.md.
'use strict';

const VERSION_ARMAZON = 1;   // al publicar, '1-<huella de la copia>'
const VERSION_IMAGENES = 1;
// Desde la mudanza a sacaelregistro.com.ar (2026-12): en el dominio viejo las
// cachés se llamaban examen-conducir-* (las borra dominio-viejo/sw.js).
const PREFIJO = 'sacaelregistro-';
const ARMAZON = `${PREFIJO}armazon-v${VERSION_ARMAZON}`;
const IMAGENES = `${PREFIJO}imagenes-v${VERSION_IMAGENES}`;
const TOPE_RED_MS = 3500;

// Lo que hace falta para abrir el sitio sin conexión. test/test-offline.mjs
// comprueba que coincida con las dos páginas, los módulos que importan, los
// JSON de data/ y los íconos del manifest.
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
  'juego/',
  'juego/css/juego.css',
  'juego/js/almacen.js',
  'juego/js/demostracion.js',
  'juego/js/dibujo.js',
  'juego/js/entrada.js',
  'juego/js/fisica.js',
  'juego/js/geometria.js',
  'juego/js/niveles.js',
  'juego/js/partida.js',
  'juego/js/principal.js',
  'juego/js/soluciones.js',
  'juego/js/sonido.js',
  'manifest.webmanifest',
];

const base = self.registration.scope;
const dirImagenes = new URL('img/', base).href;
const juegoSinBarra = new URL('juego', base).href;
// Con la barra final o sin ella: sin ella, la red la manda a la dirección con la barra, y sin
// conexión no habría nadie que lo hiciera. Las carpetas del juego no son niveles, con barra o sin.
const PAGINA_DE_NIVEL = /^juego\/(?!(?:css|js|img)(?:\/|$))([a-z0-9-]+)\/?$/;

// Clave sin ?v, # ni index.html: una sola copia por archivo.
function clave(url) {
  const u = new URL(url);
  return u.origin + u.pathname.replace(/\/index\.html$/, '/');
}

// /juego/cochera/?r=x → /juego/?r=x#/cochera (vacío si no es la página de un nivel).
function rutaEnElJuego(url) {
  const [, nivel] = clave(url).slice(base.length).match(PAGINA_DE_NIVEL) || [];
  return nivel ? `${base}juego/${url.search}${url.hash || `#/${nivel}`}` : '';
}

function guardable(res) {
  return res && res.status === 200 && res.type === 'basic';
}

// 'no-cache': lo último del servidor, sin volver a bajar lo que no cambió.
// Sin skipWaiting: si la versión nueva reemplazara a la anterior en plena carga,
// la página sería de una y sus módulos de la otra.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(ARMAZON)
    .then(cache => cache.addAll(PRECACHE.map(ruta => new Request(new URL(ruta, base).href, { cache: 'no-cache' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(nombres => Promise.all(nombres
      .filter(n => n.startsWith(PREFIJO) && n !== ARMAZON && n !== IMAGENES)
      .map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Una página sin copia no se reemplaza por la portada: sus rutas relativas no
// andan en otra carpeta.
function desdeCache(request) {
  return caches.match(clave(request.url), { ignoreSearch: true });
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
  const red = fetch(request);
  return new Promise(resolver => {
    let listo = false;
    // Se responde una sola vez.
    const responder = (res, deLaCopia) => {
      if (!res || listo) return;
      listo = true;
      if (deLaCopia && navegacion && event.resultingClientId) cargasDesdeCopia.add(event.resultingClientId);
      resolver(res);
    };
    // Sin copia ni alternativa (al vencer el tope) se sigue esperando la red.
    const copiaO = alternativa => desdeCache(request).then(res => responder(res || alternativa, !!res));
    // Sin tope para JS, CSS y JSON: si tardan, se espera (como sin service worker).
    const espera = navegacion ? setTimeout(() => { copiaO(null); }, TOPE_RED_MS) : null;
    red.then(res => {
      clearTimeout(espera);
      if (res.status >= 500) copiaO(res); // caída del servidor: mejor la copia
      else responder(res, false);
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
  // /juego, sin la barra final: a /juego/, como el servidor, pero también sin conexión.
  if (clave(request.url) === juegoSinBarra) {
    event.respondWith(Response.redirect(`${juegoSinBarra}/${url.search}`));
    return;
  }
  const enElJuego = request.mode === 'navigate' && rutaEnElJuego(url);
  if (enElJuego) {
    event.respondWith(Response.redirect(enElJuego));
    return;
  }
  event.respondWith(url.href.startsWith(dirImagenes) ? cachePrimero(event) : redPrimero(event));
});
