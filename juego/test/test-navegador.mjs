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
import { NIVELES } from '../js/niveles.js';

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
  ok(llegada.every(x => x.$pathname === '/juego/#/cuadra'), 'medición: la página es la del nivel', llegada.map(x => x.$pathname).join(' '));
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
  const panelVisto = () => pagina.evaluate(() => {
    const p = document.querySelector('#panel'), r = p.getBoundingClientRect();
    return { opacidad: Number(getComputedStyle(p).opacity), alTocar: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('#panel') ? 'panel' : 'escena' };
  });
  const alGanar = await panelVisto();
  await esperar(1300);
  const despuesDeGanar = await panelVisto();
  ok(alGanar.opacidad === 0 && alGanar.alTocar === 'escena' && despuesDeGanar.opacidad === 1 && despuesDeGanar.alTocar === 'panel',
    'al ganar se ve un segundo dónde quedó el auto y después llega el panel', JSON.stringify([alGanar, despuesDeGanar]));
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
  ok(!despues.clase && despues.panel && (await panelVisto()).opacidad === 1, 'al salir de la repetición vuelve el panel de victoria, sin espera');

  await pagina.click('#panel [data-accion="siguiente"]');
  const segundo = NIVELES[1].id;
  await pagina.waitForFunction(id => window.__juego.partida && window.__juego.partida.nivel.id === id, segundo);
  ok(await pagina.evaluate(() => location.hash) === `#/${segundo}`, '«Siguiente nivel» lleva al nivel 2 con su URL');
  const record = await pagina.evaluate(() => JSON.parse(localStorage.getItem('estacionar:mejores') || '{}').cuadra);
  ok(record && record.movimientos === 3, 'el mejor intento queda guardado');
  const registrados = await pagina.evaluate(() => window.__juego.eventos);
  const ganadoEv = registrados.filter(x => x.evento === 'nivel_ganado').pop();
  const abiertoEv = registrados.filter(x => x.evento === 'nivel_abierto').pop();
  ok(ganadoEv && ganadoEv.nivel === 'cuadra' && ganadoEv.con_guia === false && ganadoEv.record === true && ganadoEv.movimientos === 3 && ganadoEv.intentos >= 1,
    'medición: la victoria registra movimientos, intentos, récord y que fue sin guía', ganadoEv && `${ganadoEv.intentos} intentos, ${ganadoEv.toques} toques`);
  ok(abiertoEv && abiertoEv.nivel === segundo && abiertoEv.desde === 'siguiente', 'medición: el nivel abierto con «Siguiente nivel» queda registrado así');
  ok(registrados.every(x => x.numero === undefined), 'medición: el nivel va por su id, no por su número (que cambia con el orden de la lista)');

  // Esquema alternativo: flechas + botones.
  await pagina.click('#b-ajustes');
  await pagina.click('input[name="direccion"][value="flechas"]');
  await pagina.click('input[name="pedal"][value="botones"]');
  await pagina.click('#aj-listo');
  ok(await pagina.evaluate(() => !!document.querySelector('[data-boton="der"]') && !!document.querySelector('[data-boton="adelante"]')), 'ajustes: cambia a flechas y botones');
  const anchos = await pagina.evaluate(() => ['.zona-botones-pedal', '[data-boton="adelante"]', '[data-boton="atras"]'].map(s => document.querySelector(s).getBoundingClientRect().width));
  ok(anchos[1] >= 44 && anchos.every(x => Math.abs(x - anchos[0]) <= 1), 'los botones del pedal ocupan todo el ancho de su zona', anchos.map(Math.round).join(' '));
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
  // Con el segundo dedo: al primero Chromium le corrige la puntería hacia el botón más cercano.
  const izq = await centro(pagina, '[data-boton="izq"]');
  const zona = await centro(pagina, '.zona-botones-pedal');
  await toques(cdp, 'touchStart', [{ x: izq.x, y: izq.y, id: 7 }]);
  await toques(cdp, 'touchStart', [{ x: izq.x, y: izq.y, id: 7 }, { x: zona.x + zona.w / 2 - 10, y: adelante.y, id: 8 }]);
  await esperar(300);
  e = await estado(pagina);
  await toques(cdp, 'touchEnd', []);
  ok(e.v > 0.2, 'el pedal de botones responde también cerca del borde de su zona', `v ${e.v.toFixed(2)}`);
  await esperar(500);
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
  ok(tarjetas.join() === NIVELES.map(n => `#/${n.id}`).join(), 'el menú lista todos los niveles con su URL');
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

  // El nombre del nivel en la barra de arriba, parado: con la letra normal entra entero y la barra queda en 49 px;
  // con la letra del celular al 200 % (agrandada como en la suite del sitio) va en tres renglones como mucho, con
  // «…». Iba en cuatro: la barra crecía hasta 120 px y el cartel del nivel ya no entraba en la escena.
  {
    const caso = await abrir(ANDROID);
    const pg = caso.pagina;
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    await pg.evaluate(() => document.fonts.ready.then(() => true));   // la del título: los renglones dependen de ella
    for (const letra of [100, 200]) {
      if (letra !== 100) await pg.evaluate(p => document.styleSheets[0].insertRule(`* { -webkit-text-size-adjust: ${p}% !important; text-size-adjust: ${p}% !important; }`), letra);
      const mal = [];
      let barra = 0;
      for (const { id } of NIVELES) {
        await pg.evaluate(i => { location.hash = `#/${i}`; }, id);
        await pg.waitForFunction(i => window.__juego.nivel.id === i, id);
        const m = await pg.evaluate(() => {
          const h = document.querySelector('#hud h1'), e = document.querySelector('#escena').getBoundingClientRect();
          return {
            renglones: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)),
            entero: h.scrollWidth <= h.clientWidth + 1 && h.scrollHeight <= h.clientHeight + 1,
            barra: document.querySelector('#hud').getBoundingClientRect().height,
            sale: document.querySelector('#aviso').getBoundingClientRect().bottom - e.bottom,
          };
        });
        barra = Math.max(barra, m.barra);
        if (letra === 100 ? !m.entero || m.barra > 49.5 : m.renglones > 3 || m.sale > 0.5) {
          mal.push(`${id}: ${m.renglones} renglones${m.entero ? '' : ', cortado'}, barra de ${m.barra.toFixed(1)} px${m.sale > 0.5 ? `, el cartel sale ${m.sale.toFixed(1)} px` : ''}`);
        }
      }
      ok(!mal.length, letra === 100 ? 'parado 360 × 740: el nombre de cada nivel entra entero en la barra de arriba, que queda en 49 px'
        : 'parado 360 × 740 con la letra al 200 %: el nombre de cada nivel va en tres renglones como mucho y el cartel entra en la escena',
        mal.join(' · ') || `barra de ${barra.toFixed(1)} px como mucho`);
    }
    await caso.contexto.close();
  }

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

  // Con «reducir movimiento» (en Android, «Quitar animaciones») el lienzo se rehace para el tamaño que la
  // escena tiene después de girar, no para el de antes: con el botón, con Ajustes y con el celular.
  {
    const menos = await abrir({ ...ANDROID, reducedMotion: 'reduce' });
    const pg = menos.pagina;
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    const tocar = async selector => { await pg.tap(selector); await esperar(550); };   // como una persona: ver la guarda de doble toque
    const mal = [];
    for (const [nombre, hacer] of [
      ['«Jugar en horizontal»', () => tocar('#b-girar')],
      ['«Volver a vertical»', () => tocar('#b-girar')],
      ['Ajustes, «Horizontal»', async () => { await tocar('#b-ajustes'); await tocar('#hoja-ajustes .ajuste:has([value="horizontal"])'); await tocar('#aj-listo'); }],
      ['Ajustes, «Según el celular»', async () => { await tocar('#b-ajustes'); await tocar('#hoja-ajustes .ajuste:has([value="auto"])'); await tocar('#aj-listo'); }],
      ['celular acostado', () => pg.setViewportSize({ width: 740, height: 360 })],
      ['celular parado', () => pg.setViewportSize({ width: 360, height: 740 })],
    ]) {
      await hacer();
      await esperar(150);
      const m = await pg.evaluate(() => {
        const e = document.querySelector('#escena'), l = document.querySelector('#lienzo');
        return { escena: `${e.clientWidth}×${e.clientHeight}`, lienzo: `${l.width}×${l.height}`, error: Math.abs((l.width / l.height) / (e.clientWidth / e.clientHeight) - 1) };
      });
      if (!(m.error < 0.02)) mal.push(`${nombre}: escena ${m.escena}, lienzo ${m.lienzo}`);
    }
    ok(!mal.length, 'con «reducir movimiento», al girar con el botón, con Ajustes o con el celular, el lienzo toma la forma de la escena', mal.join(' · '));
    await menos.contexto.close();
  }

  // Acostado, el cartel del principio y la franja de la demostración van sobre la escena:
  // en ningún nivel ni en ningún paso tapan medio auto.
  for (const [nombre, viewport, forzar] of [
    ['acostado 844 × 390', { width: 844, height: 390 }, false],
    ['forzado 360 × 640', { width: 360, height: 640 }, true],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    await pg.goto(BASE);
    await pg.waitForFunction(() => window.__juego);
    if (forzar) await pg.click('#b-girar-menu');
    const cartel = [], franja = [];
    for (const { id } of NIVELES) {
      await pg.evaluate(i => { location.hash = `#/${i}`; }, id);
      await pg.waitForFunction(i => window.__juego.nivel && window.__juego.nivel.id === i, id);
      const m = await pg.evaluate(async () => {
        const { calcularCamara, camaraAPantalla } = await import('/juego/js/dibujo.js');
        const { rectAuto } = await import('/juego/js/fisica.js');
        const { prepararDemostracion } = await import('/juego/js/demostracion.js');
        const { nivel, partida } = window.__juego, escena = document.querySelector('#escena');
        const cam = calcularCamara(nivel.encuadre, escena.clientWidth, escena.clientHeight, true);
        // Porcentaje del auto que queda debajo de un cartel, en la peor de esas posiciones.
        const tapado = (s, poses) => Math.round(100 * Math.max(...poses.map(p => {
          const c = document.querySelector(s), x = c.offsetLeft - (escena.contains(c) ? 0 : escena.offsetLeft), y = c.offsetTop;
          const r = rectAuto(p), cos = Math.cos(r.ang), sen = Math.sin(r.ang);
          let debajo = 0;
          for (let i = 0; i < 100; i++) {
            const a = ((i % 10) / 9 - 0.5) * r.largo, b = (Math.floor(i / 10) / 9 - 0.5) * r.ancho;
            const q = camaraAPantalla(cam, r.cx + a * cos - b * sen, r.cy + a * sen + b * cos);
            if (q.x >= x && q.x <= x + c.offsetWidth && q.y >= y && q.y <= y + c.offsetHeight) debajo++;
          }
          return debajo / 100;
        })));
        const salida = { cartel: tapado('#aviso', [partida.est]), pasos: [] };
        document.querySelector('#b-como').click();
        const { cuadros, pasos } = prepararDemostracion(nivel);
        for (const paso of pasos) {
          await new Promise(r => setTimeout(r, 60));   // hasta que se escribe la franja
          salida.pasos.push(tapado('#demo-texto', cuadros.slice(paso.desde, paso.parada + 1).filter((c, i) => i % 10 === 0)));
          document.querySelector('[data-demo="siguiente"]').click();
        }
        return salida;
      });
      cartel.push([id, m.cartel]);
      franja.push([id, Math.max(...m.pasos)]);
    }
    const lista = t => t.map(([id, p]) => `${id} ${p} %`).join(', ');
    ok(cartel.every(([, p]) => p < 50), `${nombre}: el cartel del nivel deja ver el auto`, lista(cartel));
    ok(franja.every(([, p]) => p < 50), `${nombre}: la franja del paso deja ver el auto en toda la maniobra`, lista(franja));
    await caso.contexto.close();
  }

  // Con la letra del celular agrandada, los nombres siguen adentro de su tarjeta en el menú acostado.
  {
    const caso = await abrir({ ...ANDROID, viewport: { width: 640, height: 360 } });
    const pg = caso.pagina;
    await pg.goto(BASE);
    await pg.waitForFunction(() => window.__juego);
    const salen = await pg.evaluate(() => {
      document.documentElement.style.fontSize = '130%';
      return [...document.querySelectorAll('.home-fila strong')].filter(s => {
        const nombre = document.createRange();
        nombre.selectNodeContents(s);
        return nombre.getBoundingClientRect().right > s.closest('.home-fila').getBoundingClientRect().right;
      }).map(s => s.textContent);
    });
    ok(!salen.length, 'menú acostado con letra al 130 %: ningún nombre se sale de su tarjeta', salen.join(', '));
    await caso.contexto.close();
  }

  // Acostado o forzado, los botones de abajo del panel de victoria miden 52 a 57 px de ancho en 568 × 320 y en el
  // forzado de un celular de 320 px, y poco más con la letra agrandada: «Repetición» y «Compartir» se salían del
  // botón. Ahora cortan con guion. Al costado («La última cochera») y en la franja («Lugar en la cuadra»).
  for (const [nombre, viewport, forzar, letra] of [
    ['acostado 568 × 320', { width: 568, height: 320 }, false, ''],
    ['forzado 320 × 568', { width: 320, height: 568 }, true, ''],
    ['Instagram forzado 360 × 620 con la letra al 130 %', { width: 360, height: 620 }, true, '130%'],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    await pg.evaluate(l => { document.documentElement.style.fontSize = l; }, letra);
    if (forzar) await pg.click('#b-girar');
    const vistos = [];
    for (const id of ['cuadra', 'cochera']) {
      await pg.evaluate(h => { location.hash = h; }, `#/${id}`);
      await pg.waitForFunction(i => window.__juego.nivel.id === i, id);
      await estacionar(pg);
      vistos.push(await pg.evaluate(id => {
        const p = document.querySelector('#panel'), botones = [...p.querySelectorAll('.panel-botones .btn')];
        const [a, b] = window.__juego.orientacion.girado ? ['top', 'bottom'] : ['left', 'right'];   // forzado: el ancho del botón va a lo alto de la pantalla
        const salen = botones.map(x => {
          const q = x.getBoundingClientRect(), r = document.createRange();
          r.selectNodeContents(x);
          const sale = Math.max(0, ...[...r.getClientRects()].filter(t => t.width && t.height).map(t => Math.max(q[a] - t[a], t[b] - q[b])));
          return sale > 0.5 ? `«${x.textContent.trim()}» ${sale.toFixed(1)} px` : '';
        }).filter(Boolean);
        return { id, n: botones.length, salen, donde: p.classList.contains('panel-franja') ? 'franja' : 'costado' };
      }, id));
    }
    ok(vistos.every(v => v.n === 4 && !v.salen.length), `${nombre}: al ganar, cada rótulo del panel de victoria entra en su botón`,
      vistos.map(v => `${v.id} (${v.donde}): ${v.n === 4 ? v.salen.join(', ') || 'ninguno se sale' : `${v.n} botones`}`).join(' · '));
    await caso.contexto.close();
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
    // La píldora del tiempo: cuánto se ve (su opacidad, 0 si no está) y cuánto de ella queda debajo del panel.
    const pildora = () => pg.evaluate(() => {
      const d = document.querySelector('#datos'), p = document.querySelector('#panel'), s = getComputedStyle(d);
      const se = s.display === 'none' ? 0 : Number(s.opacity), a = d.getBoundingClientRect(), b = p.getBoundingClientRect();
      const debajo = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      return { se, px: se && !p.hidden ? Math.round(debajo) : 0, arriba: p.classList.contains('panel-arriba') };
    });
    const pildoraChoque = [];
    for (const nivel of ['cuadra', 'encerrado']) {
      await pg.evaluate(h => { location.hash = h; }, `#/${nivel}`);
      await pg.waitForFunction(id => window.__juego.nivel.id === id, nivel);
      await pg.keyboard.down('ArrowLeft');
      await esperar(600);
      await pg.keyboard.down('ArrowUp');
      await pg.waitForFunction(() => window.__juego.partida.estado === 'tocado', null, { timeout: 6000 }).catch(() => {});
      await pg.keyboard.up('ArrowUp');
      await pg.keyboard.up('ArrowLeft');
      const choque = [await verToque(), await sobra('#panel')], conChoque = await pildora();
      if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/${forzar ? 'forzado-instagram' : 'acostado-chrome'}-toque-${nivel}.png` });
      if (!forzar) {   // se para el celular con el panel abierto
        await pg.setViewportSize({ width: 360, height: 740 });
        await esperar(200);
        choque[0] += `, parado ${await verToque()}`;
        await pg.setViewportSize(viewport);
        await esperar(200);
      }
      ok(!/tapado/.test(choque[0]) && choque[1] <= 0, `${nombre}: el panel del choque entra y no tapa dónde tocó (${nivel})`, `${choque[0]}, sobra ${choque[1]}px`);
      await pg.click('#panel [data-accion="deshacer"]');
      const cerrado = await pildora();
      pildoraChoque.push({ ...conChoque, vuelve: cerrado.se === 1, texto: `${nivel}: ${conChoque.arriba ? 'arriba' : 'abajo'}, ${conChoque.px} px² debajo, al cerrarlo ${cerrado.se === 1 ? 'vuelve' : 'no vuelve'}` });
    }
    // Arriba, la franja va donde está la píldora: la píldora se va mientras está (asomaba su punta) y vuelve después.
    ok(pildoraChoque.some(x => x.arriba) && pildoraChoque.every(x => !x.px && x.vuelve),
      `${nombre}: el panel del choque arriba no deja la píldora del tiempo debajo, y al cerrarlo la píldora vuelve`, pildoraChoque.map(x => x.texto).join(' · '));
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
    // Y deja ver el auto. En «El portón de casa» queda al medio de la escena: el panel al costado, de dos tercios
    // de ancho, lo tapaba entero de cualquiera de los dos lados. Se gana en la pose final de «Ver cómo se hace».
    await pg.evaluate(() => { location.hash = '#/porton'; });
    await pg.waitForFunction(() => window.__juego.nivel.id === 'porton');
    await pg.evaluate(async () => {
      const { prepararDemostracion } = await import('/juego/js/demostracion.js');
      const p = window.__juego.partida, d = prepararDemostracion(p.nivel), f = d.cuadros[d.cuadros.length - 1];
      Object.assign(p.est, { x: f.x, y: f.y, rumbo: f.rumbo, delta: f.delta, v: 0 });
      Object.assign(p, { movimientos: d.pasos.length, enMarcha: true, tiempo: 20 });
    });
    await pg.waitForFunction(() => window.__juego.partida.estado === 'ganado', null, { timeout: 3000 }).catch(() => {});
    const alGanar = await pildora();
    await esperar(1300);   // llega a los 0,9 s: antes no recibe toques y elementFromPoint no lo ve
    const autoTapado = await pg.evaluate(async () => {   // de 72 puntos del auto, en cuántos se toca el panel
      const { calcularCamara, camaraAPantalla } = await import('/juego/js/dibujo.js');
      const { rectAuto } = await import('/juego/js/fisica.js');
      const j = window.__juego, e = document.querySelector('#escena'), r = e.getBoundingClientRect();
      const cam = calcularCamara(j.nivel.encuadre, e.clientWidth, e.clientHeight, j.orientacion.horizontal), a = rectAuto(j.partida.est);
      let n = 0;
      for (let i = 0; i < 72; i++) {
        const u = ((i % 12 + 0.5) / 12 - 0.5) * a.largo, v = (((i / 12 | 0) + 0.5) / 6 - 0.5) * a.ancho;
        const q = camaraAPantalla(cam, a.cx + u * Math.cos(a.ang) - v * Math.sin(a.ang), a.cy + u * Math.sin(a.ang) + v * Math.cos(a.ang));
        const [x, y] = j.orientacion.girado ? [r.right - q.y, r.top + q.x] : [r.left + q.x, r.top + q.y];
        if (document.elementFromPoint(x, y).closest('#panel')) n++;
      }
      return Math.round(100 * n / 72);
    });
    const conPanel = await pildora(), sobraPorton = await sobra('#panel');
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/${forzar ? 'forzado-instagram' : 'acostado-chrome'}-gano-porton.png` });
    ok(autoTapado <= 25 && sobraPorton <= 0, `${nombre}: el panel de victoria entra entero y deja ver el auto en «El portón de casa»`, `${autoTapado} % del auto debajo, sobra ${sobraPorton}px`);
    // Ahí va en una franja arriba, donde está la píldora del tiempo: la píldora sigue hasta que llega el panel y no queda debajo.
    ok(alGanar.se === 1 && conPanel.arriba && !conPanel.px, `${nombre}: con la franja de victoria arriba, la píldora del tiempo se ve hasta que llega el panel y no queda debajo`,
      `al ganar se ve ${alGanar.se}; con el panel ${conPanel.arriba ? 'arriba' : 'no arriba'}, ${conPanel.px} px² debajo`);
    if (!forzar) {   // se para el celular con el panel ya a la vista y se vuelve a acostar
      await pg.setViewportSize({ width: 360, height: 740 });
      await esperar(200);
      await pg.setViewportSize(viewport);
      await esperar(200);
      const girado = await pildora();
      ok(girado.arriba && !girado.se, `${nombre}: al girar con el panel de victoria ya a la vista, la píldora del tiempo no vuelve a asomar debajo de la franja`,
        `${girado.arriba ? 'arriba' : 'no arriba'}, la píldora se ve ${girado.se}`);
    }
    await pg.evaluate(() => { location.hash = '#/'; });
    await pg.waitForFunction(() => !document.querySelector('#menu').hidden);
    const menu = await sobra('#menu');
    await pg.click('#b-ajustes-menu');
    const hoja = await sobra('.hoja-contenido');
    ok(menu <= 0 && hoja <= 0, `${nombre}: menú y ajustes sin desplazar`, `menú ${menu}px, ajustes ${hoja}px`);
    // Los deslizadores siguen al dedo del 20 al 80 % de la pista, también con todo girado.
    for (const sel of ['#aj-vmax', '#aj-tope']) {
      const b = await centro(pg, sel);
      const en = k => ({ x: b.x + (forzar ? 0 : b.w * k), y: b.y + (forzar ? b.h * k : 0), id: 9 });
      await toques(caso.cdp, 'touchStart', [en(-0.3)]);
      for (let i = 1; i <= 10; i++) { await toques(caso.cdp, 'touchMove', [en(-0.3 + i * 0.06)]); await esperar(16); }
      await toques(caso.cdp, 'touchEnd', []);
    }
    const fino = await pg.evaluate(() => window.__juego.ajustes);
    ok(fino.vMaxKmh >= 13 && fino.pxTope >= 180, `${nombre}: los deslizadores de Ajustes siguen al dedo`, `${fino.vMaxKmh} km/h, ${fino.pxTope} px`);
    await caso.contexto.close();
  }

  // Forzado en un celular de menos de 350 px de ancho, que es su alto acostado: el menú (con un récord, que agranda
  // las tarjetas) y Ajustes van tan compactos como acostado con poco alto. En 320 × 640 y 345 × 610 entra todo; en
  // 320 × 568 todavía se desplaza algo, pero los botones del menú, los de Ajustes y el deslizador se ven enteros.
  for (const [nombre, viewport, entero] of [
    ['forzado 320 × 640', { width: 320, height: 640 }, true],
    ['forzado 345 × 610', { width: 345, height: 610 }, true],
    ['forzado 320 × 568', { width: 320, height: 568 }, false],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    const sobra = sel => pg.evaluate(s => { const x = document.querySelector(s); return x.scrollHeight - x.clientHeight; }, sel);
    // Enteros a la vista: dentro de la pantalla y de lo que se ve de la caja que se desplaza (el menú o la hoja).
    const aLaVista = sels => pg.evaluate(ss => ss.every(s => {
      const x = document.querySelector(s), r = x.getBoundingClientRect(), c = x.closest('#menu, .hoja-contenido').getBoundingClientRect();
      return r.left >= Math.max(0, c.left) - 0.5 && r.right <= Math.min(innerWidth, c.right) + 0.5
        && r.top >= Math.max(0, c.top) - 0.5 && r.bottom <= Math.min(innerHeight, c.bottom) + 0.5;
    }), sels);
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    await pg.click('#b-girar');
    await estacionar(pg);
    await pg.evaluate(() => { location.hash = '#/'; });
    await pg.waitForFunction(() => !document.querySelector('#menu').hidden);
    const menu = await sobra('#menu'), botones = await aLaVista(['#b-girar-menu', '#b-ajustes-menu']);
    await pg.click('#b-ajustes-menu');
    const hoja = await sobra('.hoja-contenido'), enHoja = await aLaVista(['#aj-listo', '#aj-restablecer', '#aj-tope']);
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/forzado-${viewport.width}x${viewport.height}-ajustes.png` });
    ok(botones && enHoja && (!entero || (menu <= 0 && hoja <= 0)),
      `${nombre}: ${entero ? 'menú (con un récord) y Ajustes sin desplazar' : 'los botones del menú y los de Ajustes, enteros a la vista'}`,
      `menú ${menu}px${botones ? '' : ', sin sus botones a la vista'}, ajustes ${hoja}px${enHoja ? '' : ', sin «Listo» o el deslizador a la vista'}`);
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
    f = await franja();
    ok(d.terminado && f.paso === 'La idea' && f.texto.includes(await pg.evaluate(() => window.__juego.nivel.idea)), 'al final: «La idea» del nivel', f.texto);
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

  // Gana el nivel abierto con el auto en `pose`: de ahí sale de qué lado va el panel.
  const ganarEn = async (pg, pose) => {
    await pg.evaluate(q => {
      const p = window.__juego.partida;
      Object.assign(p.est, q, { v: 0, delta: 0 });
      Object.assign(p, { movimientos: 3, enMarcha: true, tiempo: 12.3 });
    }, pose);
    await pg.waitForFunction(() => window.__juego.partida.estado === 'ganado' && !document.querySelector('#panel').hidden, null, { timeout: 4000 });
  };

  // Sin compartir propio (el navegador de Instagram en Android) se copia el link, y el aviso sale con
  // el panel de victoria abierto: queda arriba del panel y no le saca los toques a «Compartir». Un doble
  // toque (el botón sigue ahí y la guarda de los toques seguidos lo deja pasar) copia y cuenta un solo
  // «compartido»; otro toque un rato después, sí. Acostado no tapa ningún botón: en «Te taparon» el panel es una
  // franja abajo, donde sale el aviso, y el aviso va justo arriba de ella.
  for (const [nombre, viewport, id, pose] of [
    ['360 × 620', { width: 360, height: 620 }, 'encerrado', { x: 5, y: 5.4, rumbo: -Math.PI / 2 }],
    ['360 × 620', { width: 360, height: 620 }, 'cochera', { x: 6.375, y: 1.9, rumbo: 0 }],
    ['acostado 740 × 280', { width: 740, height: 280 }, 'cuadra', { x: 7.89, y: 10.375, rumbo: -Math.PI / 2 }],
    ['acostado 740 × 360', { width: 740, height: 360 }, 'doble-fila', { x: 2.12, y: 7.44, rumbo: -1.806 }],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    await pg.addInitScript(() => {
      delete Navigator.prototype.share;
      navigator.clipboard.writeText = async t => { window.__copiado = t; window.__copias = (window.__copias || 0) + 1; };
    });
    await pg.goto(`${BASE}#/${id}`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    await ganarEn(pg, pose);
    const copiadosYContados = () => pg.evaluate(() => [window.__copias, window.__juego.eventos.filter(x => x.evento === 'compartido').length].join());
    await pg.tap('#panel [data-accion="compartir"]');
    await esperar(150);
    await pg.tap('#panel [data-accion="compartir"]');
    const conDobleToque = await copiadosYContados();
    await esperar(1100);
    await pg.tap('#panel [data-accion="compartir"]');
    const unRatoDespues = await copiadosYContados();
    ok(conDobleToque === '1,1' && unRatoDespues === '2,2', `${nombre}, ${id}: un doble toque en «Compartir» copia y cuenta un solo «compartido»; otro toque un rato después, sí`,
      `copiado y contado: ${conDobleToque} → ${unRatoDespues}`);
    await pg.waitForSelector('#tostada:not([hidden])');
    const visto = await pg.evaluate(() => {
      const t = document.querySelector('#tostada'), r = t.getBoundingClientRect();
      const b = document.querySelector('#panel [data-accion="compartir"]').getBoundingClientRect();
      const boton = !!document.elementFromPoint(b.left + b.width / 2, b.bottom - 3).closest('[data-accion="compartir"]');
      const tapa = [...document.querySelectorAll('#panel .btn')].filter(x => {
        const q = x.getBoundingClientRect();
        return q.left < r.right && r.left < q.right && q.top < r.bottom && r.top < q.bottom;
      }).map(x => x.textContent.trim());
      t.style.pointerEvents = 'auto';   // elementFromPoint saltea lo que no recibe toques
      return { texto: t.textContent, entero: [0.1, 0.5, 0.9].every(k => document.elementFromPoint(r.left + r.width * k, r.top + r.height / 2) === t), boton, tapa, copiado: window.__copiado };
    });
    ok(visto.entero && visto.boton && /Link copiado/.test(visto.texto) && visto.copiado.includes(id), `${nombre}, ${id}: «Link copiado» se ve arriba del panel de victoria`, JSON.stringify(visto));
    if (viewport.width > viewport.height) ok(!visto.tapa.length, `${nombre}, ${id}: «Link copiado» no tapa ningún botón del panel de victoria`, visto.tapa.join(', ') || 'ninguno');
    await caso.contexto.close();
  }

  // El panel de victoria que no entra se desplaza con el dedo hasta el último botón, y el de la victoria
  // siguiente abre desde el título. Un 360 × 740 con el zoom de página al 150 y al 200 % mide 240 × 493 y 180 × 370.
  for (const [nombre, viewport] of [
    ['320 × 480', { width: 320, height: 480 }],
    ['360 × 740 al 150 %', { width: 240, height: 493 }],
    ['360 × 740 al 200 %', { width: 180, height: 370 }],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    await pg.goto(`${BASE}#/cuadra`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    const panel = () => pg.evaluate(() => {
      const e = document.querySelector('#escena').getBoundingClientRect(), p = document.querySelector('#panel').getBoundingClientRect();
      const entero = x => { const r = x.getBoundingClientRect(); return r.left >= p.left && r.right <= p.right && r.top >= Math.max(e.top, p.top) - 0.5 && r.bottom <= Math.min(e.bottom, p.bottom) + 0.5; };
      return { x: p.left + p.width / 2, abajo: Math.min(e.bottom, p.bottom), titulo: entero(document.querySelector('.panel-titulo')), ultimo: entero([...document.querySelectorAll('#panel button')].pop()) };
    });
    await ganarEn(pg, { x: 7.89, y: 10.375, rumbo: -Math.PI / 2 });
    const abre = await panel();
    let llega = abre;
    for (let i = 0; i < 10 && !llega.ultimo; i++) {
      const y = llega.abajo - 10 - (i % 3) * 12;
      await toques(caso.cdp, 'touchStart', [{ x: llega.x, y, id: 1 }]);
      for (let k = 1; k <= 6; k++) { await toques(caso.cdp, 'touchMove', [{ x: llega.x, y: y - k * 16, id: 1 }]); await esperar(16); }
      await toques(caso.cdp, 'touchEnd', []);
      await esperar(150);
      llega = await panel();
    }
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/panel-${viewport.width}x${viewport.height}.png` });
    await pg.evaluate(() => document.querySelector('#panel [data-accion="reiniciar"]').click());
    await ganarEn(pg, { x: 7.89, y: 10.375, rumbo: -Math.PI / 2 });
    const otra = await panel();
    ok(abre.titulo && !abre.ultimo && llega.ultimo && otra.titulo, `${nombre}: el panel de victoria se desplaza con el dedo hasta el último botón y el siguiente abre desde el título`,
      JSON.stringify([abre, llega, otra].map(v => [v.titulo, v.ultimo])));
    await caso.contexto.close();
  }

  // En la cochera el auto anda por el pasillo: la franja del paso (acostado) y la píldora con el tiempo
  // (parado) van del lado de los autos de los vecinos, sin tapar ni el auto ni el lugar. Parado, el cartel
  // del principio va a media altura: arriba está la cochera 14 y abajo el auto.
  // Con `lado` («arriba» o «abajo»), cuánto taparía el cartel puesto de ese lado; con `paso` 'inicio', solo
  // con el auto donde arranca (el cartel del principio se va con el primer toque).
  const tapado = (pg, cartel, paso = null, lado = null) => pg.evaluate(async ([sel, k, lado]) => {
    const { calcularCamara, camaraAPantalla } = await import('./js/dibujo.js');
    const { rectAuto } = await import('./js/fisica.js');
    const { prepararDemostracion } = await import('./js/demostracion.js');
    const { nivel, orientacion, partida } = window.__juego;
    const e = document.querySelector('#escena'), c = document.querySelector(sel), enEscena = c.offsetParent === e;
    const antes = c.style.alignSelf;
    if (lado) c.style.alignSelf = lado === 'arriba' ? 'start' : 'end';
    const m = new DOMMatrixReadOnly(getComputedStyle(c).transform);   // el que va a media altura, con translateY
    const x = c.offsetLeft + m.e - (enEscena ? 0 : e.offsetLeft), y = c.offsetTop + m.f - (enEscena ? 0 : e.offsetTop);
    const camara = calcularCamara(nivel.encuadre, e.clientWidth, e.clientHeight, orientacion.horizontal);
    const parte = r => {   // del rectángulo, cuánto queda debajo del cartel
      let n = 0;
      for (let i = 0; i < 72; i++) {
        const u = ((i % 12 + 0.5) / 12 - 0.5) * r.largo, v = (((i / 12 | 0) + 0.5) / 6 - 0.5) * r.ancho;
        const q = camaraAPantalla(camara, r.cx + u * Math.cos(r.ang) - v * Math.sin(r.ang), r.cy + u * Math.sin(r.ang) + v * Math.cos(r.ang));
        if (q.x > x && q.x < x + c.offsetWidth && q.y > y && q.y < y + c.offsetHeight) n++;
      }
      return n / 72;
    };
    const autos = k === 'inicio' ? [partida.est] : prepararDemostracion(nivel).cuadros.filter(q => k === null || q.mov === k);
    const tapa = Math.max(parte({ ...nivel.objetivo.zona, ang: 0 }), ...autos.map(q => parte(rectAuto(q))));
    c.style.alignSelf = antes;
    return tapa;
  }, [cartel, paso, lado]);
  // «Ver cómo se hace» en pausa y paso a paso, como una persona: «Siguiente» queda donde estaba «Ver cómo
  // se hace», y el segundo toque de un doble toque no cuenta si ahí apareció otra cosa (sin esperar, la
  // franja se quedaba en el paso 1 y la prueba medía otro paso). `irAlPaso` dice si llegó.
  const abrirPasos = async pg => {
    await pg.click('#b-como');
    await esperar(550);
    await pg.click('[data-demo="pausa"]');
    await pg.waitForFunction(() => window.__juego.demo && window.__juego.demo.pausado && window.__juego.demo.paso === 0);
  };
  const irAlPaso = async (pg, k) => {
    if (k) await pg.click('[data-demo="siguiente"]');
    return pg.waitForFunction(k => window.__juego.demo.paso === k, k, { timeout: 3000 }).then(() => true, () => false);
  };
  for (const [nombre, viewport, forzar] of [
    ['acostado 740 × 280', { width: 740, height: 280 }, false],
    ['acostado 915 × 332', { width: 915, height: 332 }, false],
    ['forzado 360 × 620', { width: 360, height: 620 }, true],
    ['parado 360 × 620', { width: 360, height: 620 }, null],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    await pg.goto(`${BASE}#/cochera`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    if (forzar) await pg.click('#b-girar');
    let peor = 0;
    if (forzar === null) {
      peor = await tapado(pg, '#datos');
      const cartel = await tapado(pg, '#aviso', 'inicio');   // recién abierto, sin tocar nada
      ok(cartel <= 0.02, `cochera, ${nombre}: el cartel del principio deja ver la cochera 14 y el auto`, `${Math.round(cartel * 100)} %`);
    } else {
      await abrirPasos(pg);
      for (let k = 0; k < (await pg.evaluate(() => window.__juego.demo.pasos)); k++) {
        if (!(await irAlPaso(pg, k))) throw new Error(`cochera, ${nombre}: «Paso siguiente» no llegó al paso ${k + 1}`);
        peor = Math.max(peor, await tapado(pg, '#demo-texto', k));
      }
    }
    ok(peor <= 0.02, `cochera, ${nombre}: ${forzar === null ? 'la píldora' : 'la franja del paso'} no tapa el auto ni el lugar`, `${Math.round(peor * 100)} %`);
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/cochera-${forzar === null ? 'parado' : forzar ? 'forzado' : `acostado-${viewport.width}`}.png` });
    await caso.contexto.close();
  }
  // En todos los niveles, acostado en la pantalla más baja y en el horizontal forzado, la franja de
  // cada paso va del lado en que menos tapa el auto y el lugar (en las bajas, algo puede tapar igual).
  for (const [nombre, viewport, forzar] of [['acostado 740 × 280', { width: 740, height: 280 }, false], ['forzado 360 × 620', { width: 360, height: 620 }, true]]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    const mal = [], trabados = [];
    for (const n of NIVELES) {
      await pg.goto(`${BASE}#/${n.id}`);
      await pg.waitForFunction(id => window.__juego && window.__juego.partida && window.__juego.nivel.id === id, n.id);
      if (forzar && !(await pg.evaluate(() => document.body.classList.contains('horizontal')))) await pg.click('#b-girar');
      await abrirPasos(pg);
      for (let k = 0; k < (await pg.evaluate(() => window.__juego.demo.pasos)); k++) {
        if (!(await irAlPaso(pg, k))) { trabados.push(`${n.id} ${k + 1}`); break; }
        const ahora = await tapado(pg, '#demo-texto', k), arriba = await tapado(pg, '#demo-texto', k, 'arriba'), abajo = await tapado(pg, '#demo-texto', k, 'abajo');
        if (ahora > Math.min(arriba, abajo) + 0.02) mal.push(`${n.id} ${k + 1}: ${Math.round(ahora * 100)} % (arriba ${Math.round(arriba * 100)}, abajo ${Math.round(abajo * 100)})`);
      }
      await pg.click('#demo-cerrar');
    }
    ok(!mal.length, `${nombre}: en cada paso de cada nivel, la franja va del lado en que menos tapa el auto y el lugar`, mal.join(' · '));
    ok(!trabados.length, `${nombre}: con la demostración en pausa, «Paso siguiente» lleva a cada paso de cada nivel`,
      trabados.map(x => `no llegó a ${x}`).join(' · '));
    await caso.contexto.close();
  }
  // Al girar el celular con la franja abierta, vuelve a elegir el lado: con el paso en pausa (corriendo, cada
  // parte nueva la reubica, pero hay partes de más de 9 s) y en «La idea», donde ya no cambia nada.
  {
    const caso = await abrir(ANDROID);
    const pg = caso.pagina;
    await pg.goto(`${BASE}#/doble-fila`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    await abrirPasos(pg);
    for (const k of [1, 2, 3]) if (!(await irAlPaso(pg, k))) throw new Error(`doble-fila: «Paso siguiente» no llegó al paso ${k + 1}`);
    const vistos = [];
    const mirar = async cuando => {   // con los autos del último paso, que es el que queda a la vista en «La idea»
      await esperar(300);
      const [ahora, arriba, abajo] = [await tapado(pg, '#demo-texto', 3), await tapado(pg, '#demo-texto', 3, 'arriba'), await tapado(pg, '#demo-texto', 3, 'abajo')];
      vistos.push({ cuando, bien: ahora <= Math.min(arriba, abajo) + 0.02, texto: `${cuando}: ${Math.round(ahora * 100)} % (arriba ${Math.round(arriba * 100)}, abajo ${Math.round(abajo * 100)})` });
    };
    await pg.setViewportSize({ width: 740, height: 360 });
    await mirar('paso 4 en pausa');
    await pg.click('[data-demo="siguiente"]');
    await pg.waitForFunction(() => window.__juego.demo.terminado && document.querySelector('#demo-paso').textContent === 'La idea');
    await mirar('después, en «La idea»');
    await pg.setViewportSize({ width: 360, height: 740 });
    await esperar(300);
    await pg.setViewportSize({ width: 740, height: 360 });
    await mirar('«La idea», parado y otra vez acostado');
    ok(vistos.every(v => v.bien), 'doble-fila, girado de parado a 740 × 360 con «Ver cómo se hace» abierto: la franja va del lado en que menos tapa', vistos.map(v => v.texto).join(' · '));
    await caso.contexto.close();
  }

  // Con la pantalla agrandada: arrastra con un dedo hasta que `sel` queda a la vista y lo toca.
  // Devuelve la escala con que lo tocó (0 si no llegó a verlo).
  const recorrerYTocar = async (pg, cdp, sel) => {
    for (let i = 0; i < 20; i++) {
      const r = await pg.evaluate(s => {
        const v = visualViewport, b = document.querySelector(s).getBoundingClientRect();
        return { x: b.left + b.width / 2 - v.offsetLeft, y: b.top + b.height / 2 - v.offsetTop, w: v.width, h: v.height, escala: v.scale };
      }, sel);
      const dx = r.x < 12 ? 1 : r.x > r.w - 12 ? -1 : 0, dy = r.y < 12 ? 1 : r.y > r.h - 12 ? -1 : 0;
      if (!dx && !dy) {
        await toques(cdp, 'touchStart', [{ x: r.x, y: r.y, id: 5 }]);
        await esperar(40);
        await toques(cdp, 'touchEnd', []);
        await esperar(300);
        return r.escala;
      }
      const a = { x: r.w * (0.5 - dx * 0.3), y: r.h * (0.5 - dy * 0.3) };   // del otro lado: lo de atrás sigue al dedo
      await toques(cdp, 'touchStart', [{ ...a, id: 5 }]);
      for (let k = 1; k <= 10; k++) { await toques(cdp, 'touchMove', [{ x: a.x + dx * r.w * 0.06 * k, y: a.y + dy * r.h * 0.06 * k, id: 5 }]); await esperar(16); }
      await toques(cdp, 'touchEnd', []);
      await esperar(300);
    }
    return 0;
  };

  // Con dos dedos se agrandan el menú y Ajustes, como el resto del sitio, y lo agrandado se recorre con el dedo.
  // Manejando no: un nivel agrandado queda con los botones afuera y no se puede achicar.
  {
    const caso = await abrir(ANDROID);
    const pg = caso.pagina;
    const escala = async () => { await esperar(300); return pg.evaluate(() => visualViewport.scale); };
    const pellizco = async y => {   // ya agrandada, el gesto caería afuera
      if (await escala() === 1) await caso.cdp.send('Input.synthesizePinchGesture', { x: 180, y, scaleFactor: 2, relativeSpeed: 800, gestureSourceType: 'touch' });
      return escala();
    };
    await pg.goto(BASE);
    await pg.waitForFunction(() => window.__juego);
    const menu = await pellizco(400);
    await pg.evaluate(() => document.querySelector('#lista-niveles a').click());
    const alAbrir = await escala();
    const manejando = await pellizco(350);
    await pg.evaluate(() => document.querySelector('#b-ajustes').click());
    const enAjustes = await pellizco(400);
    const listo = await recorrerYTocar(pg, caso.cdp, '#aj-listo');
    const cerro = await pg.evaluate(() => document.querySelector('#hoja-ajustes').hidden);
    if (!cerro) await pg.evaluate(() => document.querySelector('#aj-listo').click());
    const alCerrar = await escala();
    ok(menu > 1.5 && enAjustes > 1.5, 'con dos dedos se agrandan el menú y Ajustes', `${menu.toFixed(1)} y ${enAjustes.toFixed(1)}`);
    ok(listo > 1.5 && cerro, 'agrandado, Ajustes se recorre con el dedo hasta «Listo», y tocarlo lo cierra', `escala al tocar ${listo.toFixed(1)}`);
    ok(alAbrir === 1 && manejando === 1 && alCerrar === 1, 'al abrir el nivel y al cerrar Ajustes vuelve a su tamaño, y manejando no se agranda', [alAbrir, manejando, alCerrar].join(' '));
    await caso.contexto.close();
  }
  // El menú forzado (acostado es igual: sin el encabezado del sitio y con su propio desplazamiento).
  {
    const caso = await abrir({ ...ANDROID, viewport: { width: 360, height: 620 } });
    const pg = caso.pagina;
    await pg.goto(BASE);
    await pg.waitForFunction(() => window.__juego);
    await pg.click('#b-girar-menu');
    await caso.cdp.send('Input.synthesizePinchGesture', { x: 180, y: 310, scaleFactor: 2, relativeSpeed: 800, gestureSourceType: 'touch' });
    await esperar(300);
    const ajustes = await recorrerYTocar(pg, caso.cdp, '#b-ajustes-menu');
    const abre = await pg.evaluate(() => !document.querySelector('#hoja-ajustes').hidden);
    const listo = abre ? await recorrerYTocar(pg, caso.cdp, '#aj-listo') : 0;
    const cierra = await pg.evaluate(() => document.querySelector('#hoja-ajustes').hidden);
    ok(ajustes > 1.5 && abre && listo > 1.5 && cierra, 'forzado y agrandado, el menú se recorre con el dedo hasta «Controles y ajustes» y Ajustes, hasta «Listo»',
      `escala ${ajustes.toFixed(1)} y ${listo.toFixed(1)}`);
    await caso.contexto.close();
  }

  // Un módulo que no llega: «Cargando…» y, a los 12 s, el aviso con Reintentar (../js/aviso-carga.js).
  {
    const caso = await abrir({ ...ANDROID, serviceWorkers: 'block' });
    const pg = caso.pagina;
    const previos = errores.length;
    let modulo = r => r.abort();
    await caso.contexto.route('**/juego/js/geometria.js', r => modulo(r));
    await pg.clock.install();
    await pg.goto(`${BASE}#/cochera`);
    const cargando = await pg.isVisible('#carga .estado-carga[role="status"]');
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/cargando.png` });
    await pg.clock.fastForward(12500);
    const aviso = await pg.isVisible('#carga .estado-error[role="alert"] .btn');
    if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/no-cargo.png` });
    modulo = r => r.continue();
    if (aviso) await pg.click('#carga .btn'); else await pg.reload();
    await pg.waitForFunction(() => window.__juego && window.__juego.nivel, null, { timeout: 5000 }).catch(() => {});
    const vuelve = await pg.evaluate(() => window.__juego && window.__juego.nivel.id);
    ok(cargando && aviso && vuelve === 'cochera' && !(await pg.$('#carga')), 'si un módulo no llega: «Cargando…», a los 12 s Reintentar, y al tocarlo abre el nivel', JSON.stringify([cargando, aviso, vuelve]));
    // Y si llega tarde, con el aviso ya puesto, el juego arranca y el aviso se va.
    let llegar;
    const tarde = new Promise(r => { llegar = r; });
    modulo = async r => { await tarde; await r.continue(); };
    await pg.goto('about:blank');
    await pg.goto(BASE, { waitUntil: 'commit' });
    await pg.waitForFunction(() => document.readyState === 'interactive');
    await pg.clock.fastForward(12500);
    const avisoTarde = await pg.isVisible('#carga .estado-error');
    llegar();
    await pg.waitForFunction(() => window.__juego, null, { timeout: 5000 }).catch(() => {});
    ok(avisoTarde && await pg.isVisible('#menu') && !(await pg.$('.estado-carga, .estado-error')), 'si el módulo llega después del aviso, el juego arranca y el aviso se va');
    errores.push(...errores.splice(previos).filter(x => !/ERR_FAILED/.test(x)));   // el corte a propósito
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
    ok(alGanar.join() === 'true,siguiente' && siguiente === `#/${NIVELES[1].id}`, 'al ganar, el foco va a «Siguiente nivel»: soltar el Espacio no lo activa y Enter sí', `${alGanar} → ${siguiente}`);
    // El panel de victoria llega 0,9 s después del final: un Espacio de antes de verlo, o de apenas verlo, sigue
    // siendo del freno y no activa «Siguiente nivel», que ya tiene el foco. Con el panel a la vista, sí.
    await pg.evaluate(() => { location.hash = '#/cuadra'; });
    await pg.waitForFunction(() => window.__juego.nivel && window.__juego.nivel.id === 'cuadra' && window.__juego.partida && window.__juego.partida.estado === 'jugando');
    await estacionar(pg);
    await esperar(850);
    await tecla('Space');
    await esperar(200);
    const sinVerlo = [await pg.evaluate(() => location.hash), (await estado(pg)).estado, await foco()];
    await esperar(1000);
    await tecla('Space');
    await esperar(200);
    const viendolo = await pg.evaluate(() => location.hash);
    ok(sinVerlo.join() === '#/cuadra,ganado,siguiente' && viendolo === `#/${NIVELES[1].id}`,
      'al ganar, el Espacio de antes de que se vea el panel no activa «Siguiente nivel»; con el panel a la vista, sí', `${sinVerlo} → ${viendolo}`);
    // Lo que sigue choca marcha atrás: en «Te encerraron» el auto de atrás está a 40 cm (el segundo nivel
    // de la lista puede ser otro).
    await pg.evaluate(() => { location.hash = '#/encerrado'; });
    await pg.waitForFunction(() => window.__juego.nivel && window.__juego.nivel.id === 'encerrado' && window.__juego.partida && window.__juego.partida.estado === 'jugando');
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
    await pg.evaluate(ids => {   // todos ganados, con el resultado de la cochera
      const mejores = JSON.parse(localStorage.getItem('estacionar:mejores'));
      localStorage.setItem('estacionar:mejores', JSON.stringify(Object.fromEntries(ids.map(id => [id, mejores.cochera]))));
    }, NIVELES.map(n => n.id));
    const losTres = await ganarElUltimo();
    ok(soloElUltimo[0] && !losTres[0] && /Terminaste todos los niveles/.test(losTres[1]), '«¡Terminaste todos los niveles!» sale solo con todos ganados', JSON.stringify([soloElUltimo, losTres]));
    ok(losTres[2] === losTres[1], 'y se le avisa al lector de pantalla', losTres[2]);
    // La medición apagada en el pie del sitio, en otra pestaña, no se prende tocando otro ajuste.
    await pg.tap('#b-ajustes-menu');
    const sitio = await ctx.newPage();
    await sitio.goto(BASE.replace('juego/', ''));
    // Como una persona: la casilla del pie no atiende los toques de los primeros 500 ms de una pantalla (doble toque).
    await sitio.waitForFunction(() => window.__appLista === true);
    await sitio.waitForTimeout(550);
    await sitio.locator('.pie-medicion input').uncheck();
    await pg.bringToFront();
    await pg.tap('label:has(#aj-guias)');
    const medir = await pg.evaluate(() => [localStorage.getItem('estacionar:medir'), window.__juego.medicionActiva, window.__juego.ajustes.guias]);
    ok(medir.join() === 'false,false,false', 'cambiar otro ajuste no vuelve a prender la medición apagada en otra pestaña', medir.join());
    await ctx.close();
  }

  // Con la letra grande o el zoom de página (740 × 360 al 200 % mide 370 × 180, y el forzado 360 × 640 al 150 %,
  // 240 × 427) la franja de «Ver cómo se hace» no entra: queda en la pantalla con su ✕, el resto se ve con el
  // dedo y cada paso empieza desde el título.
  for (const [nombre, viewport, forzar] of [
    ['acostado 740 × 360 al 200 %', { width: 370, height: 180 }, false],
    ['forzado 360 × 640 al 150 %', { width: 240, height: 427 }, true],
  ]) {
    const caso = await abrir({ ...ANDROID, viewport });
    const pg = caso.pagina;
    await pg.goto(`${BASE}#/cochera`);
    await pg.waitForFunction(() => window.__juego && window.__juego.partida);
    if (forzar) await pg.click('#b-girar');
    await pg.click('#b-como');
    await pg.click('[data-demo="pausa"]');
    const franja = () => pg.evaluate(() => {
      const t = document.querySelector('#demo-texto'), r = t.getBoundingClientRect(), x = document.querySelector('#demo-cerrar').getBoundingClientRect();
      const dentro = b => b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5;
      return { entra: dentro(r) && dentro(x), arriba: t.scrollTop, sobra: t.scrollHeight - t.clientHeight, r: { x: r.left, y: r.top, w: r.width, h: r.height }, cruz: { x: x.left + x.width / 2, y: x.top + x.height / 2 } };
    });
    const pasos = await pg.evaluate(() => window.__juego.demo.pasos);
    const vistos = [];
    let f;
    for (let k = 0; k < pasos; k++) {
      if (k) await pg.click('[data-demo="siguiente"]');
      await esperar(60);
      f = await franja();
      const v = [f.entra, f.arriba];
      if (f.sobra > 0) {   // el resto, con el dedo hacia arriba del jugador (en el forzado, hacia la derecha de la pantalla)
        const { x, y, w, h } = f.r;
        const a = forzar ? { x: x + w * 0.25, y: y + h / 2 } : { x: x + w / 2, y: y + h * 0.85 };
        for (let n = 0; n < 3; n++) {
          await toques(caso.cdp, 'touchStart', [{ ...a, id: 6 }]);
          for (let i = 1; i <= 8; i++) { await toques(caso.cdp, 'touchMove', [{ x: a.x + (forzar ? w * 0.07 * i : 0), y: a.y - (forzar ? 0 : h * 0.09 * i), id: 6 }]); await esperar(16); }
          await toques(caso.cdp, 'touchEnd', []);
          await esperar(150);
        }
        v.push(await pg.evaluate(() => { const t = document.querySelector('#demo-texto'); return t.scrollHeight - t.clientHeight - t.scrollTop; }));
      }
      vistos.push(v);
    }
    await pg.click('[data-demo="anterior"]');   // de vuelta al título del último paso, para tocar la ✕
    await pg.click('[data-demo="siguiente"]');
    await esperar(60);
    f = await franja();
    await toques(caso.cdp, 'touchStart', [{ ...f.cruz, id: 6 }]);
    await esperar(40);
    await toques(caso.cdp, 'touchEnd', []);
    await esperar(200);
    const cierra = await pg.evaluate(() => !window.__juego.demo);
    ok(vistos.every(([entra, arriba, falta = 0]) => entra && arriba === 0 && falta < 1) && vistos.some(v => v.length > 2) && cierra,
      `cochera, ${nombre}: la franja del paso que no entra se desplaza con el dedo, con la ✕ a la vista, y cada paso empieza desde el título`, JSON.stringify(vistos.map(v => v.map(Number))));
    await caso.contexto.close();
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
