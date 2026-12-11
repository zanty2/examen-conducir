// Comprobación del sitio PUBLICADO, para correr después de cada publicación (PUBLICAR.md).
// Pega contra producción: sacaelregistro.com.ar y la mudanza de examen-conducir.vercel.app.
//
//   node test/test-publicado.mjs
//
// Toda visita lleva ?medicion=prueba (los eventos llegan a PostHog marcados como prueba) y usa un
// perfil nuevo de Chromium, con progreso inventado: nada de nadie. Solo deja pasar los dos dominios y
// el destino de la medición; cualquier otro pedido se corta y cuenta como falla. Necesita conexión y
// playwright-core (PLAYWRIGHT_CORE o la ruta de abajo). No es parte de la suite.
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { NIVELES } from '../juego/js/niveles.js';

const RUTAS_PLAYWRIGHT = [
  process.env.PLAYWRIGHT_CORE,
  '/Users/santiago/Desktop/Videos/Adrian/SKILL PEDRO/animaciones-adrian/tools/node_modules/playwright-core',
].filter(Boolean);
const rutaPw = RUTAS_PLAYWRIGHT.find(r => existsSync(r));
if (!rutaPw) { console.log('playwright-core no disponible: comprobación salteada'); process.exit(0); }
const { chromium } = createRequire(import.meta.url)(rutaPw);

const NUEVO = 'https://sacaelregistro.com.ar';
const VIEJO = 'https://examen-conducir.vercel.app';
const MARCA = 'medicion=prueba';
const PERMITIDOS = new Set(['sacaelregistro.com.ar', 'www.sacaelregistro.com.ar', 'examen-conducir.vercel.app', 'us.i.posthog.com']);

let fallas = 0, pruebas = 0;
function ok(cond, nombre, detalle = '') {
  pruebas++; if (!cond) fallas++;
  console.log(`${cond ? '✓' : '✗'} ${nombre}${detalle ? ` (${detalle})` : ''}`);
}

