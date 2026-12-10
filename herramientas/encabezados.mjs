// Encabezados del sitio publicado (el teórico y el juego), en el formato `_headers`
// de Cloudflare (https://developers.cloudflare.com/workers/static-assets/headers/).
// `preparar-publicacion.mjs` escribe el archivo en publicar/; Cloudflare lo lee y no
// lo sirve como archivo. `servir.mjs` usa las mismas reglas en la compu.
//
// La política de contenido (CSP) deja cargar solo archivos del propio sitio y
// conectarse solo al destino de la medición: si algún día un módulo intentara
// mandar algo a otro lado, el navegador lo frena. Por eso se arma con el `host` de
// `js/medicion.js` y no se escribe a mano. Prohíbe también el código y los estilos
// escritos dentro del HTML (`<script>` sin src, `onclick="…"`, `style="…"`): la
// suite controla que no haya, y test/test-navegador.mjs recorre el sitio con esta
// CSP y falla si el navegador frena algo. `img-src` suma `data:` por la prueba de
// WebP de js/app.js.
//
// Cache-Control: Cloudflare manda por defecto `public, max-age=0, must-revalidate`,
// que es lo que necesitan los módulos sin `?v` (se revalidan en cada carga y nunca
// se mezclan versiones). Un valor de `_headers` lo reemplaza, pero si dos reglas que
// coinciden ponen el mismo encabezado, Cloudflare junta los valores con coma: por
// eso la regla general no fija Cache-Control y cada ruta tiene el suyo (los mismos
// que tenía vercel.json cuando el sitio estaba en Vercel).

export function politicaContenido(hostMedicion) {
  const destino = new URL(hostMedicion).origin;
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    `connect-src 'self' ${destino}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

// Reglas en orden: [ruta, { encabezado: valor }].
export function reglasEncabezados(hostMedicion) {
  return [
    ['/*', {
      'Content-Security-Policy': politicaContenido(hostMedicion),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    }],
    // El navegador busca la versión nueva del service worker y del manifest en cada visita.
    ['/sw.js', { 'Cache-Control': 'no-cache' }],
    ['/manifest.webmanifest', { 'Cache-Control': 'no-cache' }],
    // Los módulos se piden sin ?v: se revalidan siempre (es el valor por defecto de
    // Cloudflare; queda escrito para que no dependa de él).
    ['/js/*', { 'Cache-Control': 'public, max-age=0, must-revalidate' }],
    // Imágenes: un día, y una semana más revalidando en segundo plano. Sin `immutable`:
    // una imagen corregida conserva su nombre (ver VERSION_IMAGENES en sw.js).
    ['/img/*', { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' }],
  ];
}

export function archivoEncabezados(hostMedicion) {
  const lineas = ['# Generado por herramientas/preparar-publicacion.mjs con herramientas/encabezados.mjs: no editar a mano.'];
  for (const [ruta, encabezados] of reglasEncabezados(hostMedicion)) {
    lineas.push(ruta);
    for (const [nombre, valor] of Object.entries(encabezados)) lineas.push(`  ${nombre}: ${valor}`);
  }
  return `${lineas.join('\n')}\n`;
}

// Lee un `_headers` como Cloudflare: reglas en orden, `*` como comodín (uno por
// ruta), `:nombre` como un tramo, `! Nombre` quita lo que puso una regla anterior y
// el mismo encabezado en dos reglas que coinciden se junta con coma.
export function leerEncabezados(texto) {
  const reglas = [];
  for (const linea of String(texto).split(/\r?\n/)) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue;
    if (!/^\s/.test(linea)) {
      reglas.push({ ruta: linea.trim(), poner: [], quitar: [] });
      continue;
    }
    const regla = reglas[reglas.length - 1];
    if (!regla) throw new Error(`_headers: encabezado sin ruta: ${linea.trim()}`);
    const quitar = linea.trim().match(/^!\s*(.+)$/);
    if (quitar) { regla.quitar.push(quitar[1].trim()); continue; }
    const m = linea.trim().match(/^([^:\s]+):\s*(.*)$/);
    if (!m) throw new Error(`_headers: línea que no se entiende: ${linea.trim()}`);
    regla.poner.push([m[1], m[2]]);
  }
  return reglas;
}

function patronDeRuta(ruta) {
  const partes = ruta.split(/(\*|:[A-Za-z]\w*)/).map(p => (p === '*' ? '.*' : /^:[A-Za-z]/.test(p) ? '[^/]+' : p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')));
  return new RegExp(`^${partes.join('')}$`);
}

// Encabezados que corresponden a una ruta (sin dominio ni ?), con los nombres en minúscula.
export function encabezadosDe(ruta, texto) {
  const resultado = new Map();
  for (const regla of leerEncabezados(texto)) {
    if (!patronDeRuta(regla.ruta).test(ruta)) continue;
    for (const nombre of regla.quitar) resultado.delete(nombre.toLowerCase());
    for (const [nombre, valor] of regla.poner) {
      const clave = nombre.toLowerCase();
      resultado.set(clave, resultado.has(clave) ? `${resultado.get(clave)}, ${valor}` : valor);
    }
  }
  return resultado;
}
