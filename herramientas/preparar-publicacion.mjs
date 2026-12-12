// Arma ./publicar con lo único que va al sitio público (sacaelregistro.com.ar, en
// Cloudflare): el teórico, el juego en /juego/ (con una página por nivel) y el
// `_headers` con la CSP. Es una lista cerrada: pruebas, herramientas, documentos,
// notas y la carpeta del dominio viejo no se publican nunca. Lo de PUBLICO se copia
// tal cual, menos sw.js, que sale con la huella de su copia (conHuella); las páginas
// por nivel las escribe paginaDeNivel (paginas-niveles.mjs).
//
//   node herramientas/preparar-publicacion.mjs
//
// Antes corre las suites del sitio y del juego y, si alguna falla, no arma nada.
// Después, solo con el OK del dueño: npx wrangler@4 deploy (paso a paso en PUBLICAR.md).

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DESTINO } from '../js/medicion.js';
import { NIVELES } from '../juego/js/niveles.js';
import { archivoEncabezados, leerEncabezados } from './encabezados.mjs';
import { imagenDeNivel, paginaDeNivel } from './paginas-niveles.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const SALIDA = join(RAIZ, 'publicar');

// Lo público, nada más. Las carpetas van enteras salvo los archivos ocultos.
export const PUBLICO = [
  'index.html', '404.html', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml', 'sw.js',
  'css', 'data', 'fuentes', 'img', 'js',
  'juego/index.html', 'juego/css', 'juego/js', 'juego/img',
];

const oculto = ruta => /(^|[\\/])\.[^\\/]+$/.test(ruta);