// ------------------------------------------------------- encabezados, sin navegador
const pedir = url => fetch(url, { redirect: 'manual' });
// Si lo publicado es el interruptor de apagado de CLAUDE.md (sin PRECACHE y con registration.unregister(),
// como esApagado en test-offline.mjs), no hay service worker que esperar: la app ya no lo registra.
let interruptor = false;
try {
  const r = await pedir(`${NUEVO}/?${MARCA}`);
  ok(r.status === 200 && /script-src 'self'(;|$)/.test(r.headers.get('content-security-policy') || '')
    && r.headers.get('x-frame-options') === 'DENY' && r.headers.get('x-content-type-options') === 'nosniff',
  'la portada responde 200 con la CSP y las cabeceras de seguridad', String(r.status));
  const sw = await pedir(`${NUEVO}/sw.js`);
  const textoSw = await sw.text();
  interruptor = !/const PRECACHE = \[/.test(textoSw) && /registration\.unregister\(\)/.test(textoSw);
  ok(sw.status === 200 && sw.headers.get('cache-control') === 'no-cache' && /PREFIJO = 'sacaelregistro-'/.test(textoSw),
    `sw.js sin caché y con las cachés sacaelregistro-*${interruptor ? ' (es el interruptor de apagado)' : ''}`);
  const js = await pedir(`${NUEVO}/js/app.js`);
  ok(js.headers.get('cache-control') === 'public, max-age=0, must-revalidate', 'los módulos se revalidan en cada carga', js.headers.get('cache-control'));
  const no = await pedir(`${NUEVO}/no-existe/x?${MARCA}`);
  ok(no.status === 404, 'lo que no existe responde 404', String(no.status));
  const oculto = await pedir(`${NUEVO}/_headers`);
  ok(oculto.status === 404, 'el _headers no se sirve', String(oculto.status));
  const juego = await pedir(`${NUEVO}/juego?${MARCA}`);
  ok(juego.status === 307 && /^\/juego\/\?/.test(juego.headers.get('location') || ''), '/juego lleva a /juego/', `${juego.status} → ${juego.headers.get('location')}`);
  const malas = [];
  for (const n of NIVELES) {
    const r = await pedir(`${NUEVO}/juego/${n.id}/?${MARCA}`);
    const html = await r.text();
    const imagen = (html.match(/property="og:image" content="([^"]+)"/) || [])[1];
    const img = imagen ? await pedir(imagen) : null;
    if (r.status !== 200 || !html.includes(n.nombre) || imagen !== `${NUEVO}/juego/img/niveles/${n.id}.png`
      || img.status !== 200 || img.headers.get('content-type') !== 'image/png') malas.push(`${n.id}: ${r.status}, ${imagen}`);
  }
  ok(!malas.length, 'cada nivel tiene su página, con su nombre y su imagen para compartir', malas.join(' | '));
  const viejo = await pedir(`${VIEJO}/?${MARCA}`);
  ok(viejo.status === 200 && viejo.headers.get('cache-control') === 'no-cache' && /sacaelregistro\.com\.ar/.test(await viejo.text()),
    'el dominio viejo sirve la página de mudanza, sin caché', String(viejo.status));
  const apagado = await pedir(`${VIEJO}/sw.js`);
  const textoApagado = await apagado.text();
  ok(apagado.status === 200 && /unregister\(\)/.test(textoApagado) && /PREFIJO = 'examen-conducir-'/.test(textoApagado),
    'el dominio viejo sirve el service worker de apagado, sin redirigir', String(apagado.status));
  const red = await pedir(`${VIEJO}/js/app.js?v=44`);
  ok(red.status === 308 && red.headers.get('location') === `${NUEVO}/js/app.js?v=44`,
    'lo demás del dominio viejo redirige con 308 a la misma ruta del nuevo', `${red.status} → ${red.headers.get('location')}`);
} catch (e) {
  fallas++; console.log(`✗ los encabezados no se pudieron pedir: ${e.message}`);
}

// ------------------------------------------------------------------- en Chromium
const navegador = await chromium.launch();
const externos = [];
const medicion = [];

// Un contexto con su lista de errores, de violaciones de la CSP y de navegaciones. Con `sembrar`,
// el dominio viejo arranca con progreso inventado, antes de que corra la página de mudanza.
async function abrir(opciones = {}, { sembrar = false } = {}) {
  const contexto = await navegador.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, ...opciones });
  const errores = [], navegaciones = [];
  await contexto.addInitScript(conProgreso => {
    window.__violaciones = [];
    document.addEventListener('securitypolicyviolation', e => {
      window.__violaciones.push(`${e.violatedDirective} ${e.blockedURI || ''} ${e.sourceFile || ''}:${e.lineNumber || ''}`.trim());
    });
    if (conProgreso && location.hostname === 'examen-conducir.vercel.app' && !localStorage.getItem('examen-conducir:resumen')) {
      localStorage.setItem('tema', 'oscuro');
      localStorage.setItem('examen-conducir:resumen', JSON.stringify({ version: 1, intentos: 3, mejores: { examen: 92 }, examenes: [62, 80, 92] }));
      localStorage.setItem('examen-conducir:historial', JSON.stringify({ version: 1, items: { 'senal:ñandú-cruzando': { vistas: 3, fallos: 1, ultimoFallo: 1765400000000, ultimaVista: 1765400000000 } } }));
      localStorage.setItem('otra-app:cosa', 'no viaja');
    }
  }, sembrar);
  await contexto.route('**/*', route => {
    const u = new URL(route.request().url());
    if (!PERMITIDOS.has(u.hostname)) { externos.push(u.href); return route.abort(); }
    if (route.request().isNavigationRequest()) navegaciones.push(`${u.origin}${u.pathname}${u.search}`);
    return route.continue();
  });
  contexto.on('response', r => {
    if (new URL(r.url()).hostname !== 'us.i.posthog.com' || r.request().method() !== 'POST') return;
    const cuerpo = r.request().postData() || '';
    medicion.push({ estado: r.status(), prueba: /"prueba":\s*true/.test(cuerpo), evento: (cuerpo.match(/"event":"([^"]+)"/) || [])[1] });
  });
  const pagina = await contexto.newPage();
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  pagina.on('pageerror', e => errores.push(String(e)));
  return { contexto, pagina, errores, navegaciones };
}
const violaciones = p => p.evaluate(() => window.__violaciones.slice());
const lista = p => p.waitForFunction(() => window.__appLista === true && !document.querySelector('#app .estado-carga'), null, { timeout: 20000 });

try {
  // ---------------------------------------------------------------- el teórico
  {
    const { contexto, pagina, errores } = await abrir();
    await pagina.goto(`${NUEVO}/?${MARCA}`);
    await lista(pagina);
    ok(await pagina.locator('h1').first().isVisible(), 'la portada arranca');
    await pagina.goto(`${NUEVO}/?${MARCA}#/preguntas`);
    await pagina.locator('form button[type="submit"]').first().click();
    await pagina.locator('button.opcion').first().waitFor({ timeout: 20000 });
    const ancho = await pagina.evaluate(() => document.querySelector('.barra > div').style.width);
    ok(/^\d+(\.\d+)?%$/.test(ancho), 'la barra del quiz toma su ancho por CSSOM', ancho);
    await pagina.locator('button.opcion').first().click();
    for (const ruta of ['#/estacionamiento', '#/simulador?ejercicio=paralelo&modo=guiado', '#/catalogo', '#/senales', '#/examen']) {
      await pagina.goto(`${NUEVO}/?${MARCA}${ruta}`);
      await lista(pagina);
      await pagina.waitForTimeout(500);
    }
    const v = await violaciones(pagina);
    ok(v.length === 0, 'ninguna pantalla del teórico choca con la CSP', v.join(' | '));
    await pagina.goto(`${NUEVO}/juego/?${MARCA}#/cochera`);
    await pagina.waitForFunction(() => window.__juego && window.__juego.partida && window.__juego.partida.nivel.id === 'cochera', null, { timeout: 20000 });
    ok((await violaciones(pagina)).length === 0, 'el juego abre la cochera en /juego/ sin chocar con la CSP');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // --------------------------------- links de los reels (los de ahora y los viejos)
  {
    const { contexto, pagina, errores } = await abrir();
    for (const [desde, hasta, nivel] of [
      [`/juego/cochera/?r=reel04&${MARCA}`, `/juego/?r=reel04&${MARCA}#/cochera`, 'cochera'],
      [`/?r=reel03&${MARCA}#/cochera`, `/juego/?r=reel03&${MARCA}#/cochera`, 'cochera'],
      [`/?${MARCA}#/2/como`, `/juego/?${MARCA}#/2/como`, 'encerrado'],
      [`/?r=reel01&n=1&${MARCA}`, `/juego/?r=reel01&n=1&${MARCA}`, 'cuadra'],
    ]) {
      await pagina.goto(`${NUEVO}${desde}`);
      await pagina.waitForFunction(() => window.__juego && window.__juego.nivel, null, { timeout: 20000 }).catch(() => {});
      const llego = await pagina.evaluate(() => ({ url: location.href, nivel: window.__juego && window.__juego.nivel && window.__juego.nivel.id }));
      ok(llego.url === `${NUEVO}${hasta}` && llego.nivel === nivel, `${desde} lleva al juego, en ${nivel}`, llego.url.replace(NUEVO, ''));
    }
    const eventos = await pagina.evaluate(() => window.__juego.eventos);
    ok(eventos.some(e => e.ref === 'reel01'), 'el ?r= del reel llega a la medición del juego');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ----------------------------------------------------------------------- 404
  {
    const { contexto, pagina } = await abrir();
    const r = await pagina.goto(`${NUEVO}/no-existe/x?${MARCA}`);
    const e = await pagina.evaluate(() => ({
      h1: (document.querySelector('h1') || {}).textContent, hojas: document.styleSheets.length,
      letra: getComputedStyle(document.body).fontFamily,
      enlaces: [...document.querySelectorAll('a')].map(a => a.getAttribute('href')).join(' '),
    }));
    ok(r.status() === 404 && /Esta página no existe/.test(e.h1 || ''), 'lo que no existe da la 404 propia', String(r.status()));
    ok(e.hojas > 0 && !/Times/.test(e.letra), 'la 404 tiene los estilos del sitio', e.letra.slice(0, 30));
    ok(/(^| )\/( |$)/.test(e.enlaces) && / \/juego\/( |$)/.test(e.enlaces), 'la 404 ofrece Ir al inicio y Jugar', e.enlaces);
    ok((await violaciones(pagina)).length === 0, 'la 404 no choca con la CSP');
    await contexto.close();
  }

  // ---------------------------------------------------------- service worker
  {
    const { contexto, pagina, errores } = await abrir({ serviceWorkers: 'allow' });
    await pagina.goto(`${NUEVO}/?${MARCA}`);
    await lista(pagina);
    if (interruptor) {
      // Con un perfil nuevo casi siempre da bien: no prueba que el apagado le llegue a quien ya lo tenía
      // (eso no se ve después de publicar), pero la comprobación termina y no da dos fallas esperadas.
      const e = await pagina.evaluate(async () => ({
        registros: (await navigator.serviceWorker.getRegistrations()).length,
        controlada: !!navigator.serviceWorker.controller,
        caches: (await caches.keys()).filter(n => n.startsWith('sacaelregistro-')),
      }));
      ok(!e.registros && !e.controlada && !e.caches.length, 'con el interruptor, la visita no deja service worker ni cachés del sitio', JSON.stringify(e));
    } else {
      const sw = await pagina.evaluate(async () => {
        // ready no falla nunca: si el service worker no llega a activarse, sin tope la comprobación
        // quedaría esperando para siempre en vez de avisarlo y seguir.
        const activo = await Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise(r => setTimeout(r, 30000, false))]);
        const nombres = await caches.keys();
        const armazon = nombres.find(n => n.startsWith('sacaelregistro-armazon-'));
        return { activo, nombres, guardados: armazon ? (await (await caches.open(armazon)).keys()).length : 0 };
      });
      const precache = (readFileSync(new URL('../sw.js', import.meta.url), 'utf8').match(/PRECACHE\s*=\s*\[([\s\S]*?)\]/) || [, ''])[1].match(/['"`][^'"`]+['"`]/g) || [];
      ok(sw.activo && sw.nombres.some(n => n.startsWith('sacaelregistro-armazon-')) && precache.length > 0 && sw.guardados >= precache.length,
        'el service worker se instala y guarda el armazón', `${sw.activo ? '' : 'no se activó en 30 s; '}${sw.guardados} guardados, ${precache.length} en PRECACHE`);
      await pagina.reload();
      await lista(pagina);
      ok(await pagina.evaluate(() => !!navigator.serviceWorker.controller), 'al recargar, la página la sirve el service worker');
    }
    ok((await violaciones(pagina)).length === 0, 'con el service worker, sin choques con la CSP');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------- mudanza real desde examen-conducir.vercel.app
  {
    const { contexto, pagina, errores, navegaciones } = await abrir({}, { sembrar: true });
    await pagina.goto(`${VIEJO}/?${MARCA}#/examen`);
    await pagina.waitForURL(u => u.origin === NUEVO, { timeout: 20000 });
    await lista(pagina);
    await pagina.waitForTimeout(800);
    const e = await pagina.evaluate(() => ({
      url: location.href, tema: document.documentElement.dataset.tema,
      resumen: localStorage.getItem('examen-conducir:resumen'), historial: localStorage.getItem('examen-conducir:historial'),
      ajena: localStorage.getItem('otra-app:cosa'), eventos: window.__medicion ? window.__medicion.eventos : [],
    }));
    ok(navegaciones[0] === `${VIEJO}/?${MARCA}` && navegaciones[1] === `${NUEVO}/?r=examen-conducir&${MARCA}`,
      'la página del dominio viejo manda al nuevo; al servidor le llega solo la dirección, sin el progreso', navegaciones.join(' → '));
    ok(e.url === `${NUEVO}/?r=examen-conducir&${MARCA}#/examen`, 'llega a la misma pantalla y la dirección queda sin el traspaso', e.url.replace(NUEVO, ''));
    ok(e.resumen && JSON.parse(e.resumen).examenes.join() === '62,80,92', 'el resumen de los simulacros llegó');
    ok(e.historial && JSON.parse(e.historial).items['senal:ñandú-cruzando'], 'el historial llegó entero (con eñes y tildes)');
    ok(e.ajena === null, 'lo de otras apps no viaja');
    ok(e.tema === 'oscuro', 'el tema elegido en el dominio viejo se aplica');
    ok(e.eventos.length > 0 && e.eventos[0].ref === 'examen-conducir' && e.eventos.every(x => x.prueba === true && !String(x.$current_url).includes('traspaso')),
      'la medición ve la visita con ref examen-conducir, marcada como prueba y sin el traspaso');
    ok((await violaciones(pagina)).length === 0, 'la llegada no choca con la CSP');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }
  {
    const { contexto, pagina } = await abrir();
    await pagina.goto(`${VIEJO}/?${MARCA}#/preguntas`);
    await pagina.waitForURL(u => u.origin === NUEVO, { timeout: 20000 });
    await lista(pagina);
    ok(pagina.url() === `${NUEVO}/?r=examen-conducir&${MARCA}#/preguntas`, 'sin progreso guardado también se muda, a la misma pantalla', pagina.url().replace(NUEVO, ''));
    await contexto.close();
  }

  // ------------------------------------------------------------- la medición
  await new Promise(r => setTimeout(r, 1500));
  ok(medicion.length > 0 && medicion.every(m => m.estado === 200), 'la medición llega a PostHog con la CSP puesta',
    `${medicion.length} eventos: ${[...new Set(medicion.map(m => `${m.evento}:${m.estado}`))].join(' ')}`);
  ok(medicion.length > 0 && medicion.every(m => m.prueba), 'todos los eventos van marcados como prueba');
  ok(externos.length === 0, 'ningún pedido a otro servidor', externos.slice(0, 3).join(' '));
} catch (e) {
  fallas++; console.log(`✗ la comprobación se cortó: ${e.message.split('\n')[0]}`);
} finally {
  await navegador.close();
}
console.log(fallas ? `\n${fallas} de ${pruebas} fallaron` : `\nTodo OK (${pruebas} comprobaciones del sitio publicado)`);
process.exit(fallas ? 1 : 0);
