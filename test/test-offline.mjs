// Sin conexión, instalable y compartir: cabeceras del sitio publicado (el
// `_headers` de Cloudflare), portada que no espera el banco, manifest de la app
// instalable, service worker (sw.js), aviso de conexión y vista previa al compartir
// (Open Graph, íconos, robots).
//
// Lo corre `node test/test.mjs` (que también frenan preparar-publicacion.mjs y el
// deploy de Vercel), y se puede correr solo con `node test/test-offline.mjs`.

import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, relative } from 'node:path';
import { Script, createContext, runInContext } from 'node:vm';
import { reglasEncabezados } from '../herramientas/encabezados.mjs';
import { DESTINO } from '../js/medicion.js';
import { NIVELES } from '../juego/js/niveles.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

let fallos = 0;
function check(cond, archivo, regla, detalle = '') {
  if (cond) return;
  console.error(`  ✘ [${archivo}] ${regla}${detalle ? ` — ${detalle}` : ''}`);
  fallos++;
}

const leer = ruta => readFileSync(join(raiz, ruta), 'utf8');

// Ancho y alto de un PNG (cabecera IHDR), o null si no es un PNG.
function tamanoPng(ruta) {
  const b = readFileSync(join(raiz, ruta));
  if (b.length < 24 || b.toString('latin1', 1, 4) !== 'PNG' || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
}

function pngDeTamano(ruta, ancho, alto, archivo, regla) {
  const ok = existsSync(join(raiz, ruta));
  check(ok, archivo, `${regla}: el archivo existe`, ruta);
  if (!ok) return;
  const t = tamanoPng(ruta);
  check(t && t.ancho === ancho && t.alto === alto, archivo, `${regla}: PNG de ${ancho}×${alto}`, t ? `${ruta} mide ${t.ancho}×${t.alto}` : `${ruta} no es PNG`);
}

// ------------------------------------------------- encabezados del sitio

// Valor de un encabezado en la regla de una ruta exacta del `_headers`, o null.
function cabecera(reglas, ruta, nombre) {
  const regla = reglas.find(([r]) => r === ruta);
  const par = regla && Object.entries(regla[1]).find(([k]) => k.toLowerCase() === nombre.toLowerCase());
  return par ? par[1] : null;
}

// Las cabeceras que tenía vercel.json cuando el sitio estaba en Vercel, ahora en el
// `_headers` de Cloudflare (herramientas/encabezados.mjs). La CSP y el formato se
// prueban en test-publicacion.mjs.
function probarEncabezados() {
  console.log('— _headers: cabeceras del sitio publicado —');
  const reglas = reglasEncabezados(DESTINO.host);
  check(reglas[0] && reglas[0][0] === '/*', '_headers', 'la primera regla es la de todo el sitio');
  check(cabecera(reglas, '/*', 'X-Content-Type-Options') === 'nosniff', '_headers', 'nosniff en todo el sitio');
  check(cabecera(reglas, '/*', 'Referrer-Policy') === 'strict-origin-when-cross-origin', '_headers', 'Referrer-Policy en todo el sitio');
  check(cabecera(reglas, '/*', 'X-Frame-Options') === 'DENY', '_headers', 'X-Frame-Options: DENY en todo el sitio');
  check(cabecera(reglas, '/*', 'Cache-Control') === null, '_headers', 'la regla global no fija Cache-Control (Cloudflare juntaría los valores con coma)');
  const js = cabecera(reglas, '/js/*', 'Cache-Control') || '';
  check(/max-age=0/.test(js) && /must-revalidate|no-cache/.test(js), '_headers', 'los módulos de /js/ se revalidan en cada carga');
  check(cabecera(reglas, '/img/*', 'Cache-Control') === 'public, max-age=86400, stale-while-revalidate=604800',
    '_headers', 'las imágenes se guardan un día y se revalidan en segundo plano una semana (sin immutable)');
  for (const ruta of ['/sw.js', '/manifest.webmanifest']) {
    check(/no-cache|max-age=0/.test(cabecera(reglas, ruta, 'Cache-Control') || ''), '_headers', `${ruta} se revalida en cada pedido (no-cache)`);
  }
}

// ------------------------------------------------------ portada sin datos

// Cuerpo de una función de nivel superior (hasta la próxima que empieza en columna 0).
function funcion(fuente, nombre) {
  const m = fuente.match(new RegExp(`\\n(?:async )?function ${nombre}\\(`));
  if (!m) return null;
  const fin = fuente.slice(m.index + 1).search(/\n(?:async )?function |\nconst |\nlet |\nwindow\./);
  return fuente.slice(m.index + 1, fin < 0 ? undefined : m.index + 1 + fin);
}

function probarPortadaSinDatos() {
  console.log('— Portada sin esperar el banco —');
  const app = leer('js/app.js');
  const navegar = funcion(app, 'navegar') || '';
  const inicio = funcion(app, 'vistaInicio') || '';
  const linea = funcion(app, 'lineaProgreso') || '';
  const precarga = funcion(app, 'precargarDatos') || '';
  const excluidas = (navegar.match(/necesitaDatos = !\[([^\]]*)\]\.includes\(vista\)/) || [, ''])[1].split(',').map(x => x.trim());
  check(['vistaInicio', 'vistaEstacionamiento', 'vistaSimulador'].every(v => excluidas.includes(v)), 'js/app.js',
    'la portada (y cualquier ruta desconocida, que cae en ella) y el estacionamiento no esperan cargarDatos()', `excluidas: ${excluidas.join(', ')}`);
  check(/if \(vista === vistaInicio && !datos\) precargarDatos\(turno\)/.test(navegar), 'js/app.js', 'desde la portada, el banco se precarga en segundo plano');
  check(/cargarDatos\(\)\.then\([^]*\.catch\(/.test(precarga) && !/await/.test(precarga), 'js/app.js', 'la precarga no bloquea y atrapa el error');
  check(/turno === turnoNavegacion/.test(precarga), 'js/app.js', 'la precarga solo toca la portada si no se navegó a otra pantalla');
  check(!/\brender\(/.test(precarga), 'js/app.js', 'la precarga no vuelve a dibujar la portada (no le roba el foco)');
  check(/<span data-progreso>/.test(linea) && !/vieja\.replaceWith\(/.test(precarga) && /previo\.replaceWith\(tramo\)/.test(precarga) && /vieja\.prepend\(tramo\)/.test(precarga),
    'js/app.js', 'la precarga cambia solo el tramo de datos ([data-progreso]): el enlace "Último resultado" no se recrea ni pierde el foco');
  check(/datos \? contarParaRepasar\(/.test(linea), 'js/app.js', 'sin banco, la línea de progreso no cuenta lo que queda para repasar');
  check(!/contarParaRepasar|cargarDatos|asegurarDatos/.test(inicio) && /lineaProgreso\(/.test(inicio), 'js/app.js', 'vistaInicio no usa el banco directamente');
}

// ------------------------------------------------------------- manifest

function probarManifest() {
  console.log('— Manifest de la app instalable —');
  let m;
  try {
    m = JSON.parse(leer('manifest.webmanifest'));
  } catch (err) {
    check(false, 'manifest.webmanifest', 'existe y es JSON válido', err.message);
    return;
  }
  check(m.name === 'Sacá el registro', 'manifest.webmanifest', 'name es la marca «Sacá el registro» (decisión del dueño, 10-12-2026)');
  check(typeof m.short_name === 'string' && m.short_name.length > 0 && m.short_name.length <= 12, 'manifest.webmanifest', 'short_name corto (≤ 12)', m.short_name);
  check(m.lang === 'es-AR', 'manifest.webmanifest', 'lang es-AR');
  check(m.start_url === './#/' && m.scope === './', 'manifest.webmanifest', 'start_url "./#/" y scope "./"');
  check(m.display === 'standalone', 'manifest.webmanifest', 'display standalone');
  const css = leer('css/styles.css');
  const token = nombre => (css.match(new RegExp(`:root \\{[^}]*?--${nombre}:\\s*(#[0-9a-f]{6})`, 'i')) || [])[1];
  check(m.background_color === token('fondo'), 'manifest.webmanifest', 'background_color es el --fondo claro', `${m.background_color} vs ${token('fondo')}`);
  check(m.theme_color === token('superficie'), 'manifest.webmanifest', 'theme_color es el del encabezado (--superficie claro)', `${m.theme_color} vs ${token('superficie')}`);
  const iconos = Array.isArray(m.icons) ? m.icons : [];
  for (const i of iconos) {
    const [ancho, alto] = String(i.sizes).split('x').map(Number);
    check(i.type === 'image/png', 'manifest.webmanifest', 'los íconos son PNG', i.src);
    pngDeTamano(i.src, ancho, alto, 'manifest.webmanifest', `ícono ${i.src} (${i.purpose || 'any'})`);
  }
  const hay = (lado, uso) => iconos.some(i => i.sizes === `${lado}x${lado}` && (i.purpose || 'any').split(' ').includes(uso));
  check(hay(192, 'any') && hay(512, 'any'), 'manifest.webmanifest', 'íconos de 192 y 512');
  check(iconos.some(i => (i.purpose || '').split(' ').includes('maskable')), 'manifest.webmanifest', 'un ícono maskable');
  const atajos = (m.shortcuts || []).map(a => a.url);
  check(atajos.includes('./#/examen') && atajos.includes('./#/estacionamiento'), 'manifest.webmanifest', 'accesos directos al examen y al estacionamiento', atajos.join(', '));
  for (const a of m.shortcuts || []) {
    check(a.name && a.url.startsWith('./'), 'manifest.webmanifest', 'cada acceso directo tiene nombre y queda dentro del scope', a.url);
    for (const i of a.icons || []) check(existsSync(join(raiz, i.src)), 'manifest.webmanifest', 'el ícono del acceso directo existe', i.src);
  }
  const html = leer('index.html');
  check(/<link rel="manifest" href="manifest\.webmanifest">/.test(html), 'index.html', 'enlaza el manifest');
  const temaMeta = [...html.matchAll(/<meta name="theme-color" content="(#[0-9a-f]{6})" media="\(prefers-color-scheme: (light|dark)\)">/gi)];
  const oscuro = (css.match(/:root\[data-tema="oscuro"\] \{[^}]*?--superficie:\s*(#[0-9a-f]{6})/i) || [])[1];
  check(temaMeta.some(t => t[2] === 'light' && t[1] === token('superficie')) && temaMeta.some(t => t[2] === 'dark' && t[1] === oscuro),
    'index.html', 'theme-color claro y oscuro iguales al encabezado de cada tema', temaMeta.map(t => `${t[2]} ${t[1]}`).join(', '));
  const aplicarTema = funcion(leer('js/tema.js'), 'aplicar') || '';
  check(/getPropertyValue\('--superficie'\)/.test(aplicarTema) && /meta\[name="theme-color"\]/.test(aplicarTema) && /setAttribute\('content'/.test(aplicarTema),
    'js/tema.js', 'al aplicar un tema (también el elegido con el botón), theme-color toma el --superficie vigente');
}

// -------------------------------------------------------- service worker

// Rutas locales que usa un HTML (src/href), sin query ni ancla.
function referenciasHtml(html) {
  const refs = [];
  for (const m of html.matchAll(/\b(?:src|href)\s*=\s*"([^"]+)"/g)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(m[1])) continue; // https:, data:, #ancla
    const ref = m[1].replace(/[?#].*$/, '');
    if (!ref.endsWith('/')) refs.push(ref); // las páginas (juego/, ../) van aparte
  }
  return refs;
}

// Módulos que importa un JS (estáticos, reexportados y dinámicos con ruta literal).
function importsJs(fuente) {
  const refs = [];
  for (const m of fuente.matchAll(/(?:\b(?:import|export)\s*(?:[^'"]*?\sfrom\s*)?|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) refs.push(m[1]);
  return refs;
}

// Lo que el service worker tiene que guardar para abrir el sitio sin conexión: las
// dos páginas (el teórico y el juego), lo que referencian, todos los módulos que
// alcanzan, los JSON de data/ que piden esos módulos y los íconos del manifest.
export function precacheEsperado() {
  const esperado = new Set(['./', 'juego/']);
  const pendientes = [];
  for (const pagina of ['index.html', 'juego/index.html']) {
    for (const ref of referenciasHtml(leer(pagina))) {
      const rel = relative(raiz, resolve(raiz, dirname(pagina), ref)).split('\\').join('/');
      if (rel.endsWith('.js')) pendientes.push(rel);
      else esperado.add(rel);
    }
  }
  while (pendientes.length) {
    const rel = pendientes.shift();
    if (esperado.has(rel)) continue;
    esperado.add(rel);
    if (!existsSync(join(raiz, rel))) continue; // lo informa test-decisiones
    const fuente = leer(rel);
    for (const imp of importsJs(fuente)) pendientes.push(relative(raiz, resolve(raiz, dirname(rel), imp)).split('\\').join('/'));
    for (const m of fuente.matchAll(/['"](data\/[^'"]+\.json)['"]/g)) esperado.add(m[1]);
  }
  const manifest = JSON.parse(leer('manifest.webmanifest'));
  for (const i of manifest.icons || []) esperado.add(i.src);
  for (const a of manifest.shortcuts || []) for (const i of a.icons || []) esperado.add(i.src);
  return esperado;
}

function listaPrecache(sw) {
  const m = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
  return m ? [...m[1].matchAll(/'([^']*)'/g)].map(x => x[1]) : null;
}

// Interruptor de apagado (ver CLAUDE.md): un sw.js sin PRECACHE que borra
// las cachés y se desregistra. Con él publicado no se exigen las estrategias.
const esApagado = sw => !/const PRECACHE = \[/.test(sw) && /registration\.unregister\(\)/.test(sw);

function probarApagado(sw) {
  console.log('— Service worker: interruptor de apagado —');
  try {
    new Script(sw, { filename: 'sw.js' });
  } catch (err) {
    check(false, 'sw.js', 'es un script válido', err.message);
  }
  check(/skipWaiting\(\)/.test(sw), 'sw.js', 'el apagado se activa sin esperar');
  check(/caches\.delete\(/.test(sw) && /startsWith\('sacaelregistro-'\)|startsWith\(PREFIJO\)/.test(sw), 'sw.js', 'el apagado borra las cachés del sitio');
  check(!/addEventListener\('fetch'/.test(sw), 'sw.js', 'el apagado no intercepta pedidos');
}

// La comprobación de después de publicar (test-publicado.mjs, que no es parte de la suite) espera al
// service worker publicado. Con el interruptor nadie lo registra, y uno que no arranca no avisa: ready
// no resuelve nunca y la comprobación quedaba colgada, sin llegar a la mudanza ni al resumen.
function probarEsperaDelPublicado() {
  const publicado = leer('test/test-publicado.mjs');
  check(/Promise\.race\(\[navigator\.serviceWorker\.ready\b/.test(publicado), 'test/test-publicado.mjs',
    'la espera del service worker tiene tope (si no se activa, ready no resuelve nunca)');
  check(publicado.includes(String.raw`!/const PRECACHE = \[/.test(`) && publicado.includes(String.raw`/registration\.unregister\(\)/.test(`),
    'test/test-publicado.mjs', 'reconoce el interruptor de apagado publicado como esApagado, y no espera un service worker');
}

function probarServiceWorker() {
  const sw = leer('sw.js');
  if (esApagado(sw)) {
    probarApagado(sw);
    return;
  }
  console.log('— Service worker —');
  const lista = listaPrecache(sw);
  check(lista, 'sw.js', 'declara la lista PRECACHE');
  if (lista) {
    const esperado = precacheEsperado();
    const faltan = [...esperado].filter(r => !lista.includes(r));
    const sobran = lista.filter(r => !esperado.has(r));
    check(!faltan.length, 'sw.js', 'PRECACHE incluye todo lo que usa el sitio (las dos páginas con sus módulos, data/ e íconos)', `faltan: ${faltan.join(', ')}`);
    check(!sobran.length, 'sw.js', 'PRECACHE no guarda nada que el sitio no use', `sobran: ${sobran.join(', ')}`);
    check(new Set(lista).size === lista.length, 'sw.js', 'PRECACHE sin repetidos');
    for (const r of lista) {
      check(!/[?#]/.test(r), 'sw.js', 'PRECACHE sin ?v ni anclas (se busca con ignoreSearch)', r);
      const archivo = join(raiz, r.endsWith('/') ? `${r}index.html` : r);
      check(existsSync(archivo) && statSync(archivo).isFile(), 'sw.js', 'cada archivo de PRECACHE existe', r);
    }
  }
  // Sintaxis: script clásico válido y nada más nuevo que ES2020.
  try {
    new Script(sw, { filename: 'sw.js' });
  } catch (err) {
    check(false, 'sw.js', 'es un script válido', err.message);
  }
  const codigo = sw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  const nuevas = [
    [/(\?\?|\|\||&&)=/, 'asignación lógica (ES2021)'],
    [/\b\d+_\d/, 'separadores numéricos (ES2021)'],
    [/\.replaceAll\(|\.at\(|Object\.hasOwn\(|\.findLast(?:Index)?\(|structuredClone\(/, 'métodos posteriores a ES2020'],
    [/(^|[\s;{(])#[a-z_]/im, 'campos privados de clase (ES2022)'],
    [/^\s*(?:import|export)\b/m, 'import/export (sw.js es un script clásico)'],
    [/^\s*await\b/m, 'await de nivel superior'],
  ];
  for (const [re, qué] of nuevas) check(!re.test(codigo), 'sw.js', `sin ${qué}`, (codigo.match(new RegExp(`.*${re.source}.*`, re.flags.replace('g', ''))) || [''])[0].trim());
  check(!/https?:\/\//.test(codigo), 'sw.js', 'no pide nada a otros sitios');
  // Estrategias y ciclo de vida.
  check(/const TOPE_RED_MS = (\d+);/.test(sw) && Number(sw.match(/const TOPE_RED_MS = (\d+);/)[1]) <= 4000, 'sw.js', 'red primero con tope de ~3,5 s');
  check(/ignoreSearch: true/.test(sw), 'sw.js', 'busca en la caché con ignoreSearch');
  check(/request\.method !== 'GET'\) return/.test(sw) && /url\.origin !== self\.location\.origin/.test(sw), 'sw.js', 'no intercepta lo que no es GET ni lo de otro origen');
  check(/res\.status === 200 && res\.type === 'basic'/.test(sw), 'sw.js', 'solo guarda respuestas 200 del mismo origen');
  check(/clients\.claim\(\)/.test(codigo), 'sw.js', 'clients.claim: rige desde la primera visita');
  check(!/skipWaiting/.test(codigo), 'sw.js', 'sin skipWaiting: la versión nueva no reemplaza a la anterior en plena carga (mezclaría la página de una con los módulos de la otra)');
  check(/caches\.delete\(/.test(sw) && /const ARMAZON = `\$\{PREFIJO\}armazon-v\$\{VERSION_ARMAZON\}`/.test(sw), 'sw.js', 'caché con versión y activate que borra las viejas');
  check(/startsWith\(dirImagenes\) \? cachePrimero\(event\) : redPrimero\(event\)/.test(sw), 'sw.js', 'caché primero para img/, red primero para lo demás');
  // Registro desde la app.
  const app = leer('js/app.js');
  const registro = funcion(app, 'registrarServiceWorker') || '';
  check(/'serviceWorker' in navigator/.test(registro), 'js/app.js', 'el registro no rompe si el navegador no tiene service worker');
  check(/location\.protocol !== 'https:'/.test(registro) && /localhost/.test(registro), 'js/app.js', 'se registra solo en https o en localhost (nunca file://)');
  check(/register\('sw\.js'\)\.catch\(/.test(registro), 'js/app.js', 'un registro fallido no rompe la app');
  check(/\nregistrarServiceWorker\(\);/.test(app), 'js/app.js', 'la app registra el service worker');
}

// Corre sw.js con caché, red y reloj falsos para comprobar las estrategias.
function entornoSw() {
  const origen = 'https://examen.test';
  const oyentes = {};
  const almacen = new Map(); // nombre → Map(clave → respuesta)
  const relojes = [];
  const pedidos = [];
  const modos = []; // cache: de cada pedido del service worker
  let red = () => Promise.reject(new TypeError('sin red'));
  const respuesta = (cuerpo, { status = 200, type = 'basic' } = {}) => ({ cuerpo, status, type, clone() { return respuesta(cuerpo, { status, type }); } });
  const url = x => (typeof x === 'string' ? x : x.url);
  const sinQuery = x => url(x).replace(/[?#].*$/, '');
  const abrir = nombre => {
    if (!almacen.has(nombre)) almacen.set(nombre, new Map());
    const m = almacen.get(nombre);
    return {
      put: (k, r) => { m.set(url(k), r); return Promise.resolve(); },
      addAll: reqs => { for (const r of reqs) { modos.push(r.cache); m.set(url(r), respuesta(`precache ${url(r)}`)); } return Promise.resolve(); },
    };
  };
  const caches = {
    open: nombre => Promise.resolve(abrir(nombre)),
    keys: () => Promise.resolve([...almacen.keys()]),
    delete: nombre => Promise.resolve(almacen.delete(nombre)),
    match: (k, opts = {}) => {
      for (const m of almacen.values()) {
        for (const [clave, r] of m) if ((opts.ignoreSearch ? sinQuery(clave) === sinQuery(k) : clave === url(k))) return Promise.resolve(r);
      }
      return Promise.resolve(undefined);
    },
  };
  const self = {
    registration: { scope: `${origen}/` },
    location: { origin: origen },
    addEventListener: (tipo, f) => { oyentes[tipo] = f; },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  const contexto = createContext({
    self, caches, URL, Promise, Response: { error: () => ({ error: true }), redirect: destino => ({ destino }) },
    Request: function Request(u, init) { this.url = u; this.cache = init && init.cache; },
    fetch: (req, init) => { pedidos.push(url(req)); modos.push(init && init.cache); return red(req); },
    setTimeout: (f, ms) => { relojes.push({ f, ms, vivo: true }); return relojes.length - 1; },
    clearTimeout: i => { if (relojes[i]) relojes[i].vivo = false; },
  });
  runInContext(leer('sw.js'), contexto, { filename: 'sw.js' });
  const esperas = () => new Promise(r => setImmediate(r));
  async function evento(tipo, extra = {}) {
    const promesas = [];
    let respondio = null;
    const ev = { ...extra, waitUntil: p => promesas.push(p), respondWith: p => { respondio = Promise.resolve(p); } };
    oyentes[tipo](ev);
    return { respondio, terminar: () => Promise.all(promesas) };
  }
  const pedido = (ruta, { method = 'GET', mode = 'cors', rango = false } = {}) => ({
    url: ruta.startsWith('http') ? ruta : `${origen}/${ruta}`, method, mode, headers: { has: h => rango && h === 'range' },
  });
  return {
    almacen, relojes, pedidos, modos, respuesta, evento, pedido, esperas, origen,
    ponerRed: f => { red = f; },
    disparar: () => { for (const r of relojes) if (r.vivo) { r.vivo = false; r.f(); } },
  };
}

async function probarServiceWorkerSimulado() {
  if (esApagado(leer('sw.js'))) return;
  console.log('— Service worker: estrategias (simulado) —');
  const sw = entornoSw();
  const { almacen, respuesta, evento, pedido, esperas, origen } = sw;
  const archivo = 'sw.js (simulado)';
  const lista = listaPrecache(leer('sw.js')) || [];

  const prefijo = (leer('sw.js').match(/const PREFIJO = '([^']+)';/) || [])[1];
  check(prefijo === 'sacaelregistro-', archivo, 'las cachés llevan el nombre del sitio (sacaelregistro-*)', String(prefijo));
  almacen.set(`${prefijo}armazon-v0`, new Map());
  almacen.set('otra-app', new Map());
  await (await evento('install')).terminar();
  const armazon = [...almacen.keys()].find(n => n.startsWith(`${prefijo}armazon-v`) && /-v\d+$/.test(n) && n !== `${prefijo}armazon-v0`);
  check(armazon && lista.every(r => almacen.get(armazon).has(new URL(r, `${origen}/`).href)), archivo, 'install guarda todo PRECACHE');
  check(sw.modos.length === lista.length && sw.modos.every(m => m === 'no-cache'), archivo,
    "install pide con cache: 'no-cache' (lo último del servidor, sin bajar de nuevo lo que no cambió)", [...new Set(sw.modos)].join());
  await (await evento('activate')).terminar();
  check(!almacen.has(`${prefijo}armazon-v0`) && almacen.has('otra-app') && almacen.has(armazon), archivo, 'activate borra solo las cachés viejas propias');

  const copiaDe = ruta => `precache ${origen}/${ruta}`;
  const foto = () => JSON.stringify([...almacen.get(armazon)].map(([k, r]) => [k, r.cuerpo]));
  const recienInstalada = foto();

  // Red primero.
  sw.ponerRed(() => Promise.resolve(respuesta('app nueva')));
  let e = await evento('fetch', { request: pedido('js/app.js?v=99') });
  check((await e.respondio).cuerpo === 'app nueva', archivo, 'con red, el JS llega de la red');
  await e.terminar();
  // Sin red: la copia guardada.
  sw.ponerRed(() => Promise.reject(new TypeError('sin red')));
  e = await evento('fetch', { request: pedido('js/app.js?v=100') });
  check((await e.respondio).cuerpo === copiaDe('js/app.js'), archivo, 'sin red, el JS sale de la caché (ignoreSearch)');
  // Página rápida: llega de la red.
  sw.ponerRed(() => Promise.resolve(respuesta('index nuevo')));
  e = await evento('fetch', { request: pedido('', { mode: 'navigate' }), resultingClientId: 'rapida' });
  check((await e.respondio).cuerpo === 'index nuevo', archivo, 'con red, la página llega de la red');
  await e.terminar();
  // Página lenta: pasado el tope, la copia.
  let soltar;
  sw.ponerRed(() => new Promise(r => { soltar = r; }));
  e = await evento('fetch', { request: pedido('', { mode: 'navigate' }), resultingClientId: 'lenta' });
  await esperas();
  check(sw.relojes.some(r => r.vivo && r.ms <= 4000), archivo, 'la navegación tiene un tope de ~3,5 s');
  sw.disparar();
  check((await e.respondio).cuerpo === copiaDe(''), archivo, 'si la página tarda, responde la copia');
  soltar(respuesta('index tardío'));
  await e.terminar();
  // …y el resto de esa carga sale de la copia aunque la red ya responda: una sola versión.
  sw.pedidos.length = 0;
  sw.ponerRed(() => Promise.resolve(respuesta('dom nuevo')));
  e = await evento('fetch', { request: pedido('js/dom.js'), clientId: 'lenta' });
  check((await e.respondio).cuerpo.startsWith('precache') && !sw.pedidos.length, archivo, 'si la página salió de la copia, sus módulos también (no se mezclan versiones)');
  e = await evento('fetch', { request: pedido('js/dom.js'), clientId: 'otra' });
  check((await e.respondio).cuerpo === 'dom nuevo', archivo, 'las demás pestañas siguen con red primero');
  await e.terminar();
  // Módulos y datos lentos: sin tope, se espera la red (no se mezcla un módulo viejo con uno nuevo).
  sw.relojes.length = 0;
  sw.ponerRed(() => new Promise(r => { soltar = r; }));
  e = await evento('fetch', { request: pedido('js/progreso.js'), clientId: 'normal' });
  await esperas();
  check(!sw.relojes.some(r => r.vivo), archivo, 'JS, CSS y JSON no tienen tope: si tardan, se espera la red');
  soltar(respuesta('progreso nuevo'));
  check((await e.respondio).cuerpo === 'progreso nuevo', archivo, 'el módulo lento llega de la red');
  await e.terminar();
  // Error del servidor: la copia si hay; si no, la respuesta tal cual.
  sw.ponerRed(() => Promise.resolve(respuesta('caído', { status: 503 })));
  e = await evento('fetch', { request: pedido('data/preguntas.json'), clientId: 'normal' });
  check((await e.respondio).cuerpo.startsWith('precache'), archivo, 'con un 503 y copia guardada, responde la copia');
  await e.terminar();
  e = await evento('fetch', { request: pedido('js/sin-copia.js'), clientId: 'normal' });
  check((await e.respondio).status === 503, archivo, 'con un 503 y sin copia, la respuesta llega tal cual');
  sw.ponerRed(() => Promise.resolve(respuesta('no está', { status: 404 })));
  e = await evento('fetch', { request: pedido('js/nuevo.js') });
  check((await e.respondio).status === 404, archivo, 'un 404 llega tal cual');
  await e.terminar();
  // Sin red, cada página abre su propia copia.
  sw.ponerRed(() => Promise.reject(new TypeError('sin red')));
  for (const [ruta, pagina] of [['?r=reel02', ''], ['index.html', ''], ['juego/?r=reel02', 'juego/'], ['juego/index.html', 'juego/']]) {
    e = await evento('fetch', { request: pedido(ruta, { mode: 'navigate' }) });
    const r = await e.respondio;
    check(r.cuerpo === copiaDe(pagina), archivo, `sin red, /${ruta} abre su propia copia`, r.cuerpo || 'error de red');
  }
  // Sin la barra final, a la dirección con la barra (como el servidor) y sin pasar por la red.
  sw.pedidos.length = 0;
  for (const [ruta, destino] of [['juego', 'juego/'], ['juego?r=reel04', 'juego/?r=reel04']]) {
    e = await evento('fetch', { request: pedido(ruta, { mode: 'navigate' }) });
    const r = await e.respondio;
    check(r.destino === `${origen}/${destino}` && !sw.pedidos.length, archivo, `/${ruta} lleva a /${destino} también sin red`, r.destino || 'error de red');
  }
  // Las páginas por nivel, que no se guardan, van directo al nivel adentro del juego. También sin la
  // barra final: con red la agrega el servidor, sin red no hay quién.
  for (const [ruta, destino] of [
    ...NIVELES.map(n => [`juego/${n.id}/`, `juego/#/${n.id}`]),
    ...NIVELES.map(n => [`juego/${n.id}`, `juego/#/${n.id}`]),
    ['juego/cochera/?r=reel02', 'juego/?r=reel02#/cochera'],
    ['juego/cochera/?r=reel02#/cochera/como', 'juego/?r=reel02#/cochera/como'],
    ['juego/cochera?r=reel02', 'juego/?r=reel02#/cochera'],
    ['juego/doble-fila?r=reel04#/doble-fila/como', 'juego/?r=reel04#/doble-fila/como'],
  ]) {
    sw.pedidos.length = 0;
    e = await evento('fetch', { request: pedido(ruta, { mode: 'navigate' }) });
    const r = await e.respondio;
    check(r.destino === `${origen}/${destino}` && !sw.pedidos.length, archivo, `/${ruta} va a /${destino} también sin red`, r.destino || 'error de red');
  }
  for (const ruta of ['juego/css/', 'juego/js/', 'juego/img/', 'juego/css', 'juego/js', 'juego/img', 'otra/cochera/', 'otra/cochera']) {
    e = await evento('fetch', { request: pedido(ruta, { mode: 'navigate' }) });
    check(!(await e.respondio).destino, archivo, `/${ruta} no es la página de un nivel`);
  }
  // Una página sin copia no se reemplaza por la portada: en otra carpeta sus rutas no andan.
  const sinCopia = () => evento('fetch', { request: pedido('otra/', { mode: 'navigate' }) });
  let r = await (await sinCopia()).respondio;
  check(r.error === true, archivo, 'sin red ni copia, la página da error de red (no la portada rota)', r.cuerpo);
  sw.ponerRed(() => Promise.resolve(respuesta('caído', { status: 503 })));
  r = await (await sinCopia()).respondio;
  check(r.status === 503 && r.cuerpo === 'caído', archivo, 'con un 503 y sin copia, la página llega tal cual (no la portada rota)', r.cuerpo);
  sw.relojes.length = 0;
  sw.ponerRed(() => new Promise(res => { soltar = res; }));
  e = await sinCopia();
  await esperas();
  sw.disparar();
  await esperas();
  soltar(respuesta('página sin copia'));
  r = await e.respondio;
  check(r.cuerpo === 'página sin copia', archivo, 'sin copia, la página lenta llega de la red aunque pase el tope', r.cuerpo);
  await e.terminar();
  // Después de publicar se corta la señal en plena carga: llegan la página y app.js, no los demás módulos.
  const llegan = [`${origen}/`, `${origen}/js/app.js?v=99`];
  sw.ponerRed(req => (llegan.includes(req.url) ? Promise.resolve(respuesta('versión nueva')) : Promise.reject(new TypeError('sin red'))));
  for (const [ruta, mode] of [['', 'navigate'], ['js/app.js?v=99', 'cors'], ['js/ruta.js', 'cors']]) {
    e = await evento('fetch', { request: pedido(ruta, { mode }), clientId: 'cortada', resultingClientId: 'cortada' });
    await e.respondio;
    await e.terminar();
  }
  check(foto() === recienInstalada, archivo, 'la copia queda como se instaló, de una sola versión: nada de lo que llega después la toca',
    [...almacen.get(armazon)].filter(([, x]) => !x.cuerpo.startsWith('precache')).map(([k]) => k.replace(origen, '')).join(' '));
  sw.ponerRed(() => Promise.reject(new TypeError('sin red')));
  e = await evento('fetch', { request: pedido('js/nada.js') });
  check((await e.respondio).error === true, archivo, 'sin red ni copia, error de red');

  // Imágenes: caché primero, y se guardan al verse.
  sw.pedidos.length = 0;
  sw.ponerRed(() => Promise.resolve(respuesta('señal')));
  e = await evento('fetch', { request: pedido('img/senales/pare.webp') });
  check((await e.respondio).cuerpo === 'señal', archivo, 'una señal nueva se pide a la red');
  await e.terminar();
  const imagenes = [...almacen.keys()].find(n => n.startsWith(`${prefijo}imagenes-v`));
  check(imagenes && almacen.get(imagenes).has(`${origen}/img/senales/pare.webp`), archivo, 'la señal vista queda en la caché de imágenes');
  check(sw.modos.at(-1) === 'no-cache', archivo, "la señal que falta se pide con cache: 'no-cache' (no guarda la versión vieja de la caché HTTP)", String(sw.modos.at(-1)));
  sw.ponerRed(() => Promise.resolve(respuesta('señal cambiada')));
  e = await evento('fetch', { request: pedido('img/senales/pare.webp') });
  check((await e.respondio).cuerpo === 'señal' && sw.pedidos.length === 1, archivo, 'una señal guardada sale de la caché sin pedir a la red');
  e = await evento('fetch', { request: pedido('img/volante-96.png?v=2') });
  check((await e.respondio).cuerpo.startsWith('precache'), archivo, 'el volante precargado se encuentra aunque lleve ?v');

  // Lo que no se intercepta.
  for (const [req, qué] of [
    [pedido('js/app.js', { method: 'POST' }), 'lo que no es GET'],
    [pedido('https://otro.test/img/x.png'), 'lo de otro origen'],
    [pedido('img/senales/pare.webp', { rango: true }), 'los pedidos con Range'],
  ]) {
    e = await evento('fetch', { request: req });
    check(e.respondio === null, archivo, `no intercepta ${qué}`);
  }
}

// ------------------------------------------------ almacenamiento persistente

async function probarPersistencia() {
  console.log('— Almacenamiento persistente —');
  const archivo = 'js/progreso.js';
  const previoLs = globalThis.localStorage;
  const previoNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const guardados = new Map();
  let bloqueado = false;
  globalThis.localStorage = {
    getItem: k => (guardados.has(k) ? guardados.get(k) : null),
    setItem: (k, v) => { if (bloqueado) throw new Error('lleno'); guardados.set(k, String(v)); },
    removeItem: k => { guardados.delete(k); },
  };
  const llamadas = { persisted: 0, persist: 0 };
  const conStorage = storage => Object.defineProperty(globalThis, 'navigator', { value: { storage }, configurable: true, writable: true });
  try {
    // Sin soporte: no rompe.
    conStorage(undefined);
    const sinSoporte = await import('../js/progreso.js?persistencia-sin-soporte');
    sinSoporte.guardarResultadoQuiz('preguntas', 80);
    check(guardados.has('examen-conducir:resumen'), archivo, 'sin navigator.storage, el resultado se guarda igual');

    conStorage({
      persisted: () => { llamadas.persisted++; return Promise.resolve(false); },
      persist: () => { llamadas.persist++; return Promise.resolve(true); },
    });
    bloqueado = true;
    const p1 = await import('../js/progreso.js?persistencia-bloqueado');
    p1.guardarResultadoQuiz('preguntas', 80);
    await new Promise(r => setImmediate(r));
    check(llamadas.persisted === 0 && llamadas.persist === 0, archivo, 'si no se pudo guardar, no pide persistencia');
    bloqueado = false;
    const p2 = await import('../js/progreso.js?persistencia');
    p2.guardarResultadoParking('paralelo', 70);
    await new Promise(r => setImmediate(r));
    check(llamadas.persist === 1, archivo, 'con progreso guardado, pide navigator.storage.persist()');
    p2.guardarResultadoQuiz('examen', 90);
    await new Promise(r => setImmediate(r));
    check(llamadas.persist === 1 && llamadas.persisted === 1, archivo, 'lo pide una sola vez por visita');
  } finally {
    globalThis.localStorage = previoLs;
    if (previoNav) Object.defineProperty(globalThis, 'navigator', previoNav);
    else delete globalThis.navigator;
  }
}

// ------------------------------------------- guardar las señales (opt-in)

function probarGuardarSenales() {
  console.log('— Guardar señales sin conexión —');
  const html = leer('index.html');
  const app = leer('js/app.js');
  const pie = (html.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
  const caja = (pie.match(/<div class="guardar-senales" data-guardar-senales hidden>[\s\S]*?<\/div>/) || [''])[0];
  check(caja, 'index.html', 'la opción vive en el pie y arranca oculta (opt-in, solo con service worker)');
  check(/<button[^>]*type="button"[^>]*>Guardar señales sin conexión<\/button>/.test(caja), 'index.html', 'botón "Guardar señales sin conexión"');
  check(/<progress[^>]*aria-label="[^"]+"[^>]*hidden/.test(caja) && /role="status"/.test(caja), 'index.html', 'progreso con nombre accesible y estado anunciado');
  const inicio = funcion(app, 'iniciarGuardarSenales') || '';
  const bajar = funcion(app, 'bajarSenal') || '';
  check(/senalesTodas\(datos\)/.test(inicio), 'js/app.js', 'guarda solo las señales visibles (senalesTodas, 137), no toda la carpeta');
  check(/addEventListener\('click'/.test(inicio) && !/\n  (?:bajarSenal|fetch)\(/.test(inicio), 'js/app.js', 'no descarga nada hasta que se toca el botón');
  check(/navigator\.serviceWorker\.controller/.test(inicio) && /controllerchange/.test(inicio), 'js/app.js', 'se ofrece solo cuando el service worker controla la página');
  check(/'caches' in window/.test(inicio) && /'serviceWorker' in navigator/.test(inicio), 'js/app.js', 'sin service worker o sin caché, la opción no aparece');
  check(/pedirPersistencia\(\)/.test(inicio), 'js/app.js', 'pide almacenamiento persistente al guardar las señales');
  check(/formato === 'webp' \? \[s\.img\.replace\(\/\\\.png\$\/, '\.webp'\), s\.img\] : \[s\.img\]/.test(bajar),
    'js/app.js', 'contrato WebP: guarda X.webp junto a X.png (X.png si el navegador no muestra WebP o si falta el .webp)');
  check(/Guardando \$\{senales\.length\} señales/.test(inicio) && /barra\.value\+\+/.test(inicio), 'js/app.js', 'muestra el progreso');
  // Tamaño aproximado que muestra el botón contra los archivos reales.
  const mb = app.match(/const MB_SENALES = \{ webp: ([\d.]+), png: ([\d.]+) \};/);
  check(mb, 'js/app.js', 'declara el tamaño aproximado por formato (MB_SENALES)');
  if (mb) {
    const visibles = JSON.parse(leer('data/senales.json')).senales.filter(s => s.verificacion === 'app-examen-de-reglas' || !!s.nombreApp);
    const peso = rutas => rutas.reduce((n, r) => n + statSync(join(raiz, r)).size, 0) / 1048576;
    const png = peso(visibles.map(s => s.img));
    check(Math.abs(Number(mb[2]) - png) / png <= 0.25, 'js/app.js', 'el tamaño aproximado en PNG está a menos de 25 % del real', `dice ${mb[2]} MB, pesan ${png.toFixed(2)} MB`);
    const webps = visibles.map(s => s.img.replace(/\.png$/, '.webp'));
    if (webps.every(r => existsSync(join(raiz, r)))) {
      const webp = peso(webps);
      check(Math.abs(Number(mb[1]) - webp) / webp <= 0.5, 'js/app.js', 'el tamaño aproximado en WebP está a menos de 50 % del real', `dice ${mb[1]} MB, pesan ${webp.toFixed(2)} MB`);
    }
  }
}

// El mensaje final cuenta lo que quedó en la caché, no lo que se bajó: con el
// almacenamiento lleno, fetch responde 200 pero el service worker no guarda.
async function probarSenalesEnCache() {
  const app = leer('js/app.js');
  const inicio = funcion(app, 'iniciarGuardarSenales') || '';
  const fuente = funcion(app, 'contarGuardadas');
  check(fuente, 'js/app.js', 'declara contarGuardadas()');
  if (!fuente) return;
  check(/await contarGuardadas\(bajadas\)/.test(inicio) && /guardadas\.cantidad === senales\.length/.test(inicio) && /Listo: \$\{guardadas\.cantidad\} señales guardadas/.test(inicio),
    'js/app.js', 'el mensaje final usa lo que quedó en la caché');
  const enCache = new Set();
  let consultas = 0;
  let alRato = () => {};
  const contexto = createContext({
    Promise,
    caches: { match: (ruta, opts) => { consultas++; return Promise.resolve(opts && opts.ignoreSearch && enCache.has(ruta) ? {} : undefined); } },
    setTimeout: f => { alRato(); f(); },
  });
  const contar = runInContext(`(${fuente.replace(/^async function contarGuardadas/, 'async function')})`, contexto);
  const bajadas = [{ ruta: 'img/senales/a.webp', bytes: 10 }, { ruta: 'img/senales/b.webp', bytes: 20 }, { ruta: 'img/senales/c.png', bytes: 30 }];
  let r = await contar(bajadas);
  check(r.cantidad === 0 && r.bytes === 0, 'js/app.js', 'sin nada en la caché (almacenamiento lleno), cuenta 0 aunque se hayan bajado', JSON.stringify(r));
  enCache.add('img/senales/a.webp');
  enCache.add('img/senales/c.png');
  consultas = 0;
  r = await contar(bajadas);
  check(r.cantidad === 2 && r.bytes === 40 && consultas === 4, 'js/app.js', 'cuenta solo las guardadas y vuelve a mirar una vez las que faltan', JSON.stringify({ ...r, consultas }));
  alRato = () => enCache.add('img/senales/b.webp');
  r = await contar(bajadas);
  check(r.cantidad === 3 && r.bytes === 60, 'js/app.js', 'la copia que el service worker termina de guardar al rato también cuenta', JSON.stringify(r));
}

// ------------------------------------- aviso de conexión y encabezado en iOS

function probarAvisoYEncabezado() {
  console.log('— Aviso "Sin conexión" y encabezado bajo la barra de estado —');
  const app = leer('js/app.js');
  const css = leer('css/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const aviso = funcion(app, 'iniciarAvisoConexion') || '';
  check(/setAttribute\('role', 'status'\)/.test(aviso), 'js/app.js', 'el aviso es una región de estado');
  check(/addEventListener\('online'/.test(aviso) && /addEventListener\('offline'/.test(aviso) && /navigator\.onLine === false/.test(aviso), 'js/app.js', 'sigue los eventos online/offline');
  check(/getElementById\('contenido'\)\?\.before\(aviso\)/.test(aviso), 'js/app.js', 'va entre el encabezado y el contenido (no tapa nada)');
  check(/\niniciarAvisoConexion\(\);/.test(app), 'js/app.js', 'la app lo inicia');
  check(/\.aviso-conexion:empty\s*\{[^}]*padding:\s*0[^}]*border:\s*0/.test(css), 'css/styles.css', 'con conexión, el aviso vacío no ocupa lugar');
  check(/body\.sim-fs \.aviso-conexion,\s*body\.sim-practica \.aviso-conexion\s*\{\s*display:\s*none/.test(css), 'css/styles.css', 'el aviso no aparece en la práctica ni en la pantalla completa del simulador');
  const reglas = [...css.matchAll(/(^|\n)\s*\.site-header\s*\{([^}]*)\}/g)].map(m => m[2]);
  const conPadding = reglas.filter(r => /(^|[;\s])padding(-top)?\s*:/.test(r));
  // la base y la de la barra inferior (≤ 700 px); la de ≤ 560 px quedaba pisada y se borró
  check(conPadding.length >= 2, 'css/styles.css', 'se encontraron las reglas de padding del encabezado', `${conPadding.length}`);
  for (const r of conPadding) {
    const ultimo = [...r.matchAll(/(?:^|[;\s])(padding(?:-top)?)\s*:\s*([^;]+)/g)].pop();
    check(ultimo && ultimo[1] === 'padding-top' && /env\(safe-area-inset-top\)/.test(ultimo[2]), 'css/styles.css',
      'cada padding del encabezado suma env(safe-area-inset-top) arriba', r.trim().replace(/\s+/g, ' ').slice(0, 120));
  }
  // Sin viewport-fit=cover, iOS informa 0 en los env(safe-area-inset-*) y la
  // barra de estado translúcida tapa el encabezado.
  const vista = (leer('index.html').match(/<meta name="viewport" content="([^"]*)">/) || [])[1] || '';
  check(/viewport-fit=cover/.test(vista), 'index.html', 'el viewport lleva viewport-fit=cover (si no, los env(safe-area-inset-*) valen 0 en iOS)', vista);
  // Con cover, los laterales en horizontal: el contenido y la escena de la
  // pantalla completa quedan fuera del notch, sin sumar el margen dos veces.
  const bloque = sel => ((css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.()*]/g, '\\$&')}\\s*\\{([^}]*)\\}`)) || [])[1] || '');
  const cuerpo = bloque('body');
  check(/padding-left:\s*env\(safe-area-inset-left\)/.test(cuerpo) && /padding-right:\s*env\(safe-area-inset-right\)/.test(cuerpo),
    'css/styles.css', 'el body deja los laterales seguros (horizontal con notch)');
  const fsPantalla = bloque('.sim-practica-pantalla.sim-fs-activa');
  check(/padding:\s*0 env\(safe-area-inset-right\) 0 env\(safe-area-inset-left\)/.test(fsPantalla),
    'css/styles.css', 'la pantalla completa del simulador deja la escena fuera del notch', fsPantalla.trim().replace(/\s+/g, ' ').slice(0, 160));
  const internas = [...css.matchAll(/(?:^|\n)\s*(\.sim-practica-pantalla\.sim-fs-activa \.sim-(?:carteles|tactil))\s*\{([^}]*)\}/g)];
  check(internas.length >= 3 && internas.every(m => !/safe-area-inset-(?:left|right)/.test(m[2])), 'css/styles.css',
    'los carteles y los controles de la pantalla completa no vuelven a sumar los laterales', internas.filter(m => /safe-area-inset-(?:left|right)/.test(m[2])).map(m => m[1]).join(', '));
}

// -------------------------------------------------- compartir y buscadores

const SITIO = 'https://sacaelregistro.com.ar/';

function probarCompartir() {
  console.log('— Vista previa al compartir, íconos y buscadores —');
  const html = leer('index.html');
  const cabeza = (html.match(/<head>[\s\S]*?<\/head>/) || [''])[0];
  const meta = (atributo, nombre) => (cabeza.match(new RegExp(`<meta ${atributo}="${nombre.replace(/[.:]/g, '\\$&')}" content="([^"]*)">`)) || [])[1];
  const TITULO = 'Prepará tu examen de conducir';
  check((cabeza.match(/<title>([^<]*)<\/title>/) || [])[1] === TITULO, 'index.html', `el <title> estático es "${TITULO}"`);
  const descripcion = meta('name', 'description') || '';
  check(/preguntas/i.test(descripcion) && /señales/i.test(descripcion) && /simulacro/i.test(descripcion) && /simulador de estacionamiento/i.test(descripcion) && descripcion.length <= 160,
    'index.html', 'description breve con preguntas, señales, simulacro y simulador de estacionamiento', descripcion);
  check((cabeza.match(/<link rel="canonical" href="([^"]*)">/) || [])[1] === SITIO, 'index.html', 'canonical a la URL de producción');
  check(meta('property', 'og:title') === TITULO && meta('name', 'twitter:title') === TITULO, 'index.html', 'og:title y twitter:title');
  check(meta('property', 'og:url') === SITIO && meta('property', 'og:type') === 'website' && meta('property', 'og:locale') === 'es_AR', 'index.html', 'og:url, og:type y og:locale');
  const desc = meta('property', 'og:description') || '';
  check(desc && meta('name', 'twitter:description') === desc && /simulador de estacionamiento/.test(desc), 'index.html', 'og:description y twitter:description iguales y con el simulador');
  check(meta('name', 'twitter:card') === 'summary_large_image', 'index.html', 'twitter:card summary_large_image');
  const imagen = meta('property', 'og:image') || '';
  check(imagen.startsWith(SITIO) && meta('name', 'twitter:image') === imagen, 'index.html', 'og:image absoluta en el sitio (y la misma para twitter)', imagen);
  if (imagen.startsWith(SITIO)) {
    const local = imagen.slice(SITIO.length);
    pngDeTamano(local, 1200, 630, 'index.html', 'imagen para compartir');
    check(meta('property', 'og:image:width') === '1200' && meta('property', 'og:image:height') === '630', 'index.html', 'og:image declara 1200×630');
    check((meta('property', 'og:image:alt') || '').length > 10, 'index.html', 'og:image:alt describe la imagen');
  }
  const apple = cabeza.match(/<link rel="apple-touch-icon" href="([^"]*)" sizes="180x180">/);
  check(apple, 'index.html', 'apple-touch-icon de 180');
  if (apple) pngDeTamano(apple[1], 180, 180, 'index.html', 'apple-touch-icon');
  const favicon = cabeza.match(/<link rel="icon" href="([^"]*)" type="image\/png" sizes="32x32">/);
  check(favicon && favicon[1].startsWith('img/iconos/'), 'index.html', 'favicon PNG de la misma familia que los íconos (img/iconos/)');
  if (favicon) pngDeTamano(favicon[1], 32, 32, 'index.html', 'favicon');
  check(!/<link rel="icon" href="data:/.test(cabeza), 'index.html', 'sin el favicon SVG rojo anterior');
  // Nada que mande datos a terceros: ni scripts, ni estilos, ni íconos de otro sitio.
  for (const m of html.matchAll(/<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)="(https?:)?\/\/([^"/]+)[^"]*"/g)) {
    const rel = (m[0].match(/rel="([^"]*)"/) || [])[1] || '';
    check(/\b(?:canonical|license|external)\b/.test(rel) || /<a\b/.test(m[0]), 'index.html', 'no carga nada de otros sitios', m[0].slice(0, 120));
  }
  // robots.txt y sitemap.xml con la portada y el juego.
  const robots = existsSync(join(raiz, 'robots.txt')) ? leer('robots.txt') : '';
  check(/^User-agent: \*$/m.test(robots) && !/^Disallow: \/\s*$/m.test(robots), 'robots.txt', 'permite indexar el sitio');
  check(robots.includes(`Sitemap: ${SITIO}sitemap.xml`), 'robots.txt', 'apunta al sitemap absoluto');
  const sitemap = existsSync(join(raiz, 'sitemap.xml')) ? leer('sitemap.xml') : '';
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]);
  check(/^<\?xml version="1\.0" encoding="UTF-8"\?>/.test(sitemap) && /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/.test(sitemap), 'sitemap.xml', 'sitemap XML válido');
  check(locs.length === 2 && locs[0] === SITIO && locs[1] === `${SITIO}juego/`, 'sitemap.xml', 'dos URL: la portada y el juego', locs.join(', '));
}

export async function probar() {
  fallos = 0;
  probarEncabezados();
  probarPortadaSinDatos();
  probarManifest();
  probarServiceWorker();
  probarEsperaDelPublicado();
  await probarServiceWorkerSimulado();
  await probarPersistencia();
  probarGuardarSenales();
  await probarSenalesEnCache();
  probarAvisoYEncabezado();
  probarCompartir();
  return fallos;
}

// Ejecución directa: `node test/test-offline.mjs`.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const n = await probar();
  if (n) { console.error(`\n${n} fallo(s).`); process.exit(1); }
  console.log('\nSin conexión, instalable y compartir OK ✔');
}
