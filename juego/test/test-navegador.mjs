// Prueba en un navegador real (Chromium de Playwright) con un celular emulado:
// pantalla táctil, arrastres de pulgar, dos pulgares a la vez, reintento,
// esquemas de control, rutas, paneles, teclado y rendimiento con la CPU frenada.
//
//   node test/test-navegador.mjs [carpeta-de-capturas]
//
// Necesita playwright-core. Se busca en PLAYWRIGHT_CORE o en la ruta conocida
// de esta Mac; si no está, la prueba se saltea (no es parte de la suite base).

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { calcularCamara, camaraAPantalla } from '../js/dibujo.js';

const RUTAS_PLAYWRIGHT = [
  process.env.PLAYWRIGHT_CORE,
  '/Users/santiago/Desktop/Videos/Adrian/SKILL PEDRO/animaciones-adrian/tools/node_modules/playwright-core',
].filter(Boolean);
const rutaPw = RUTAS_PLAYWRIGHT.find(r => existsSync(r));
if (!rutaPw) { console.log('playwright-core no disponible: prueba de navegador salteada'); process.exit(0); }
const { chromium } = createRequire(import.meta.url)(rutaPw);

const CAPTURAS = process.argv[2] || null;
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
const PUERTO = Number(process.env.PUERTO_PRUEBA) || 8799;   // otro puerto, para correr dos copias a la vez
// servir.mjs levanta el sitio entero: el juego usa sus estilos, íconos e imágenes.
const BASE = `http://localhost:${PUERTO}/juego/`;

let fallas = 0, pruebas = 0;
function ok(cond, nombre, detalle = '') {
  pruebas++;
  if (!cond) { fallas++; console.log(`✗ ${nombre}${detalle ? ` — ${detalle}` : ''}`); }
  else console.log(`✓ ${nombre}${detalle ? ` (${detalle})` : ''}`);
}
const esperar = ms => new Promise(r => setTimeout(r, ms));

const servidor = spawn(process.execPath, [fileURLToPath(new URL('../herramientas/servir.mjs', import.meta.url)), String(PUERTO)], { stdio: 'pipe' });
await new Promise(r => servidor.stdout.once('data', r));

const navegador = await chromium.launch();
const errores = [];
const externos = [];   // pedidos a otro servidor que el local (la medición no debe salir desde la compu)

async function abrir(dispositivo) {
  const contexto = await navegador.newContext(dispositivo);
  const pagina = await contexto.newPage();
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  pagina.on('pageerror', e => errores.push(String(e)));
  pagina.on('request', r => {
    const u = new URL(r.url());
    if (/^https?:$/.test(u.protocol) && !['localhost', '127.0.0.1'].includes(u.hostname)) externos.push(r.url());
  });
  const cdp = await contexto.newCDPSession(pagina);
  return { contexto, pagina, cdp };
}

async function centro(pagina, selector) {
  const r = await pagina.evaluate(s => {
    const b = document.querySelector(s).getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height };
  }, selector);
  return r;
}

async function toques(cdp, tipo, puntos) {
  await cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: puntos.map(p => ({ x: p.x, y: p.y, id: p.id, radiusX: 6, radiusY: 6, force: 1 })) });
}

const estado = pagina => pagina.evaluate(() => {
  const p = window.__juego.partida;
  return p && { ...p.est, estado: p.estado, movimientos: p.movimientos, tiempo: p.tiempo, nivel: p.nivel.id, deshechos: p.deshechos };
});

// Pone el auto bien estacionado (la física se prueba en la suite base) y espera la victoria.
async function estacionar(pagina, movimientos = 3) {
  await pagina.evaluate(m => {
    const p = window.__juego.partida, { zona, rumbo } = p.nivel.objetivo;
    const d = 4.4 / 2 - 0.95;   // del eje trasero al centro del auto
    Object.assign(p.est, { x: zona.cx - Math.cos(rumbo) * d, y: zona.cy - Math.sin(rumbo) * d, rumbo, v: 0, delta: 0 });
    Object.assign(p, { movimientos: m, enMarcha: true, tiempo: 12.3 });
  }, movimientos);
  await pagina.waitForFunction(() => window.__juego.partida.estado === 'ganado', null, { timeout: 3000 }).catch(() => {});
}

