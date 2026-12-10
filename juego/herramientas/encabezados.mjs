// Encabezados del sitio público, en el formato `_headers` de Cloudflare
// (https://developers.cloudflare.com/workers/static-assets/headers/).
// `preparar-publicacion.mjs` escribe el archivo en publicar/; Cloudflare lo lee
// y no lo sirve como archivo.
//
// La política de contenido (CSP) deja cargar solo archivos del propio sitio y
// conectarse solo al destino de la medición: si algún día un módulo intentara
// mandar algo a otro lado, el navegador lo frena. Por eso se arma con el `host`
// de `js/medicion.js` y no se escribe a mano. Prohíbe también los manejadores
// en el HTML (`onclick="…"`): la suite controla que no haya.
//
// Cache-Control no se toca: Cloudflare manda por defecto
// `public, max-age=0, must-revalidate`, que es lo que necesitan los módulos sin
// `?v` (se revalidan en cada carga y nunca se mezclan versiones).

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

export function archivoEncabezados(hostMedicion) {
  return [
    '# Generado por herramientas/preparar-publicacion.mjs: no editar a mano.',
    '/*',
    `  Content-Security-Policy: ${politicaContenido(hostMedicion)}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  X-Frame-Options: DENY',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
    '',
  ].join('\n');
}
