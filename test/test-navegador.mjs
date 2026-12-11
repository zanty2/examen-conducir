// El sitio en un navegador de verdad (Chromium sin ventana, con playwright-core) y con
// los encabezados del sitio publicado, la CSP incluida (herramientas/servir.mjs): que
// la CSP no frene nada, los links viejos del juego, el traspaso del progreso desde
// examen-conducir.vercel.app de punta a punta, el tema guardado antes de pintar, el
// aviso de carga y la página sin JavaScript.
//
//   node test/test-navegador.mjs              la carpeta del repositorio
//   node test/test-navegador.mjs --publicar   ./publicar como lo sirve Cloudflare (404.html incluido);
//                                             antes, node herramientas/preparar-publicacion.mjs
//
// Nada sale de la compu: la página se abre en 127.0.0.1 (la medición no manda nada) y
// todo pedido a otro servidor se corta. Los dos dominios de la mudanza se simulan:
// examen-conducir.vercel.app sirve dominio-viejo/ y sacaelregistro.com.ar solo anota
// adónde se llegó.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RUTAS_PLAYWRIGHT = [
  process.env.PLAYWRIGHT_CORE,
  '/Users/santiago/Desktop/Videos/Adrian/SKILL PEDRO/animaciones-adrian/tools/node_modules/playwright-core',
].filter(Boolean);
const rutaPw = RUTAS_PLAYWRIGHT.find(r => existsSync(r));
if (!rutaPw) { console.log('playwright-core no disponible: prueba de navegador salteada'); process.exit(0); }
const { chromium } = createRequire(import.meta.url)(rutaPw);

const PUBLICAR = process.argv.includes('--publicar');
const PUERTO = Number(process.env.PUERTO_PRUEBA) || 8797;   // otro puerto, para correr dos copias a la vez
const BASE = `http://127.0.0.1:${PUERTO}/`;
const VIEJO = 'https://examen-conducir.vercel.app/';
const NUEVO = 'https://sacaelregistro.com.ar/';
const leer = f => readFileSync(new URL(`../${f}`, import.meta.url));

let fallas = 0, pruebas = 0;
function ok(cond, nombre, detalle = '') {
  pruebas++;
  if (!cond) { fallas++; console.log(`✗ ${nombre}${detalle ? ` — ${detalle}` : ''}`); }
  else console.log(`✓ ${nombre}${detalle ? ` (${detalle})` : ''}`);
}

const servidor = spawn(process.execPath, [fileURLToPath(new URL('../herramientas/servir.mjs', import.meta.url)), String(PUERTO), ...(PUBLICAR ? ['--publicar'] : [])], { stdio: 'pipe' });
const arranque = await new Promise(r => {
  servidor.stdout.once('data', d => r(String(d)));
  servidor.stderr.once('data', d => r(String(d)));
});
if (!/Sitio en/.test(arranque)) { console.log(arranque); servidor.kill(); process.exit(1); }

const navegador = await chromium.launch();
const externos = [];      // pedidos a otro servidor (no tiene que haber ninguno)
const destinos = [];      // adónde mandó la página de mudanza

// Un contexto con su propia lista de errores de consola y de violaciones de la CSP.
async function abrir(opciones = {}, { cortar = null } = {}) {
  const contexto = await navegador.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, ...opciones });
  const errores = [];
  await contexto.addInitScript(() => {
    window.__violaciones = [];
    document.addEventListener('securitypolicyviolation', e => {
      window.__violaciones.push(`${e.violatedDirective} ${e.blockedURI || ''} ${e.sourceFile || ''}:${e.lineNumber || ''}`.trim());
    });
  });
  await contexto.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(u.hostname)) {
      return cortar && cortar.test(u.pathname) ? route.abort() : route.continue();
    }
    if (u.origin === new URL(VIEJO).origin) {
      if (u.pathname === '/sw.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: leer('dominio-viejo/sw.js') });
      if (u.pathname === '/' || u.pathname === '/index.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: leer('dominio-viejo/index.html') });
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>semilla</title>' });
    }
    if (u.origin === new URL(NUEVO).origin) {
      destinos.push(u.href);
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>destino</title>' });
    }
    externos.push(u.href);
    return route.abort();
  });
  const pagina = await contexto.newPage();
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  pagina.on('pageerror', e => errores.push(String(e)));
  return { contexto, pagina, errores };
}

const violaciones = pagina => pagina.evaluate(() => window.__violaciones.slice());
const lista = pagina => pagina.waitForFunction(() => window.__appLista === true && !document.querySelector('#app .estado-carga'));

