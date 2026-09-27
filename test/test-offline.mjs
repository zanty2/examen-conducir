// Sin conexión, instalable y compartir: cabeceras de Vercel, portada que no
// espera el banco y manifest de la app instalable.
//
// Lo corre `node test/test.mjs` (que también frena el deploy de Vercel), y se
// puede correr solo con `node test/test-offline.mjs`.

import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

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

// ------------------------------------------------------------- vercel.json

// Claves de primer nivel que usa este sitio (https://openapi.vercel.sh/vercel.json).
const CLAVES_VERCEL = new Set(['$schema', 'framework', 'installCommand', 'buildCommand', 'outputDirectory', 'headers']);

function cabecera(vercel, source, key) {
  const regla = (vercel.headers || []).find(h => h.source === source);
  const h = regla && regla.headers.find(x => x.key.toLowerCase() === key.toLowerCase());
  return h ? h.value : null;
}

function probarVercel() {
  console.log('— vercel.json: build y cabeceras —');
  let vercel;
  try {
    vercel = JSON.parse(leer('vercel.json'));
  } catch (err) {
    check(false, 'vercel.json', 'es JSON válido', err.message);
    return;
  }
  for (const k of Object.keys(vercel)) check(CLAVES_VERCEL.has(k), 'vercel.json', 'solo claves conocidas de primer nivel', k);
  check(vercel.buildCommand === 'node test/test.mjs', 'vercel.json', 'el build corre la suite');
  check(vercel.outputDirectory === '.', 'vercel.json', 'publica la raíz del repositorio');
  check(Array.isArray(vercel.headers), 'vercel.json', 'headers es una lista');
  for (const regla of vercel.headers || []) {
    check(typeof regla.source === 'string' && regla.source.startsWith('/'), 'vercel.json', 'cada regla tiene source que empieza con /', JSON.stringify(regla.source));
    check(Array.isArray(regla.headers) && regla.headers.length > 0, 'vercel.json', `${regla.source}: headers es una lista no vacía`);
    for (const h of regla.headers || []) {
      check(Object.keys(h).sort().join() === 'key,value' && typeof h.key === 'string' && typeof h.value === 'string',
        'vercel.json', `${regla.source}: cada cabecera es { key, value } con textos`, JSON.stringify(h));
    }
  }
  check(cabecera(vercel, '/(.*)', 'X-Content-Type-Options') === 'nosniff', 'vercel.json', 'nosniff en todo el sitio');
  check(cabecera(vercel, '/(.*)', 'Referrer-Policy') === 'strict-origin-when-cross-origin', 'vercel.json', 'Referrer-Policy en todo el sitio');
  check(cabecera(vercel, '/(.*)', 'X-Frame-Options') === 'DENY', 'vercel.json', 'X-Frame-Options: DENY en todo el sitio');
  check(cabecera(vercel, '/(.*)', 'Cache-Control') === null, 'vercel.json', 'la regla global no fija Cache-Control (cada ruta tiene la suya)');
  const js = cabecera(vercel, '/js/(.*)', 'Cache-Control') || '';
  check(/max-age=0/.test(js) && /must-revalidate|no-cache/.test(js), 'vercel.json', 'los módulos de /js/ se revalidan en cada carga');
  check(cabecera(vercel, '/img/(.*)', 'Cache-Control') === 'public, max-age=86400, stale-while-revalidate=604800',
    'vercel.json', 'las imágenes se guardan un día y se revalidan en segundo plano una semana (sin immutable)');
  const todas = (vercel.headers || []).flatMap(r => r.headers || []).map(h => h.key.toLowerCase());
  check(!todas.includes('content-security-policy'), 'vercel.json', 'sin CSP (sin report-uri nadie se enteraría de lo que bloquea)');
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
  check(m.name === 'Prepará tu examen de conducir', 'manifest.webmanifest', 'name es el título de la portada');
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
}

export function probar() {
  fallos = 0;
  probarVercel();
  probarPortadaSinDatos();
  probarManifest();
  return fallos;
}

// Ejecución directa: `node test/test-offline.mjs`.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const n = probar();
  if (n) { console.error(`\n${n} fallo(s).`); process.exit(1); }
  console.log('\nSin conexión, instalable y compartir OK ✔');
}
