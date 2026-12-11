// Servidor local para probar el sitio (teórico y juego) en la compu y en el celular.
//
//   node herramientas/servir.mjs [puerto]              la carpeta del repositorio (por defecto 8744)
//   node herramientas/servir.mjs [puerto] --publicar   ./publicar como lo sirve Cloudflare
//
// Escucha en todas las interfaces para que el celular entre por la red de la casa
// (misma Wi-Fi) o por Tailscale. Manda los mismos encabezados de seguridad que el
// sitio publicado (la CSP incluida, de herramientas/encabezados.mjs), así lo que la
// CSP frenaría se ve ya en la compu.
//
// - Normal: `Cache-Control: no-store`, para que el celular nunca se quede con una
//   versión vieja de algún módulo.
// - --publicar: lo que armó preparar-publicacion.mjs, con su `_headers` entero
//   (también el Cache-Control), 404.html con estado 404 para lo que no existe y
//   /carpeta → /carpeta/, como Cloudflare.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { hostname, networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NIVELES } from '../juego/js/niveles.js';
import { DESTINO } from '../js/medicion.js';
import { archivoEncabezados, encabezadosDe } from './encabezados.mjs';
import { paginaDeRuta } from './paginas-niveles.mjs';

const PUBLICAR = process.argv.includes('--publicar');
const RAIZ = fileURLToPath(new URL(PUBLICAR ? '../publicar/' : '..', import.meta.url));
const PUERTO = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) || process.env.PORT || 8744);
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

let encabezados;
try {
  encabezados = PUBLICAR ? readFileSync(join(RAIZ, '_headers'), 'utf8') : archivoEncabezados(DESTINO.host);
} catch {
  console.error('No está publicar/_headers: primero node herramientas/preparar-publicacion.mjs');
  process.exit(1);
}

function cabeceras(ruta, tipo) {
  const h = Object.fromEntries(encabezadosDe(ruta, encabezados));
  if (!PUBLICAR) h['cache-control'] = 'no-store';
  return { ...h, 'content-type': tipo };
}

const servidor = createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let archivo = normalize(join(RAIZ, ruta));
    if (!archivo.startsWith(RAIZ.endsWith(sep) ? RAIZ : RAIZ + sep) && archivo !== RAIZ) {
      res.writeHead(403).end();
      return;
    }
    if (ruta.split('/').some(p => p.startsWith('.')) || (PUBLICAR && ruta === '/_headers')) {
      archivo = null;
    }
    let info = archivo && await stat(archivo).catch(() => null);
    if (info && info.isDirectory()) {
      if (PUBLICAR && !ruta.endsWith('/')) {   // como Cloudflare: /juego → /juego/
        res.writeHead(307, { location: `${ruta}/${new URL(req.url, 'http://x').search}` }).end();
        return;
      }
      archivo = join(archivo, 'index.html');
      info = await stat(archivo).catch(() => null);
    }
    const pagina = !info && !PUBLICAR && paginaDeRuta(ruta, await readFile(join(RAIZ, 'juego/index.html'), 'utf8'));
    if (pagina) {   // /juego/<nivel>/: al publicar la escribe preparar-publicacion.mjs
      res.writeHead(200, cabeceras(ruta, TIPOS['.html'])).end(pagina);
      return;
    }
    if (!info) {
      if (PUBLICAR) {
        res.writeHead(404, cabeceras(ruta, TIPOS['.html'])).end(await readFile(join(RAIZ, '404.html')));
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No existe');
      }
      return;
    }
    res.writeHead(200, cabeceras(ruta, TIPOS[extname(archivo)] || 'application/octet-stream'));
    res.end(await readFile(archivo));
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
});

function mostrarDirecciones() {
  console.log(`Sitio en http://localhost:${PUERTO}/  (el juego, en /juego/)${PUBLICAR ? ' — sirviendo publicar/ como Cloudflare' : ''}`);
  for (const lista of Object.values(networkInterfaces())) {
    for (const i of lista || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const tipo = i.address.startsWith('100.') ? 'Tailscale (desde cualquier red)' : 'misma Wi-Fi';
      console.log(`  ${tipo}: http://${i.address}:${PUERTO}/`);
    }
  }
  const nombre = hostname().replace(/\.local$/, '');
  console.log(`  por nombre (misma Wi-Fi): http://${nombre}.local:${PUERTO}/`);
  console.log(`Niveles del juego, en /juego/#/<nivel>: ${NIVELES.map(n => n.id).join(', ')}   (con /juego/?fps#/<nivel>, los cuadros por segundo)`);
}

servidor.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.log(`El puerto ${PUERTO} ya está en uso: el sitio probablemente ya está corriendo.`);
    mostrarDirecciones();
    process.exit(0);
  }
  throw e;
});

servidor.listen(PUERTO, '0.0.0.0', mostrarDirecciones);
