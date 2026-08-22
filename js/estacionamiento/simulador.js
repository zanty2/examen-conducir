// Vista del simulador: selector de ejercicio, lazo de simulación, controles
// de teclado y táctiles, HUD, guía y pantalla de evaluación.

import { el, escapar } from '../dom.js';
import { CONFIG } from './config.js';
import {
  crearEstado, integrar, esquinasAuto, esquinasRect, chocanOBB,
  distanciaOBB,
} from './fisica.js';
import { ESCENARIOS, ORDEN_ESCENARIOS, obstaculosColision } from './escenarios.js';
import { estadoEnObjetivo, maniobraCompleta, evaluar } from './evaluacion.js';
import { crearGuia } from './guia.js';
import { crearPintor, pintarEscena } from './dibujo.js';

let instancia = null; // simulación activa (para limpiar al salir)

function destruirInstancia() {
  if (instancia) { instancia.destruir(); instancia = null; }
}

/* ========================= selector de ejercicio ========================= */

export function vistaSimulador() {
  destruirInstancia();
  let pre = null;
  try { pre = sessionStorage.getItem('sim-ejercicio'); sessionStorage.removeItem('sim-ejercicio'); } catch { /* sin storage */ }
  if (!ESCENARIOS[pre]) pre = 'paralelo';

  const v = el(`<section>
    <h1>Simulador de estacionamiento</h1>
    <p class="subtitulo">Practicá la maniobra en 2D, con vista aérea y un auto que se maneja como un auto de verdad.</p>
    <form class="panel" id="cfg-sim">
      <div class="opciones-config">
        <fieldset>
          <legend>Ejercicio</legend>
          ${ORDEN_ESCENARIOS.map(id => `
            <label><input type="radio" name="ejercicio" value="${id}" ${id === pre ? 'checked' : ''}>
              <span><strong>${escapar(ESCENARIOS[id].nombre)}</strong><br>
              <small>${escapar(ESCENARIOS[id].descripcion)}</small></span>
            </label>`).join('')}
        </fieldset>
        <fieldset>
          <legend>Modo</legend>
          <label><input type="radio" name="modo" value="guiado" checked>
            <span><strong>Guiado</strong><br><small>Te va indicando cada paso y las referencias.</small></span>
          </label>
          <label><input type="radio" name="modo" value="libre">
            <span><strong>Libre</strong><br><small>Solo vos, el auto y el espacio. Evaluación al final.</small></span>
          </label>
        </fieldset>
      </div>
      <div class="sim-controles-guia">
        <h2>Cómo se maneja</h2>
        <ul>
          <li><kbd>↑</kbd> o <kbd>W</kbd> — acelerar hacia adelante</li>
          <li><kbd>↓</kbd> o <kbd>S</kbd> — marcha atrás</li>
          <li><kbd>Espacio</kbd> — freno</li>
          <li><kbd>←</kbd> <kbd>→</kbd> o <kbd>A</kbd> <kbd>D</kbd> — girar el volante</li>
          <li><kbd>E</kbd> — enderezar la dirección</li>
          <li><kbd>R</kbd> — reiniciar el ejercicio</li>
        </ul>
        <p>En el teléfono vas a tener botones táctiles en pantalla. El volante vuelve solo al centro de a poco, como en un auto real.</p>
      </div>
      <div class="acciones">
        <button class="btn" type="submit">Empezar</button>
        <a class="btn secundario" href="#/estacionamiento">Volver a la teoría</a>
      </div>
    </form>
  </section>`);

  v.querySelector('#cfg-sim').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const juego = vistaJuego(fd.get('ejercicio'), fd.get('modo'));
    v.replaceWith(juego);
    juego.querySelector('.sim-lienzo-wrap').focus();
  });
  return v;
}

/* ============================ vista de juego ============================ */

const TECLAS = {
  ArrowUp: 'avanzar', w: 'avanzar', W: 'avanzar',
  ArrowDown: 'atras', s: 'atras', S: 'atras',
  ' ': 'freno',
  ArrowLeft: 'izq', a: 'izq', A: 'izq',
  ArrowRight: 'der', d: 'der', D: 'der',
  e: 'enderezar', E: 'enderezar',
};