try {
  // ------------------------------------------------ el sitio con la CSP puesta
  {
    const { contexto, pagina, errores } = await abrir();
    const r = await pagina.goto(BASE);
    const csp = r.headers()['content-security-policy'] || '';
    ok(/script-src 'self'(;|$)/.test(csp) && /style-src 'self'(;|$)/.test(csp), 'la página llega con la CSP del sitio publicado', csp.slice(0, 60));
    await lista(pagina);
    ok(await pagina.locator('h1').first().isVisible(), 'la portada arranca con la CSP puesta');

    // Práctica de preguntas: la barra de progreso toma el ancho por CSSOM.
    await pagina.goto(`${BASE}#/preguntas`);
    await pagina.locator('form button[type="submit"]').first().click();
    await pagina.locator('button.opcion').first().waitFor();
    const barra = () => pagina.evaluate(() => document.querySelector('.barra > div').style.width);
    ok(/^\d+(\.\d+)?%$/.test(await barra()), 'la barra de progreso del quiz tiene su ancho (CSSOM, sin style= en el HTML)', await barra());
    await pagina.locator('button.opcion').first().click();
    ok((await violaciones(pagina)).length === 0, 'responder una pregunta no choca con la CSP');

    // Teoría, simulador, catálogo y examen: cada pantalla se dibuja sin violaciones.
    for (const ruta of ['#/estacionamiento', '#/simulador?ejercicio=paralelo&modo=guiado', '#/catalogo', '#/senales', '#/examen']) {
      await pagina.goto(`${BASE}${ruta}`);
      await lista(pagina);
      await pagina.waitForTimeout(300);
    }
    ok(await pagina.locator('main h1, #app h1').first().isVisible(), 'teoría, simulador, catálogo, señales y examen abren');
    const v = await violaciones(pagina);
    ok(v.length === 0, 'ninguna pantalla del teórico choca con la CSP', v.join(' | '));

    // El juego, en /juego/, con la misma CSP.
    await pagina.goto(`${BASE}juego/#/cochera`);
    await pagina.waitForFunction(() => window.__juego && window.__juego.partida && window.__juego.partida.nivel.id === 'cochera');
    ok((await violaciones(pagina)).length === 0, 'el juego abre un nivel sin chocar con la CSP');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ---------------------------------------------------- links viejos del juego
  {
    const { contexto, pagina, errores } = await abrir();
    for (const [desde, hasta, nivel] of [
      ['?r=reel03#/cochera', 'juego/?r=reel03#/cochera', 'cochera'],
      ['#/2/como', 'juego/#/2/como', 'encerrado'],
      ['?r=reel01&n=1', 'juego/?r=reel01&n=1', 'cuadra'],
    ]) {
      await pagina.goto(`${BASE}${desde}`);
      await pagina.waitForFunction(() => window.__juego && window.__juego.nivel, null, { timeout: 8000 }).catch(() => {});
      const llego = await pagina.evaluate(() => ({ url: location.href, nivel: window.__juego && window.__juego.nivel && window.__juego.nivel.id }));
      ok(llego.url === `${BASE}${hasta}` && llego.nivel === nivel, `${desde} lleva al juego, en el nivel ${nivel}`, llego.url.replace(BASE, '/'));
    }
    const eventos = await pagina.evaluate(() => window.__juego.eventos);
    ok(eventos.some(e => e.ref === 'reel01'), 'el ?r= del reel llega a la medición del juego');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------- mudanza desde examen-conducir.vercel.app
  {
    const { contexto, pagina, errores } = await abrir();
    await pagina.goto(`${VIEJO}semilla`);
    const historial = { version: 1, items: { 'senal:ñandú-cruzando': { vistas: 3, fallos: 1, ultimoFallo: 1765400000000, ultimaVista: 1765400000000 } } };
    await pagina.evaluate(h => {
      localStorage.setItem('tema', 'oscuro');
      localStorage.setItem('examen-conducir:resumen', JSON.stringify({ version: 1, intentos: 3, mejores: { examen: 92 }, examenes: [62, 80, 92] }));
      localStorage.setItem('examen-conducir:historial', JSON.stringify(h));
      localStorage.setItem('otra-app:cosa', 'no viaja');
    }, historial);
    await pagina.goto(`${VIEJO}?medicion=prueba#/examen`);
    await pagina.waitForURL(u => u.href.startsWith(NUEVO), { timeout: 5000 }).catch(() => {});
    // El fragmento no viaja en el pedido: se lee de la dirección de la página.
    const destino = pagina.url();
    ok(destinos.length === 1 && destinos[0] === `${NUEVO}?r=examen-conducir&medicion=prueba`, 'al dominio nuevo le llega solo la dirección (el progreso va en el fragmento)', destinos.join(' '));
    ok(destino.startsWith(`${NUEVO}?r=examen-conducir&medicion=prueba#traspaso=`), 'la página del dominio viejo manda al nuevo con el progreso (y la marca de prueba)', destino.slice(0, 70));

    // El mismo fragmento, abierto en el sitio nuevo (acá, el local). Sin la marca de prueba:
    // con ?medicion=prueba la medición intenta mandar aunque esté en la compu.
    await pagina.goto(`${BASE}${destino.slice(NUEVO.length).replace('&medicion=prueba', '')}`);
    await lista(pagina);
    const estado = await pagina.evaluate(() => ({
      url: location.href, tema: document.documentElement.dataset.tema,
      resumen: localStorage.getItem('examen-conducir:resumen'), historial: localStorage.getItem('examen-conducir:historial'),
      ajena: localStorage.getItem('otra-app:cosa'),
      eventos: window.__medicion ? window.__medicion.eventos : [],
    }));
    ok(estado.url === `${BASE}?r=examen-conducir#/examen`, 'llega a la misma pantalla y la dirección queda sin el traspaso', estado.url.replace(BASE, '/'));
    ok(estado.resumen && JSON.parse(estado.resumen).examenes.join() === '62,80,92', 'el resumen de los simulacros llegó');
    ok(estado.historial && JSON.parse(estado.historial).items['senal:ñandú-cruzando'], 'el historial llegó entero (con eñes y tildes)');
    ok(estado.ajena === null, 'lo de otras apps no viaja');
    ok(estado.tema === 'oscuro', 'el tema elegido en el dominio viejo se aplica');
    ok(estado.eventos.length && estado.eventos.every(e => !String(e.$current_url).includes('traspaso')) && estado.eventos[0].ref === 'examen-conducir',
      'la medición ve la visita con ref examen-conducir y nunca el traspaso', estado.eventos.map(e => e.$current_url).join(' '));
    ok((await violaciones(pagina)).length === 0, 'el traspaso no choca con la CSP');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------------------------ una página por nivel del juego
  {
    const { contexto, pagina, errores } = await abrir();
    await pagina.goto(`${BASE}juego/cochera/?r=reel03`);
    const previa = await pagina.locator('meta[property="og:image"]').getAttribute('content');
    ok(/\/juego\/img\/niveles\/cochera\.png$/.test(previa) && (await pagina.request.get(previa.replace('https://sacaelregistro.com.ar/', BASE))).ok(),
      'el link de un nivel trae la imagen de ese nivel', previa);
    await pagina.waitForFunction(() => window.__juego && window.__juego.nivel);
    const llegada = await pagina.evaluate(() => ({ nivel: window.__juego.nivel.id, visita: window.__juego.eventos[0] }));
    ok(llegada.nivel === 'cochera' && pagina.url() === `${BASE}juego/?r=reel03#/cochera`, 'entra directo al nivel y deja la dirección de siempre, con el ?r=', pagina.url());
    ok(llegada.visita.ref === 'reel03' && llegada.visita.nivel_inicial === 'cochera', 'la visita cuenta el reel y el nivel');
    ok(await pagina.evaluate(() => [...document.styleSheets].filter(h => h.cssRules.length > 50).length === 2)
      && (await violaciones(pagina)).length === 0 && errores.length === 0, 'carga los estilos y los módulos una carpeta más abajo, sin chocar con la CSP', errores.join(' | '));
    await pagina.locator('#b-menu').click();
    await pagina.waitForFunction(() => !window.__juego.nivel);
    ok(await pagina.locator('#lista-niveles a').count() > 2, 'desde ahí, «Niveles» lleva al menú');
    await pagina.evaluate(() => { window.__marca = true; });
    await pagina.locator('.site-header nav a[aria-current="page"]').click();
    await pagina.waitForTimeout(300);
    ok(await pagina.evaluate(() => window.__marca === true) && pagina.url() === `${BASE}juego/?r=reel03#/`, 'y «Juego» no recarga la página: sigue siendo la misma visita', pagina.url());
    await contexto.close();
  }

  // ------------------------------------------------ el link que se comparte al ganar
  {
    const { contexto, pagina } = await abrir();
    await pagina.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__compartido = d; } });
    });
    await pagina.goto(`${BASE}juego/cuadra/?r=reel03`);
    await pagina.waitForFunction(() => window.__juego && window.__juego.partida);
    await pagina.evaluate(() => {   // el auto, bien estacionado: a los 0,5 s gana
      const p = window.__juego.partida, z = p.nivel.objetivo.zona;
      Object.assign(p.est, { x: z.cx + z.largo / 2 - 1, y: z.cy + 1.25, rumbo: -Math.PI / 2, v: 0, delta: 0 });
    });
    await pagina.locator('#panel [data-accion="compartir"]').click();
    await pagina.waitForFunction(() => window.__compartido);
    const { url, text } = await pagina.evaluate(() => window.__compartido);
    ok(url === `${BASE}juego/cuadra/?r=compartido` && text.includes('Lugar en la cuadra'), '«Compartir» manda la página del nivel, con su vista previa', url);
    await pagina.goto(url);
    await pagina.waitForFunction(() => window.__juego && window.__juego.nivel);
    const abre = await pagina.evaluate(() => ({ nivel: window.__juego.nivel.id, ref: window.__juego.eventos[0].ref }));
    ok(abre.nivel === 'cuadra' && abre.ref === 'compartido', 'y ese link abre el nivel y se cuenta como compartido', JSON.stringify(abre));
    await contexto.close();
  }

  // ------------------------- tema antes de pintar y aviso de carga (sin la app)
  {
    const { contexto, pagina, errores } = await abrir({}, { cortar: /^\/js\/app\.js$/ });
    await pagina.goto(`${BASE}robots.txt`);
    await pagina.evaluate(() => localStorage.setItem('tema', 'oscuro'));
    await pagina.clock.install();
    await pagina.goto(BASE);
    ok(await pagina.evaluate(() => document.documentElement.dataset.tema) === 'oscuro', 'el tema guardado se aplica sin la app (js/tema-inicial.js, antes de pintar)');
    ok(await pagina.locator('#app .estado-carga').isVisible(), 'mientras tanto se ve «Cargando…»');
    await pagina.clock.fastForward(12500);
    const aviso = pagina.locator('#app .estado-error[role="alert"]');
    ok(await aviso.isVisible() && await aviso.getByRole('button', { name: /Reintentar/ }).isVisible(), 'a los 12 s sin app aparece el aviso con Reintentar (js/aviso-carga.js)');
    ok((await violaciones(pagina)).length === 0, 'el aviso no choca con la CSP');
    ok(errores.every(e => /Failed to load resource|net::ERR_FAILED/.test(e)), 'el único error es el módulo que se cortó a propósito', errores.join(' | '));
    await contexto.close();
  }

  // ------------------------------------------------------------ sin JavaScript
  // Chromium con JavaScript apagado por emulación no arma el contenido de <noscript>
  // (sí lo hace con JavaScript apagado de verdad): se prueba lo que depende del CSS.
  {
    const { contexto, pagina } = await abrir({ javaScriptEnabled: false });
    await pagina.goto(BASE);
    ok(await pagina.evaluate(() => matchMedia('(scripting: none)').matches) && !(await pagina.locator('#app .estado-carga').isVisible())
      && /<noscript><div class="estado-error"><p><strong>Activá JavaScript<\/strong>/.test(readFileSync(new URL('../index.html', import.meta.url), 'utf8')),
      'sin JavaScript no queda «Cargando…» (@media (scripting: none)) y el <noscript> pide activarlo');
    await contexto.close();
  }

  // ---------------------------------------- como Cloudflare: 404 y carpetas
  if (PUBLICAR) {
    const { contexto, pagina, errores } = await abrir();
    const r = await pagina.goto(`${BASE}esto/no/existe`);
    ok(r.status() === 404 && await pagina.locator('h1', { hasText: 'Esta página no existe' }).isVisible(), 'una dirección que no existe da 404.html con estado 404');
    const conEstilo = await pagina.evaluate(() => getComputedStyle(document.querySelector('.btn')).borderRadius !== '0px');
    ok(conEstilo && (await violaciones(pagina)).length === 0, 'la 404 carga los estilos del sitio a cualquier profundidad, sin chocar con la CSP');
    await pagina.locator('a', { hasText: 'Jugar' }).click();
    await pagina.waitForFunction(() => window.__juego && window.__juego.nivel !== undefined);
    ok(new URL(pagina.url()).pathname === '/juego/', 'desde la 404 se llega al juego');
    const juego = await pagina.goto(`${BASE}juego?r=reel02`);
    ok(new URL(pagina.url()).pathname === '/juego/' && new URL(pagina.url()).search === '?r=reel02' && juego.ok(), '/juego lleva a /juego/ y conserva el ?r=');
    const headers = await pagina.goto(`${BASE}_headers`);
    ok(headers.status() === 404, '_headers no se sirve');
    ok(errores.every(e => /404/.test(e)), 'sin otros errores en la consola', errores.join(' | '));
    await contexto.close();
  }

  ok(externos.length === 0, 'nada salió de la compu', externos.slice(0, 3).join(' '));
} catch (e) {
  fallas++;
  console.log(`✗ la prueba se cortó: ${e.message.split('\n')[0]}`);
} finally {
  await navegador.close();
  servidor.kill();
}

console.log(fallas ? `\n${fallas} de ${pruebas} fallaron.` : `\nNavegador OK (${pruebas} pruebas${PUBLICAR ? ', publicar/' : ''})`);
process.exit(fallas ? 1 : 0);