// Lo que pide una página: href/src locales del HTML y los módulos que alcanza
// desde sus scripts (sin ?v ni #). Rutas relativas a la raíz del sitio.
export function pedidosDe(raiz, pagina) {
  const pedidos = new Set();
  const dir = dirname(pagina);
  const html = readFileSync(join(raiz, pagina), 'utf8');
  const pendientes = [];
  for (const m of html.matchAll(/\s(?:href|src)="([^"#?]+)/g)) {
    if (/^(?:https?:|mailto:|data:)/.test(m[1])) continue;
    const ruta = (m[1].startsWith('/') ? m[1].slice(1) : relative(raiz, resolve(raiz, dir, m[1])).split('\\').join('/')).replace(/\/$/, '');
    // «juego/» o «/» piden la página de esa carpeta.
    const archivo = m[1].endsWith('/') ? `${ruta ? `${ruta}/` : ''}index.html` : ruta;
    pedidos.add(archivo);
    if (archivo.endsWith('.js')) pendientes.push(archivo);
  }
  const vistos = new Set();
  while (pendientes.length) {
    const js = pendientes.shift();
    if (vistos.has(js) || !existsSync(join(raiz, js))) continue;
    vistos.add(js);
    const fuente = readFileSync(join(raiz, js), 'utf8');
    for (const m of fuente.matchAll(/(?:\b(?:import|export)\s*(?:[^'"]*?\sfrom\s*)?|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const ruta = relative(raiz, resolve(raiz, dirname(js), m[1])).split('\\').join('/');
      pedidos.add(ruta);
      pendientes.push(ruta);
    }
    for (const m of fuente.matchAll(/['"](data\/[^'"]+\.json)['"]/g)) pedidos.add(m[1]);
  }
  return pedidos;
}

// Los archivos que guarda el service worker (ninguno si es el interruptor de apagado).
export function precacheDe(sw) {
  const lista = (sw.match(/const PRECACHE = \[([\s\S]*?)\];/) || [, ''])[1];
  return [...lista.matchAll(/'([^']+)'/g)].map(m => (m[1].endsWith('/') ? `${m[1]}index.html` : m[1]).replace(/^\.\//, ''));
}

// El sw.js que se publica: la versión de su copia lleva la huella de lo que guarda. Si
// cambia algún archivo, cambia sw.js, y el navegador renueva la copia entera.
export function conHuella(sw, leerArchivo) {
  const archivos = precacheDe(sw);
  if (!archivos.length) return sw;
  const huella = createHash('sha256');
  for (const a of archivos) huella.update(a).update(leerArchivo(a));
  const publicado = sw.replace(/^const VERSION_ARMAZON = (\d+);/m, `const VERSION_ARMAZON = '$1-${huella.digest('hex').slice(0, 12)}';`);
  if (publicado === sw) throw new Error('sw.js: no está «const VERSION_ARMAZON = N;», donde va la huella de la copia');
  return publicado;
}

function archivosDe(dir) {
  const lista = [];
  (function recorrer(d) {
    for (const f of readdirSync(d)) {
      const ruta = join(d, f);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else lista.push(ruta);
    }
  })(dir);
  return lista;
}

// Lo que dijo una suite que falló: la del juego marca las fallas por stdout (✗) y la del
// teórico por stderr (✘), donde queda también el error si la suite se corta.
export function detalleDeFalla({ stdout, stderr }) {
  const marcadas = String(stdout || '').split('\n').filter(l => /^\s*[✗✘]/.test(l));
  return [...marcadas, String(stderr || '').trimEnd()].filter(Boolean).join('\n');
}

function correrSuite(ruta) {
  try {
    execFileSync(process.execPath, [join(RAIZ, ruta)], { stdio: 'pipe', cwd: RAIZ });
    return null;
  } catch (e) {
    return `${ruta}:\n${detalleDeFalla(e)}`;
  }
}

function preparar() {
  const fallas = ['test/test.mjs', 'juego/test/test.mjs'].map(correrSuite).filter(Boolean);
  if (fallas.length) {
    console.error(`Una suite falla: no se arma nada.\n${fallas.join('\n')}`);
    process.exit(1);
  }

  if (existsSync(SALIDA)) rmSync(SALIDA, { recursive: true });
  mkdirSync(SALIDA);
  for (const p of PUBLICO) {
    cpSync(join(RAIZ, p), join(SALIDA, p), { recursive: true, filter: origen => !oculto(origen) });
  }
  const paginaDelJuego = readFileSync(join(RAIZ, 'juego/index.html'), 'utf8');
  for (const nivel of NIVELES) {
    mkdirSync(join(SALIDA, 'juego', nivel.id));
    writeFileSync(join(SALIDA, 'juego', nivel.id, 'index.html'), paginaDeNivel(paginaDelJuego, nivel));
  }
  const encabezados = archivoEncabezados(DESTINO.host);
  writeFileSync(join(SALIDA, '_headers'), encabezados);

  // Lo que piden las páginas y lo que guarda el service worker tiene que estar adentro.
  const faltan = new Set();
  for (const pagina of ['index.html', 'juego/index.html', '404.html', ...NIVELES.map(n => `juego/${n.id}/index.html`)]) {
    for (const p of pedidosDe(SALIDA, pagina)) if (!existsSync(join(SALIDA, p))) faltan.add(`${p} (lo pide ${pagina})`);
  }
  for (const n of NIVELES) if (!existsSync(join(SALIDA, imagenDeNivel(n)))) faltan.add(`${imagenDeNivel(n)} (node juego/herramientas/generar-imagenes.mjs)`);
  const sw = readFileSync(join(RAIZ, 'sw.js'), 'utf8');
  for (const a of precacheDe(sw)) if (!existsSync(join(SALIDA, a))) faltan.add(`${a} (PRECACHE de sw.js)`);
  const reglas = leerEncabezados(encabezados);
  const largas = encabezados.split('\n').filter(l => l.length > 2000);
  if (faltan.size || reglas.length > 100 || largas.length) {
    if (faltan.size) console.error(`Falta en publicar/:\n${[...faltan].map(f => `  - ${f}`).join('\n')}`);
    if (reglas.length > 100 || largas.length) console.error('_headers pasa los límites de Cloudflare (100 reglas, 2.000 caracteres por línea).');
    process.exit(1);
  }
  writeFileSync(join(SALIDA, 'sw.js'), conHuella(sw, a => readFileSync(join(SALIDA, a))));

  const archivos = archivosDe(SALIDA).filter(a => !a.endsWith('_headers'));
  let bytes = 0;
  for (const a of archivos) bytes += statSync(a).size;
  // Lo que baja quien abre la portada por primera vez (HTML, estilos, módulos y JSON, comprimidos).
  let portada = 0;
  for (const p of pedidosDe(RAIZ, 'index.html')) {
    if (/\.(html|css|js|json)$/.test(p)) portada += gzipSync(readFileSync(join(SALIDA, p)), { level: 9 }).length;
  }
  console.log(`publicar/: ${archivos.length} archivos, ${(bytes / 1024 / 1024).toFixed(1)} MB; la portada baja ${(portada / 1024).toFixed(0)} KB comprimido (con el banco de preguntas y señales)`);
  const porCarpeta = new Map();
  for (const a of archivos) {
    const r = relative(SALIDA, a).split('\\').join('/');
    const partes = r.split('/');
    const nivel = r.startsWith('juego/') ? 2 : 1;
    const carpeta = partes.length > nivel ? `${partes.slice(0, nivel).join('/')}/` : r;
    porCarpeta.set(carpeta, (porCarpeta.get(carpeta) || 0) + 1);
  }
  for (const [carpeta, n] of porCarpeta) console.log(`  ${carpeta}${carpeta.endsWith('/') ? ` (${n})` : ''}`);
  console.log(`  _headers (CSP: solo archivos propios y la medición en ${new URL(DESTINO.host).origin})`);

  // Lo que todavía falta del lado del dueño (detalle en PUBLICAR.md).
  const pendientes = [];
  if (!DESTINO.clave) pendientes.push('Falta la clave de PostHog en js/medicion.js (DESTINO.clave): el sitio anda, pero no mide.');
  const wrangler = readFileSync(join(RAIZ, 'wrangler.jsonc'), 'utf8');
  if (!/^\s*"routes"/m.test(wrangler)) pendientes.push('«routes» está comentado en wrangler.jsonc: se publicaría solo en *.workers.dev.');
  if (pendientes.length) console.log(`\nPendiente:\n${pendientes.map(p => `  - ${p}`).join('\n')}`);
  console.log('\nPara publicar (solo con el OK del dueño): npx wrangler@4 deploy; después, node test/test-publicado.mjs y una fila en el registro de PUBLICAR.md.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) preparar();
