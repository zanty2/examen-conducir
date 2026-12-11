// Publicación en sacaelregistro.com.ar (etapa 6 de la integración): el sitio sin
// código ni estilos en línea (lo exige la CSP), el `_headers` de Cloudflare, lo que
// arma preparar-publicacion.mjs, wrangler.jsonc, la página 404, los links viejos
// del juego y la mudanza desde examen-conducir.vercel.app (vercel.json, la página
// de dominio-viejo/ con el traspaso del progreso, su service worker de apagado y
// js/traspaso.js, que recibe el progreso del lado nuevo).
//
// Lo corre `node test/test.mjs`. En un navegador de verdad, con la CSP puesta:
// `node test/test-navegador.mjs`.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script, createContext, runInContext } from 'node:vm';
import { archivoEncabezados, encabezadosDe, leerEncabezados, politicaContenido } from '../herramientas/encabezados.mjs';
import { imagenDeNivel, paginaDeNivel, paginaDeRuta } from '../herramientas/paginas-niveles.mjs';
import { PUBLICO, conHuella, detalleDeFalla, pedidosDe, precacheDe } from '../herramientas/preparar-publicacion.mjs';
import { NIVELES } from '../juego/js/niveles.js';
import { DESTINO } from '../js/medicion.js';
import { aplicarTraspaso, claveTraspasable, leerTraspaso, recibirTraspaso, rutaValida } from '../js/traspaso.js';
import { esLinkDelJuego, leerRuta } from '../js/ruta.js';
import { armarExamenCompleto, crearSesion, irA, responder } from '../js/quiz.js';
import { claveDeItem } from '../js/repaso.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = f => readFileSync(join(raiz, f), 'utf8');
const NUEVO = 'https://sacaelregistro.com.ar/';

let fallos = 0;
function check(cond, archivo, msg, detalle = '') {
  if (!cond) {
    console.error(`  ✘ ${archivo}: ${msg}${detalle ? ` — ${detalle}` : ''}`);
    fallos++;
  }
}

function archivosJs(dir) {
  const lista = [];
  (function recorrer(d) {
    for (const f of readdirSync(join(raiz, d))) {
      const r = `${d}/${f}`;
      if (statSync(join(raiz, r)).isDirectory()) recorrer(r);
      else if (r.endsWith('.js')) lista.push(r);
    }
  })(dir);
  return lista;
}

// localStorage de mentira con la interfaz del navegador.
function almacen(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    m,
    get length() { return m.size; },
    key: i => [...m.keys()][i] ?? null,
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
  };
}

// ------------------------------------------------------------------ CSP

