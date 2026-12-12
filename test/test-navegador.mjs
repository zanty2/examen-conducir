// El sitio en un navegador de verdad (Chromium sin ventana, con playwright-core) y con
// los encabezados del sitio publicado, la CSP incluida (herramientas/servir.mjs): que
// la CSP no frene nada, los pasos sueltos que ofrece la teoría de estacionar, el
// simulador manejado con el teclado, los links viejos del juego, el reel de origen en las
// dos secciones, el sitio sin conexión, el traspaso del progreso desde
// examen-conducir.vercel.app de punta a punta, el tema guardado antes de pintar, el
// aviso de carga, la página sin JavaScript y que todo entre y se pueda tocar en un
// celular chico o con la letra agrandada. Y lo que pasa de una pantalla a otra: empezar
// con una práctica sin terminar, seguirla en otra página, el contenido corregido a mitad
// de una, el banco que tarda o no llega, el doble toque y el tema y la medición elegidos en
// otra pestaña.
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
import { versionDatos } from '../js/quiz.js';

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

// Una práctica del simulador, manejada con el teclado y con el reloj de la página corrido
// a mano: así el auto anda lo mismo en cualquier máquina. `correr` pasa esos milisegundos
// y `hasta`, los que hagan falta para que se cumpla la condición.
const erroresSimulador = [];
async function simulador(practica, opciones = { viewport: { width: 1366, height: 768 } }, alCargar = () => {}) {
  const { contexto, pagina, errores } = await abrir(opciones);
  await contexto.addInitScript(() => { window.__simDebug = true; });
  await contexto.addInitScript(alCargar);
  await pagina.clock.install({ time: 0 });
  await pagina.goto(`${BASE}#/simulador?${practica}&iniciar=1`);
  await pagina.locator('.sim-lienzo-wrap').waitFor({ timeout: 5000 }).catch(() => {});
  await pagina.clock.pauseAt(60000);
  const correr = ms => pagina.clock.runFor(ms).catch(e => errores.push(e.message.split('\n')[0]));
  const hasta = async condicion => {
    for (let ms = 0; ms < 20000; ms += 50) {
      if (await pagina.evaluate(condicion)) return true;
      await correr(50);
    }
    return false;
  };
  const apretar = async (teclas, mientras) => {
    for (const tecla of teclas) await pagina.keyboard.down(tecla);
    const r = await mientras();
    for (const tecla of teclas) await pagina.keyboard.up(tecla);
    return r;
  };
  const tocar = selector => pagina.locator(selector).click({ timeout: 2000 }).catch(() => {});
  return {
    pagina, correr, hasta, apretar, tocar,
    auto: () => pagina.evaluate(() => window.__simEstado),
    seVe: selector => pagina.locator(selector).isVisible(),
    texto: selector => pagina.locator(selector).textContent({ timeout: 2000 }).catch(() => ''),
    terminados: () => pagina.evaluate(() => window.__medicion.eventos.filter(e => e.evento === 'simulador_terminado')),
    // el navegador tarda en dar la pantalla completa: recién ahí sale el cartel del paso
    ampliar: async () => { await tocar('#sim-fs'); await hasta(() => !document.querySelector('#sim-aviso-paso').hidden); },
    cerrar: async () => { erroresSimulador.push(...errores); await contexto.close(); },
  };
}

// El celular, y la letra agrandada como en Android adentro de Instagram: crece el texto y
// no lo que está en em o rem. Va por CSSOM porque la CSP no deja agregar un <style>.
const celular = (ancho, alto) => abrir({ viewport: { width: ancho, height: alto }, isMobile: true, hasTouch: true });
const agrandarLetra = (pagina, por) => pagina.evaluate(p => {
  document.styleSheets[0].insertRule(`* { -webkit-text-size-adjust: ${p}% !important; text-size-adjust: ${p}% !important; }`);
}, por);

// Barra de secciones: una sola fila (abajo, en el lugar que le reserva la página; en una pantalla
// baja va en el encabezado) y ningún rótulo a menos de `aire` px de otro ni fuera de la pantalla.
// Devuelve lo que está mal.
const fallasDeLaBarra = (pagina, aire) => pagina.evaluate(aire => {
  const nav = document.querySelector('.site-header nav'), mal = [];
  const rotulos = [...nav.querySelectorAll('a > span:last-child')].map(s => {
    const rango = document.createRange();
    rango.selectNodeContents(s);
    const texto = rango.getBoundingClientRect(), caja = s.getBoundingClientRect();
    const corta = getComputedStyle(s).overflowX !== 'visible';
    return {
      nombre: s.textContent, fila: Math.round(s.parentElement.getBoundingClientRect().top), conPuntos: s.scrollWidth > s.clientWidth,
      izq: corta ? Math.max(texto.left, caja.left) : texto.left, der: corta ? Math.min(texto.right, caja.right) : texto.right,
    };
  });
  const alto = nav.getBoundingClientRect().height, reserva = parseFloat(getComputedStyle(document.body).paddingBottom);
  if (new Set(rotulos.map(r => r.fila)).size !== 1) mal.push('va en más de una fila');
  if (getComputedStyle(nav).position === 'fixed' && alto > reserva + 1) mal.push(`mide ${alto} px de ${reserva}`);
  rotulos.forEach((r, i) => {
    if (r.izq < 0 || r.der > document.documentElement.clientWidth) mal.push(`${r.nombre} se sale de la pantalla`);
    if (i && r.izq < rotulos[i - 1].der + aire) mal.push(`${rotulos[i - 1].nombre} y ${r.nombre} se pegan`);
  });
  return { mal, conPuntos: rotulos.filter(r => r.conPuntos).map(r => r.nombre) };
}, aire);

// Botones de la guía: en cuántos renglones van y a cuáles no les entra el rótulo (sin contar
// el texto para el lector de pantalla).
const botonesDeLaGuia = pagina => pagina.evaluate(() => {
  const botones = [...document.querySelectorAll('.teo-cuerpo:not([hidden]) .teo-stepper-acciones .btn:not([hidden])')];
  const afuera = botones.flatMap(b => {
    const caja = b.getBoundingClientRect(), rango = document.createRange();
    const visibles = [...b.childNodes].filter(n => n.textContent.trim() && !(n.classList && n.classList.contains('visualmente-oculto')));
    rango.setStartBefore(visibles[0]);
    rango.setEndAfter(visibles[visibles.length - 1]);
    const texto = rango.getBoundingClientRect(), sale = Math.max(caja.left - texto.left, texto.right - caja.right);
    return sale > 0.5 ? [`«${rango.toString().trim()}» se sale ${sale.toFixed(1)} px`] : [];
  });
  return { afuera, renglones: new Set(botones.map(b => Math.round(b.getBoundingClientRect().top))).size };
});

// Cuánto responde de verdad un control alrededor de su centro (puede ser más que lo que se ve).
const zonaTactil = (pagina, selector) => pagina.evaluate(sel => {
  const c = document.querySelector(sel);
  c.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = c.getClientRects()[0], x = r.left + r.width / 2, y = r.top + r.height / 2;
  const largo = (dx, dy) => { let n = 0; for (let d = -40; d <= 40; d++) n += c.contains(document.elementFromPoint(x + d * dx, y + d * dy)) ? 1 : 0; return n; };
  return { ancho: largo(1, 0), alto: largo(0, 1) };
}, selector);

