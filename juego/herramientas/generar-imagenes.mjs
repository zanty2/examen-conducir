// Genera las imágenes del sitio que no se dibujan en el juego (en juego/img/):
//   compartir.png        1200 × 630, la que se ve al compartir el link del juego
//   niveles/<id>.png     1200 × 630, la del link de cada nivel (/juego/<id>/)
//   icono-180.png        ícono para «Agregar a inicio» en iOS (sale de icono.svg)
//
//   node juego/herramientas/generar-imagenes.mjs
//
// Usa playwright-core (variable PLAYWRIGHT_CORE o la ruta conocida) y sirve los
// archivos desde el disco, sin servidor. Volver a correrlo si cambia un nivel (su
// nombre, su situación o su geometría), la solución de la cochera o el dibujo.

import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NIVELES } from '../js/niveles.js';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));   // la del sitio: la tipografía es la de todos
const IMAGENES = join(RAIZ, 'juego/img');
const rutaPw = [
  process.env.PLAYWRIGHT_CORE,
  '/Users/santiago/Desktop/Videos/Adrian/SKILL PEDRO/animaciones-adrian/tools/node_modules/playwright-core',
].find(r => r && existsSync(r));
if (!rutaPw) { console.error('Falta playwright-core: definir PLAYWRIGHT_CORE'); process.exit(1); }
const { chromium } = createRequire(import.meta.url)(rutaPw);

const ORIGEN = 'http://imagenes.juego';
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

const navegador = await chromium.launch();

async function abrir(viewport) {
  const contexto = await navegador.newContext({ viewport, deviceScaleFactor: 1 });
  await contexto.route(`${ORIGEN}/**`, ruta => {
    const archivo = normalize(join(RAIZ, decodeURIComponent(new URL(ruta.request().url()).pathname)));
    if (!archivo.startsWith(RAIZ) || !existsSync(archivo) || !statSync(archivo).isFile()) return ruta.fulfill({ status: 404, body: '' });
    return ruta.fulfill({ status: 200, contentType: TIPOS[extname(archivo)] || 'application/octet-stream', body: readFileSync(archivo) });
  });
  const pagina = await contexto.newPage();
  const errores = [];
  pagina.on('pageerror', e => errores.push(String(e)));
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  return { contexto, pagina, errores };
}

mkdirSync(join(IMAGENES, 'niveles'), { recursive: true });
for (const id of [null, ...NIVELES.map(n => n.id)]) {
  const { contexto, pagina, errores } = await abrir({ width: 1200, height: 630 });
  await pagina.goto(`${ORIGEN}/juego/herramientas/imagen-compartir.html${id ? `?nivel=${id}` : ''}`);
  await pagina.waitForFunction(() => document.body.dataset.listo === '1', null, { timeout: 20000 })
    .catch(() => { throw new Error(`la imagen no se dibujó: ${errores.join(' | ')}`); });
  await pagina.screenshot({ path: join(IMAGENES, id ? `niveles/${id}.png` : 'compartir.png') });
  if (errores.length) throw new Error(errores.join(' | '));
  await contexto.close();
}

{
  // iOS redondea las esquinas por su cuenta: el ícono va lleno hasta el borde.
  const { contexto, pagina } = await abrir({ width: 180, height: 180 });
  const svg = readFileSync(join(IMAGENES, 'icono.svg'), 'utf8')
    .replace('rx="14"', 'rx="0"')
    .replace('<svg ', '<svg width="180" height="180" ');
  await pagina.setContent(`<!doctype html><body style="margin:0">${svg}</body>`);
  await pagina.screenshot({ path: join(IMAGENES, 'icono-180.png') });
  await contexto.close();
}

await navegador.close();
console.log(`Listo, en juego/img/: compartir.png, niveles/ (${NIVELES.length}) e icono-180.png`);
