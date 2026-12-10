// Arma ./publicar con lo único que va al sitio público. Es una lista cerrada:
// pruebas, herramientas, documentos y notas no se publican nunca.
//
//   node herramientas/preparar-publicacion.mjs
//
// Antes corre la suite base y, si falla, no arma nada. Después, con el OK del
// dueño: npx wrangler@4 deploy (paso a paso en PUBLICAR.md).

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DESTINO } from '../../js/medicion.js';
import { archivoEncabezados } from './encabezados.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const SALIDA = join(RAIZ, 'publicar');
const PUBLICO = ['index.html', 'robots.txt', 'css', 'js', 'img'];

// Desde la integración (2026-12-10) el juego usa archivos del sitio (../css/styles.css,
// ../js/iconos.js, ../js/tema.js, ../img/…): publicado solo, quedaría sin estilos ni
// íconos. Se publica el sitio entero (etapa 6 de docs/plan-integracion.md).
const usaElSitio = /(?:href|src)="\.\.\//.test(readFileSync(join(RAIZ, 'index.html'), 'utf8'))
  || readdirSync(join(RAIZ, 'js')).some(f => /from '\.\.\/\.\.\//.test(readFileSync(join(RAIZ, 'js', f), 'utf8')));
if (usaElSitio) {
  console.error('El juego ya no se publica solo: usa archivos del sitio (../css, ../js, ../img).\n'
    + 'Se publica el sitio entero (etapa 6 de docs/plan-integracion.md). No se arma nada.');
  process.exit(1);
}

try {
  execFileSync(process.execPath, [join(RAIZ, 'test/test.mjs')], { stdio: 'pipe' });
} catch (e) {
  console.error(`La suite falla: no se arma nada.\n${String(e.stdout || '').split('\n').filter(l => l.startsWith('✗')).join('\n')}`);
  process.exit(1);
}

if (existsSync(SALIDA)) rmSync(SALIDA, { recursive: true });
mkdirSync(SALIDA);
for (const p of PUBLICO) {
  cpSync(join(RAIZ, p), join(SALIDA, p), { recursive: true, filter: origen => !/(^|[\\/])\.[^\\/]+$/.test(origen) });
}

// Encabezados de seguridad para Cloudflare (no se sirve como archivo).
writeFileSync(join(SALIDA, '_headers'), archivoEncabezados(DESTINO.host));

const archivos = [];
(function recorrer(dir) {
  for (const f of readdirSync(dir)) {
    const ruta = join(dir, f);
    if (f === '_headers') continue;
    if (statSync(ruta).isDirectory()) recorrer(ruta);
    else archivos.push(ruta);
  }
})(SALIDA);
// Lo que baja un jugador: HTML, estilos, módulos e ícono, comprimidos. Las
// imágenes PNG solo las piden iOS («Agregar a inicio») y quien muestra el link.
let bytes = 0, jugador = 0;
for (const a of archivos) {
  const c = readFileSync(a);
  bytes += c.length;
  if (/\.(html|css|js|svg)$/.test(a)) jugador += gzipSync(c, { level: 9 }).length;
}
console.log(`publicar/: ${archivos.length} archivos, ${(bytes / 1024).toFixed(1)} KB; un jugador baja ${(jugador / 1024).toFixed(1)} KB comprimido`);
for (const a of archivos) console.log(`  ${relative(SALIDA, a)}`);

console.log(`  _headers (seguridad; la medición puede conectarse a ${new URL(DESTINO.host).origin})`);

// Lo que todavía falta del lado del dueño (detalle en PUBLICAR.md).
const pendientes = [];
if (!DESTINO.clave) pendientes.push('Falta la clave de PostHog en js/medicion.js (DESTINO.clave): el sitio anda, pero no mide.');
else if (!/^phc_\w{20,}$/.test(DESTINO.clave)) pendientes.push(`La clave de PostHog no parece una «Project API key» (phc_…): ${DESTINO.clave}`);
const wrangler = readFileSync(join(RAIZ, 'wrangler.jsonc'), 'utf8');
if (!/^\s*"routes"/m.test(wrangler)) pendientes.push('«routes» sigue comentado en wrangler.jsonc: se publica solo en la dirección *.workers.dev, no en sacaelregistro.com.ar.');
if (pendientes.length) console.log(`\nPendiente:\n${pendientes.map(p => `  - ${p}`).join('\n')}`);
console.log('\nPara publicar (solo con el OK del dueño): npx wrangler@4 deploy');