const ANDROID = {
  viewport: { width: 360, height: 740 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A145M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36 Instagram 330.0.0.0',
};
const IPHONE = {
  viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0',
};

try {
  const { contexto, pagina, cdp } = await abrir(ANDROID);
  const t0 = Date.now();
  await pagina.goto(`${BASE}?r=prueba#/cuadra`, { waitUntil: 'load' });
  await pagina.waitForFunction(() => window.__juego && window.__juego.partida);
  ok(true, 'carga el nivel 1 por URL', `${Date.now() - t0} ms en local`);
  const llegada = await pagina.evaluate(() => window.__juego.eventos.slice(0, 2));
  ok(llegada.length === 2 && llegada[0].evento === '$pageview' && llegada[0].ref === 'prueba' && llegada[0].nivel_inicial === 'cuadra'
    && llegada[1].evento === 'nivel_abierto' && llegada[1].desde === 'link' && llegada[1].nivel === 'cuadra',
    'medición: la llegada registra el reel de origen y el nivel del link', JSON.stringify(llegada.map(x => [x.evento, x.ref || x.desde])));
  ok(!(await pagina.evaluate(() => window.__juego.midiendo)), 'medición: desde la compu y sin clave no se manda nada');
  const titulo = await pagina.textContent('#titulo-nivel');
  ok(titulo.includes('Lugar en la cuadra'), 'título del nivel en el HUD');

  // Diseño vertical: sin desplazamiento y con escena y controles a la vista.
  const medidas = await pagina.evaluate(() => ({
    scroll: document.scrollingElement.scrollHeight - window.innerHeight,
    escena: document.querySelector('#escena').getBoundingClientRect().height,
    controles: document.querySelector('#controles').getBoundingClientRect().bottom,
    alto: window.innerHeight,
    lienzo: [document.querySelector('#lienzo').width, document.querySelector('#lienzo').height],
  }));
  ok(medidas.scroll <= 0, 'la página no se desplaza (360 × 740)', `sobra ${medidas.scroll}px`);
  ok(medidas.escena > 380 && medidas.controles <= medidas.alto + 0.5, 'escena alta y controles dentro de la pantalla', `escena ${Math.round(medidas.escena)} px`);
  ok(medidas.lienzo[0] >= 360 * 2 - 2, 'lienzo con resolución del dispositivo (tope 2×)', medidas.lienzo.join('×'));
  if (CAPTURAS) await pagina.screenshot({ path: `${CAPTURAS}/nivel1-inicio.png` });

  // Pedal: arrastre hacia arriba → avanza; soltar → frena.
  const pedal = await centro(pagina, '.zona-pedal');
  const antes = await estado(pagina);
  await toques(cdp, 'touchStart', [{ x: pedal.x, y: pedal.y, id: 1 }]);
  for (let i = 1; i <= 6; i++) { await toques(cdp, 'touchMove', [{ x: pedal.x, y: pedal.y - i * 12, id: 1 }]); await esperar(16); }
  await esperar(900);
  const andando = await estado(pagina);
  ok(andando.v > 0.5 && andando.y < antes.y - 0.3, 'pedal deslizado hacia arriba: el auto avanza', `v ${andando.v.toFixed(2)} m/s`);
  ok(await pagina.evaluate(() => document.querySelector('#aviso').hidden), 'el cartel del nivel se va al arrancar');
  await toques(cdp, 'touchEnd', []);
  await esperar(900);
  const frenado = await estado(pagina);
  ok(frenado.v === 0, 'al soltar el pedal, frena hasta parar');

  // Volante: arrastre a la derecha (110 px = tope).
  const volante = await centro(pagina, '.zona-volante');
  await toques(cdp, 'touchStart', [{ x: volante.x - 60, y: volante.y, id: 2 }]);
  for (let i = 1; i <= 8; i++) { await toques(cdp, 'touchMove', [{ x: volante.x - 60 + i * 15, y: volante.y, id: 2 }]); await esperar(16); }
  await esperar(300);
  let e = await estado(pagina);
  ok(Math.abs(e.delta - 0.61) < 0.01, 'volante arrastrado 120 px a la derecha: ruedas a fondo', `δ ${(e.delta * 180 / Math.PI).toFixed(1)}°`);
  await toques(cdp, 'touchEnd', []);
  await esperar(200);
  e = await estado(pagina);
  ok(Math.abs(e.delta - 0.61) < 0.01, 'al soltar el volante, queda donde estaba');
  const giro = await pagina.evaluate(() => document.querySelector('.volante').style.transform);
  ok(/rotate\(5[34]\d/.test(giro), 'el volante dibujado gira 1,5 vueltas a fondo', giro);

  // Dos pulgares a la vez: volante a la izquierda mientras se retrocede.
  await toques(cdp, 'touchStart', [{ x: volante.x, y: volante.y, id: 3 }, { x: pedal.x, y: pedal.y, id: 4 }]);
  for (let i = 1; i <= 10; i++) {
    await toques(cdp, 'touchMove', [{ x: volante.x - i * 22, y: volante.y, id: 3 }, { x: pedal.x, y: pedal.y + Math.min(i, 5) * 10, id: 4 }]);
    await esperar(16);
  }
  await esperar(700);
  const doble = await estado(pagina);
  ok(doble.delta < -0.55 && doble.v < -0.2, 'dos pulgares a la vez: gira y retrocede', `δ ${(doble.delta * 180 / Math.PI).toFixed(0)}°, v ${doble.v.toFixed(2)}`);
  await toques(cdp, 'touchEnd', []);
  await esperar(600);

  // Recto: endereza a ritmo de mano.
  const recto = await centro(pagina, '.boton-recto');
  await toques(cdp, 'touchStart', [{ x: recto.x, y: recto.y, id: 5 }]);
  await toques(cdp, 'touchEnd', []);
  await esperar(900);
  e = await estado(pagina);
  ok(Math.abs(e.delta) < 1e-3, '«Recto» endereza el volante');

  // Reiniciar es instantáneo.
  const tReinicio = await pagina.evaluate(async () => {
    const t = performance.now();
    document.querySelector('#b-reiniciar').click();
    const p = window.__juego.partida;
    return { ms: performance.now() - t, mov: p.movimientos, y: p.est.y, inicio: p.nivel.inicio.y };
  });
  ok(tReinicio.ms < 20 && tReinicio.mov === 0 && tReinicio.y === tReinicio.inicio, 'reiniciar vuelve al inicio al instante', `${tReinicio.ms.toFixed(1)} ms`);

  // Tocar un obstáculo: panel de choque y deshacer.
  await pagina.evaluate(() => { location.hash = '#/encerrado'; });
  await pagina.waitForFunction(() => window.__juego.partida && window.__juego.partida.nivel.id === 'encerrado');
  ok((await pagina.textContent('#titulo-nivel')).includes('Te encerraron'), 'cambiar de nivel por la URL (#/encerrado)');
  await toques(cdp, 'touchStart', [{ x: pedal.x, y: pedal.y, id: 6 }]);
  for (let i = 1; i <= 4; i++) { await toques(cdp, 'touchMove', [{ x: pedal.x, y: pedal.y + i * 15, id: 6 }]); await esperar(16); }
  await pagina.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 4000 }).catch(() => {});
  await toques(cdp, 'touchEnd', []);
  e = await estado(pagina);
  const panel = await pagina.evaluate(() => !document.querySelector('#panel').hidden && document.querySelector('#panel').textContent);
  ok(e.estado === 'tocado' && /Tocaste la camioneta/.test(panel || ''), 'retroceder contra la camioneta: «¡Tocaste la camioneta!»');
  if (CAPTURAS) await pagina.screenshot({ path: `${CAPTURAS}/nivel2-toque.png` });
  await pagina.click('#panel [data-accion="deshacer"]');
  e = await estado(pagina);
  ok(e.estado === 'jugando' && e.deshechos === 1 && await pagina.evaluate(() => document.querySelector('#panel').hidden), '«Volver a la última parada» sigue el intento');

  // Ganar: se pone el auto bien estacionado (la física se prueba en la suite) y se espera el panel.
  await pagina.evaluate(() => { location.hash = '#/cuadra'; });
  await pagina.waitForFunction(() => window.__juego.partida.nivel.id === 'cuadra');
  await pagina.evaluate(() => {
    const p = window.__juego.partida;
    const z = p.nivel.objetivo.zona;
    const d = 4.4 / 2 - 0.95;
    p.est.x = z.cx + z.largo / 2 - 0.88 - 0.12; p.est.y = z.cy + d; p.est.rumbo = -Math.PI / 2;
    p.movimientos = 3; p.enMarcha = true; p.tiempo = 12.3;
  });
  await pagina.waitForFunction(() => window.__juego.partida.estado === 'ganado', null, { timeout: 3000 }).catch(() => {});
  const ganado = await pagina.evaluate(() => !document.querySelector('#panel').hidden && document.querySelector('#panel').textContent);
  ok(/Estacionado/.test(ganado || '') && /3/.test(ganado || ''), 'quieto adentro del lugar 0,5 s: «¡Estacionado!» con los movimientos');
  if (CAPTURAS) await pagina.screenshot({ path: `${CAPTURAS}/nivel1-gano.png` });

  // Repetición para grabar: solo la escena, en toda la pantalla.
  await pagina.click('#panel [data-accion="repeticion"]');
  const rep = await pagina.evaluate(() => ({
    clase: document.body.classList.contains('repitiendo'),
    hud: getComputedStyle(document.querySelector('#hud')).display,
    controles: getComputedStyle(document.querySelector('#controles')).display,
    escena: document.querySelector('#escena').getBoundingClientRect().height,
    alto: window.innerHeight,
  }));
  ok(rep.clase && rep.hud === 'none' && rep.controles === 'none' && rep.escena >= rep.alto - 1, 'repetición: solo la escena, en toda la pantalla', `${Math.round(rep.escena)} de ${rep.alto} px`);
  await esperar(300);
  if (CAPTURAS) await pagina.screenshot({ path: `${CAPTURAS}/nivel1-repeticion.png` });
  await pagina.waitForSelector('#fin-repeticion:not([hidden])', { timeout: 8000 });
  await pagina.click('[data-repeticion="salir"]');
  const despues = await pagina.evaluate(() => ({ clase: document.body.classList.contains('repitiendo'), panel: !document.querySelector('#panel').hidden }));
  ok(!despues.clase && despues.panel, 'al salir de la repetición vuelve el panel de victoria');

  await pagina.click('#panel [data-accion="siguiente"]');
  await pagina.waitForFunction(() => window.__juego.partida && window.__juego.partida.nivel.id === 'encerrado');
  ok(await pagina.evaluate(() => location.hash) === '#/encerrado', '«Siguiente nivel» lleva al nivel 2 con su URL');
  const record = await pagina.evaluate(() => JSON.parse(localStorage.getItem('estacionar:mejores') || '{}').cuadra);
  ok(record && record.movimientos === 3, 'el mejor intento queda guardado');
  const registrados = await pagina.evaluate(() => window.__juego.eventos);
  const ganadoEv = registrados.filter(x => x.evento === 'nivel_ganado').pop();
  const abiertoEv = registrados.filter(x => x.evento === 'nivel_abierto').pop();
  ok(ganadoEv && ganadoEv.nivel === 'cuadra' && ganadoEv.con_guia === false && ganadoEv.record === true && ganadoEv.movimientos === 3 && ganadoEv.intentos >= 1,
    'medición: la victoria registra movimientos, intentos, récord y que fue sin guía', ganadoEv && `${ganadoEv.intentos} intentos, ${ganadoEv.toques} toques`);
  ok(abiertoEv && abiertoEv.nivel === 'encerrado' && abiertoEv.desde === 'siguiente', 'medición: el nivel abierto con «Siguiente nivel» queda registrado así');

  // Esquema alternativo: flechas + botones.
  await pagina.click('#b-ajustes');
  await pagina.click('input[name="direccion"][value="flechas"]');
  await pagina.click('input[name="pedal"][value="botones"]');
  await pagina.click('#aj-listo');
  ok(await pagina.evaluate(() => !!document.querySelector('[data-boton="der"]') && !!document.querySelector('[data-boton="adelante"]')), 'ajustes: cambia a flechas y botones');
  await pagina.evaluate(() => { location.hash = '#/cochera'; });
  await pagina.waitForFunction(() => window.__juego.partida.nivel.id === 'cochera');
  const der = await centro(pagina, '[data-boton="der"]');
  const adelante = await centro(pagina, '[data-boton="adelante"]');
  await toques(cdp, 'touchStart', [{ x: der.x, y: der.y, id: 7 }, { x: adelante.x, y: adelante.y, id: 8 }]);
  await esperar(700);
  e = await estado(pagina);
  await toques(cdp, 'touchEnd', []);
  ok(e.delta > 0.3 && e.v > 0.4, 'flechas y botones: ▶ y ▲ a la vez giran y avanzan', `δ ${(e.delta * 180 / Math.PI).toFixed(0)}°, v ${e.v.toFixed(2)}`);
  await esperar(500);
  e = await estado(pagina);
  ok(e.v === 0 && e.delta > 0.3, 'al soltar los botones frena y el volante queda girado');
  const persiste = await pagina.evaluate(() => JSON.parse(localStorage.getItem('estacionar:ajustes')));
  ok(persiste.direccion === 'flechas' && persiste.pedal === 'botones', 'el esquema elegido queda guardado');

  // Medición apagada desde Ajustes: se olvida el identificador y no se registra nada más.
  await pagina.click('#b-ajustes');
  const medicionMarcada = await pagina.isChecked('#aj-medir');
  await pagina.click('#aj-medir');
  await pagina.click('#aj-listo');
  const alApagar = await pagina.evaluate(() => ({ id: localStorage.getItem('estacionar:id'), n: window.__juego.eventos.length, medir: window.__juego.medicionActiva }));
  await pagina.evaluate(() => { location.hash = '#/encerrado'; });
  await pagina.waitForFunction(() => window.__juego.partida.nivel.id === 'encerrado');
  const trasApagar = await pagina.evaluate(() => window.__juego.eventos.length);
  ok(medicionMarcada && !alApagar.medir && alApagar.id === null && trasApagar === alApagar.n,
    'apagar la medición en Ajustes borra el identificador y no registra nada más', `${alApagar.n} → ${trasApagar} eventos`);
  await pagina.click('#b-ajustes');
  await pagina.click('#aj-restablecer');
  const sigueApagada = await pagina.evaluate(() => !window.__juego.medicionActiva && !document.querySelector('#aj-medir').checked);
  await pagina.click('#aj-listo');
  ok(sigueApagada, '«Restablecer» vuelve los controles a fábrica pero respeta la medición apagada');

  // Menú.
  await pagina.click('#b-menu');
  await pagina.waitForFunction(() => !document.querySelector('#menu').hidden);
  const tarjetas = await pagina.$$eval('#lista-niveles .home-fila', a => a.map(x => x.getAttribute('href')));
  ok(tarjetas.join(',') === '#/cuadra,#/encerrado,#/cochera', 'el menú lista los tres niveles con su URL');
  ok(await pagina.isVisible('.menu-privacidad'), 'el menú avisa que se mide de forma anónima y dónde se apaga');
  if (CAPTURAS) await pagina.screenshot({ path: `${CAPTURAS}/menu.png` });

  // Rendimiento: CPU 4× más lenta (gama media) con el auto en movimiento.
  await pagina.evaluate(() => localStorage.clear());
  await pagina.goto(`${BASE}#/cuadra`);
  await pagina.reload();
  await pagina.waitForFunction(() => window.__juego && window.__juego.partida && document.querySelector('.zona-pedal'));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const p2 = await centro(pagina, '.zona-pedal');
  await toques(cdp, 'touchStart', [{ x: p2.x, y: p2.y, id: 9 }]);
  await toques(cdp, 'touchMove', [{ x: p2.x, y: p2.y - 40, id: 9 }]);
  const cuadros = await pagina.evaluate(() => new Promise(resolver => {
    const tiempos = [];
    let previo = performance.now();
    function medir(t) {
      tiempos.push(t - previo); previo = t;
      if (tiempos.length < 120) requestAnimationFrame(medir); else resolver(tiempos);
    }
    requestAnimationFrame(medir);
  }));
  await toques(cdp, 'touchEnd', []);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const orden = cuadros.slice(5).sort((a, b) => a - b);
  const mediana = orden[Math.floor(orden.length / 2)];
  const p95 = orden[Math.floor(orden.length * 0.95)];
  ok(mediana < 20, 'con la CPU 4× más lenta el juego anda a ~60 cuadros por segundo', `mediana ${mediana.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`);
  await contexto.close();

  // Con un pulgar apoyado en el volante, el navegador no le da `click` a lo que toca otro dedo:
  // los botones tienen que responder igual, una sola vez, y el volante seguir en la mano.
  {
    const { contexto: ctx, pagina: pg, cdp: c } = await abrir(ANDROID);
    await pg.goto(`${BASE}#/encerrado`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    const pulgar = { ...(await centro(pg, '.zona-volante')), id: 1 };
    const pie = { ...(await centro(pg, '.zona-pedal')), id: 2 };
    const chocar = async () => {   // marcha atrás contra la camioneta, sin soltar el volante
      await toques(c, 'touchStart', [pulgar, pie]);
      await toques(c, 'touchMove', [pulgar, { ...pie, y: pie.y + 60 }]);
      await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 4000 }).catch(() => {});
      await toques(c, 'touchEnd', [pie]);   // con la lista se levantan solo esos dedos
    };
    const tocar = async (selector, apoyado = pulgar) => {
      const dedo = { ...(await centro(pg, selector)), id: 3 };
      await toques(c, 'touchStart', [apoyado, dedo]);
      await esperar(60);
      await toques(c, 'touchEnd', [dedo]);
      await esperar(120);
      return estado(pg);
    };
    await chocar();
    let e = await tocar('#panel [data-accion="reiniciar"]');
    ok(e.estado === 'jugando' && e.movimientos === 0, 'con el otro pulgar en el volante, «De nuevo» responde al primer toque', e.estado);
    for (let i = 1; i <= 6; i++) { await toques(c, 'touchMove', [{ ...pulgar, x: pulgar.x + i * 12 }]); await esperar(16); }
    await esperar(200);
    e = await estado(pg);
    ok(e.delta > 0.2, 'y ese pulgar sigue girando el volante sin volver a apoyarlo', `δ ${(e.delta * 180 / Math.PI).toFixed(0)}°`);
    await chocar();
    e = await tocar('#panel [data-accion="deshacer"]');
    ok(e.estado === 'jugando' && e.deshechos === 1, 'también «Última parada»', e.estado);
    // Un dedo que descansa sobre un botón mientras se maneja no lo aprieta al levantarse.
    const indice = { ...(await centro(pg, '#b-reiniciar')), id: 4 };
    await toques(c, 'touchStart', [pulgar, indice]);
    await toques(c, 'touchStart', [pulgar, indice, pie]);
    await toques(c, 'touchMove', [pulgar, indice, { ...pie, y: pie.y - 20 }]);
    await esperar(900);
    await toques(c, 'touchEnd', [indice]);
    await esperar(120);
    e = await estado(pg);
    ok(e.movimientos === 1, 'un dedo que descansaba en «Reiniciar» no reinicia al levantarse');
    await toques(c, 'touchEnd', []);
    // Al revés, con el pulgar del pedal apoyado: después de «De nuevo» lo agarra desde cero.
    const abajo = { ...pie, y: pie.y + 60 };
    await toques(c, 'touchStart', [pie]);
    await toques(c, 'touchMove', [abajo]);
    await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 4000 }).catch(() => {});
    const quieto = (await tocar('#panel [data-accion="reiniciar"]', abajo)).v;
    for (let i = 1; i <= 6; i++) { await toques(c, 'touchMove', [{ ...abajo, y: abajo.y - i * 8 }]); await esperar(16); }
    await esperar(150);
    e = await estado(pg);
    ok(quieto === 0 && e.v > 0.05, 'el pulgar del pedal también sigue: quieto no acelera y al deslizarlo, sí', `${quieto} → ${e.v.toFixed(2)} m/s`);
    await toques(c, 'touchEnd', []);
    await tocar('#b-como');
    await tocar('#lienzo');
    ok((await pg.evaluate(() => window.__juego.demo)).pausado, 'tocar la escena también pausa la demostración con otro dedo apoyado');
    await tocar('#demo-cerrar');
    await tocar('#b-girar');
    const girado = () => pg.evaluate(() => window.__juego.orientacion.girado);
    ok(await girado(), 'los botones de arriba responden una sola vez (girar no va y vuelve)');
    await toques(c, 'touchEnd', []);
    // Dos dedos que se levantan juntos pueden venir en dos avisos, los dos con la lista entera.
    await pg.evaluate(() => {
      const [zona, boton] = ['.zona-volante', '#b-girar'].map(s => document.querySelector(s));
      const [a, b] = [zona, boton].map((target, i) => new Touch({ identifier: 90 + i, target, clientX: 9, clientY: 9 }));
      const avisar = (tipo, touches, changedTouches) => changedTouches[changedTouches.length - 1].target.dispatchEvent(new TouchEvent(tipo, { bubbles: true, cancelable: true, touches, changedTouches }));
      avisar('touchstart', [a], [a]);
      avisar('touchstart', [a, b], [b]);
      avisar('touchend', [], [b, a]);
      avisar('touchend', [], [a, b]);
    });
    ok(!(await girado()), 'ni dos veces si los dos dedos se levantan juntos');
    // Ajustes con el pulgar en el volante: «Listo» después de cambiar los mandos (se rehacen y el
    // del pulgar sale de la página) y tocar afuera de la hoja.
    const hojaAbierta = () => pg.evaluate(() => !document.querySelector('#hoja-ajustes').hidden);
    await toques(c, 'touchStart', [pulgar]);
    await tocar('#b-ajustes');
    await tocar('#hoja-ajustes .ajuste:has([value="flechas"])');
    const elegida = await pg.evaluate(() => document.querySelector('[name="direccion"]:checked').value);
    await pg.evaluate(() => document.querySelector('#aj-listo').scrollIntoView({ block: 'center' }));
    await tocar('#aj-listo');
    const conListo = await hojaAbierta();
    await tocar('#b-ajustes');
    await pg.evaluate(() => document.querySelector('#aj-restablecer').scrollIntoView({ block: 'center' }));
    await tocar('#aj-restablecer');
    const afuera = await pg.evaluate(() => {
      const hoja = document.querySelector('#hoja-ajustes');
      for (let y = 2; y < innerHeight; y += 6) for (const x of [4, innerWidth / 2]) if (document.elementFromPoint(x, y) === hoja) return { x, y, id: 3 };
      return null;
    });
    if (afuera) { await toques(c, 'touchStart', [pulgar, afuera]); await esperar(60); await toques(c, 'touchEnd', [afuera]); await esperar(120); }
    ok(elegida === 'flechas' && !conListo && afuera && !(await hojaAbierta()),
      'con el pulgar en el volante, «Listo» cierra Ajustes después de cambiar los mandos, y tocar afuera también', JSON.stringify([elegida, conListo, afuera]));
    await toques(c, 'touchEnd', []);
    const corrida = await pg.evaluate(() => {
      const forma = document.querySelector('.hoja-contenido');
      document.querySelector('#b-ajustes').click();
      forma.scrollTop = forma.scrollHeight;
      const bajada = forma.scrollTop;
      document.querySelector('#aj-listo').click();
      document.querySelector('#b-ajustes').click();
      const alReabrir = forma.scrollTop;
      document.querySelector('#aj-listo').click();
      return [bajada, alReabrir];
    });
    ok(corrida[0] > 0 && corrida[1] === 0, 'Ajustes abre desde arriba, aunque la última vez se haya bajado', corrida.join(' → '));
    // Un toque corto en «Recto» mientras otro dedo aprieta «De nuevo»: el navegador no le da el click a ninguno.
    await chocar();
    await toques(c, 'touchEnd', []);
    const deNuevo = { ...(await centro(pg, '#panel [data-accion="reiniciar"]')), id: 3 };
    const recto = { ...(await centro(pg, '.boton-recto')), id: 4 };
    await toques(c, 'touchStart', [deNuevo]);
    await toques(c, 'touchStart', [deNuevo, recto]);
    await esperar(40);
    await toques(c, 'touchEnd', [recto]);
    await esperar(40);
    await toques(c, 'touchEnd', []);
    await esperar(120);
    e = await estado(pg);
    ok(e.estado === 'jugando' && e.movimientos === 0, '«De nuevo» responde aunque en el medio otro dedo toque «Recto»', e.estado);
    // Doble toque: el segundo no cuenta si donde estaba el botón apareció otra cosa; en el mismo botón, sí.
    const doble = async selector => {
      const p = { ...(await centro(pg, selector)), id: 5 };
      for (let i = 0; i < 2; i++) { await toques(c, 'touchStart', [p]); await esperar(30); await toques(c, 'touchEnd', []); await esperar(60); }
      await esperar(250);
    };
    await chocar();
    await toques(c, 'touchEnd', []);
    await doble('#panel [data-accion="como"]');
    const corre = await pg.evaluate(() => !!window.__juego.demo && !window.__juego.demo.pausado);
    await esperar(600);
    // Dos dedos a la vez en la escena: un solo click, la demostración se pausa una vez.
    const escena = await centro(pg, '#lienzo');
    const [uno, otro] = [{ ...escena, id: 6 }, { ...escena, x: escena.x + 10, id: 7 }];
    await toques(c, 'touchStart', [uno]);
    await toques(c, 'touchStart', [uno, otro]);
    await esperar(40);
    await toques(c, 'touchEnd', [otro]);
    await esperar(40);
    await toques(c, 'touchEnd', []);
    await esperar(120);
    ok(await pg.evaluate(() => window.__juego.demo.pausado), 'dos dedos a la vez en la escena: la demostración se pausa una sola vez');
    const paso = () => pg.evaluate(() => window.__juego.demo.paso);
    const pasoAntes = await paso();
    await esperar(600);
    await doble('[data-demo="siguiente"]');
    const pasos = (await paso()) - pasoAntes;
    await pg.evaluate(() => document.querySelector('#demo-cerrar').click());
    await esperar(600);
    await doble('#b-ajustes');
    const sigueAbierta = await hojaAbierta();
    await pg.evaluate(() => document.querySelector('#aj-listo').click());
    await esperar(600);
    await doble('#b-menu');
    const salida = await pg.evaluate(() => location.pathname + location.hash);
    ok(corre && pasos === 2 && sigueAbierta && salida === '/juego/#/',
      'doble toque: «Ver cómo se hace» no queda en pausa, Ajustes no se cierra y «Niveles» no sale del juego; «Paso siguiente» avanza dos', JSON.stringify([corre, pasos, sigueAbierta, salida]));
    await pg.evaluate(() => { location.hash = '#/'; });
    await pg.waitForFunction(() => !document.querySelector('#menu').hidden);
    const niveles = [1, 3].map(n => `#lista-niveles li:nth-child(${n}) a`);
    await toques(c, 'touchStart', [{ ...(await centro(pg, niveles[0])), id: 5 }, { ...(await centro(pg, niveles[1])), id: 6 }]);
    await esperar(60);
    await toques(c, 'touchEnd', []);
    await esperar(200);
    ok(await pg.evaluate(() => location.hash) === '#/', 'en el menú, apoyar dos dedos (para agrandar) no abre un nivel');
    await ctx.close();
  }

  // Link con ?n= (por si un acortador pierde el fragmento): «Niveles» lleva al menú.
  {
    const { contexto: ctx, pagina: pg } = await abrir(ANDROID);
    const ver = () => pg.evaluate(() => ({
      menu: !document.querySelector('#menu').hidden, hoja: !document.querySelector('#hoja-ajustes').hidden,
      abiertos: window.__juego.eventos.filter(x => x.evento === 'nivel_abierto').length,
    }));
    await pg.goto(`${BASE}?r=prueba&n=2`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    const entro = await pg.evaluate(() => window.__juego.nivel.id);
    await pg.tap('#b-menu');
    await esperar(200);
    const volvio = await ver();
    await pg.reload();
    await pg.waitForFunction(() => window.__juego);
    const recargado = await ver();
    ok(entro === 'encerrado' && volvio.menu && volvio.abiertos === 1 && recargado.menu && recargado.abiertos === 0,
      'entrando con ?n=2, «Niveles» lleva al menú, también al recargar', `${entro} → ${JSON.stringify([volvio, recargado])}`);
    // «Atrás» con Ajustes abierto: la hoja no queda encima del menú.
    await pg.goto(BASE);
    await pg.waitForFunction(() => window.__juego);
    await pg.tap('#lista-niveles a');
    await pg.waitForFunction(() => window.__juego.partida);
    await pg.tap('#b-ajustes');
    await pg.goBack();
    await esperar(200);
    const atras = await ver();
    ok(atras.menu && !atras.hoja, 'volver atrás con Ajustes abierto no deja la hoja sobre el menú', JSON.stringify(atras));
    await ctx.close();
  }

  // iPhone con la pantalla más baja (barra de Instagram abajo): todo entra.
  const ios = await abrir(IPHONE);
  await ios.pagina.goto(`${BASE}#/cochera`);
  await ios.pagina.waitForFunction(() => window.__juego && window.__juego.partida);
  const m2 = await ios.pagina.evaluate(() => ({
    scroll: document.scrollingElement.scrollHeight - window.innerHeight,
    escena: document.querySelector('#escena').getBoundingClientRect().height,
  }));
  ok(m2.scroll <= 0 && m2.escena > 330, 'iPhone 390 × 664: sin desplazamiento y con escena usable', `escena ${Math.round(m2.escena)} px`);
  if (CAPTURAS) await ios.pagina.screenshot({ path: `${CAPTURAS}/nivel3-iphone.png` });
  await ios.contexto.close();

  // Celular acostado: el diseño se reacomoda solo.
  const acostado = await abrir({ ...ANDROID, viewport: { width: 740, height: 360 } });
  {
    const { pagina: pg, cdp: c } = acostado;
    await pg.goto(`${BASE}#/encerrado`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    const m = await pg.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      return {
        o: window.__juego.orientacion, scroll: document.scrollingElement.scrollHeight - window.innerHeight,
        escena: r('#escena'), dir: r('.mando-direccion'), pedal: r('.mando-pedal'),
        girar: document.querySelector('#b-girar').hidden,
      };
    });
    ok(m.o.horizontal && !m.o.girado, 'acostado (740 × 360): diseño horizontal sin giro forzado');
    ok(m.dir.right <= m.escena.left + 0.5 && m.pedal.left >= m.escena.right - 0.5, 'acostado: volante a la izquierda y pedal a la derecha de la escena');
    ok(m.scroll <= 0 && m.escena.height >= 359 && m.escena.width > 400, 'acostado: escena de todo el alto, sin desplazamiento', `${Math.round(m.escena.width)}×${Math.round(m.escena.height)}`);
    ok(m.girar, 'acostado: el botón de girar se esconde (no hay nada que forzar)');
    const ped = await centro(pg, '.zona-pedal');
    const y0 = (await estado(pg)).y;
    await toques(c, 'touchStart', [{ x: ped.x, y: ped.y, id: 1 }]);
    for (let i = 1; i <= 4; i++) { await toques(c, 'touchMove', [{ x: ped.x, y: ped.y - i * 12, id: 1 }]); await esperar(16); }
    await esperar(200);
    const e1 = await estado(pg);
    await toques(c, 'touchEnd', []);
    ok(e1.v > 0 && e1.y < y0, 'acostado: pedal arriba avanza');
    if (CAPTURAS) { await esperar(600); await pg.screenshot({ path: `${CAPTURAS}/horizontal-nivel2.png` }); }
    await pg.evaluate(() => { location.hash = '#/'; });
    await pg.waitForFunction(() => !document.querySelector('#menu').hidden);
    const menu = await pg.evaluate(() => { const x = document.querySelector('#menu'); return x.scrollHeight - x.clientHeight; });
    ok(menu <= 0, 'acostado: el menú entra sin desplazar', `${menu}px`);
    await pg.click('#b-ajustes-menu');
    const hoja = await pg.evaluate(() => { const x = document.querySelector('.hoja-contenido'); return x.scrollHeight - x.clientHeight; });
    ok(hoja <= 0, 'acostado: los ajustes entran sin desplazar', `${hoja}px`);
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/horizontal-ajustes.png` });
    await acostado.contexto.close();
  }

  // Horizontal forzado con el celular parado (rotación bloqueada o navegador de Instagram).
  const forzado = await abrir(ANDROID);
  {
    const { pagina: pg, cdp: c } = forzado;
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    await pg.click('#b-girar');
    const m = await pg.evaluate(() => ({
      o: window.__juego.orientacion,
      giro: getComputedStyle(document.querySelector('#pantalla')).transform,
      etiqueta: document.querySelector('#b-girar').getAttribute('aria-label'),
      guardado: JSON.parse(localStorage.getItem('estacionar:ajustes')).pantalla,
    }));
    ok(m.o.horizontal && m.o.girado && /matrix\(0, 1, -1, 0/.test(m.giro), 'botón de girar: horizontal forzado, todo rotado 90°', m.giro);
    ok(m.etiqueta === 'Volver a vertical' && m.guardado === 'horizontal', 'el botón cambia a «Volver a vertical» y la elección queda guardada');
    // Arrastrar «a la derecha» con el celular acostado = hacia abajo en la pantalla parada.
    const vol = await centro(pg, '.zona-volante');
    await toques(c, 'touchStart', [{ x: vol.x, y: vol.y - 60, id: 2 }]);
    for (let i = 1; i <= 8; i++) { await toques(c, 'touchMove', [{ x: vol.x, y: vol.y - 60 + i * 15, id: 2 }]); await esperar(16); }
    await esperar(200);
    await toques(c, 'touchEnd', []);
    let e = await estado(pg);
    ok(e.delta > 0.55, 'forzado: arrastrar el volante hacia la derecha del jugador gira a la derecha', `δ ${(e.delta * 180 / Math.PI).toFixed(0)}°`);
    // Pedal «hacia arriba» del jugador = hacia la derecha en la pantalla parada.
    const ped = await centro(pg, '.zona-pedal');
    await toques(c, 'touchStart', [{ x: ped.x, y: ped.y, id: 3 }]);
    for (let i = 1; i <= 4; i++) { await toques(c, 'touchMove', [{ x: ped.x + i * 12, y: ped.y, id: 3 }]); await esperar(16); }
    await esperar(250);
    e = await estado(pg);
    await toques(c, 'touchEnd', []);
    ok(e.v > 0.2, 'forzado: pedal hacia arriba del jugador avanza', `v ${e.v.toFixed(2)}`);
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/forzado-nivel1.png` });
    const panelLado = await pg.evaluate(async () => {
      const p = window.__juego.partida;
      p.est.x = 5.4; p.est.y = 9.0; p.est.rumbo = -Math.PI / 2; p.est.v = -1;
      // empuja contra el auto de atrás para provocar un toque y ver de qué lado sale el panel
      return true;
    });
    await toques(c, 'touchStart', [{ x: ped.x, y: ped.y, id: 4 }]);
    await toques(c, 'touchMove', [{ x: ped.x - 60, y: ped.y, id: 4 }]);
    await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 6000 }).catch(() => {});
    await toques(c, 'touchEnd', []);
    const lado = await pg.evaluate(() => ({ estado: window.__juego.partida.estado, clase: document.querySelector('#panel').className }));
    ok(panelLado && lado.estado === 'tocado' && /panel-izquierda|panel-toque/.test(lado.clase), 'forzado: al tocar aparece el panel', lado.clase);
    await pg.click('#panel [data-accion="reiniciar"]');
    await pg.click('#b-girar');
    const vuelta = await pg.evaluate(() => ({ o: window.__juego.orientacion, giro: getComputedStyle(document.querySelector('#pantalla')).transform }));
    ok(!vuelta.o.horizontal && !vuelta.o.girado && vuelta.giro === 'none', '«Volver a vertical» deshace el giro');
    await forzado.contexto.close();
  }

  // Tamaños reales: acostado con la barra de Chrome (≈ 280 px de alto) y forzado
  // dentro de Instagram, que no gira y cuya barra le come alto a la pantalla parada.
  for (const [nombre, viewport, forzar] of [
    ['Chrome acostado 740 × 280', { width: 740, height: 280 }, false],
    ['Instagram forzado 360 × 620', { width: 360, height: 620 }, true],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    const sobra = sel => pg.evaluate(s => { const x = document.querySelector(s); return x.scrollHeight - x.clientHeight; }, sel);
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    if (forzar) await pg.click('#b-girar');
    const juego = await pg.evaluate(() => ({ o: window.__juego.orientacion, scroll: document.scrollingElement.scrollHeight - innerHeight }));
    ok(juego.o.horizontal && juego.o.girado === forzar && juego.scroll <= 0, `${nombre}: horizontal sin desplazar la página`);
    // El panel del choque entra entero y deja ver dónde tocó: arriba en un nivel, abajo en el otro.
    const verToque = async () => {
      const m = await pg.evaluate(() => {
        const p = window.__juego.partida, e = document.querySelector('#escena'), r = e.getBoundingClientRect();
        return { ...window.__juego.orientacion, ...p.contacto.punto, encuadre: p.nivel.encuadre, ancho: e.clientWidth, alto: e.clientHeight, izq: r.left, der: r.right, arriba: r.top };
      });
      const q = camaraAPantalla(calcularCamara(m.encuadre, m.ancho, m.alto, m.horizontal), m.x, m.y);
      const punto = m.girado ? [m.der - q.y, m.arriba + q.x] : [m.izq + q.x, m.arriba + q.y];
      return pg.evaluate(([x, y]) => (document.elementFromPoint(x, y).closest('#panel') ? 'tapado' : 'a la vista'), punto);
    };
    for (const nivel of ['cuadra', 'encerrado']) {
      await pg.evaluate(h => { location.hash = h; }, `#/${nivel}`);
      await pg.waitForFunction(id => window.__juego.nivel.id === id, nivel);
      await pg.keyboard.down('ArrowLeft');
      await esperar(600);
      await pg.keyboard.down('ArrowUp');
      await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 6000 }).catch(() => {});
      await pg.keyboard.up('ArrowUp');
      await pg.keyboard.up('ArrowLeft');
      const choque = [await verToque(), await sobra('#panel')];
      if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/${forzar ? 'forzado-instagram' : 'acostado-chrome'}-toque-${nivel}.png` });
      if (!forzar) {   // se para el celular con el panel abierto
        await pg.setViewportSize({ width: 360, height: 740 });
        await esperar(200);
        choque[0] += `, parado ${await verToque()}`;
        await pg.setViewportSize(viewport);
        await esperar(200);
      }
      ok(!/tapado/.test(choque[0]) && choque[1] <= 0, `${nombre}: el panel del choque entra y no tapa dónde tocó (${nivel})`, `${choque[0]}, sobra ${choque[1]}px`);
    }
    await pg.evaluate(() => { location.hash = '#/cuadra'; });
    await pg.waitForFunction(() => window.__juego.nivel.id === 'cuadra');
    await pg.evaluate(() => {
      const p = window.__juego.partida; const z = p.nivel.objetivo.zona; const d = 4.4 / 2 - 0.95;
      p.est.x = z.cx + z.largo / 2 - 0.88 - 0.12; p.est.y = z.cy + d; p.est.rumbo = -Math.PI / 2;
      p.movimientos = 3; p.enMarcha = true; p.tiempo = 12.3;
    });
    await pg.waitForFunction(() => window.__juego.partida.estado === 'ganado', null, { timeout: 3000 }).catch(() => {});
    const panel = await sobra('#panel');
    ok(panel <= 0, `${nombre}: el panel de victoria entra entero`, `${panel}px`);
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/${forzar ? 'forzado-instagram' : 'acostado-chrome'}-gano.png` });
    await pg.evaluate(() => { location.hash = '#/'; });
    await pg.waitForFunction(() => !document.querySelector('#menu').hidden);
    const menu = await sobra('#menu');
    await pg.click('#b-ajustes-menu');
    const hoja = await sobra('.hoja-contenido');
    ok(menu <= 0 && hoja <= 0, `${nombre}: menú y ajustes sin desplazar`, `menú ${menu}px, ajustes ${hoja}px`);
    await caso.contexto.close();
  }

  // Repetición: toda la pantalla también en horizontal, sin el recuadro de la guía, y se corta tocándola.
  for (const [nombre, viewport, forzar] of [
    ['acostado 740 × 360', { width: 740, height: 360 }, false],
    ['forzado 360 × 740 y con la guía', { width: 360, height: 740 }, true],
  ]) {
    const { contexto: ctx, pagina: pg } = await abrir({ ...ANDROID, viewport });
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    if (forzar) { await pg.tap('#b-girar'); await pg.tap('#b-como'); await pg.tap('[data-demo="practicar"]'); await esperar(120); }
    await estacionar(pg);
    const ver = () => pg.evaluate(() => {
      const r = document.querySelector('#escena').getBoundingClientRect();
      return {
        llena: [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom].every(x => Math.abs(x) <= 1),
        franja: getComputedStyle(document.querySelector('#demo-texto')).display !== 'none',
        botones: !document.querySelector('#fin-repeticion').hidden,
        foco: document.activeElement.id,
      };
    });
    await pg.tap('#panel [data-accion="repeticion"]');
    const empieza = await ver();
    await pg.tap('#lienzo');
    const tocada = await ver();
    await pg.tap('[data-repeticion="otra"]');
    const otraVez = await ver();
    await pg.tap('#lienzo');
    if (tocada.botones) await pg.tap('[data-repeticion="salir"]');
    const salio = await pg.evaluate(() => !document.body.classList.contains('repitiendo') && !document.querySelector('#panel').hidden && document.activeElement.dataset.accion);
    ok(empieza.llena && !empieza.franja && !empieza.botones, `repetición, ${nombre}: solo la escena, en toda la pantalla`, JSON.stringify(empieza));
    ok(tocada.botones && !otraVez.botones && otraVez.foco === 'lienzo' && salio === 'repeticion', `repetición, ${nombre}: un toque muestra «Ver otra vez» y «Salir»; «Ver otra vez» deja el foco en la escena`, JSON.stringify([tocada.botones, otraVez.botones, otraVez.foco, salio]));
    await ctx.close();
  }

  // «Ver cómo se hace» y práctica con guía.
  {
    const caso = await abrir(ANDROID);
    const pg = caso.pagina;
    const demo = () => pg.evaluate(() => window.__juego.demo);
    const franja = () => pg.evaluate(() => {
      const t = document.querySelector('#demo-texto');
      return { visible: !t.hidden, paso: document.querySelector('#demo-paso').textContent, texto: t.textContent };
    });
    // Cuánto se deforma el dibujo: la franja del paso cambia de alto según el texto y el lienzo la tiene que seguir.
    const deformado = () => pg.evaluate(() => {
      const l = document.querySelector('#lienzo'), r = l.getBoundingClientRect();
      return Math.abs((r.height / l.height) / (r.width / l.width) - 1);
    });
    const formas = [];
    // Abierta desde un panel, ese mismo toque no la tiene que pausar.
    const corre = async () => { await esperar(800); const d = await demo(); return !!d && !d.pausado && d.t > 0.4; };
    await pg.goto(`${BASE}#/cochera`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    await pg.click('#b-como');
    let d = await demo();
    let f = await franja();
    const vista = await pg.evaluate(() => ({
      clase: document.body.classList.contains('demostrando'),
      hud: getComputedStyle(document.querySelector('.hud-izq')).display,
      barra: getComputedStyle(document.querySelector('#demo-barra')).display,
      escena: document.querySelector('#escena').getBoundingClientRect().height,
      scroll: document.scrollingElement.scrollHeight - innerHeight,
    }));
    ok(d && vista.clase && f.visible && f.paso === 'Paso 1 de 6', '💡 abre «Ver cómo se hace» en el paso 1', f.paso);
    ok(vista.hud === 'none' && vista.barra === 'flex' && vista.escena > 380 && vista.scroll <= 0,
      'la demostración reemplaza al HUD y deja la escena grande, sin desplazar', `escena ${Math.round(vista.escena)} px`);
    await esperar(1500);
    formas.push(await deformado());
    const t1 = (await demo()).t;
    await pg.click('[data-demo="pausa"]');
    await esperar(400);
    const pausada = await demo();
    await esperar(400);
    ok(t1 > 1 && pausada.pausado && (await demo()).t === pausada.t, 'la demostración corre sola y se pausa', `t ${t1.toFixed(2)} s`);
    await pg.click('[data-demo="siguiente"]');
    await esperar(120);
    f = await franja();
    ok(f.paso === 'Paso 2 de 6' && /Atrás · volante todo a la derecha/.test(f.texto) && /hasta la marca 2/.test(f.texto),
      '⏭ salta al paso siguiente, con sentido, volante y marca', f.texto);
    for (let i = 0; i < 5; i++) { await pg.click('[data-demo="siguiente"]'); await esperar(60); formas.push(await deformado()); }
    await esperar(120);
    d = await demo();
    ok(d.terminado && /Así se hace/.test((await franja()).texto), 'al final: «Así se hace» y la invitación a probar');
    await pg.click('[data-demo="practicar"]');
    await esperar(120);
    const g = await pg.evaluate(() => ({ guia: window.__juego.guia, demo: window.__juego.demo, mov: window.__juego.partida.movimientos, estado: window.__juego.partida.estado, clase: document.body.className }));
    f = await franja();
    ok(g.guia && g.guia.paso === 0 && !g.demo && g.mov === 0 && g.estado === 'jugando' && /guiando/.test(g.clase) && f.visible && f.paso === 'Paso 1 de 6',
      '«Probalo vos» reinicia el nivel con la guía en el paso 1', JSON.stringify(g.guia));
    formas.push(await deformado());
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/guia-cochera.png` });
    await pg.click('#demo-cerrar');
    ok(!(await pg.evaluate(() => window.__juego.guia)) && !(await franja()).visible, '✕ saca la guía');
    // Ruta directa a la solución y Escape para salir.
    await pg.evaluate(() => { location.hash = '#/cuadra/como'; });
    await pg.waitForFunction(() => window.__juego.demo && window.__juego.nivel.id === 'cuadra');
    ok(true, '#/cuadra/como abre el nivel directo en «Ver cómo se hace»');
    await pg.keyboard.press('Escape');
    const fuera = await pg.evaluate(() => ({ demo: window.__juego.demo, hash: location.hash, menu: !document.querySelector('#menu').hidden }));
    ok(!fuera.demo && fuera.hash === '#/cuadra' && !fuera.menu, 'Escape cierra la demostración y vuelve al nivel', fuera.hash);
    // Desde el panel del toque: la cola a 20 cm del auto de atrás, fuera del lugar, y marcha atrás.
    await pg.evaluate(() => {
      const p = window.__juego.partida;
      Object.assign(p.est, { x: 7.2, y: 11.2, rumbo: -Math.PI / 2, v: 0, delta: 0 });
    });
    const ped = await centro(pg, '.zona-pedal');
    await toques(caso.cdp, 'touchStart', [{ x: ped.x, y: ped.y, id: 7 }]);
    await toques(caso.cdp, 'touchMove', [{ x: ped.x, y: ped.y + 60, id: 7 }]);
    await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 6000 }).catch(() => {});
    await toques(caso.cdp, 'touchEnd', []);
    const boton = await pg.evaluate(() => !!document.querySelector('#panel [data-accion="como"]'));
    if (boton) await pg.click('#panel [data-accion="como"]');
    ok(boton && !!(await demo()), 'después de un toque, el panel ofrece «Ver cómo se hace»');
    const correTrasTocar = await corre();
    await pg.tap('#lienzo');
    const pausaAlTocar = (await demo()).pausado;
    await pg.tap('#lienzo');
    ok(correTrasTocar && pausaAlTocar && !(await demo()).pausado, 'y arranca sola; tocar la escena la pausa y la sigue');
    // Ganar con la guía no deja récord; «Ahora sin la guía» saca la guía y vuelve a contar.
    const ganarCuadra = () => pg.evaluate(() => {
      const p = window.__juego.partida;
      const z = p.nivel.objetivo.zona;
      p.est.x = z.cx + z.largo / 2 - 0.88 - 0.12; p.est.y = z.cy + 4.4 / 2 - 0.95; p.est.rumbo = -Math.PI / 2;
      p.movimientos = 3; p.enMarcha = true; p.tiempo = 20;
    });
    const victoria = async () => {
      await pg.waitForFunction(() => window.__juego.partida.estado === 'ganado', null, { timeout: 3000 }).catch(() => {});
      return pg.evaluate(() => ({
        texto: document.querySelector('#panel').hidden ? '' : document.querySelector('#panel').textContent,
        principal: document.querySelector('#panel .btn:not(.secundario)') && document.querySelector('#panel .btn:not(.secundario)').getAttribute('data-accion'),
        record: JSON.parse(localStorage.getItem('estacionar:mejores') || '{}').cuadra || null,
      }));
    };
    await pg.click('[data-demo="practicar"]');
    await esperar(120);
    await ganarCuadra();
    const conGuia = await victoria();
    await esperar(120);
    const franjaGano = await franja();
    formas.push(await deformado());
    ok(/con la guía/.test(conGuia.texto) && !/mínimo que encontramos/.test(conGuia.texto) && conGuia.principal === 'sinGuia' && !conGuia.record,
      'ganar con la guía no deja récord y propone hacerlo sin ayuda', conGuia.texto);
    ok(franjaGano.visible && /Llegaste siguiendo la guía/.test(franjaGano.texto) && !/tocá/.test(franjaGano.texto),
      'la franja de la guía no da otra instrucción que el panel', franjaGano.texto);
    await pg.click('#panel [data-accion="sinGuia"]');
    await esperar(120);
    const sinGuia = await pg.evaluate(() => ({ guia: window.__juego.guia, mov: window.__juego.partida.movimientos, estado: window.__juego.partida.estado, clase: document.body.className, panel: document.querySelector('#panel').hidden }));
    ok(!sinGuia.guia && sinGuia.mov === 0 && sinGuia.estado === 'jugando' && !/guiando/.test(sinGuia.clase) && sinGuia.panel && !(await franja()).visible,
      '«Ahora sin la guía» reinicia el nivel sin la guía');
    await ganarCuadra();
    const solo = await victoria();
    ok(/Estacionado/.test(solo.texto) && !/con la guía/.test(solo.texto) && solo.principal === 'siguiente' && solo.record && solo.record.movimientos === 3,
      'sin la guía vuelve a contar como récord', JSON.stringify(solo.record));
    await pg.click('#panel .enlace[data-accion="como"]');
    ok(await corre(), '«Ver cómo», desde el panel de victoria, también arranca sola');
    ok(formas.length === 8 && Math.max(...formas) < 0.01, 'la demostración y la guía no deforman la escena en ningún paso', formas.map(x => `${(x * 100).toFixed(1)} %`).join(' '));
    const huella = await pg.evaluate(() => window.__juego.eventos.map(x => [x.evento, x.desde || '', x.con_guia === undefined ? '' : String(x.con_guia)].join(':')));
    ok(['demostracion_abierta:boton:', 'demostracion_abierta:link:', 'demostracion_abierta:toque:', 'demostracion_abierta:victoria:', 'guia_iniciada::', 'nivel_ganado::true', 'nivel_ganado::false'].every(h => huella.includes(h)),
      'medición: de dónde se abre «Ver cómo se hace», la guía y las victorias con y sin guía', huella.join(' '));
    // El menú es una página del sitio: su encabezado, la barra de secciones abajo con
    // «Juego» marcado y el botón de tema (jugando, el encabezado no está: lo miden
    // las pruebas de «sin desplazar»).
    await pg.evaluate(() => { location.hash = '#/'; });
    await pg.waitForFunction(() => !document.querySelector('#menu').hidden);
    const sitio = await pg.evaluate(() => {
      const nav = [...document.querySelectorAll('.site-header nav a')];
      const barra = document.querySelector('.site-header nav').getBoundingClientRect();
      return {
        secciones: nav.length,
        actual: nav.filter(a => a.getAttribute('aria-current') === 'page').map(a => a.textContent.trim()).join(),
        barraAbajo: Math.abs(barra.bottom - innerHeight) < 1,
        tema: document.documentElement.dataset.tema,
      };
    });
    await pg.click('#btn-tema');
    const temaNuevo = await pg.evaluate(() => document.documentElement.dataset.tema);
    ok(sitio.secciones === 6 && sitio.actual === 'Juego' && sitio.barraAbajo && !!sitio.tema && temaNuevo !== sitio.tema,
      'el menú lleva la barra del sitio con «Juego» marcado y cambia de tema', `${JSON.stringify(sitio)} → ${temaNuevo}`);
    await caso.contexto.close();
  }

  // La demostración en horizontal: forzado como en Instagram y acostado con la barra de Chrome.
  for (const [nombre, viewport, forzar] of [
    ['Instagram forzado 360 × 620', { width: 360, height: 620 }, true],
    ['Chrome acostado 740 × 280', { width: 740, height: 280 }, false],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    if (forzar) await pg.click('#b-girar');
    await pg.click('#b-como');
    await esperar(300);
    const m = await pg.evaluate(() => {
      const dentro = s => {
        const r = document.querySelector(s).getBoundingClientRect();
        return r.width > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
      };
      return {
        demo: !!window.__juego.demo,
        botones: ['[data-demo="anterior"]', '[data-demo="pausa"]', '[data-demo="siguiente"]', '[data-demo="practicar"]', '#demo-texto', '#demo-cerrar'].every(dentro),
        scroll: document.scrollingElement.scrollHeight - innerHeight,
      };
    });
    ok(m.demo && m.botones && m.scroll <= 0, `${nombre}: la demostración y sus controles entran en pantalla`);
    if (CAPTURAS) { await esperar(2500); await pg.screenshot({ path: `${CAPTURAS}/demo-${forzar ? 'forzado' : 'acostado'}.png` }); }
    await caso.contexto.close();
  }

  // En la compu, solo con el teclado.
  {
    const { contexto: ctx, pagina: pg } = await abrir({ viewport: { width: 1000, height: 520 } });
    const tecla = k => pg.keyboard.press(k);
    const foco = () => pg.evaluate(() => { const f = document.activeElement; return f.id || f.dataset.accion || (f.closest('#menu') ? `menú ${f.tagName}` : f.tagName); });
    const hojaAbierta = () => pg.evaluate(() => !document.querySelector('#hoja-ajustes').hidden);
    await pg.goto(BASE);
    await pg.waitForFunction(() => window.__juego);
    const alCargar = await foco();
    await tecla('ArrowDown');
    await esperar(400);
    const desplazado = await pg.evaluate(() => scrollY);
    const tema = await pg.evaluate(() => document.documentElement.dataset.tema);
    await pg.focus('#btn-tema');
    await tecla('Space');
    const temaNuevo = await pg.evaluate(() => document.documentElement.dataset.tema);
    ok(desplazado > 0 && temaNuevo !== tema, 'menú con teclado: ↓ desplaza la página y el Espacio activa el botón enfocado', `${desplazado} px, ${tema} → ${temaNuevo}`);
    const enElMenu = async () => [await foco(), await pg.evaluate(() => history.length)].join();
    const antesDeEscape = await enElMenu();
    await tecla('Escape');
    await esperar(150);
    const conEscape = await enElMenu();
    ok(conEscape === antesDeEscape, 'en el menú, Escape no mueve el foco ni suma historial', `${antesDeEscape} → ${conEscape}`);
    await pg.focus('#lista-niveles a');
    await tecla('Enter');
    await pg.waitForFunction(() => window.__juego.partida, null, { timeout: 3000 }).catch(() => {});
    const enNivel = [await pg.evaluate(() => location.hash), await foco()];
    ok(enNivel[0] === '#/cuadra', 'menú con teclado: Enter abre el nivel enfocado', enNivel[0]);
    if (enNivel[0] !== '#/cuadra') await pg.evaluate(() => { location.hash = '#/cuadra'; });
    await pg.waitForFunction(() => window.__juego.partida);
    await pg.keyboard.down('ArrowRight');
    await esperar(300);
    await pg.keyboard.up('ArrowRight');
    const doblado = (await estado(pg)).delta;
    await pg.focus('.boton-recto');
    await tecla('Enter');
    await esperar(600);
    const enderezado = (await estado(pg)).delta;
    ok(doblado > 0.1 && Math.abs(enderezado) < 0.01, 'Enter en «Recto» endereza el volante', `${doblado.toFixed(2)} → ${enderezado.toFixed(2)}`);
    // Con el foco en un botón del HUD, el Espacio sigue siendo el freno.
    await pg.keyboard.down('ArrowUp');
    await esperar(400);
    await pg.focus('#b-reiniciar');
    await tecla('Space');
    await pg.keyboard.up('ArrowUp');
    ok((await estado(pg)).movimientos === 1, 'manejando, ↑ avanza y el Espacio frena sin apretar el botón enfocado');
    // Ajustes: pausa el intento, las teclas quedan en la hoja y Escape la cierra.
    await pg.evaluate(() => {
      const empezar = OscillatorNode.prototype.start;
      window.__pitidos = 0;
      OscillatorNode.prototype.start = function (...a) { window.__pitidos++; return empezar.apply(this, a); };
      Object.assign(window.__juego.partida.est, { x: 7.2, y: 10.9, rumbo: -Math.PI / 2, v: -0.4, delta: 0 });   // marcha atrás, a medio metro del otro auto
    });
    await pg.focus('#b-ajustes');
    await tecla('Enter');
    const antes = { ...(await estado(pg)), pitidos: await pg.evaluate(() => window.__pitidos) };
    const adentro = [];
    for (const k of ['Shift+Tab', 'Shift+Tab', 'Tab', 'Tab', 'Tab']) {
      await tecla(k);
      adentro.push(await pg.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#hoja-ajustes')));
    }
    await pg.focus('#aj-listo');
    await pg.keyboard.down('ArrowDown');
    await esperar(500);
    await pg.keyboard.up('ArrowDown');
    const despues = { ...(await estado(pg)), pitidos: await pg.evaluate(() => window.__pitidos) };
    ok(await hojaAbierta() && antes.v < 0 && despues.tiempo === antes.tiempo && despues.y === antes.y && despues.pitidos === antes.pitidos,
      'con Ajustes abierto el intento queda en pausa: ni tiempo, ni auto, ni sensor', JSON.stringify([antes, despues].map(x => [x.tiempo, x.y, x.pitidos])));
    await pg.focus('input[name="pantalla"]:checked');
    await tecla('Escape');
    const alCerrar = [await hojaAbierta(), await foco(), await pg.evaluate(() => document.querySelectorAll('[inert]').length)];
    ok(adentro.every(Boolean) && alCerrar.join() === 'false,b-ajustes,0', 'en Ajustes el foco no sale de la hoja; Escape la cierra y lo devuelve al botón que la abrió', JSON.stringify([adentro, alCerrar]));
    await esperar(200);
    ok((await estado(pg)).tiempo > despues.tiempo, 'al cerrar Ajustes el intento sigue');
    // Ganar con el Espacio apretado: soltarlo no activa el panel, y Enter es «Siguiente nivel».
    await pg.keyboard.down('Space');
    await estacionar(pg);
    await esperar(120);
    await pg.keyboard.down('Space');   // repetición de la tecla sostenida
    await pg.keyboard.up('Space');
    await esperar(60);
    const alGanar = [await pg.evaluate(() => !document.querySelector('#panel').hidden), await foco()];
    await tecla('Enter');
    await esperar(200);
    const siguiente = await pg.evaluate(() => location.hash);
    ok(alGanar.join() === 'true,siguiente' && siguiente === '#/encerrado', 'al ganar, el foco va a «Siguiente nivel»: soltar el Espacio no lo activa y Enter sí', `${alGanar} → ${siguiente}`);
    // Lo que se oculta con el foco adentro lo deja en la escena, y ahí lleva también «Saltar al contenido».
    const alLienzo = [];
    const activar = async selector => { await pg.focus(selector); await tecla('Enter'); alLienzo.push(await foco()); };
    await tecla('h');
    await activar('[data-demo="practicar"]');
    await activar('#demo-cerrar');
    await activar('.skip-link');
    await activar('#b-como');
    await activar('#demo-cerrar');
    await pg.keyboard.down('ArrowDown');
    await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 4000 }).catch(() => {});
    await pg.keyboard.up('ArrowDown');
    await activar('#panel [data-accion="reiniciar"]');
    ok(alLienzo.join() === 'lienzo,lienzo,lienzo,lienzo,lienzo,lienzo' && (await estado(pg)).estado === 'jugando',
      'al abrir o cerrar la demostración, la guía o el panel, el foco queda en la escena; «Saltar al contenido» también lleva ahí', alLienzo.join());
    // Frenar un instante tarde: el Espacio no activa «De nuevo», que se acaba de enfocar; un rato después, sí.
    await pg.keyboard.down('ArrowDown');
    await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 4000 }).catch(() => {});
    await pg.keyboard.up('ArrowDown');
    await esperar(200);
    await tecla('Space');
    const tarde = await estado(pg);
    await esperar(900);
    await tecla('Space');
    const despuesDeUnRato = await estado(pg);
    ok(tarde.estado === 'tocado' && tarde.movimientos > 0 && despuesDeUnRato.estado === 'jugando' && despuesDeUnRato.movimientos === 0,
      'el Espacio de frenar un instante tarde no activa «De nuevo»; un rato después, sí', JSON.stringify([tarde, despuesDeUnRato].map(x => [x.estado, x.movimientos])));
    await tecla('Escape');
    await esperar(200);
    const enMenu = await foco();
    ok(alCargar === 'BODY' && enNivel[1] === 'lienzo' && enMenu === 'menú H1', 'el foco va a la pantalla nueva al abrir un nivel y al volver al menú (no en la carga)', [alCargar, enNivel[1], enMenu].join(' → '));
    await pg.focus('.site-header nav a');
    await tecla('Enter');
    await pg.waitForURL(/\/#\/preguntas$/, { timeout: 3000 }).catch(() => {});
    ok(/\d\/#\/preguntas$/.test(pg.url()), 'menú con teclado: Enter en un enlace del sitio sale del juego', pg.url());
    await ctx.close();
  }

  // Los reels llevan directo a un nivel: el cartel del final, solo con los tres ganados.
  {
    const { contexto: ctx, pagina: pg } = await abrir(ANDROID);
    const ganarElUltimo = async () => {
      await pg.evaluate(() => { location.hash = '#/cochera'; });
      await pg.waitForFunction(() => window.__juego.partida);
      await estacionar(pg, 8);
      await pg.tap('#panel [data-accion="siguiente"]');
      await esperar(200);
      return pg.evaluate(() => [document.querySelector('#menu-mensaje').hidden, document.querySelector('#menu-mensaje').textContent, document.querySelector('#vivo').textContent]);
    };
    await pg.goto(`${BASE}#/cochera`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    const soloElUltimo = await ganarElUltimo();
    await pg.evaluate(() => {
      const mejores = JSON.parse(localStorage.getItem('estacionar:mejores'));
      localStorage.setItem('estacionar:mejores', JSON.stringify({ ...mejores, cuadra: mejores.cochera, encerrado: mejores.cochera }));
    });
    const losTres = await ganarElUltimo();
    ok(soloElUltimo[0] && !losTres[0] && /Terminaste los tres niveles/.test(losTres[1]), '«¡Terminaste los tres niveles!» sale solo con los tres ganados', JSON.stringify([soloElUltimo, losTres]));
    ok(losTres[2] === losTres[1], 'y se le avisa al lector de pantalla', losTres[2]);
    // La medición apagada en el pie del sitio, en otra pestaña, no se prende tocando otro ajuste.
    await pg.tap('#b-ajustes-menu');
    const sitio = await ctx.newPage();
    await sitio.goto(BASE.replace('juego/', ''));
    await sitio.locator('.pie-medicion input').uncheck();
    await pg.bringToFront();
    await pg.tap('label:has(#aj-guias)');
    const medir = await pg.evaluate(() => [localStorage.getItem('estacionar:medir'), window.__juego.medicionActiva, window.__juego.ajustes.guias]);
    ok(medir.join() === 'false,false,false', 'cambiar otro ajuste no vuelve a prender la medición apagada en otra pestaña', medir.join());
    await ctx.close();
  }

  ok(externos.length === 0, 'ningún pedido sale del servidor local (sin clave y en la compu, la medición no manda)', externos.slice(0, 3).join(' '));
  ok(errores.length === 0, 'sin errores en la consola', errores.join(' | '));
} catch (err) {
  fallas++;
  console.log('✗ excepción:', err);
} finally {
  await navegador.close();
  servidor.kill();
}

console.log(fallas ? `\n${fallas} de ${pruebas} pruebas fallaron` : `\nNavegador OK (${pruebas} pruebas)`);
process.exit(fallas ? 1 : 0);