function vistaJuego(escenarioId, modo) {
  destruirInstancia();
  const esc = ESCENARIOS[escenarioId];
  const guiado = modo === 'guiado';
  const cfg = CONFIG;

  const v = el(`<section class="sim">
    <div class="sim-hud">
      <div class="sim-hud-titulo">
        <strong>${escapar(esc.nombre)}</strong>
        <span class="cat">${guiado ? 'Modo guiado' : 'Modo libre'}</span>
      </div>
      <div class="sim-hud-datos" aria-hidden="false">
        <span class="sim-dato"><span id="sim-vel">0</span> km/h</span>
        <span class="sim-dato">Marcha <strong id="sim-marcha">N</strong></span>
        <span class="sim-dato sim-volante" title="Posición del volante">
          <img src="img/volante.png?v=2" alt="" id="sim-volante-icono"> <span class="visualmente-oculto" id="sim-volante-texto">volante centrado</span>
        </span>
      </div>
      <div class="sim-hud-acciones">
        <button type="button" class="btn secundario btn-chico" id="sim-ayudas" aria-pressed="true">Ayudas</button>
        ${guiado ? '' : '<button type="button" class="btn secundario btn-chico" id="sim-como-voy">¿Cómo voy?</button>'}
        <button type="button" class="btn secundario btn-chico" id="sim-reiniciar">Reiniciar</button>
        <button type="button" class="btn secundario btn-chico" id="sim-cambiar">Cambiar ejercicio</button>
        <button type="button" class="btn secundario btn-chico" id="sim-fs" aria-pressed="false">⛶ Pantalla completa</button>
      </div>
    </div>

    <div class="sim-lienzo-wrap" tabindex="0" role="application"
         aria-label="Simulador de estacionamiento. Flechas o WASD para manejar, espacio para frenar, E para enderezar, R para reiniciar.">
      <canvas class="sim-canvas" aria-hidden="true"></canvas>
      <div class="sim-toast" id="sim-toast" role="status" hidden></div>
      <div class="sim-tactil" aria-hidden="false">
        <div class="sim-tactil-grupo">
          <button type="button" class="sim-boton" data-entrada="izq" aria-label="Girar a la izquierda">⟲</button>
          <button type="button" class="sim-boton" data-entrada="enderezar" aria-label="Enderezar la dirección">↥</button>
          <button type="button" class="sim-boton" data-entrada="der" aria-label="Girar a la derecha">⟳</button>
        </div>
        <div class="sim-tactil-grupo">
          <button type="button" class="sim-boton" data-entrada="atras" aria-label="Marcha atrás">▼</button>
          <button type="button" class="sim-boton sim-boton-freno" data-entrada="freno" aria-label="Freno">FRENO</button>
          <button type="button" class="sim-boton" data-entrada="avanzar" aria-label="Acelerar">▲</button>
        </div>
      </div>
    </div>

    <p class="sim-mensaje" id="sim-mensaje" aria-live="polite"></p>
    <p class="sim-girar" aria-hidden="true">📱 Girá el teléfono: en horizontal se juega más cómodo.</p>

    <div class="sim-overlay" id="sim-overlay" hidden>
      <div class="panel sim-resultado" role="dialog" aria-modal="false" aria-labelledby="sim-res-titulo"></div>
    </div>
  </section>`);

  const canvas = v.querySelector('.sim-canvas');
  const wrap = v.querySelector('.sim-lienzo-wrap');
  const elMensaje = v.querySelector('#sim-mensaje');
  const elToast = v.querySelector('#sim-toast');
  const elVel = v.querySelector('#sim-vel');
  const elMarcha = v.querySelector('#sim-marcha');
  const elVolante = v.querySelector('#sim-volante-icono');
  const elVolanteTxt = v.querySelector('#sim-volante-texto');
  const overlay = v.querySelector('#sim-overlay');
  const panelResultado = overlay.querySelector('.sim-resultado');

  const obst = obstaculosColision(esc);
  const obstPts = obst.map(esquinasRect);

  // ------- estado de la partida -------
  let est, stats, guia, quieto, terminada, tiempo;
  let ayudas = guiado;
  let signoVolante = 0, signoMarcha = 0, ultimoChoqueT = -10, toastTimer = null;
  let sentidoPrediccion = 1;
  let guiaDibujo = {}, textoGuia = '';
  const entradas = { avanzar: false, atras: false, freno: false, izq: false, der: false, enderezar: false };

  function reiniciar() {
    est = crearEstado(esc.inicio);
    stats = { colisiones: 0, cambiosSentido: 0, cambiosVolante: 0, segundos: 0 };
    guia = crearGuia(esc);
    quieto = 0; terminada = false; tiempo = 0;
    signoVolante = 0; signoMarcha = 0; sentidoPrediccion = 1;
    overlay.hidden = true;
    for (const k of Object.keys(entradas)) entradas[k] = false;
    mostrarMensajeBase();
  }

  function mostrarMensajeBase() {
    if (guiado) {
      const paso = guia.actualizar(est);
      textoGuia = paso.texto;
      guiaDibujo = paso.dibujo;
      elMensaje.textContent = `Paso ${paso.indice + 1} de ${paso.total}: ${paso.texto}`;
    } else {
      elMensaje.textContent = 'Modo libre: estacioná dentro del espacio marcado y quedate detenido.';
    }
  }

  function toast(texto, ms = 2600) {
    elToast.textContent = texto;
    elToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { elToast.hidden = true; }, ms);
  }

  // ------- simulación -------
  function pasoSim(dt) {
    if (terminada) return;
    tiempo += dt;
    stats.segundos = tiempo;

    if (entradas.atras) sentidoPrediccion = -1;
    else if (entradas.avanzar) sentidoPrediccion = 1;

    const previo = { x: est.x, y: est.y, rumbo: est.rumbo, v: est.v, delta: est.delta };
    integrar(est, entradas, dt, cfg);

    // colisiones: el auto no atraviesa nada; queda detenido en el contacto
    const pts = esquinasAuto(est, cfg);
    const fuera = pts.some(p => p.x < 0.05 || p.y < 0.05 || p.x > esc.mundo.ancho - 0.05 || p.y > esc.mundo.alto - 0.05);
    const idx = fuera ? -2 : obstPts.findIndex(o => chocanOBB(pts, o));
    if (fuera || idx >= 0) {
      Object.assign(est, previo);
      est.v = 0;
      if (tiempo - ultimoChoqueT > 1.2) {
        stats.colisiones++;
        ultimoChoqueT = tiempo;
        const contra = fuera ? 'el límite de la calle' : (obst[idx].tipo === 'auto' ? 'otro auto' : 'el cordón');
        toast(`Tocaste ${contra}. El auto quedó detenido: corregí y seguí.`);
      }
    }

    // correcciones (para la prolijidad de la evaluación)
    const sv = est.delta > 0.08 ? 1 : est.delta < -0.08 ? -1 : 0;
    if (sv !== 0 && signoVolante !== 0 && sv !== signoVolante) stats.cambiosVolante++;
    if (sv !== 0) signoVolante = sv;
    const sm = est.v > 0.15 ? 1 : est.v < -0.15 ? -1 : 0;
    if (sm !== 0 && signoMarcha !== 0 && sm !== signoMarcha) stats.cambiosSentido++;
    if (sm !== 0) signoMarcha = sm;

    // guía y cierre de la maniobra
    if (guiado) {
      const paso = guia.actualizar(est);
      guiaDibujo = paso.dibujo;
      if (paso.texto !== textoGuia) {
        textoGuia = paso.texto;
        elMensaje.textContent = `Paso ${paso.indice + 1} de ${paso.total}: ${paso.texto}`;
      }
      if (paso.aviso) toast(paso.aviso);
    }

    quieto = maniobraCompleta(est, esc, cfg) ? quieto + dt : 0;
    if (quieto >= cfg.evaluacion.msDetenidoParaCerrar / 1000) terminar();

    // sonda para pruebas automatizadas (inactiva salvo que se pida)
    if (window.__simDebug) {
      window.__simEstado = { ...est, geo: estadoEnObjetivo(est, esc, cfg) };
    }
  }

  function terminar() {
    terminada = true;
    const res = evaluar(est, esc, stats, cfg);
    panelResultado.innerHTML = `
      <h2 id="sim-res-titulo">¡Maniobra completada!</h2>
      <p class="sim-nota">${res.nota}<span>/100</span></p>
      <ul class="sim-aspectos">
        ${res.aspectos.map(a => `
          <li>
            <span class="sim-aspecto-nombre">${escapar(a.nombre)}</span>
            <span class="sim-barra"><span style="width:${Math.round(a.puntos / a.max * 100)}%"></span></span>
            <span class="sim-aspecto-puntos">${a.puntos}/${a.max}</span>
            <small>${escapar(a.detalle)}</small>
          </li>`).join('')}
      </ul>
      <p class="cat">Tiempo: ${Math.round(res.segundos)} s (dato informativo, no baja puntos)</p>
      <h3>Recomendaciones</h3>
      <ul class="sim-recomendaciones">${res.recomendaciones.map(r => `<li>${escapar(r)}</li>`).join('')}</ul>
      <div class="acciones">
        <button type="button" class="btn" id="sim-repetir">Repetir</button>
        <button type="button" class="btn secundario" id="sim-otro">Elegir otro ejercicio</button>
        <a class="btn secundario" href="#/estacionamiento">Ver la teoría</a>
      </div>`;
    overlay.hidden = false;
    elMensaje.textContent = 'Maniobra completada. Mirá tu evaluación.';
    panelResultado.querySelector('#sim-repetir').addEventListener('click', () => {
      reiniciar();
      wrap.focus();
    });
    panelResultado.querySelector('#sim-otro').addEventListener('click', cambiarEjercicio);
    panelResultado.querySelector('#sim-repetir').focus();
  }

  function cambiarEjercicio() {
    salirFs();
    const selector = vistaSimulador();
    v.replaceWith(selector);
    const h1 = selector.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus(); }
  }

  // ------- pantalla completa (con reserva CSS para iPhone, sin API) -------
  let fsActiva = false;
  // en pantalla completa, con las ayudas apagadas, la guía de abajo se oculta
  function actualizarMensajeVisible() { elMensaje.hidden = fsActiva && !ayudas; }
  async function entrarFs() {
    fsActiva = true;
    actualizarMensajeVisible();
    document.body.classList.add('sim-fs');
    v.classList.add('sim-fs-activa');
    btnFs.textContent = '✕ Salir';
    btnFs.setAttribute('aria-pressed', 'true');
    try { await v.requestFullscreen({ navigationUI: 'hide' }); } catch { /* iPhone: alcanza el modo CSS */ }
    try { await screen.orientation.lock('landscape'); } catch { /* no soportado: queda el aviso de girar */ }
    pintor.ajustarAlto = true;
    pintor.redimensionar();
    requestAnimationFrame(() => pintor.redimensionar());
    wrap.focus();
  }
  function salirFs() {
    if (!fsActiva) return;
    fsActiva = false;
    actualizarMensajeVisible();
    document.body.classList.remove('sim-fs');
    v.classList.remove('sim-fs-activa');
    btnFs.textContent = '⛶ Pantalla completa';
    btnFs.setAttribute('aria-pressed', 'false');
    try { screen.orientation.unlock(); } catch { /* no soportado */ }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* ya salió */ });
    pintor.ajustarAlto = false;
    pintor.redimensionar();
    requestAnimationFrame(() => pintor.redimensionar());
  }
  function onFsChange() {
    // El sistema puede sacar del modo nativo (gesto o Esc): se sincroniza.
    if (!document.fullscreenElement && fsActiva) salirFs();
    else pintor.redimensionar();
    requestAnimationFrame(() => pintor.redimensionar());
  }
  document.addEventListener('fullscreenchange', onFsChange);

  // ------- entradas: teclado -------
  function onKeyDown(e) {
    if (e.key === 'Escape' && fsActiva) { salirFs(); return; }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); reiniciar(); wrap.focus(); return; }
    const accion = TECLAS[e.key];
    if (!accion) return;
    e.preventDefault();
    entradas[accion] = true;
  }
  function onKeyUp(e) {
    const accion = TECLAS[e.key];
    if (!accion) return;
    entradas[accion] = false;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // ------- entradas: botones táctiles (mantener apretado) -------
  for (const b of v.querySelectorAll('.sim-boton')) {
    const accion = b.dataset.entrada;
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      entradas[accion] = true;
      b.classList.add('activo');
      try { b.setPointerCapture(e.pointerId); } catch { /* pointer ya liberado */ }
    });
    const soltar = () => { entradas[accion] = false; b.classList.remove('activo'); };
    b.addEventListener('pointerup', soltar);
    b.addEventListener('pointercancel', soltar);
    b.addEventListener('lostpointercapture', soltar);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }

  // ------- botones del HUD -------
  const btnAyudas = v.querySelector('#sim-ayudas');
  btnAyudas.setAttribute('aria-pressed', String(ayudas));
  btnAyudas.addEventListener('click', () => {
    ayudas = !ayudas;
    btnAyudas.setAttribute('aria-pressed', String(ayudas));
    actualizarMensajeVisible();
  });
  v.querySelector('#sim-reiniciar').addEventListener('click', () => { reiniciar(); wrap.focus(); });
  v.querySelector('#sim-cambiar').addEventListener('click', cambiarEjercicio);
  const btnFs = v.querySelector('#sim-fs');
  btnFs.addEventListener('click', () => { if (fsActiva) salirFs(); else entrarFs(); });
  v.querySelector('#sim-como-voy')?.addEventListener('click', () => {
    const g = estadoEnObjetivo(est, esc, cfg);
    if (maniobraCompleta(est, esc, cfg)) toast('¡Ya casi! Mantenete detenido para cerrar la maniobra.');
    else if (!g.dentro) toast('Todavía no estás del todo dentro del espacio.');
    else if (!g.anguloOk) toast(`Estás dentro, pero torcido ${Math.abs(g.difAngulo * 180 / Math.PI).toFixed(0)}°. Enderezá el auto.`);
    else toast('Dentro y alineado: frená del todo para terminar.');
    wrap.focus();
  });

  // ------- lazo principal -------
  const pintor = crearPintor(canvas, esc.mundo);
  const paso = cfg.fisica.pasoDt;
  let acumulado = 0, tAnterior = performance.now(), raf = 0;

  function distanciasCercanas() {
    if (!ayudas) return [];
    const pts = esquinasAuto(est, cfg);
    return obst
      .map((o, i) => ({ ...distanciaOBB(pts, obstPts[i]), tipo: o.tipo }))
      .filter(d => d.d > 0.01 && d.d < 1.6)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
  }

  function frame(t) {
    if (!canvas.isConnected) { destruirInstancia(); return; }
    if (canvas.width === 0) pintor.redimensionar();
    acumulado += Math.min((t - tAnterior) / 1000, 0.1);
    tAnterior = t;
    while (acumulado >= paso) { pasoSim(paso); acumulado -= paso; }

    // HUD
    elVel.textContent = Math.round(Math.abs(est.v) * 3.6);
    elMarcha.textContent = est.v > 0.05 ? 'D' : est.v < -0.05 ? 'R' : 'N';
    const giro = est.delta / cfg.fisica.deltaMax;
    elVolante.style.transform = `rotate(${Math.round(giro * 120)}deg)`;
    elVolanteTxt.textContent = Math.abs(giro) < 0.08 ? 'volante centrado'
      : `volante ${Math.round(Math.abs(giro) * 100)}% a la ${giro > 0 ? 'derecha' : 'izquierda'}`;

    pintarEscena(pintor, esc, {
      est,
      ayudas,
      guiaDibujo: guiado ? guiaDibujo : {},
      marcaVisible: !guiado,
      prediccion: true, // la trayectoria es información útil, no un adorno
      sentidoPrediccion,
      distancias: distanciasCercanas(),
      completada: terminada,
    });
    raf = requestAnimationFrame(frame);
  }

  const onResize = () => pintor.redimensionar();
  window.addEventListener('resize', onResize);

  instancia = {
    destruir() {
      salirFs();
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
      clearTimeout(toastTimer);
    },
  };

  reiniciar();
  // El canvas recién puede medirse cuando está en el DOM. Se usa un timeout
  // (corre aunque la pestaña esté oculta) y además frame() se auto-corrige
  // si el primer cálculo dio 0.
  setTimeout(() => pintor.redimensionar(), 0);
  requestAnimationFrame(() => { tAnterior = performance.now(); raf = requestAnimationFrame(frame); });
  return v;
}