function probarSinCodigoEnLinea() {
  console.log('— Sin código ni estilos en línea (CSP del sitio publicado) —');
  for (const pagina of ['index.html', 'juego/index.html', '404.html']) {
    const html = leer(pagina);
    const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)].map(m => m[1]);
    check(scripts.length && scripts.every(a => /\ssrc=/.test(a)), pagina, 'todo <script> trae su código de un archivo (src)', scripts.filter(a => !/\ssrc=/.test(a)).join(' | '));
    check(!/<style\b/i.test(html), pagina, 'sin <style> (tampoco dentro de <noscript>)');
    check(!/\sstyle\s*=/i.test(html), pagina, 'sin atributos style=');
    check(!/\son[a-z]+\s*=/i.test(html), pagina, 'sin manejadores onclick= y parecidos');
    check(!/javascript:/i.test(html), pagina, 'sin links javascript:');
  }
  for (const f of [...archivosJs('js'), ...archivosJs('juego/js')]) {
    const fuente = leer(f);
    const codigo = fuente.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
    check(!/\sstyle=["'$]/.test(codigo), f, 'el HTML que arma no trae style= (el ancho va por CSSOM)', (codigo.match(/.*\sstyle=["'$].*/) || [''])[0].trim().slice(0, 120));
    check(!/\son[a-z]+=["']/.test(codigo), f, 'el HTML que arma no trae manejadores onclick=');
    check(!/setAttribute\(\s*['"](?:style|on[a-z]+)['"]/.test(codigo), f, 'sin setAttribute de style ni de manejadores');
    check(!/createElement\(\s*['"]style['"]/.test(codigo) && !/\binsertRule\(/.test(codigo), f, 'sin hojas de estilo armadas en el momento');
    check(!/\beval\(|new Function\(|set(?:Timeout|Interval)\(\s*['"`]/.test(codigo), f, 'sin código armado con texto (eval, new Function)');
    check(!/javascript:/.test(codigo), f, 'sin links javascript:');
  }
  check(/@media \(scripting: none\) \{ \.estado-carga \{ display: none; \} \}/.test(leer('css/styles.css')), 'css/styles.css',
    'sin JavaScript se oculta el «Cargando…» (antes era un <style> dentro del <noscript>)');
  const app = leer('js/app.js');
  check(/v\.querySelector\('\.barra > div'\)\.style\.width = /.test(app), 'js/app.js', 'la barra de progreso del quiz toma su ancho por CSSOM');
  check(/querySelectorAll\('\[data-ancho\]'\)\) s\.style\.width = /.test(leer('js/estacionamiento/simulador.js')), 'js/estacionamiento/simulador.js',
    'las barras del puntaje por aspecto toman su ancho por CSSOM');
  const index = leer('index.html');
  check(index.indexOf('src="js/tema-inicial.js"') > 0 && index.indexOf('src="js/tema-inicial.js"') < index.indexOf('</head>'), 'index.html',
    'el tema guardado se aplica desde el <head>, antes de pintar (js/tema-inicial.js)');
  check(index.indexOf('src="js/aviso-carga.js"') > index.indexOf('src="js/app.js'), 'index.html', 'el aviso de carga (12 s) va después de la app, en un script clásico');
  const aviso = leer('js/aviso-carga.js');
  check(/window\.__appLista/.test(aviso) && /12000/.test(aviso) && /location\.reload\(\)/.test(aviso) && !/^\s*(?:import|export)\b/m.test(aviso),
    'js/aviso-carga.js', 'a los 12 s sin app, cambia el spinner por un aviso con Reintentar');
  check(/src="\.\.\/js\/tema-inicial\.js"/.test(leer('juego/index.html')) && !existsSync(join(raiz, 'juego/js/tema-inicial.js')), 'juego/index.html',
    'el juego usa el mismo js/tema-inicial.js del sitio (una sola copia)');
}

function probarEncabezados() {
  console.log('— _headers de Cloudflare —');
  const texto = archivoEncabezados(DESTINO.host);
  let reglas = [];
  try { reglas = leerEncabezados(texto); } catch (e) { check(false, '_headers', 'se puede leer', e.message); }
  check(reglas.length > 0 && reglas.length <= 100, '_headers', 'entre 1 y 100 reglas (límite de Cloudflare)', String(reglas.length));
  check(texto.split('\n').every(l => l.length <= 2000), '_headers', 'ninguna línea pasa los 2.000 caracteres (límite de Cloudflare)');
  const csp = politicaContenido(DESTINO.host);
  const directiva = nombre => ((`; ${csp}`).match(new RegExp(`; ${nombre} ([^;]*)`)) || [])[1] || '';
  check(directiva('default-src') === "'self'" && directiva('script-src') === "'self'" && directiva('style-src') === "'self'", '_headers',
    'CSP: scripts y estilos solo de archivos propios (nada en línea)', csp);
  check(directiva('connect-src').split(' ').sort().join(' ') === ["'self'", new URL(DESTINO.host).origin].sort().join(' '), '_headers',
    'CSP: solo se conecta al sitio y al destino de la medición', directiva('connect-src'));
  check(directiva('img-src') === "'self' data:" && /data:image\/webp;base64/.test(leer('js/app.js')), '_headers',
    'CSP: imágenes propias y data: (la prueba de WebP de js/app.js usa una)');
  check(directiva('frame-ancestors') === "'none'" && directiva('object-src') === "'none'" && directiva('base-uri') === "'none'" && directiva('form-action') === "'none'",
    '_headers', 'CSP: sin marcos ajenos, plugins, <base> ni envíos de formularios');
  // Cada formulario del sitio se maneja con JavaScript (form-action 'none' frenaría un envío de verdad).
  for (const f of ['js/app.js', 'js/estacionamiento/simulador.js']) {
    const fuente = leer(f);
    const formularios = (fuente.match(/<form\b/g) || []).length;
    const manejados = (fuente.match(/addEventListener\('submit', e => \{\s*e\.preventDefault\(\);/g) || []).length;
    check(formularios === manejados, f, 'cada <form> frena el envío con preventDefault (la CSP prohíbe enviarlo)', `${formularios} formularios, ${manejados} manejados`);
  }
  const permisos = encabezadosDe('/', texto).get('permissions-policy') || '';
  check(permisos && !/fullscreen/.test(permisos), '_headers', 'Permissions-Policy no apaga la pantalla completa (la usa el simulador)', permisos);
  // Un solo Cache-Control por ruta: Cloudflare juntaría dos con coma.
  for (const [ruta, esperado] of [['/', null], ['/index.html', null], ['/sw.js', 'no-cache'], ['/manifest.webmanifest', 'no-cache'],
    ['/js/app.js', 'public, max-age=0, must-revalidate'], ['/img/senales/pare.webp', 'public, max-age=86400, stale-while-revalidate=604800'],
    ['/juego/js/principal.js', null], ['/data/preguntas.json', null]]) {
    const h = encabezadosDe(ruta, texto);
    check((h.get('cache-control') || null) === esperado, '_headers', `${ruta}: Cache-Control ${esperado || 'el de Cloudflare (sin fijar)'}`, String(h.get('cache-control')));
    check(h.get('x-content-type-options') === 'nosniff' && /default-src 'self'/.test(h.get('content-security-policy') || ''), '_headers', `${ruta}: lleva la CSP y nosniff`);
  }
  // El lector sigue las reglas de Cloudflare (lo usa herramientas/servir.mjs).
  const prueba = encabezadosDe('/a/b', '/*\n  X-A: 1\n/a/*\n  X-A: 2\n  ! X-B\n/*\n  X-B: 3\n/a/:x\n  X-C: 4\n/c\n  X-D: 5\n');
  check(prueba.get('x-a') === '1, 2' && prueba.get('x-b') === '3' && prueba.get('x-c') === '4' && !prueba.has('x-d'), 'herramientas/encabezados.mjs',
    'leerEncabezados: junta con coma, ! quita, * y :nombre como comodines', JSON.stringify(Object.fromEntries(prueba)));
}

// ------------------------------------------------------------ publicar/

function probarArmado() {
  console.log('— Lo que se publica (preparar-publicacion.mjs, wrangler.jsonc, 404.html) —');
  const debajo = ruta => PUBLICO.some(p => ruta === p || ruta.startsWith(`${p}/`));
  for (const nunca of ['test', 'docs', 'herramientas', 'dominio-viejo', 'CLAUDE.md', 'README.md', 'vercel.json', 'wrangler.jsonc', 'juego/test', 'juego/docs', 'juego/herramientas', 'juego/CLAUDE.md', 'juego/README.md', 'PUBLICAR.md', '.vercel', '.git']) {
    check(!debajo(nunca) && !debajo(`${nunca}/x`), 'herramientas/preparar-publicacion.mjs', `no publica ${nunca}`);
  }
  for (const p of PUBLICO) check(existsSync(join(raiz, p)), 'herramientas/preparar-publicacion.mjs', `lo que publica existe: ${p}`);
  for (const pagina of ['index.html', 'juego/index.html', '404.html']) {
    for (const pedido of pedidosDe(raiz, pagina)) {
      check(debajo(pedido) && existsSync(join(raiz, pedido)), 'herramientas/preparar-publicacion.mjs', `se publica lo que pide ${pagina}`, pedido);
    }
  }
  // El interruptor de apagado (CLAUDE.md) no guarda nada: se publica tal cual.
  const apagado = leer('dominio-viejo/sw.js');
  check(conHuella(apagado, leer) === apagado, 'herramientas/preparar-publicacion.mjs', 'el service worker de apagado se publica sin tocar');
  const sw = leer('sw.js');
  if (/const PRECACHE = \[/.test(sw)) {
    const precache = precacheDe(sw);
    check(precache.length > 20 && precache.every(debajo), 'herramientas/preparar-publicacion.mjs', 'se publica todo lo que guarda el service worker',
      precache.filter(r => !debajo(r)).join(', '));
    // Sin la huella, la copia que guardó cada navegador no se renovaría nunca.
    const contenido = new Map(precache.map(a => [a, leer(a)]));
    const publicar = tocado => conHuella(sw, a => contenido.get(a) + (a === tocado ? '\n' : ''));
    const publicado = publicar();
    check(/^const VERSION_ARMAZON = '\d+-[0-9a-f]{12}';/m.test(publicado) && publicado === publicar(), 'herramientas/preparar-publicacion.mjs',
      'el sw.js publicado lleva la huella de la copia (la misma si nada cambió)', (publicado.match(/^const VERSION_ARMAZON.*/m) || [''])[0]);
    const iguales = precache.filter(a => publicar(a) === publicado);
    check(!iguales.length, 'herramientas/preparar-publicacion.mjs', 'si cambia cualquier archivo de la copia, cambia la huella', iguales.join(', '));
    try { new Script(publicado, { filename: 'publicar/sw.js' }); } catch (e) { check(false, 'herramientas/preparar-publicacion.mjs', 'el sw.js publicado es un script válido', e.message); }
  }

  // Si una suite falla, dice qué falló: el teórico informa por stderr y el juego por stdout.
  for (const [caso, falla, detalle] of [
    ['del teórico', { stdout: Buffer.from('— Ruta —\n'), stderr: Buffer.from('  ✘ js/ruta.js: lo que falló\n\n1 fallo(s).\n') }, '✘ js/ruta.js: lo que falló'],
    ['del juego', { stdout: Buffer.from('✓ bien\n✗ lo que falló\n'), stderr: Buffer.from('') }, '✗ lo que falló'],
    ['que se corta', { stdout: Buffer.from('— Ruta —\n'), stderr: Buffer.from('SyntaxError: Unexpected token\n') }, 'SyntaxError: Unexpected token'],
  ]) {
    const dicho = detalleDeFalla(falla);
    check(dicho.includes(detalle) && !/✓|— Ruta/.test(dicho), 'herramientas/preparar-publicacion.mjs', `dice qué falló en una suite ${caso}`, JSON.stringify(dicho));
  }
  const ignorado = leer('.gitignore');
  check(/^publicar\/$/m.test(ignorado) && /^\.wrangler\/$/m.test(ignorado), '.gitignore', 'publicar/ y .wrangler/ no van al repositorio');

  let wrangler = null;
  try {
    wrangler = JSON.parse(leer('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'));
  } catch (e) { check(false, 'wrangler.jsonc', 'se puede leer', e.message); }
  if (wrangler) {
    check(wrangler.name === 'sacaelregistro', 'wrangler.jsonc', 'el mismo Worker que publicaba el juego (sacaelregistro)');
    check(wrangler.assets?.directory === './publicar' && !wrangler.main, 'wrangler.jsonc', 'solo archivos estáticos, desde publicar/');
    check(wrangler.assets?.not_found_handling === '404-page', 'wrangler.jsonc',
      'lo que no existe da 404.html con estado 404 (con «single-page-application» una imagen que falta llegaría como la portada con 200)');
    const rutas = (wrangler.routes || []).map(r => r.custom_domain && r.pattern).sort().join(' ');
    check(rutas === 'sacaelregistro.com.ar www.sacaelregistro.com.ar', 'wrangler.jsonc', 'el dominio propio y www', rutas);
    check(wrangler.workers_dev === false, 'wrangler.jsonc', 'sin la copia en *.workers.dev: una sola dirección para el sitio');
  }

  const html404 = leer('404.html');
  const v = p => (leer(p).match(/styles\.css\?v=(\d+)/) || [])[1];
  check(v('404.html') && v('404.html') === v('index.html'), '404.html', 'el mismo ?v de la hoja de estilos que index.html', `${v('404.html')} / ${v('index.html')}`);
  check([...html404.matchAll(/\s(?:href|src)="([^"]+)"/g)].every(m => m[1].startsWith('/')), '404.html', 'rutas absolutas: se sirve en cualquier dirección que no existe');
  check(/<meta name="robots" content="noindex">/.test(html404) && /href="\/"/.test(html404) && /href="\/juego\/"/.test(html404) && /<h1>/.test(html404),
    '404.html', 'no se indexa y lleva a la portada y al juego');
}

// -------------------------------------------------------- páginas por nivel

function probarPaginasDeNivel() {
  console.log('— Una página por nivel del juego (/juego/<id>/) —');
  const f = 'herramientas/paginas-niveles.mjs';
  const html = leer('juego/index.html');
  const deMeta = (p, nombre) => (p.match(new RegExp(`<meta (?:name|property)="${nombre}" content="([^"]*)"`)) || [])[1];
  for (const n of NIVELES) {
    const p = paginaDeNivel(html, n);
    const url = `${NUEVO}juego/${n.id}/`;
    check(!['css', 'js', 'img'].includes(n.id), f, `${n.id}: la dirección no pisa una carpeta del juego`);
    check(deMeta(p, 'og:url') === url && p.includes(`<link rel="canonical" href="${url}">`), f, `${n.id}: su propia dirección`, deMeta(p, 'og:url'));
    check(deMeta(p, 'og:title').startsWith(n.nombre) && p.includes(`<title>${deMeta(p, 'og:title')}</title>`), f, `${n.id}: su título`, deMeta(p, 'og:title'));
    check(deMeta(p, 'og:description').startsWith(n.situacion) && deMeta(p, 'description') === deMeta(p, 'og:description'), f, `${n.id}: su situación en la descripción`);
    check(deMeta(p, 'og:image') === NUEVO + imagenDeNivel(n) && deMeta(p, 'og:image:alt').startsWith(n.nombre), f, `${n.id}: su imagen`, deMeta(p, 'og:image'));
    const png = existsSync(join(raiz, imagenDeNivel(n))) ? readFileSync(join(raiz, imagenDeNivel(n))) : null;
    check(png && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630 && png.length < 300 * 1024, imagenDeNivel(n),
      'existe, mide 1200 × 630 y pesa menos de 300 KB (node juego/herramientas/generar-imagenes.mjs)');
    // Se sirve una carpeta más abajo que la del juego: pide exactamente lo mismo.
    const pedidos = t => [...t.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(m => m[1]);
    const enElJuego = pedidos(html).map(d => new URL(d, `${NUEVO}juego/`).href);
    const enElNivel = pedidos(p).map(d => new URL(d, url).href);
    const distintos = enElJuego.filter((d, i) => d !== enElNivel[i] && !d.startsWith(`${NUEVO}juego/#`) && d !== `${NUEVO}juego/`);
    check(enElNivel.length === enElJuego.length && !distintos.length, f, `${n.id}: los mismos archivos y links que la página del juego`, distintos.join(', '));
    check(pedidos(html).filter(d => d[0] === '#').join() === pedidos(p).filter(d => d[0] === '#').join(), f, `${n.id}: los links de la misma página siguen siendo internos (si no, «Juego» la recarga)`);
  }
  check(paginaDeRuta('/juego/cochera/', html) && ['/juego/', '/juego/cochera', '/juego/otra/', '/juego/js/', '/cochera/'].every(r => paginaDeRuta(r, html) === null),
    f, 'solo las direcciones de los niveles tienen página');
  let falla = '';
  try { paginaDeNivel(html.replace('og:image"', 'og:otra"'), NIVELES[0]); } catch (e) { falla = e.message; }
  check(/og:image/.test(falla), f, 'si la página del juego cambia de forma, avisa en vez de publicar a medias', falla);
}

// ----------------------------------------------------- links viejos del juego

function probarLinksDelJuego() {
  console.log('— Links viejos del juego en la portada —');
  const casos = [
    ['#/cochera', '', true], ['#/cochera/como', '', true], ['#/3', '', true], ['#/2/como', '', true], ['#/CUADRA', '', true],
    ['#/', '?r=reel03&n=2', true], ['', '?n=cochera', true], ['#/', '?r=reel03', false], ['#/4', '', false],
    ['#/preguntas', '?n=2', false], ['#/examen', '', false], ['#/catalogo?q=pare', '', false], ['#/estacionamiento?paso=3', '', false],
  ];
  for (const [hash, search, esperado] of casos) {
    check(esLinkDelJuego(leerRuta(hash).ruta, search) === esperado, 'js/ruta.js', `${hash || '(sin #)'}${search} ${esperado ? 'va' : 'no va'} al juego`);
  }
  check(/if \(esLinkDelJuego\(ruta, location\.search\)\) \{[\s\S]{0,400}?location\.replace\(`juego\/\$\{location\.search\}\$\{location\.hash\}`\);/.test(leer('js/app.js')),
    'js/app.js', 'el router manda esos links a juego/ con el ?r= y el nivel');
}

// --------------------------------------------- mudanza desde el dominio viejo

// Corre el script de dominio-viejo/index.html con un navegador de mentira.
function correrMudanza({ datos = {}, hash = '', search = '', sw = null, cachesIniciales = null } = {}) {
  const html = leer('dominio-viejo/index.html');
  const codigo = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
  const registro = { url: null, desregistrados: 0, borradas: [] };
  const nombres = cachesIniciales ? [...cachesIniciales] : null;
  const contexto = createContext({
    localStorage: almacen(datos),
    location: { hash, search, replace: u => { if (registro.url === null) registro.url = u; } },
    navigator: sw ? { serviceWorker: { getRegistrations: () => Promise.resolve(sw.map(() => ({ unregister: () => { registro.desregistrados++; return Promise.resolve(true); } }))) } } : {},
    caches: nombres ? { keys: () => Promise.resolve([...nombres]), delete: n => { registro.borradas.push(n); return Promise.resolve(true); } } : undefined,
    btoa, unescape, encodeURIComponent, Promise, setTimeout, JSON, Object,
  });
  contexto.window = contexto;
  runInContext(codigo, contexto);
  return registro;
}

async function probarMudanza() {
  console.log('— Mudanza desde examen-conducir.vercel.app —');
  // vercel.json: Vercel publica solo dominio-viejo/ y redirige todo lo demás.
  let vercel = {};
  try { vercel = JSON.parse(leer('vercel.json')); } catch (e) { check(false, 'vercel.json', 'es JSON válido', e.message); }
  const conocidas = new Set(['$schema', 'framework', 'installCommand', 'buildCommand', 'outputDirectory', 'redirects', 'headers']);
  for (const k of Object.keys(vercel)) check(conocidas.has(k), 'vercel.json', 'solo claves conocidas de primer nivel', k);
  check(vercel.buildCommand === 'node test/test.mjs', 'vercel.json', 'el build corre la suite (si falla, el dominio viejo no cambia)');
  check(vercel.outputDirectory === 'dominio-viejo', 'vercel.json', 'Vercel publica solo dominio-viejo/ (el sitio vive en Cloudflare)');
  check(readdirSync(join(raiz, 'dominio-viejo')).sort().join(' ') === 'index.html sw.js', 'dominio-viejo/', 'solo la página de mudanza y el service worker de apagado');
  const redireccion = (vercel.redirects || [])[0] || {};
  check((vercel.redirects || []).length === 1 && redireccion.permanent === true && redireccion.destination === `${NUEVO}$1`, 'vercel.json',
    'una sola redirección permanente al dominio nuevo, con la misma ruta');
  let patron = null;
  try { patron = new RegExp(`^${redireccion.source}$`); } catch (e) { check(false, 'vercel.json', 'la redirección es una expresión válida', e.message); }
  if (patron) {
    for (const [ruta, destino] of [['/', null], ['/index.html', null], ['/sw.js', null], ['/img/senales/pare.png', 'img/senales/pare.png'],
      ['/manifest.webmanifest', 'manifest.webmanifest'], ['/js/app.js', 'js/app.js'], ['/sitemap.xml', 'sitemap.xml'], ['/robots.txt', 'robots.txt']]) {
      const m = ruta.match(patron);
      check(destino === null ? !m : (m && m[1] === destino), 'vercel.json', destino === null ? `${ruta} no se redirige (la sirve dominio-viejo/)` : `${ruta} → ${NUEVO}${destino}`);
    }
  }
  const global = (vercel.headers || []).find(r => r.source === '/(.*)');
  const valor = k => global?.headers.find(h => h.key === k)?.value;
  check(valor('Cache-Control') === 'no-cache' && valor('X-Content-Type-Options') === 'nosniff', 'vercel.json',
    'la página de mudanza y su service worker se revalidan en cada visita');

  // El service worker de apagado.
  const sw = leer('dominio-viejo/sw.js');
  try { new Script(sw, { filename: 'dominio-viejo/sw.js' }); } catch (e) { check(false, 'dominio-viejo/sw.js', 'es un script válido', e.message); }
  check(!/addEventListener\('fetch'/.test(sw) && !/PRECACHE/.test(sw), 'dominio-viejo/sw.js', 'no intercepta pedidos ni guarda nada');
  const oyentes = {};
  const almacenes = new Set(['examen-conducir-armazon-v1', 'examen-conducir-imagenes-v1', 'otra-app']);
  let desregistrado = false, salteo = false;
  const contextoSw = createContext({
    self: {
      addEventListener: (tipo, f) => { oyentes[tipo] = f; },
      skipWaiting: () => { salteo = true; },
      registration: { unregister: () => { desregistrado = true; return Promise.resolve(true); } },
    },
    caches: { keys: () => Promise.resolve([...almacenes]), delete: n => Promise.resolve(almacenes.delete(n)) },
    Promise,
  });
  runInContext(sw, contextoSw);
  oyentes.install?.({ waitUntil: () => {} });
  let espera = Promise.resolve();
  oyentes.activate?.({ waitUntil: p => { espera = p; } });
  await espera;
  check(salteo && desregistrado && [...almacenes].join() === 'otra-app', 'dominio-viejo/sw.js',
    'se activa sin esperar, borra las cachés examen-conducir-* (no las ajenas) y se desregistra', [...almacenes].join());

  // La página de mudanza: progreso y ruta viajan en el fragmento.
  const reloj = JSON.stringify({ version: 1, examenes: [62, 80, 92] });
  const datos = {
    tema: 'oscuro', 'examen-conducir:resumen': reloj, 'examen-conducir:historial': '{"version":1,"items":{"q001":{"vistas":2}}}',
    'boceto-ux:estacionamiento': '{"version":1}', 'otra-app:cosa': 'no', 'estacionar:id': 'tampoco',
  };
  let r = correrMudanza({ datos, hash: '#/examen' });
  check(r.url && r.url.startsWith(`${NUEVO}?r=examen-conducir#traspaso=`), 'dominio-viejo/index.html',
    'con progreso, redirige al dominio nuevo con ?r=examen-conducir y #traspaso=', String(r.url).slice(0, 80));
  const paquete = r.url && leerTraspaso(r.url.slice(r.url.indexOf('#')));
  check(paquete && paquete.ruta === '#/examen', 'dominio-viejo/index.html', 'la ruta de la visita viaja con el traspaso', JSON.stringify(paquete && paquete.ruta));
  check(paquete && Object.keys(paquete.datos).sort().join() === 'boceto-ux:estacionamiento,examen-conducir:historial,examen-conducir:resumen,tema',
    'dominio-viejo/index.html', 'viaja solo el progreso del teórico y el tema', paquete && Object.keys(paquete.datos).join());
  check(paquete && paquete.datos['examen-conducir:resumen'] === reloj, 'dominio-viejo/index.html', 'los valores llegan sin cambios');
  r = correrMudanza({ datos: { 'otra-app:cosa': 'x' }, hash: '#/estacionamiento?tipo=paralelo' });
  check(r.url === `${NUEVO}?r=examen-conducir#/estacionamiento?tipo=paralelo`, 'dominio-viejo/index.html', 'sin progreso, redirige directo a la misma ruta', String(r.url));
  r = correrMudanza({ datos: { tema: 'claro' }, hash: '#/examen', search: '?medicion=prueba' });
  check(r.url && r.url.startsWith(`${NUEVO}?r=examen-conducir&medicion=prueba#traspaso=`), 'dominio-viejo/index.html',
    'una comprobación con ?medicion=prueba llega marcada como prueba al dominio nuevo', String(r.url).slice(0, 80));
  r = correrMudanza({ hash: '#/', search: '?r=reel01&medicion=pruebas' });
  check(r.url === `${NUEVO}?r=examen-conducir#/`, 'dominio-viejo/index.html', 'solo ?medicion=prueba exacto pasa al dominio nuevo', String(r.url));
  r = correrMudanza({ hash: '#traspaso=raro' });
  check(r.url === `${NUEVO}?r=examen-conducir`, 'dominio-viejo/index.html', 'una ruta que no es del sitio no se pasa', String(r.url));
  r = correrMudanza({ datos: { tema: 'claro' }, sw: [1, 2], cachesIniciales: ['examen-conducir-armazon-v1', 'otra-app'] });
  await new Promise(resolver => setTimeout(resolver, 20));
  check(r.url && r.desregistrados === 2 && r.borradas.join() === 'examen-conducir-armazon-v1', 'dominio-viejo/index.html',
    'antes de irse desregistra el service worker viejo y borra solo sus cachés', `${r.desregistrados} desregistrados, borradas: ${r.borradas.join()}`);

  // Un usuario con mucho progreso: examen entero a medias, último resultado e historial de todo.
  const preguntas = JSON.parse(leer('data/preguntas.json')).preguntas.filter(q => !q.duplicadaDe && q.correcta !== null);
  const senales = JSON.parse(leer('data/senales.json')).senales;
  const visibles = senales.filter(s => s.verificacion === 'app-examen-de-reglas' || s.nombreApp);
  const examen = armarExamenCompleto(preguntas, visibles, visibles);
  const sesion = crearSesion(examen);
  for (let i = 0; i < sesion.items.length; i++) { irA(sesion, i); responder(sesion, 0); }
  const opts = { tipo: 'examen', titulo: 'Examen completo', feedback: false, volver: '#/examen' };
  const items = {};
  for (const it of [...examen, ...examen, ...examen]) items[`${claveDeItem(it)}${Object.keys(items).length}`] = { vistas: 7, fallos: 2, ultimoFallo: 1765400000000, ultimaVista: 1765400000000, caja: 3, proxima: 1765900000000 };
  const mucho = {
    tema: 'oscuro',
    'examen-conducir:sesion-activa': JSON.stringify({ version: 1, sesion, opts, actualizado: 1765400000000 }),
    'examen-conducir:ultimo-resultado': JSON.stringify({ version: 1, sesion, opts, fecha: 1765400000000 }),
    'examen-conducir:resumen': reloj,
    'examen-conducir:historial': JSON.stringify({ version: 1, items }),
    'examen-conducir:estacionamiento': JSON.stringify({ version: 1, mejores: { paralelo: 92 } }),
  };
  r = correrMudanza({ datos: mucho, hash: '#/continuar' });
  const grande = r.url && leerTraspaso(r.url.slice(r.url.indexOf('#')));
  check(grande && Object.keys(grande.datos).length === 6 && r.url.length < 1000000, 'dominio-viejo/index.html',
    'con mucho progreso viaja todo y la dirección queda por debajo de 1 MB', `${Math.round((r.url || '').length / 1024)} KB`);
  console.log(`  (dirección del traspaso con mucho progreso: ${Math.round((r.url || '').length / 1024)} KB)`);
  const enorme = { ...mucho, 'examen-conducir:sesion-activa': 'x'.repeat(900000) };
  r = correrMudanza({ datos: enorme });
  const recortado = r.url && leerTraspaso(r.url.slice(r.url.indexOf('#')));
  check(recortado && !('examen-conducir:sesion-activa' in recortado.datos) && 'examen-conducir:resumen' in recortado.datos && r.url.length < 1000000,
    'dominio-viejo/index.html', 'si no entra, deja afuera primero la sesión a medias y conserva el resumen');

  // El lado nuevo: js/traspaso.js.
  check(['tema', 'examen-conducir:historial', 'boceto-ux:resumen'].every(claveTraspasable)
    && !['estacionar:id', 'estacionar:medir', 'otra:cosa', 'examen-conducir:', '__proto__'].some(claveTraspasable),
    'js/traspaso.js', 'acepta solo el progreso del teórico y el tema (nunca la medición)');
  check(rutaValida('#/examen') === '#/examen' && rutaValida('#/catalogo?q=pare') === '#/catalogo?q=pare' && rutaValida('#traspaso=x') === ''
    && rutaValida('javascript:alert(1)') === '' && rutaValida('#/a#b') === '', 'js/traspaso.js', 'solo vuelve a rutas del sitio (#/…)');
  check(leerTraspaso('#traspaso=!!!') === null && leerTraspaso('#traspaso=') === null && leerTraspaso('#/examen') === null
    && leerTraspaso(`#traspaso=${Buffer.from('{"v":2,"datos":{}}').toString('base64url')}`) === null, 'js/traspaso.js', 'ignora un traspaso roto o de otra versión');
  const destino = almacen({ tema: 'claro', 'examen-conducir:resumen': 'de acá' });
  const guardadas = aplicarTraspaso({ ...paquete.datos, 'estacionar:medir': 'false', 'examen-conducir:resumen': 'de allá' }, destino);
  check(guardadas.sort().join() === 'boceto-ux:estacionamiento,examen-conducir:historial' && destino.getItem('tema') === 'claro'
    && destino.getItem('examen-conducir:resumen') === 'de acá' && destino.getItem('estacionar:medir') === null,
    'js/traspaso.js', 'guarda solo lo que falta: no pisa el progreso ni el tema de este dominio', guardadas.join());
  const ubicacion = { pathname: '/', search: '?r=examen-conducir', hash: '' };
  const historial = { state: null, direcciones: [], replaceState(_, __, u) { this.direcciones.push(u); } };
  const vacio = almacen();
  const conPaquete = correrMudanza({ datos, hash: '#/examen' }).url;
  ubicacion.hash = conPaquete.slice(conPaquete.indexOf('#'));
  const recibidas = recibirTraspaso({ ubicacion, almacen: vacio, historial });
  check(recibidas && recibidas.length === 4 && vacio.getItem('tema') === 'oscuro' && historial.direcciones.join() === '/?r=examen-conducir#/examen',
    'js/traspaso.js', 'recibe el progreso y deja en la dirección solo la ruta original (ni el router ni la medición ven el traspaso)', historial.direcciones.join());
  historial.direcciones.length = 0;
  check(recibirTraspaso({ ubicacion: { pathname: '/', search: '', hash: '#/preguntas' }, almacen: vacio, historial }) === null && !historial.direcciones.length,
    'js/traspaso.js', 'sin traspaso no toca nada');
  check(recibirTraspaso({ ubicacion: { pathname: '/', search: '', hash: '#traspaso=@@' }, almacen: vacio, historial }).length === 0 && historial.direcciones.join() === '/',
    'js/traspaso.js', 'con un traspaso roto, limpia la dirección y sigue');
  // La práctica a medias se recibe una sola vez: terminarla o descartarla acá borra su clave, y la
  // copia del dominio viejo sigue allá. Lo demás se puede volver a traer.
  const SESION = 'examen-conducir:sesion-activa';
  const conSesion = correrMudanza({ datos: { tema: 'oscuro', [SESION]: 'la de allá' } }).url;
  const entrarOtraVez = en => recibirTraspaso({ ubicacion: { pathname: '/', search: '', hash: conSesion.slice(conSesion.indexOf('#')) }, almacen: en, historial });
  const deVuelta = almacen();
  const primera = entrarOtraVez(deVuelta);
  deVuelta.removeItem(SESION);   // lo que hace borrarSesion() al terminarla o descartarla
  deVuelta.removeItem('tema');
  const segunda = entrarOtraVez(deVuelta);
  check(primera.sort().join() === `${SESION},tema` && segunda.join() === 'tema', 'js/traspaso.js',
    'una práctica terminada o descartada acá no vuelve al entrar otra vez por el dominio viejo', segunda.join());
  // Si acá había otra a medias, la del dominio viejo no se pierde: llega una vez, cuando esa se cierra.
  const ocupado = almacen({ [SESION]: 'la de acá' });
  const quedo = [0, 1, 2].map(() => {
    entrarOtraVez(ocupado);
    const queda = ocupado.getItem(SESION);
    ocupado.removeItem(SESION);
    return queda;
  });
  check(quedo.join() === 'la de acá,la de allá,', 'js/traspaso.js',
    'con otra práctica a medias acá, la del dominio viejo llega una sola vez y sin pisarla', quedo.join());
  const app = leer('js/app.js');
  const imports = [...app.matchAll(/^import\b.*$/gm)].map(m => m[0]);
  check(imports[0] === "import './traspaso.js';", 'js/app.js', 'importa js/traspaso.js antes que todo (antes que progreso.js y la medición)', imports[0]);
  check(!/^\s*import\b/m.test(leer('js/traspaso.js')), 'js/traspaso.js', 'no importa nada (así corre primero de verdad)');
}

export async function probar() {
  fallos = 0;
  probarSinCodigoEnLinea();
  probarEncabezados();
  probarArmado();
  probarPaginasDeNivel();
  probarLinksDelJuego();
  await probarMudanza();
  return fallos;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const n = await probar();
  if (n) { console.error(`\n${n} fallo(s).`); process.exit(1); }
  console.log('\nPublicación OK ✔');
}
