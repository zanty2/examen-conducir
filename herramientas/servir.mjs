// Servidor local para probar el sitio (teórico y juego) en la compu y en el celular.
//
//   node herramientas/servir.mjs [puerto]     (por defecto 8744, el de la vista previa «sitio»)
//
// Escucha en todas las interfaces para que el celular entre por la red de la
// casa (misma Wi-Fi) o por Tailscale, y manda `Cache-Control: no-store` para
// que el celular nunca se quede con una versión vieja de algún módulo.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { hostname, networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PUERTO = Number(process.argv[2] || process.env.PORT || 8744);
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

const servidor = createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let archivo = normalize(join(RAIZ, ruta));
    if (!archivo.startsWith(RAIZ.endsWith(sep) ? RAIZ : RAIZ + sep) && archivo !== RAIZ) {
      res.writeHead(403).end();
      return;
    }
    if (ruta.split('/').some(p => p.startsWith('.'))) { res.writeHead(404).end(); return; }
    let info = await stat(archivo).catch(() => null);
    if (info && info.isDirectory()) { archivo = join(archivo, 'index.html'); info = await stat(archivo).catch(() => null); }
    if (!info) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('No existe'); return; }
    const cuerpo = await readFile(archivo);
    res.writeHead(200, {
      'Content-Type': TIPOS[extname(archivo)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(cuerpo);
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
});

function mostrarDirecciones() {
  console.log(`Sitio en http://localhost:${PUERTO}/  (el juego, en /juego/)`);
  for (const lista of Object.values(networkInterfaces())) {
    for (const i of lista || []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      const tipo = i.address.startsWith('100.') ? 'Tailscale (desde cualquier red)' : 'misma Wi-Fi';
      console.log(`  ${tipo}: http://${i.address}:${PUERTO}/`);
    }
  }
  const nombre = hostname().replace(/\.local$/, '');
  console.log(`  por nombre (misma Wi-Fi): http://${nombre}.local:${PUERTO}/`);
  console.log('Niveles del juego: /juego/#/cuadra  /juego/#/encerrado  /juego/#/cochera   (agregá ?fps para ver los cuadros por segundo)');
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