// La sesión a medias que quedó guardada, y contestar y seguir como una persona: el quiz
// ignora los toques de los primeros 500 ms.
const guardada = pagina => pagina.evaluate(() => JSON.parse(localStorage.getItem('examen-conducir:sesion-activa')));
const contestar = async (pagina, opcion = 0) => {
  await pagina.locator('button.opcion').first().waitFor();
  await pagina.waitForTimeout(540);
  await pagina.locator('button.opcion').nth(opcion).click();
};
const seguir = async pagina => {
  await pagina.waitForTimeout(540);
  await pagina.locator('#siguiente').click();
};
const EMPEZAR = '#cfg button[type="submit"]';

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

  // ------------------------------------------------ la teoría de estacionar
  // «▶︎ Paso N» falta en el paso 1 (es «▶︎ Practicar») y donde el auto ya arranca estacionado.
  {
    const { contexto, pagina, errores } = await abrir({ viewport: { width: 360, height: 740 } });
    const seOfrece = [];
    for (const maniobra of ['paralelo', 'oblicuo', 'perpendicular']) {
      await pagina.goto(`${BASE}#/estacionamiento?tipo=${maniobra}`);
      const panel = pagina.locator(`#teo-panel-${maniobra}`);
      await panel.waitFor();
      for (const numero of await panel.locator('[data-ir-paso]').all()) {
        await numero.click();
        const boton = panel.locator('[data-practicar-paso]');
        if (await boton.isVisible()) seOfrece.push((await boton.getAttribute('href')).replace(/.*ejercicio=(\w+)&.*paso=(\d)$/, '$1 $2'));
      }
    }
    ok(seOfrece.join() === 'paralelo 2,paralelo 3,paralelo 4,paralelo 5,paralelo 6,oblicuo 2,oblicuo 3,perpendicular 2,perpendicular 3',
      'la teoría ofrece practicar suelto cada paso que deja algo para hacer', seOfrece.join(', '));
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }
  // Un link con un paso que no es entero (paso=2.5) se ignora, como en el simulador: la guía
  // quedaba sin ningún paso a la vista, con «▶︎ Paso 2.5», y guardaba 1.5.
  {
    const { contexto, pagina, errores } = await abrir();
    const mal = [];
    for (const maniobra of ['paralelo', 'oblicuo', 'perpendicular']) {
      await pagina.goto('about:blank');
      await pagina.goto(`${BASE}#/estacionamiento?tipo=${maniobra}&paso=2.5`);
      const panel = pagina.locator(`#teo-panel-${maniobra}`);
      await panel.waitFor();
      const quedo = await panel.evaluate((p, m) => ({
        visibles: [...p.querySelectorAll('.teo-paso:not([hidden])')].map(a => Number(a.dataset.paso) + 1),
        contador: p.querySelector('[data-paso-actual]').textContent,
        direccion: location.hash.replace(/.*\?/, ''),
        guardado: JSON.parse(localStorage.getItem('examen-conducir:estacionamiento'))?.pasos?.[m],
      }), maniobra);
      if (quedo.visibles.join() !== '1' || quedo.contador !== '1' || /2\.5/.test(quedo.direccion) || quedo.guardado !== 0) mal.push(`${maniobra}: ${JSON.stringify(quedo)}`);
    }
    ok(mal.length === 0, 'un link con un paso que no es entero abre la guía en el paso 1 y no lo guarda', mal.join(' | '));
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------------------------ el simulador, manejando
  // El último paso suelto arranca con el auto ya dentro del espacio.
  for (const [maniobra, paso] of [['paralelo', 6], ['oblicuo', 4], ['perpendicular', 4]]) {
    const s = await simulador(`ejercicio=${maniobra}&modo=guiado&paso=${paso}`);
    await s.correr(1500);
    const solo = await s.seVe('#sim-overlay');
    await s.apretar(['ArrowUp'], () => s.correr(200));
    await s.tocar('#sim-reintentar');
    await s.correr(1500);
    const alRepetir = await s.seVe('#sim-overlay');
    await s.apretar([' '], () => s.correr(1000));
    ok(!solo && !alRepetir && await s.seVe('#sim-overlay') && (await s.terminados()).length === 1,
      `${maniobra}, paso ${paso} suelto: no se completa solo, tampoco al repetirlo, y frenar lo cierra`);
    await s.cerrar();
  }
  // «Repetir paso» después de llegar andando al último.
  {
    const s = await simulador('ejercicio=paralelo&modo=guiado&paso=5');
    await s.apretar(['ArrowLeft', 'ArrowDown'], () => s.hasta(() => /^Paso 6/.test(document.querySelector('#sim-paso-num').textContent)));
    await s.apretar([' '], () => s.hasta(() => window.__simEstado.v === 0));
    await s.tocar('#sim-reintentar');
    await s.correr(50);
    const vuelve = await s.auto();
    await s.correr(1500);
    const espera = await s.auto();
    ok(vuelve.v === 0 && espera.x === vuelve.x && !/Tocaste/.test(await s.texto('#sim-toast')),
      '«↺ Repetir paso» devuelve el auto quieto: no rueda ni choca solo', `${(vuelve.v * 3.6).toFixed(1)} km/h`);
    await s.apretar(['e', 'ArrowUp'], () => s.hasta(() => window.__simEstado.geo.desvioLong > -0.25));
    await s.apretar([' '], () => s.correr(1500));
    ok(await s.seVe('#sim-overlay'), 'desde ahí, enderezar, adelantar y frenar completa la maniobra');
    await s.cerrar();
  }
  // El dedo queda en «Atrás» contra el cordón del fondo.
  {
    const s = await simulador('ejercicio=perpendicular&modo=guiado&paso=4');
    const avisa = await s.apretar(['ArrowDown'], async () => {
      await s.hasta(() => /Tocaste el cordón/.test(document.querySelector('#sim-toast').textContent));
      await s.correr(4000);
      return s.seVe('#sim-toast');
    });
    await s.apretar(['ArrowUp'], () => s.correr(650));
    await s.apretar([' '], () => s.correr(1500));
    ok(await s.texto('#sim-res-titulo') === 'Completada, con 1 contacto' && (await s.terminados())[0].contactos === 1,
      'un contacto sostenido cuenta una sola vez', await s.texto('#sim-res-resumen'));
    ok(avisa, 'y el aviso no se va mientras se sigue apretando');
    await s.cerrar();
  }
  // Pantalla completa, en el celular acostado.
  {
    const s = await simulador('ejercicio=perpendicular&modo=guiado', { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });
    const chocar = () => s.apretar(['ArrowRight', 'ArrowUp'],
      () => s.hasta(() => { const t = document.querySelector('#sim-toast'); return !t.hidden && /Tocaste otro auto/.test(t.textContent); }));
    await s.ampliar();
    const choco = await chocar();
    await s.tocar('#sim-reset');
    await s.correr(50);
    ok(choco && !(await s.seVe('#sim-toast')) && /^Paso 1 de 4/.test(await s.texto('#sim-aviso-fijar')),
      'en pantalla completa, «↺ Reiniciar» saca el aviso del choque y deja el cartel del paso 1');
    ok(await chocar(), 'un choque del intento nuevo vuelve a avisar');
    await s.cerrar();
  }
  // Las flechas y el Espacio solo manejan con el foco en la escena.
  {
    const s = await simulador('ejercicio=paralelo&modo=libre');
    for (const [salida, volver] of [
      ['«▶︎ Seguir»', async () => { await s.tocar('#sim-evaluar'); await s.tocar('#sim-seguir'); }],
      ['Escape', async () => { await s.tocar('#sim-evaluar'); await s.pagina.keyboard.press('Escape'); }],
      ['«✕»', async () => { await s.ampliar(); await s.tocar('#sim-fs'); }],
    ]) {
      await volver();
      await s.correr(50);
      const { x } = await s.auto();
      await s.apretar(['ArrowUp'], () => s.correr(700));
      const avance = (await s.auto()).x - x;
      await s.apretar([' '], () => s.correr(700));
      ok(avance > 0.1 && (await s.auto()).v === 0 && !(await s.seVe('#sim-overlay')) && !(await s.seVe('.sim-fs-activa')),
        `después de ${salida}, la flecha avanza y el Espacio frena`, `${avance.toFixed(2)} m`);
    }
    await s.cerrar();
  }
  // Con Ctrl, Cmd o Alt, la combinación es del navegador.
  {
    const s = await simulador('ejercicio=paralelo&modo=libre');
    await s.apretar(['ArrowUp'], () => s.correr(700));
    const { x } = await s.auto();
    await s.pagina.evaluate(() => { window.__frenadas = []; addEventListener('keydown', e => window.__frenadas.push(e.defaultPrevented)); });
    for (const c of ['Control+r', 'Meta+r', 'Control+s', 'Alt+d']) await s.pagina.keyboard.press(c);
    await s.correr(50);
    ok((await s.auto()).x >= x && !(await s.pagina.evaluate(() => window.__frenadas.includes(true))),
      'Ctrl+R, Cmd+R y las demás combinaciones quedan para el navegador: ni reinician ni manejan');
    const [rapido, despues] = await s.apretar(['ArrowUp'], async () => {
      await s.correr(400);
      await s.pagina.keyboard.press('Meta');
      const { v } = await s.auto();
      await s.correr(400);
      return [v, (await s.auto()).v];
    });
    ok(despues < rapido, 'al apretar Cmd se sueltan las flechas (la Mac no avisa cuando se levantan)', `${rapido.toFixed(2)} → ${despues.toFixed(2)} m/s`);
    await s.cerrar();
  }
  // iOS 14 y los WebView viejos no tienen Array.prototype.at.
  {
    const s = await simulador('ejercicio=paralelo&modo=guiado&paso=6', { viewport: { width: 360, height: 640 } }, () => { delete Array.prototype.at; });
    await s.apretar([' '], () => s.correr(1000));
    ok(await s.seVe('.sim-recorrido'), 'sin Array.prototype.at el simulador abre en vertical y muestra el resultado');
    await s.cerrar();
  }
  ok(erroresSimulador.length === 0, 'el simulador, sin errores en la consola', erroresSimulador.slice(0, 3).join(' | '));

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
    // La portada redirige sin medir nada: para la medición del juego, la página anterior tiene que seguir
    // siendo la de afuera (Instagram) o ninguna, no la portada, o PostHog la cuenta como llegada del sitio.
    // La que deja la portada se usa una sola vez.
    const anterior = async opciones => {
      await pagina.goto(`${BASE}?r=reel03#/cochera`, opciones);
      await pagina.waitForFunction(() => window.__juego && window.__juego.nivel, null, { timeout: 8000 }).catch(() => {});
      return pagina.evaluate(() => {
        const v = window.__juego.eventos.find(e => e.evento === '$pageview') || {};
        return `${v.$referrer} ${v.$referring_domain}${sessionStorage.getItem('estacionar:referente') === null ? '' : ' (y quedó guardada)'}`;
      }).catch(e => e.message.split('\n')[0]);
    };
    const deInstagram = await anterior({ referer: 'https://l.instagram.com/' });
    const directo = await anterior();
    ok(deInstagram === 'https://l.instagram.com/ l.instagram.com' && directo === '$direct $direct',
      'un link viejo llega al juego con la página anterior de afuera (o directo), no con la portada', `${deInstagram} · ${directo}`);
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------- el reel de origen, al pasar de una sección a la otra
  const anteriores = [];   // la página anterior de cada visita
  for (const [entrada, toques] of [['juego/?r=reel02#/', ['Preguntas', 'Juego']], ['?r=reel02', ['Juego', 'Preguntas']]]) {
    const { contexto, pagina } = await abrir();
    await pagina.goto(`${BASE}${entrada}`);
    const refs = [];
    for (const seccion of toques) {
      await pagina.locator('nav[aria-label="Secciones"] a', { hasText: seccion }).click();
      await pagina.waitForFunction(s => (s === 'Juego' ? window.__juego : window.__appLista) && window.__medicion.eventos.length > 0, seccion);
      refs.push(`${seccion}: ${[...new Set(await pagina.evaluate(() => window.__medicion.eventos.map(e => String(e.ref))))]}`);
      anteriores.push(...await pagina.evaluate(() => window.__medicion.eventos.filter(e => e.evento === '$pageview').map(e => e.$referrer)));
    }
    ok(refs.join() === toques.map(s => `${s}: reel02`).join(), `entrando por /${entrada}, las dos secciones conservan el reel de origen`, refs.join(', '));
    await contexto.close();
  }
  // Del teórico en /?r=reel02 al juego, la página anterior es la portada, sin el ?r=.
  ok(anteriores.includes(BASE) && anteriores.every(r => !/\?/.test(r)),
    'la medición no manda los parámetros de la página anterior', [...new Set(anteriores)].join(' '));

  // ------------------------- la medición del teórico: secciones, preguntas y examen
  // Lo que puede llevar una pregunta respondida, además de lo común (lo que empieza con $ o utm_):
  // la práctica, el ítem y si fue correcta. Nada de la opción elegida.
  const DE_UNA_PREGUNTA = ['evento', 'instagram', 'instalada', 'prueba', 'ref', 'tipo', 'seccion', 'correccion', 'enfoque', 'modo', 'bn',
    'item', 'correcta', 'posicion', 'reintento'];
  const clavesDeMas = e => Object.keys(e).filter(k => !k.startsWith('$') && !k.startsWith('utm_') && !DE_UNA_PREGUNTA.includes(k));
  {
    const { contexto, pagina, errores } = await abrir();
    const vistas = () => pagina.evaluate(() => window.__medicion.eventos.filter(e => e.evento === '$pageview').map(e => `${e.$pathname} ${e.seccion}`));
    await pagina.goto(`${BASE}#/preguntas`);
    await lista(pagina);
    for (const ruta of ['#/senales', '#/catalogo?q=pare', '#/estacionamiento', '#/examen', '#/nada']) {
      const antes = (await vistas()).length;
      await pagina.evaluate(r => { location.hash = r; }, ruta);
      await pagina.waitForFunction(n => window.__medicion.eventos.filter(e => e.evento === '$pageview').length > n, antes, { timeout: 5000 }).catch(() => {});
    }
    const paginas = await vistas();
    ok(paginas.join(' · ') === '/#/preguntas preguntas · /#/senales senales · /#/catalogo catalogo · /#/estacionamiento estacionamiento · /#/examen examen · / portada',
      'cada sección del teórico manda su $pageview con la ruta en $pathname (sin lo buscado en el catálogo; una ruta que no existe, la portada)', paginas.join(' · '));
    // Una práctica de preguntas: la respuesta, una vez, con el ítem y si fue correcta.
    await pagina.evaluate(() => { location.hash = '#/preguntas'; });
    await pagina.locator('#app form button[type="submit"]').click();
    await pagina.locator('.opcion').first().waitFor();
    await pagina.waitForTimeout(600);   // la pregunta ignora los toques que llegan apenas aparece
    await pagina.locator('.opcion').first().click();
    await pagina.locator('.feedback').waitFor({ timeout: 3000 }).catch(() => {});
    const practica = await pagina.evaluate(() => window.__medicion.eventos.filter(e => e.evento === 'pregunta_respondida'));
    ok(practica.length === 1 && practica[0].tipo === 'preguntas' && practica[0].seccion === 'preguntas' && /^q\d+$/.test(practica[0].item)
      && typeof practica[0].correcta === 'boolean' && practica[0].posicion === 1 && !clavesDeMas(practica[0]).length && practica[0].$pathname === '/#/continuar',
    'responder en la práctica manda pregunta_respondida con el ítem, si fue correcta y la posición (nada de la opción elegida), desde la página de la tanda',
    JSON.stringify(practica.map(e => ({ ...e, deMas: clavesDeMas(e) }))));
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }
  {
    const { contexto, pagina, errores } = await abrir();
    await pagina.goto(`${BASE}#/examen`);
    await lista(pagina);
    await pagina.locator('#app form button[type="submit"]').click();
    await pagina.locator('.opcion').first().waitFor();
    await pagina.waitForTimeout(600);
    await pagina.locator('.opcion').nth(0).click();
    await pagina.locator('.opcion').nth(1).click();   // en el examen se puede cambiar: cuenta la primera
    await pagina.locator('#entregar').click();
    await pagina.locator('#confirmar-entrega').waitFor();
    await pagina.waitForTimeout(600);
    await pagina.locator('#confirmar-entrega').click();
    await pagina.waitForFunction(() => window.__medicion.eventos.some(e => e.evento === 'examen_terminado'), null, { timeout: 5000 }).catch(() => {});
    const ev = await pagina.evaluate(() => window.__medicion.eventos);
    const [empezado] = ev.filter(e => e.evento === 'examen_empezado');
    const respondidas = ev.filter(e => e.evento === 'pregunta_respondida');
    const [terminado] = ev.filter(e => e.evento === 'examen_terminado');
    ok(empezado && empezado.items === 70 && empezado.seccion === 'examen' && empezado.prueba !== true,
      'el examen completo manda examen_empezado', JSON.stringify(empezado));
    ok(respondidas.length === 1 && respondidas[0].tipo === 'examen' && respondidas[0].posicion === 1 && !clavesDeMas(respondidas[0]).length,
      'en el examen, cambiar la opción no cuenta otra pregunta respondida (y tampoco lleva la opción)', JSON.stringify(respondidas.map(e => ({ ...e, deMas: clavesDeMas(e) }))));
    ok(terminado && terminado.items === 70 && terminado.sin_responder === 69 && terminado.aprobado === false && terminado.aprobado_desde === 75
      && terminado.puntaje === Math.round(terminado.correctas / 70 * 100) && Number.isFinite(terminado.segundos),
    'al entregarlo, examen_terminado con puntaje, aprobado y el umbral usado', JSON.stringify(terminado));
    const ultima = ev.filter(e => e.evento === '$pageview').pop();
    ok(ultima && ultima.$pathname === '/#/resultado' && ultima.seccion === 'examen', 'y el resultado es su propia página, de la sección del examen', JSON.stringify(ultima && [ultima.$pathname, ultima.seccion]));
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------------- sin conexión, con el service worker
  // Sin abrir(): las rutas de Playwright no ven lo que pide el service worker.
  {
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    contexto.on('request', r => { if (new URL(r.url()).hostname !== '127.0.0.1') externos.push(r.url()); });
    const pagina = await contexto.newPage();
    await pagina.goto(BASE);
    await lista(pagina);
    await pagina.waitForFunction(() => navigator.serviceWorker.controller);
    // Una versión nueva (acá, el mismo sw.js en otra dirección) se instala y no toma la pestaña abierta.
    const estadoNueva = await pagina.evaluate(async () => {
      const registro = await navigator.serviceWorker.register('sw.js?otra-version');
      const nueva = registro.installing || registro.waiting || registro.active;
      const rato = ms => new Promise(listo => setTimeout(listo, ms));
      while (nueva.state === 'installing') await rato(50);
      await rato(500);
      return nueva.state;
    });
    ok(estadoNueva === 'installed', 'una versión nueva del service worker espera a que se cierre el sitio (no mezcla versiones en plena carga)', estadoNueva);
    await contexto.setOffline(true);
    for (const direccion of ['juego/', 'juego']) {
      await pagina.goto(`${BASE}${direccion}?r=reel02#/cochera`).catch(() => {});
      await pagina.waitForFunction(() => window.__juego && window.__juego.nivel, null, { timeout: 10000 }).catch(() => {});
      const sinRed = await pagina.evaluate(() => ({ nivel: window.__juego && window.__juego.nivel.id, url: location.href, hojas: document.styleSheets.length }));
      ok(sinRed.nivel === 'cochera' && sinRed.hojas === 2 && sinRed.url === `${BASE}juego/?r=reel02#/cochera`,
        `sin conexión, /${direccion} abre el juego aunque no se haya visitado (no la portada rota)`, sinRed.url.replace(BASE, '/'));
    }
    await pagina.goto(`${BASE}juego/doble-fila/?r=reel03`).catch(() => {});
    await pagina.waitForFunction(() => window.__juego && window.__juego.nivel, null, { timeout: 10000 }).catch(() => {});
    const porPagina = await pagina.evaluate(() => [location.pathname + location.search + location.hash, window.__juego && window.__juego.nivel.id].join(' · '));
    ok(porPagina === '/juego/?r=reel03#/doble-fila · doble-fila', 'sin conexión, el link compartido de un nivel abre ese nivel', porPagina);
    // Escrita a mano, sin la barra final: con red la agrega el servidor; sin red, el service worker.
    await pagina.goto(`${BASE}juego/porton?r=reel05`).catch(() => {});
    await pagina.waitForFunction(() => window.__juego && window.__juego.nivel, null, { timeout: 10000 }).catch(() => {});
    const sinBarra = await pagina.evaluate(() => [location.pathname + location.search + location.hash, window.__juego && window.__juego.nivel.id].join(' · ')).catch(() => 'error de red');
    ok(sinBarra === '/juego/?r=reel05#/porton · porton', 'y sin la barra final (/juego/porton), también', sinBarra);
    await pagina.goto(`${BASE}juego/cochera/?r=reel04#/cochera/como`).catch(() => {});
    await pagina.waitForFunction(() => window.__juego && window.__juego.demo, null, { timeout: 10000 }).catch(() => {});
    ok(await pagina.evaluate(() => !!(window.__juego && window.__juego.demo)), 'y el que lleva a «Ver cómo se hace», también');
    await pagina.goto(`${BASE}#/preguntas`);
    const teorico = await lista(pagina).then(() => pagina.locator('h1').first().innerText(), () => 'no arranca');
    ok(teorico !== 'no arranca', 'y el teórico también abre', teorico);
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

  // ----------------------- un link #traspaso= que no armó el dominio viejo
  // A quien nunca entró, ese link le deja guardado lo que traiga.
  {
    const item = { tipo: 'pregunta', id: 'q001', enunciado: 'Uno', opciones: ['Sí', 'No'], correcta: 0 };
    for (const [que, clave, valor, detalle] of [
      ['etiquetas en las notas de estacionamiento', 'estacionamiento', { mejores: {
        paralelo: `<meta http-equiv="refresh" content="0;url=${BASE}robots.txt">`, oblicuo: 88, perpendicular: '<a href="https://otro.invalid/">otro</a>' } },
      'Mejores intentos: Oblicuo 88'],
      ['una sesión con otra forma', 'sesion-activa', { sesion: { items: [item], actual: 0, respuestas: [0], marcadas: 5 },
        opts: { feedback: true, titulo: 'Práctica', tipo: 'preguntas', volver: '#/preguntas' } }, null],
    ]) {
      const { contexto, pagina, errores } = await abrir();
      const paquete = { v: 1, ruta: '#/', datos: { [`examen-conducir:${clave}`]: JSON.stringify({ version: 1, ...valor }) } };
      await pagina.goto(`${BASE}#traspaso=${Buffer.from(JSON.stringify(paquete)).toString('base64url')}`);
      await pagina.waitForTimeout(600);   // un <meta refresh> ya se la habría llevado
      const portada = await pagina.evaluate(() => ({
        ruta: location.pathname + location.hash, h1: document.querySelector('#app h1')?.textContent ?? null,
        notas: document.querySelector('#app .home-fila .home-meta')?.textContent.trim() ?? null,
        ajeno: document.querySelectorAll('#app meta, #app a[href^="http"]').length,
      }));
      ok(portada.ruta === '/#/' && portada.h1 === 'Prepará tu examen de conducir' && portada.notas === detalle && !portada.ajeno && !errores.length,
        `un link #traspaso= con ${que} no toca la portada`, JSON.stringify({ ...portada, errores }));
      await contexto.close();
    }

    // Etiquetas en todos los textos de todas las claves que acepta: se ven como texto o se descartan.
    const X = '<b data-ajena>x</b>';
    const banco = { preguntas: JSON.parse(leer('data/preguntas.json')), senales: JSON.parse(leer('data/senales.json')) };
    const senal = { tipo: 'senal', id: 'pare', img: 'img/senales/pare.png', enunciado: X, alt: `"${X}`, opciones: [X, `${X}2`], correcta: 0, categoria: X, respuestaLarga: X, explicacion: X };
    const quiz = respuestas => ({ sesion: { items: [senal, senal], actual: 0, respuestas, marcadas: [false, false], version: versionDatos(banco) },
      opts: { feedback: true, titulo: X, tipo: 'senales', volver: `#/senales"${X}` } });
    const datos = { tema: X };
    for (const [clave, valor] of Object.entries({
      'sesion-activa': quiz([1, null]), 'ultimo-resultado': quiz([1, 0]),
      resumen: { intentos: X, mejores: { examen: X, [X]: 9 }, examenes: [X, 80] },
      estacionamiento: { mejores: { paralelo: X, [X]: 90 }, mejoresPorModo: { paralelo: { guiado: X, libre: X } }, pasos: { paralelo: X } },
      historial: { items: { q001: { vistas: X, fallos: X, ultimoFallo: X, caja: X, proxima: X }, [X]: { vistas: 1, fallos: 1 } } },
    })) datos[`examen-conducir:${clave}`] = JSON.stringify({ version: 1, ...valor });
    const { contexto, pagina, errores } = await abrir();
    await pagina.goto(`${BASE}#traspaso=${Buffer.from(JSON.stringify({ v: 1, ruta: '#/', datos })).toString('base64url')}`);
    const malas = [];
    for (const ruta of ['#/', '#/continuar', '#/resultado', '#/preguntas', '#/senales', '#/examen', '#/catalogo', '#/estacionamiento', '#/simulador']) {
      await pagina.goto(`${BASE}${ruta}`);
      await lista(pagina);
      if (await pagina.locator('[data-ajena]').count() || !(await pagina.locator('#app h1').count())) malas.push(ruta);
    }
    ok(!malas.length && !errores.length, 'un link #traspaso= con etiquetas en todas sus claves no las dibuja en ninguna pantalla', [...malas, ...errores].join(' | '));
    await contexto.close();

    // Un examen (sin corrección a la vista) con etiquetas en las marcadas: el botón «Marcar» las
    // lleva en un atributo.
    {
      const { contexto, pagina, errores } = await abrir();
      const fuera = `"><meta http-equiv="refresh" content="0;url=${BASE}robots.txt"><b data-ajena>x</b>`;
      const examen = { sesion: { items: [senal, senal], actual: 0, respuestas: [0, null], marcadas: [fuera, fuera], version: versionDatos(banco) },
        opts: { feedback: false, titulo: 'Examen completo', tipo: 'examen', volver: '#/examen' } };
      const paquete = { v: 1, ruta: '#/continuar', datos: { 'examen-conducir:sesion-activa': JSON.stringify({ version: 1, ...examen }) } };
      await pagina.goto(`${BASE}#traspaso=${Buffer.from(JSON.stringify(paquete)).toString('base64url')}`);
      await pagina.waitForTimeout(600);   // un <meta refresh> ya se la habría llevado
      const quedo = await pagina.evaluate(() => ({ ruta: location.pathname + location.hash,
        marcar: document.querySelector('#marcar')?.getAttribute('aria-pressed') ?? null, ajeno: document.querySelectorAll('#app meta, [data-ajena]').length }));
      ok(quedo.ruta === '/#/continuar' && quedo.marcar === 'true' && !quedo.ajeno && !errores.length,
        'un link #traspaso= con etiquetas en las marcadas de un examen no las dibuja', JSON.stringify({ ...quedo, errores }));
      await contexto.close();
    }
  }

  // ----------------------------- empezar con una práctica sin terminar
  // El aviso sale debajo de «Empezar»: en el celular tiene que verse entero, y si después se
  // cambia lo elegido no puede arrancar la tanda de antes.
  {
    const { contexto, pagina, errores } = await abrir({ viewport: { width: 360, height: 640 } });
    const marcar = (nombre, valor) => () => pagina.evaluate(([n, v]) => document.querySelector(`#cfg input[name="${n}"][value="${v}"]`).click(), [nombre, valor]);
    const aviso = pagina.locator('.aviso-pendiente');
    await pagina.goto(`${BASE}#/examen`);
    await pagina.locator(EMPEZAR).click();
    for (const [donde, ruta, boton, cambiar, esLaNueva] of [
      ['Preguntas', '#/preguntas', EMPEZAR, marcar('n', '50'), g => g.sesion.items.length === 50],
      ['Señales', '#/senales', EMPEZAR, marcar('modo', 'categoria'), g => g.opts.armado.modo === 'categoria'],
      ['Examen', '#/examen', EMPEZAR, marcar('orden', 'mezclado'), g => g.opts.armado.mezclado === true],
      ['Catálogo', '#/catalogo', '#practicar-filtro', () => pagina.locator('#f-cat').selectOption('Transitorias'), g => g.sesion.items.every(i => i.categoria === 'Transitorias')],
    ]) {
      await contestar(pagina);
      await pagina.goto(`${BASE}${ruta}`);
      await pagina.locator(boton).waitFor();
      // El botón recién asomado sobre la barra de abajo, como queda al deslizar hasta verlo.
      await pagina.evaluate(b => scrollBy({ behavior: 'instant',
        top: document.querySelector(b).getBoundingClientRect().bottom + 10 - document.querySelector('.site-header nav').getBoundingClientRect().top }), boton);
      await pagina.locator(boton).click();
      const entero = await pagina.waitForFunction(() => {
        const r = document.querySelector('.aviso-pendiente').getBoundingClientRect();
        return r.top >= document.querySelector('.site-header').getBoundingClientRect().bottom && r.bottom <= document.querySelector('.site-header nav').getBoundingClientRect().top;
      }, null, { timeout: 2000 }).then(() => true, () => false);
      ok(entero, `${donde}: el aviso de lo que quedó sin terminar se ve entero, sin la barra encima`);
      await cambiar();
      if (!(await aviso.count())) await pagina.locator(boton).click();
      await pagina.waitForTimeout(1050); // el aviso no atiende toques el primer segundo
      await aviso.locator('button').click();
      await pagina.locator('button.opcion').first().waitFor();
      ok(esLaNueva(await guardada(pagina)), `${donde}: si con el aviso a la vista se cambia lo elegido, empieza lo nuevo`);
    }
    // Dos toques seguidos en el mismo punto de «Empezar»: con el scroll del aviso, el segundo cae
    // sobre «Descartarlo y empezar».
    await contestar(pagina);
    const antes = (await guardada(pagina)).sesion.respuestas.join();
    for (const pausa of [300, 700]) {
      await pagina.goto(`${BASE}#/preguntas`);
      await pagina.locator(EMPEZAR).waitFor();
      const c = await pagina.evaluate(b => {
        scrollBy({ behavior: 'instant', top: document.querySelector(b).getBoundingClientRect().bottom + 10 - document.querySelector('.site-header nav').getBoundingClientRect().top });
        const r = document.querySelector(b).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, EMPEZAR);
      await pagina.mouse.click(c.x, c.y);
      await pagina.waitForTimeout(pausa);
      await pagina.mouse.click(c.x, c.y);
      await pagina.waitForTimeout(300);
      ok((await guardada(pagina))?.sesion.respuestas.join() === antes, `dos toques seguidos en «Empezar» (${pausa} ms) no descartan lo que quedó sin terminar`);
    }
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // -------------------------- una tarjeta o un aviso que quedaron viejos
  // Otra pestaña (o Atrás) siguió con otra sesión: «Descartar» y «Descartarlo y empezar» no la borran.
  {
    const { contexto, pagina: vieja, errores } = await abrir();
    const otra = await contexto.newPage();
    const empezarEnOtra = async ruta => {
      await otra.goto(`${BASE}${ruta}`);
      await otra.locator(EMPEZAR).click();
      await otra.waitForTimeout(1050);
      await otra.locator('.aviso-pendiente button').click();
      await contestar(otra);
    };
    await vieja.goto(`${BASE}#/preguntas`);
    await vieja.locator(EMPEZAR).click();
    await contestar(vieja);
    await vieja.goto(`${BASE}#/`);
    await vieja.locator('[data-descartar-sesion]').waitFor();
    await empezarEnOtra('#/examen');
    await vieja.locator('[data-descartar-sesion]').click();
    ok((await guardada(vieja))?.opts.titulo === 'Examen completo' && /Examen completo/.test(await vieja.locator('.continuar-card').innerText()),
      '«Descartar» en una tarjeta que quedó vieja no borra el examen de la otra página: muestra la tarjeta de ahora');
    await vieja.goto(`${BASE}#/senales`);
    await vieja.locator(EMPEZAR).click();
    await vieja.locator('.aviso-pendiente').waitFor();
    await empezarEnOtra('#/preguntas');
    await vieja.locator('.aviso-pendiente button').click();
    ok((await guardada(vieja))?.opts.titulo === 'Práctica de preguntas' && /Práctica de preguntas/.test(await vieja.locator('.aviso-pendiente').innerText()),
      '«Descartarlo y empezar» en un aviso que quedó viejo no borra la práctica de la otra página: avisa de nuevo');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ---------------------------------------- el mismo examen en dos páginas
  // Otra pestaña, o volver con Atrás desde el juego: el navegador devuelve la página como quedó.
  {
    const { contexto, pagina: vieja, errores } = await abrir();
    const volver = () => vieja.evaluate(() => { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    await vieja.goto(`${BASE}#/examen`);
    await vieja.locator(EMPEZAR).click();
    for (let i = 0; i < 2; i++) { await contestar(vieja); await seguir(vieja); }
    const nueva = await contexto.newPage();
    await nueva.goto(`${BASE}#/continuar`);
    for (let i = 0; i < 3; i++) { await contestar(nueva); await seguir(nueva); }
    await volver();
    const contador = await vieja.locator('.quiz-contador').innerText();
    ok(contador === '6 / 70', 'al volver a una página que quedó atrás se ve el examen como está guardado', contador);
    await contestar(vieja);
    const respondidas = (await guardada(vieja)).sesion.respuestas.filter(r => r !== null).length;
    ok(respondidas === 6, 'y un toque ahí no pisa lo contestado en la otra', `${respondidas} respondidas`);
    await nueva.reload();
    await nueva.locator('#entregar').waitFor();
    await nueva.waitForTimeout(540); // el ítem no atiende los toques de los primeros 500 ms
    await nueva.locator('#entregar').click();
    await nueva.waitForTimeout(550); // «Entregar examen» no atiende el segundo toque de «Revisar examen»
    await nueva.locator('#confirmar-entrega').click();
    await nueva.locator('.resultado-nota').waitFor();
    await volver();
    ok(await guardada(vieja) === null && await vieja.locator('button.opcion').count() === 0, 'un examen entregado en la otra no sigue abierto en la que quedó atrás');
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------- práctica a medias y contenido corregido
  {
    const { contexto, pagina, errores } = await abrir();
    let corregida = null;   // id de la pregunta que cambia en la visita siguiente
    await contexto.route('**/data/preguntas.json', route => {
      const banco = JSON.parse(leer('data/preguntas.json'));
      if (corregida) { banco.version = 'prueba'; banco.preguntas.find(q => q.id === corregida).texto += ' (corregida)'; }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(banco) });
    });
    const contestarBien = async () => {
      const { sesion } = await guardada(pagina);
      await contestar(pagina, sesion.items[sesion.actual].correcta);
      await seguir(pagina);
    };
    await pagina.goto(`${BASE}#/preguntas`);
    await pagina.locator(EMPEZAR).click();
    await pagina.locator('button.opcion').first().waitFor();
    for (let i = 0; i < 4; i++) await contestarBien();
    corregida = (await guardada(pagina)).sesion.items[1].id;
    await pagina.reload();
    await pagina.locator('.aviso-sugerida', { hasText: 'Contenido actualizado: 1 sin responder' }).waitFor();
    for (let i = 0; i < 12 && !(await pagina.locator('.resultado-nota').count()); i++) await contestarBien();
    const nota = await pagina.locator('.resultado-nota').innerText();
    ok(nota === '100%', 'en una práctica, la pregunta corregida que ya había pasado se vuelve a preguntar antes del resultado', nota);
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------------------------ el banco que tarda
  {
    const { contexto, pagina, errores } = await abrir();
    const esperas = {};     // archivo de data/ que no llega hasta su soltar()
    const frenar = archivo => {
      let soltar;
      const llega = new Promise(r => { soltar = r; });
      esperas[archivo] = { llega, soltar };
    };
    await contexto.route('**/data/*.json', async route => {
      await esperas[new URL(route.request().url()).pathname.split('/').pop()]?.llega;
      await route.continue();
    });
    const cargando = () => pagina.locator('#app .estado-carga', { hasText: 'Cargando…' }).waitFor({ timeout: 2000 }).then(() => true, () => false);
    const ir = ruta => pagina.locator(`.site-header nav a[href="${ruta}"]`).click();
    const hash = () => pagina.evaluate(() => location.hash);
    frenar('preguntas.json');
    frenar('estacionamiento.json');
    await pagina.goto(BASE);
    await pagina.locator('.home').waitFor();
    await ir('#/preguntas');
    ok(await cargando(), 'con el banco en camino, tocar una sección muestra «Cargando…»');
    await ir('#/estacionamiento');
    await pagina.locator('.teo-pagina').waitFor();
    await ir('#/examen');
    const llego = pagina.waitForResponse(/estacionamiento\.json$/);
    esperas['estacionamiento.json'].soltar();
    await llego;
    await pagina.waitForTimeout(200);
    ok(await hash() === '#/examen', 'la guía de estacionamiento que llega tarde no cambia la dirección de la sección elegida', await hash());
    esperas['preguntas.json'].soltar();
    await pagina.locator(EMPEZAR).waitFor();
    ok(await hash() === '#/examen', 'y al llegar el banco se abre esa sección', await hash());

    // Un resultado se dibuja sin el banco; «Otra tanda» lo necesita.
    await ir('#/preguntas');
    await pagina.locator(EMPEZAR).click();
    await contestar(pagina);
    const g = await guardada(pagina);
    g.sesion.respuestas = g.sesion.items.map(i => i.correcta);
    await pagina.evaluate(v => {
      localStorage.setItem('examen-conducir:ultimo-resultado', JSON.stringify(v));
      localStorage.removeItem('examen-conducir:sesion-activa');
    }, g);
    frenar('preguntas.json');
    await pagina.goto(`${BASE}robots.txt`);
    await pagina.goto(`${BASE}#/resultado`);
    await pagina.locator('#nueva').click();
    ok(await pagina.locator('#aviso-carga', { hasText: 'Cargando…' }).isVisible(), 'en el resultado, «Otra tanda» avisa que está cargando');
    await pagina.locator('#nueva').click();
    esperas['preguntas.json'].soltar();
    await pagina.locator('button.opcion').first().waitFor();
    await pagina.waitForTimeout(200);
    const empezadas = await pagina.evaluate(() => window.__medicion.eventos.filter(e => e.evento === 'practica_iniciada').length);
    ok(empezadas === 1, 'y dos toques mientras carga empiezan una sola tanda', `${empezadas}`);
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------- la guía que llega con el cambio de sección en camino
  // Entre el cambio de dirección y su hashchange pasa un instante: si la guía de Estacionar
  // llega justo ahí, no tiene que pisar con la suya la dirección de la sección elegida.
  // pushState cambia la dirección sin hashchange: deja la página en ese instante.
  {
    const { contexto, pagina, errores } = await abrir();
    let soltar;
    const llega = new Promise(r => { soltar = r; });
    await contexto.route('**/data/estacionamiento.json', async route => { await llega; await route.continue(); });
    await pagina.goto(`${BASE}#/estacionamiento`);
    await pagina.locator('.teo-pagina').waitFor();
    await pagina.evaluate(() => history.pushState(null, '', '#/examen'));
    const llego = pagina.waitForResponse(/estacionamiento\.json$/);
    soltar();
    await llego;
    await pagina.waitForTimeout(200);
    const hash = await pagina.evaluate(() => location.hash);
    ok(hash === '#/examen', 'la guía de Estacionar que llega con el cambio de sección en camino no pisa la dirección elegida', hash);
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------------------------ el banco que no llega
  {
    const { contexto, pagina } = await abrir({}, { cortar: /^\/data\/preguntas\.json$/ });
    const error = pagina.locator('#app .estado-error:not([data-visto])');
    const como = () => pagina.evaluate(() => `${document.title} · foco en ${document.activeElement.tagName}`);
    const ESPERADO = 'No pudimos cargar las preguntas y las señales — Sacá el registro · foco en H1';
    await pagina.goto(BASE);
    await pagina.locator('.home').waitFor();
    await pagina.locator('.site-header nav a[href="#/examen"]').click();
    await error.waitFor();
    ok(await como() === ESPERADO, 'sin el banco, la pantalla de error tiene su título y recibe el foco', await como());
    await error.evaluate(e => { e.dataset.visto = ''; });
    await pagina.getByRole('button', { name: /Reintentar/ }).click();
    await error.waitFor();
    ok(await como() === ESPERADO, 'y si Reintentar vuelve a fallar, el foco no se pierde', await como());
    await contexto.close();
  }

  // ---------------------------------------------------------- doble toque
  // «Siguiente» aparece justo debajo del dedo: el segundo toque le cae encima.
  {
    const { contexto, pagina } = await abrir();
    await pagina.goto(`${BASE}#/preguntas`);
    await pagina.locator(EMPEZAR).click();
    await pagina.locator('button.opcion').first().waitFor();
    await pagina.waitForTimeout(540);
    await pagina.evaluate(() => { document.querySelector('button.opcion').click(); document.querySelector('#siguiente').click(); });
    const { sesion } = await guardada(pagina);
    ok(sesion.actual === 0 && sesion.respuestas[0] !== null && await pagina.locator('#feedback .feedback').count() === 1, 'un doble toque en la respuesta no saltea la corrección', `ítem ${sesion.actual + 1}`);
    await seguir(pagina);
    ok((await guardada(pagina)).sesion.actual === 1, 'y «Siguiente», tocado después, pasa al otro ítem');
    // Más lentos (400 ms entre toques): en «Siguiente» y en la respuesta.
    const dosToques = (primero, segundo) => pagina.evaluate(([a, b]) => new Promise(listo => {
      document.querySelector(a).click();
      setTimeout(() => { document.querySelector(b).click(); listo(); }, 400);
    }), [primero, segundo]);
    await contestar(pagina);
    await pagina.waitForTimeout(540);
    await dosToques('#siguiente', 'button.opcion');
    ok((await guardada(pagina)).sesion.respuestas[2] === null, 'un doble toque en «Siguiente» no contesta el ítem que aparece');
    await pagina.waitForTimeout(540);
    await dosToques('button.opcion', '#siguiente');
    ok((await guardada(pagina)).sesion.actual === 2, 'un doble toque lento en la respuesta tampoco saltea la corrección');
    // «Revisar examen» lleva a una pantalla más corta: el pie sube y el segundo toque caía en la
    // casilla de la medición, en «ⓘ Información», en «Guardar señales sin conexión» (con el
    // service worker) o en «Entregar examen».
    await pagina.goto(`${BASE}#/examen`);
    await pagina.locator(EMPEZAR).click();
    await pagina.waitForTimeout(1050);
    await pagina.locator('.aviso-pendiente button').click();
    await contestar(pagina);
    const casilla = pagina.locator('[data-medicion] input');
    const medir = await casilla.isChecked();
    const pie = await pagina.evaluate(() => {
      document.querySelector('#entregar').click();
      document.querySelector('[data-medicion] input').click();
      document.querySelector('.pie-info summary').click();
      document.querySelector('[data-guardar-senales] button').click();
      document.querySelector('#confirmar-entrega').click();
      return { info: document.querySelector('.pie-info').open,
        guardar: document.querySelector('[data-guardar-senales] [role="status"]').textContent.trim() };
    });
    ok(await casilla.isChecked() === medir && await guardada(pagina) !== null && await pagina.locator('#confirmar-entrega').count() === 1,
      'un doble toque en «Revisar examen» no cambia la medición ni entrega el examen');
    ok(!pie.info && pie.guardar === '', 'ni abre «ⓘ Información» ni arranca «Guardar señales sin conexión»',
      `información ${pie.info ? 'abierta' : 'cerrada'}, guardar «${pie.guardar}»`);
    // En el examen la barra de abajo no se mueve: el segundo toque caía otra vez en «Siguiente»
    // (salteaba un ítem) o en «←», y si el ítem nuevo es corto, en «Salir» (sacaba del examen).
    await pagina.locator('#volver-item').click();
    await pagina.waitForTimeout(540);
    const desde = (await guardada(pagina)).sesion.actual;
    const actual = async () => (await guardada(pagina)).sesion.actual;
    const enElExamen = async () => await pagina.locator('.quiz-contador').count() === 1;
    const tocarYTocar = (primero, segundo) => pagina.evaluate(([a, b]) => new Promise(listo => {
      document.querySelector(a)?.click();
      setTimeout(() => { document.querySelector(b)?.click(); listo(); }, 150);
    }), [primero, segundo]);
    await tocarYTocar('#siguiente', '#siguiente');
    ok(await actual() === desde + 1, 'en el examen, un doble toque en «Siguiente» pasa un solo ítem', `del ${desde + 1} al ${await actual() + 1}`);
    await pagina.waitForTimeout(540);
    await tocarYTocar('#siguiente', '#salir');
    ok(await enElExamen() && await actual() === desde + 2, 'y si el segundo toque cae en «Salir», no saca del examen', await pagina.evaluate(() => location.hash));
    await pagina.waitForTimeout(540);
    await tocarYTocar('#anterior', '#anterior');
    ok(await enElExamen() && await actual() === desde + 1, 'un doble toque en «←» vuelve un solo ítem', `ítem ${await actual() + 1}`);
    // Con el teclado cada tecla cuenta (el resguardo es para los toques): → dos veces seguidas
    // pasa dos ítems y «M» enseguida marca el ítem nuevo.
    await pagina.waitForTimeout(540);
    const conTeclas = await actual();
    await pagina.keyboard.press('ArrowRight');
    await pagina.waitForTimeout(250);
    await pagina.keyboard.press('ArrowRight');
    await pagina.waitForTimeout(200);
    await pagina.keyboard.press('m');
    const marcadaConTecla = (await guardada(pagina)).sesion.marcadas[conTeclas + 2];
    ok(await actual() === conTeclas + 2 && marcadaConTecla === true,
      'con el teclado, → dos veces seguidas pasa dos ítems y «M» enseguida marca el nuevo',
      `del ${conTeclas + 1} al ${await actual() + 1}, marcado ${marcadaConTecla}`);
    await contexto.close();
  }

  // ------------------------------------------------ el tema, en dos páginas
  {
    const { contexto, pagina, errores } = await abrir();
    const tema = p => p.evaluate(() => document.documentElement.dataset.tema);
    const otra = await contexto.newPage();
    for (const p of [pagina, otra]) { await p.goto(BASE); await lista(p); }
    const antes = await tema(pagina);
    await otra.locator('#btn-tema').click();
    const elegido = await tema(otra);
    const llego = await pagina.waitForFunction(t => document.documentElement.dataset.tema === t, elegido, { timeout: 2000 }).then(() => true, () => false);
    ok(elegido !== antes && llego, 'el tema elegido en otra pestaña se ve en esta', `${antes} → ${elegido}`);
    // Atrás desde el juego: la página vuelve como estaba, sin haberse enterado del cambio.
    await pagina.evaluate(t => { localStorage.setItem('tema', t); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }, antes);
    ok(await tema(pagina) === antes, 'y al volver con Atrás, el elegido en el juego', await tema(pagina));
    await pagina.evaluate(t => localStorage.setItem('tema', t), elegido);
    await pagina.locator('#btn-tema').click();
    ok(await tema(pagina) === elegido, 'el primer toque del botón cambia lo que se ve, aunque lo guardado sea otro', await tema(pagina));
    ok(errores.length === 0, 'sin errores en la consola', errores.slice(0, 3).join(' | '));
    await contexto.close();
  }

  // ------------------------------------------------ la medición, en dos páginas
  // Como el tema: la casilla del pie sigue a la elección hecha en otra pestaña (acá, en los
  // ajustes del juego). Antes mostraba la de antes hasta recargar.
  {
    const { contexto, pagina, errores } = await abrir();
    const juego = await contexto.newPage();
    await pagina.goto(`${BASE}#/senales`);
    await lista(pagina);
    await juego.goto(`${BASE}juego/`);
    await juego.waitForFunction(() => window.__juego && window.__juego.nivel !== undefined);
    const casilla = () => pagina.evaluate(() => document.querySelector('[data-medicion] input').checked);
    const sigue = m => pagina.waitForFunction(v => document.querySelector('[data-medicion] input').checked === v, m, { timeout: 2000 }).then(() => true, () => false);
    for (const medir of [false, true]) {
      if (await juego.locator('#hoja-ajustes').isHidden()) await juego.locator('#b-ajustes-menu').click();
      await juego.waitForTimeout(550); // el juego descarta el segundo de dos toques seguidos
      await juego.locator('#aj-medir').setChecked(medir);
      ok(await sigue(medir) && await pagina.evaluate(() => window.__medicion.activa) === medir,
        `la medición ${medir ? 'prendida' : 'apagada'} en el juego, en otra pestaña, se ve en la casilla del pie`, `casilla ${await casilla() ? 'marcada' : 'sin marcar'}`);
    }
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
    const pie = pagina.locator('.site-footer');
    ok(!(await pie.isVisible()), 'mientras carga, el pie no se ve (saltaba al llegar el contenido)');
    await pagina.clock.fastForward(12500);
    const aviso = pagina.locator('#app .estado-error[role="alert"]');
    ok(await aviso.isVisible() && await aviso.getByRole('button', { name: /Reintentar/ }).isVisible(), 'a los 12 s sin app aparece el aviso con Reintentar (js/aviso-carga.js)');
    ok(await pie.isVisible(), 'con el aviso, el pie vuelve a verse');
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
    ok(await pagina.locator('.site-footer').isVisible(), 'sin JavaScript el pie se ve');
    await contexto.close();
  }

  // --------------------------------- celulares chicos y con la letra agrandada
  // 320 × 460: un iPhone de 320 px con las barras del navegador a la vista; la barra va en el encabezado
  for (const [ancho, alto, letra] of [[320, 568, 100], [320, 460, 100], [360, 640, 100], [320, 568, 130], [360, 640, 130], [360, 640, 200]]) {
    const { contexto, pagina } = await celular(ancho, alto);
    const con = `${ancho} px${alto <= 500 ? ` y ${alto} de alto` : ''}, letra al ${letra} %`;
    for (const [donde, ruta] of [['la portada', ''], ['el menú del juego', 'juego/']]) {
      await pagina.goto(`${BASE}${ruta}`);
      await (ruta ? pagina.waitForFunction(() => window.__juego && window.__juego.nivel !== undefined) : lista(pagina));
      await agrandarLetra(pagina, letra);
      // con letra normal, 1 px entre palabras (el relleno mínimo); agrandada, 2 px
      const { mal, conPuntos } = await fallasDeLaBarra(pagina, letra === 100 ? 1 : 2);
      if (letra === 100 && conPuntos.length) mal.push(`cortados: ${conPuntos.join(', ')}`);
      ok(mal.length === 0, `${con}: en ${donde}, la barra de secciones entra en una fila, con los rótulos separados`, mal.join(' | '));
    }
    await pagina.goto(`${BASE}#/estacionamiento?tipo=paralelo&paso=2`);
    await lista(pagina);
    await agrandarLetra(pagina, letra);
    await pagina.locator('.teo-cuerpo:not([hidden]) .teo-practicar-paso').waitFor();
    const { afuera, renglones } = await botonesDeLaGuia(pagina);
    if (letra === 100 && renglones > 1) afuera.push(`${renglones} renglones`);
    ok(afuera.length === 0, `${con}: en la guía, «Practicar» y «Paso 2» entran en sus botones`, afuera.join(' | '));

    await pagina.goto(`${BASE}#/examen`);
    await pagina.locator('#app form button[type="submit"]').click();
    await pagina.locator('#entregar').waitFor();
    await pagina.waitForTimeout(540); // el ítem no atiende los toques de los primeros 500 ms
    await pagina.locator('#entregar').click();
    await pagina.locator('.revision-resumen').waitFor();
    const revision = await pagina.evaluate(() => {
      const r = document.querySelector('.revision-resumen');
      return { pagina: document.documentElement.scrollWidth, sobra: Math.max(...[...r.children].map(t => t.getBoundingClientRect().right)) - r.getBoundingClientRect().right };
    });
    ok(revision.pagina === ancho && revision.sobra < 1, `${con}: las tres tarjetas de «Revisá tu examen» entran en el panel`, `página de ${revision.pagina} px, sobran ${Math.max(0, revision.sobra).toFixed(0)}`);

    // Las opciones del simulador («Lado» y «Ayuda») bajan de renglón si no entran: cortadas, se
    // salían de su recuadro, ensanchaban la página y el celular la corría de costado.
    await pagina.goto(`${BASE}#/simulador`);
    await pagina.locator('#cfg-sim').waitFor();
    await agrandarLetra(pagina, letra);
    const opciones = await pagina.evaluate(() => ({
      pagina: document.documentElement.scrollWidth,
      cortadas: [...document.querySelectorAll('.sim-modos strong')].filter(s => s.getBoundingClientRect().right > s.closest('label').getBoundingClientRect().right + 0.5).map(s => s.textContent.trim()),
    }));
    ok(opciones.pagina === ancho && !opciones.cortadas.length, `${con}: las opciones del simulador entran en sus recuadros sin ensanchar la página`,
      `página de ${opciones.pagina} px${opciones.cortadas.length ? `; se salen: ${opciones.cortadas.join(', ')}` : ''}`);
    await contexto.close();
  }

  // ------------- practicar un paso suelto no ensancha la página (título largo)
  {
    const { contexto, pagina } = await celular(360, 640);
    for (const ejercicio of ['perpendicular', 'paralelo', 'oblicuo']) {
      await pagina.goto(`${BASE}#/simulador?ejercicio=${ejercicio}&modo=guiado&sentido=der&iniciar=1&paso=2`);
      await pagina.locator('.sim-topbar h1', { hasText: 'desde el paso 2' }).waitFor();
      await pagina.evaluate(() => document.fonts.ready);
      await pagina.locator('.sim-coach-mas summary').tap();
      await pagina.locator('#sim-evaluar').tap();
      await pagina.locator('.sim-resultado h2').waitFor();
      const m = await pagina.evaluate(() => {
        const c = document.querySelector('.sim-resultado').getBoundingClientRect();
        return { pagina: document.documentElement.scrollWidth, izq: c.left, der: 360 - c.right };
      });
      ok(m.pagina === 360 && m.izq >= 0 && Math.abs(m.izq - m.der) <= 1, `a 360 px, practicar un paso de ${ejercicio} no ensancha la página y el resultado queda centrado`,
        `página de ${m.pagina} px, márgenes de ${m.izq.toFixed(0)} y ${m.der.toFixed(0)}`);
    }
    await contexto.close();
  }

  // -------------------------------------------------- 44 px para tocar con el dedo
  for (const [ancho, alto, controles] of [
    [360, 640, [['«Último resultado»', '#/', '.home-progreso a'], ['la marca', '#/', '.brand']]],
    [768, 1024, [
      ['la barra de secciones', '#/estacionamiento', '.site-header nav a'],
      ['el botón de tema', '#/estacionamiento', '.btn-tema'],
      ['los pasos de la guía', '#/estacionamiento', '.teo-cuerpo:not([hidden]) .teo-indicadores button:nth-child(2)'],
    ]],
  ]) {
    const { contexto, pagina } = await celular(ancho, alto);
    await contexto.addInitScript(() => localStorage.setItem('examen-conducir:ultimo-resultado', JSON.stringify({
      version: 1, fecha: 1, opts: { feedback: true, titulo: 'Práctica de preguntas', tipo: 'preguntas', volver: '#/preguntas' },
      sesion: { actual: 0, respuestas: [0], items: [{ tipo: 'pregunta', id: 'q001', enunciado: 'Prueba', opciones: ['Sí', 'No'], correcta: 0 }] },
    })));
    for (const [nombre, ruta, selector] of controles) {
      await pagina.goto(`${BASE}${ruta}`);
      await lista(pagina);
      await pagina.locator(selector).first().waitFor();
      const z = await zonaTactil(pagina, selector);
      ok(z.ancho >= 44 && z.alto >= 44, `a ${ancho} px, ${nombre}: 44 px o más para tocar`, `${z.ancho}×${z.alto}`);
    }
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
