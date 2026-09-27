// Sin conexión, instalable y compartir: cabeceras de Vercel.
//
// Lo corre `node test/test.mjs` (que también frena el deploy de Vercel), y se
// puede correr solo con `node test/test-offline.mjs`.

import { readFileSync } from 'node:fs';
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

export function probar() {
  fallos = 0;
  probarVercel();
  return fallos;
}

// Ejecución directa: `node test/test-offline.mjs`.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const n = probar();
  if (n) { console.error(`\n${n} fallo(s).`); process.exit(1); }
  console.log('\nSin conexión, instalable y compartir OK ✔');
}
