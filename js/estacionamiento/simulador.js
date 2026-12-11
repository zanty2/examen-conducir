// Práctica de estacionamiento: selector, simulación, coach contextual y
// evaluación. La física y los escenarios se mantienen separados de la UI.

import { el, escapar } from '../dom.js';
import { icono } from '../iconos.js';
import { cargarParking, guardarResultadoParking, mejoresParkingPorModo } from '../progreso.js';
import { medir } from '../medicion.js';
import { CONFIG } from './config.js';
import {
  crearEstado, integrar, esquinasAuto, esquinasRect, distanciaOBB,
} from './fisica.js';
import { ESCENARIOS, ORDEN_ESCENARIOS, obstaculosColision } from './escenarios.js';
import {
  criteriosManiobra, estadoEnObjetivo, evaluar, crearRegistroContactos, detectarContacto,
  resumenIntento, contarSentido, crearGrabadorRecorrido, puntoDeContacto, resumenRecorrido,
} from './evaluacion.js';
import { crearGuia } from './guia.js';
import { crearPintor, pintarEscena, paletaActual } from './dibujo.js';
import { fotogramasGuia, poseInicialPaso, poseAlRepetir } from './fotogramas-guia.js';

let instancia = null;

function destruirInstancia() {
  if (instancia) { instancia.destruir(); instancia = null; }
}

export function limpiarSimulador() {
  destruirInstancia();
}

function parametroValido(params, nombre, permitidos, fallback) {
  const valor = params?.get?.(nombre);
  return permitidos.includes(valor) ? valor : fallback;
}

// `paso=N` (1…n) arranca el guiado desde ese paso. En libre no hay pasos;
// un número fuera de rango se ignora y se practica la maniobra completa.
export function pasoPedido(params, esc, modo = 'guiado') {
  if (modo !== 'guiado' || !esc) return null;
  const n = Number(params?.get?.('paso'));
  return Number.isInteger(n) && n >= 1 && n <= esc.guia.length ? n : null;
}

/* ========================= selector de ejercicio ========================= */

export function vistaSimulador(params = new URLSearchParams()) {
  destruirInstancia();
  const ejercicio = parametroValido(params, 'ejercicio', ORDEN_ESCENARIOS, 'paralelo');
  const modo = parametroValido(params, 'modo', ['guiado', 'libre'], 'guiado');
  const sentido = parametroValido(params, 'sentido', ['der', 'izq'], 'der');

  if (params.get('iniciar') === '1') {
    const juego = vistaJuego(ejercicio, modo, sentido === 'izq', pasoPedido(params, ESCENARIOS[ejercicio], modo));
    setTimeout(() => juego.querySelector('.sim-lienzo-wrap')?.focus(), 0);
    return juego;
  }

  const progreso = cargarParking();
  const v = el(`<section class="sim-selector">
    <h1>Simulador</h1>
    <form class="panel" id="cfg-sim">
      <fieldset class="sim-selector-opciones">
        <legend>Maniobra</legend>
        ${ORDEN_ESCENARIOS.map(id => {
          const esc = ESCENARIOS[id];
          const mejores = textoMejores(mejoresParkingPorModo(id, progreso));
          return `<label class="sim-selector-card">
            <input type="radio" name="ejercicio" value="${id}" ${id === ejercicio ? 'checked' : ''}>
            <span><strong>${escapar(esc.nombre)}</strong>${mejores ? `<em>${mejores}</em>` : ''}</span>
          </label>`;
        }).join('')}
      </fieldset>
      <fieldset class="sim-modos">
        <legend>Lado</legend>
        <label><input type="radio" name="sentido" value="der" ${sentido === 'der' ? 'checked' : ''}> <span><strong><span aria-hidden="true">→</span> Derecha</strong></span></label>
        <label><input type="radio" name="sentido" value="izq" ${sentido === 'izq' ? 'checked' : ''}> <span><strong><span aria-hidden="true">←</span> Izquierda</strong></span></label>
      </fieldset>
      <fieldset class="sim-modos">
        <legend>Ayuda</legend>
        <label><input type="radio" name="modo" value="guiado" ${modo === 'guiado' ? 'checked' : ''}> <span><strong>Guiado</strong> <small>paso a paso</small></span></label>
        <label><input type="radio" name="modo" value="libre" ${modo === 'libre' ? 'checked' : ''}> <span><strong>Libre</strong> <small>sin ayuda</small></span></label>
      </fieldset>
      <details class="sim-teclas">
        <summary>${icono('teclado')} Teclado</summary>
        <p><kbd>↑</kbd>/<kbd>W</kbd> avanzar · <kbd>↓</kbd>/<kbd>S</kbd> reversa · <kbd>←</kbd>/<kbd>→</kbd> volante · <kbd>Espacio</kbd> freno · <kbd>E</kbd> enderezar · <kbd>R</kbd> reiniciar.</p>
      </details>
      <div class="acciones">
        <button class="btn" type="submit"><span aria-hidden="true">▶︎</span> Empezar</button>
        <a class="btn secundario" id="sim-selector-guia" href="${enlaceGuia(ejercicio, sentido === 'izq')}"><span aria-hidden="true">←</span> Guía</a>
      </div>
    </form>
  </section>`);

  // "← Guía" sigue lo que se elige en pantalla, no solo la URL.
  const formSim = v.querySelector('#cfg-sim');
  formSim.addEventListener('change', () => {
    const fd = new FormData(formSim);
    v.querySelector('#sim-selector-guia').href = enlaceGuia(fd.get('ejercicio'), fd.get('sentido') === 'izq');
  });
  formSim.addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    location.hash = `#/simulador?ejercicio=${fd.get('ejercicio')}&modo=${fd.get('modo')}&sentido=${fd.get('sentido')}&iniciar=1`;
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

// Entradas del auto a partir de lo que la persona ve en pantalla. Con el
// sentido invertido, izquierda y derecha se intercambian. La acción se
// resuelve al pulsar y cada origen (botón o tecla) suelta exactamente la que
// activó, aunque en el medio se haya cambiado de lado.
export function crearMandos(espejo = false) {
  const entradas = { avanzar: false, atras: false, freno: false, izq: false, der: false, enderezar: false };
  const activas = new Map();
  const mandos = {
    entradas,
    espejo,
    accionReal(accion) {
      if (!mandos.espejo) return accion;
      return accion === 'izq' ? 'der' : accion === 'der' ? 'izq' : accion;
    },
    pulsar(origen, accion) {
      const real = mandos.accionReal(accion);
      const previa = activas.get(origen);
      if (previa !== undefined && previa !== real) mandos.soltar(origen);
      activas.set(origen, real);
      entradas[real] = true;
      return real;
    },
    soltar(origen) {
      const real = activas.get(origen);
      if (real === undefined) return;
      activas.delete(origen);
      if (![...activas.values()].includes(real)) entradas[real] = false;
    },
    liberar() {
      activas.clear();
      for (const k of Object.keys(entradas)) entradas[k] = false;
    },
  };
  return mandos;
}

// En pantalla completa los carteles se leen mientras se maneja: duran según
// el largo del texto, entre 5 y 12 segundos.
export function duracionCartel(texto) {
  return Math.min(12000, Math.max(5000, 2500 + 90 * String(texto).length));
}

// Los avisos para el lector de pantalla pasan por una sola región viva. El
// mismo texto no se repite antes de `ventanaMs` (un choque sostenido o el
// cartel que reaparece no deben saturar); uno distinto sale enseguida.
export function crearAnunciador(escribir, ventanaMs = 5000) {
  let ultimo = null, momento = -Infinity;
  return function anunciar(texto, ahora = Date.now()) {
    if (texto === ultimo && ahora - momento < ventanaMs) return false;
    ultimo = texto;
    momento = ahora;
    escribir(texto);
    return true;
  };
}

// Escribe en la región viva: la vacía y escribe en otro turno para que un
// texto repetido se vuelva a leer. Lo que llega dentro de esa espera se
// junta en un solo anuncio en vez de pisar lo anterior (un cambio de paso y
// un aviso en la misma vuelta de física se leen los dos).
export function crearEscritorAnuncios(elemento, esperaMs = 60, programar = setTimeout, cancelar = clearTimeout) {
  let pendientes = [];
  let timer = null;
  function escribir(texto) {
    cancelar(timer);
    pendientes.push(texto);
    elemento.textContent = '';
    timer = programar(() => {
      elemento.textContent = pendientes
        .map((t, i) => (i < pendientes.length - 1 && !/[.!?…]$/.test(t) ? `${t}.` : t)).join(' ');
      pendientes = [];
      timer = null;
    }, esperaMs);
  }
  escribir.cancelar = () => { cancelar(timer); timer = null; pendientes = []; };
  return escribir;
}

// Celular en vertical: la misma consulta que el bloque compacto del CSS.
export const CONSULTA_VERTICAL = '(max-width: 700px) and (orientation: portrait)';

// Cámara del celular en vertical: la parte del mundo donde pasa algo. Entran
// completos los otros autos, el espacio, el auto al arrancar y en todo el
// recorrido ideal, la línea amarilla y la flecha de sentido; de la vereda de
// abajo, el cordón y 0,6 m. El HUD va sobre el lienzo, en una franja propia
// de todo el ancho (RESERVA_HUD_REM, ver crearPintor) que queda arriba de
// esta ventana y muestra la vereda de arriba: bajo la franja alcanza con el
// cordón y 0,2 m. Solo se aplica al simulador, nunca a los fotogramas.
const MARGEN_RECORTE = 0.4;
const VEREDA_VISIBLE = 0.6;
const VEREDA_BAJO_HUD = 0.2;
// Alto de esa franja: el HUD compacto mide ~1,8rem con su margen.
export const RESERVA_HUD_REM = 2;
const recortes = new WeakMap();
export function recorteVertical(esc, cfg = CONFIG) {
  if (recortes.has(esc)) return recortes.get(esc);
  const s = esc.decorado.sentido;
  const pts = [
    ...esc.obstaculos.filter(o => o.tipo === 'auto').flatMap(esquinasRect),
    ...esquinasRect(esc.objetivo),
    ...esquinasAuto(crearEstado(esc.inicio), cfg),
    ...fotogramasGuia(esc)[esc.guia.length - 1].recorrido.flatMap(pt => esquinasAuto(pt, cfg)),
    { x: s.x, y: s.y - 0.4 }, { x: s.x + 2.5, y: s.y + 0.4 },
  ];
  if (esc.marca) pts.push({ x: esc.marca.x, y: esc.marca.y1 }, { x: esc.marca.x, y: esc.marca.y2 });
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  let y0 = Math.min(...ys) - MARGEN_RECORTE, y1 = Math.max(...ys) + MARGEN_RECORTE;
  for (const v of esc.veredas) {
    if (v.cy < esc.mundo.alto / 2) y0 = Math.min(y0, v.cy + v.ancho / 2 - VEREDA_BAJO_HUD);
    else y1 = Math.max(y1, v.cy - v.ancho / 2 + VEREDA_VISIBLE);
  }
  const recorte = {
    x0: Math.max(0, Math.min(...xs) - MARGEN_RECORTE),
    x1: Math.min(esc.mundo.ancho, Math.max(...xs) + MARGEN_RECORTE),
    y0: Math.max(0, y0),
    y1: Math.min(esc.mundo.alto, y1),
  };
  recortes.set(esc, recorte);
  return recorte;
}

// Rótulos cortos de la checklist compacta (el nombre accesible sigue siendo
// el texto completo, que queda oculto a la vista).
const CRITERIOS_CORTOS = { dentro: 'Dentro', alineado: 'Alineado', distancia: 'Distancia', detenido: 'Detenido' };

// Tiempo en que "↺ Repetir" ignora los clics al abrir el resultado:
// el Espacio con el que se frenó puede seguir apretado.
export const GUARDA_REPETIR_MS = 400;

// "[trofeo] Guiado 92 · Libre —" (HTML; el lector oye "Mejor intento: Guiado 92…").
// Vacío si no hay ninguno.
export function textoMejores({ guiado, libre, libreConAyudas }) {
  if (guiado === null && libre === null) return '';
  const nota = n => (n === null ? '<span aria-hidden="true">—</span><span class="visualmente-oculto">sin intentos</span>' : String(n));
  return `${icono('trofeo')} <span class="visualmente-oculto">Mejor intento: </span>Guiado ${nota(guiado)} · Libre ${nota(libre)}${libre !== null && libreConAyudas ? ' (con ayudas)' : ''}`;
}

// Mientras el auto no está dentro del espacio, los otros tres criterios
// todavía no significan nada: se muestran pendientes y el conteo arranca en 0.
// Es solo presentación: criteriosManiobra y el cierre automático no cambian.
export function presentarChecklist(criterios) {
  const dentro = criterios.dentro.ok;
  const items = Object.entries(criterios).filter(([, c]) => c.requerido).map(([id, c]) => {
    const espera = !dentro && id !== 'dentro';
    const ok = c.ok && !espera;
    const detalle = ok ? '' : espera ? 'se evalúa dentro del espacio' : (c.detalle || '');
    return {
      id, ok, espera, texto: c.texto, detalle, estado: ok ? 'listo' : 'pendiente',
      etiqueta: `${c.texto}: ${ok ? 'listo' : 'pendiente'}${detalle ? `, ${detalle}` : ''}`,
    };
  });
  return { items, listos: items.filter(i => i.ok).length, total: items.length, enEspera: !dentro };
}

function enlaceGuia(id, espejo, paso = null) {
  return `#/estacionamiento?tipo=${id}${paso ? `&paso=${paso}` : ''}${espejo ? '&sentido=izq' : ''}`;
}

function enlaceSelector(id, guiado, espejo) {
  return `#/simulador?ejercicio=${id}&modo=${guiado ? 'guiado' : 'libre'}&sentido=${espejo ? 'izq' : 'der'}`;
}

const TEXTO_LIBRE = 'Entrá al espacio marcado, alineá el auto y frená.';
// "⛶ Ampliar" lleva la palabra (⛶ es poco conocido); en pantalla completa
// queda solo ✕, con "Reducir" como texto oculto y title. El cambio de texto
// ya dice el estado, sin aria-pressed encima.
const TEXTO_AMPLIAR = '<span aria-hidden="true">⛶</span> Ampliar';
const TEXTO_REDUCIR = '<span aria-hidden="true">✕</span><span class="visualmente-oculto">Reducir</span>';

// Escrituras en el DOM solo si el valor cambió: el refresco corre varias
// veces por segundo y casi siempre no cambió nada.
function escribirTexto(nodo, valor) {
  const texto = String(valor);
  if (nodo.textContent !== texto) nodo.textContent = texto;
}
function escribirAtributo(nodo, nombre, valor) {
  if (nodo.getAttribute(nombre) !== valor) nodo.setAttribute(nombre, valor);
}

function vistaJuego(escenarioId, modo, espejo = false, pasoElegido = null) {
  destruirInstancia();
  const esc = ESCENARIOS[escenarioId] || ESCENARIOS.paralelo;
  const guiado = modo !== 'libre';
  // Practicar un paso suelto: se arranca desde el fotograma del paso anterior
  // y el intento no cuenta como mejor nota (no es la maniobra completa).
  const desdePaso = guiado && pasoElegido > 1 ? pasoElegido : null;
  const faseInicial = desdePaso ? desdePaso - 1 : 0;
  // El sentido invertido es solo presentación, así que se puede cambiar de
  // lado en plena práctica.
  let espejoActivo = espejo;
  const mandos = crearMandos(espejo);
  const cfg = CONFIG;
  document.body.classList.add('sim-practica');

  const v = el(`<section class="sim sim-practica-pantalla">
    <div class="sim-topbar">
      <a class="btn secundario btn-chico" id="sim-a-guia" href="${enlaceGuia(esc.id, espejo, guiado ? faseInicial + 1 : null)}"><span aria-hidden="true">←</span> Guía</a>
      <div><h1>${escapar(esc.nombre)} · ${guiado ? 'Guiado' : 'Libre'}${desdePaso ? ` · desde el paso ${desdePaso}` : ''}<span class="visualmente-oculto" id="sim-titulo-sentido">${espejo ? ', hacia la izquierda' : ''}</span></h1></div>
      <div class="sim-topbar-acciones">
        <button type="button" class="btn secundario btn-chico sim-solo-fs" id="sim-reset"
                title="Reiniciar el intento"><span aria-hidden="true">↺</span> Reiniciar</button>
        <button type="button" class="btn secundario btn-chico" id="sim-sentido" aria-pressed="${espejo}"
                title="Cambiar el lado de la maniobra"><span aria-hidden="true">⇄</span> <span id="sim-sentido-flecha" aria-hidden="true">${espejo ? '←' : '→'}</span><span class="visualmente-oculto">Cambiar el lado de la maniobra</span></button>
        <button type="button" class="btn secundario btn-chico" id="sim-fs">${TEXTO_AMPLIAR}</button>
      </div>
    </div>

    <div class="sim-layout">
      <div class="sim-hud-datos">
        <span class="sim-dato"><span id="sim-vel">0</span> km/h</span>
        <span class="sim-dato">Marcha <strong id="sim-marcha">N</strong></span>
        <span class="sim-dato sim-volante" title="Posición del volante"><img src="img/volante-96.png" alt="" id="sim-volante-icono"><span id="sim-volante-estado"> recto</span></span>
      </div>
      <div class="sim-stage">
        <div class="sim-lienzo-wrap" tabindex="0" role="application" aria-describedby="sim-ayuda-teclado sim-estado-texto"
             aria-label="Área de práctica de estacionamiento. Enfocá esta zona para manejar con el teclado.">
          <canvas class="sim-canvas" aria-hidden="true"></canvas>
          <div class="sim-carteles">
            <div class="sim-aviso-paso" id="sim-aviso-paso" hidden><button type="button" id="sim-aviso-fijar"
                 aria-pressed="false" aria-describedby="sim-aviso-ayuda" title="Tocá para dejarlo fijo hasta el próximo paso"></button></div>
            <div class="sim-toast" id="sim-toast" aria-hidden="true" hidden></div>
          </div>
        </div>
        <p class="visualmente-oculto" id="sim-ayuda-teclado">Flechas o WASD para manejar, espacio para frenar, E para enderezar y R para reiniciar.</p>
        <p class="visualmente-oculto" id="sim-estado-texto"></p>
        <p class="visualmente-oculto" id="sim-aviso-ayuda">Pulsalo para dejar el cartel fijo hasta el próximo paso; si ya está fijo, lo cierra.</p>
        <p class="visualmente-oculto" id="sim-anuncio" aria-live="polite"></p>
        <div class="sim-tactil" role="group" aria-label="Controles del auto">
          <button type="button" class="sim-boton" data-entrada="izq" aria-label="Izq. (girar el volante a la izquierda)" aria-pressed="false"><span aria-hidden="true">↶</span><small aria-hidden="true">Izq.</small></button>
          <button type="button" class="sim-boton" data-entrada="enderezar" aria-label="Recto (enderezar el volante)" aria-pressed="false"><span aria-hidden="true">↥</span><small aria-hidden="true">Recto</small></button>
          <button type="button" class="sim-boton" data-entrada="der" aria-label="Der. (girar el volante a la derecha)" aria-pressed="false"><span aria-hidden="true">↷</span><small aria-hidden="true">Der.</small></button>
          <button type="button" class="sim-boton" data-entrada="atras" aria-label="Atrás (retroceder)" aria-pressed="false"><span aria-hidden="true">▼</span><small aria-hidden="true">Atrás</small></button>
          <button type="button" class="sim-boton sim-boton-freno" data-entrada="freno" aria-label="Freno" aria-pressed="false"><span aria-hidden="true">■</span><small aria-hidden="true">Freno</small></button>
          <button type="button" class="sim-boton" data-entrada="avanzar" aria-label="Avanzar" aria-pressed="false"><span aria-hidden="true">▲</span><small aria-hidden="true">Avanzar</small></button>
        </div>
      </div>

      <aside class="sim-coach" aria-labelledby="sim-coach-titulo">
        <div class="sim-coach-paso">
          <p class="sim-paso-num" id="sim-paso-num">${guiado ? `Paso ${faseInicial + 1} de ${esc.guia.length}` : 'Objetivo'}</p>
          <h2 id="sim-coach-titulo" aria-live="polite">${escapar(guiado ? esc.guia[faseInicial].texto : TEXTO_LIBRE)}</h2>
        </div>
        <div class="sim-checklist-wrap">
          <h3>Para completar</h3>
          <ul class="sim-checklist">
            ${['dentro', 'alineado', 'distancia', 'detenido'].map(id => `<li data-criterio="${id}"><span aria-hidden="true" data-criterio-marca>○</span><span data-criterio-texto></span><span aria-hidden="true" data-criterio-corto>${CRITERIOS_CORTOS[id]}</span><span class="visualmente-oculto" data-criterio-estado></span><small></small></li>`).join('')}
          </ul>
          <p class="sim-checklist-nota visualmente-oculto" id="sim-checklist-nota" hidden>Los otros tres se evalúan cuando estés dentro del espacio.</p>
        </div>
        <div class="sim-coach-acciones sim-coach-primarias ${guiado ? 'una-accion' : ''}">
          ${guiado
            ? '<button type="button" class="btn secundario" id="sim-reintentar"><span aria-hidden="true">↺</span> Repetir paso</button>'
            : `<button type="button" class="btn" id="sim-ayuda">${icono('pista')} Pista</button><button type="button" class="btn secundario" id="sim-evaluar">Evaluar</button>`}
        </div>
        <details class="sim-coach-mas">
          <summary><span aria-hidden="true">⋯</span> Más<span class="visualmente-oculto"> opciones</span></summary>
          <div class="sim-coach-acciones sim-coach-secundarias">
            ${guiado
              ? '<button type="button" class="btn secundario" id="sim-evaluar">Evaluar</button>'
              : '<button type="button" class="btn secundario" id="sim-reintentar"><span aria-hidden="true">↺</span> Reiniciar</button>'}
            <button type="button" class="btn secundario" id="sim-referencias" aria-pressed="${guiado}">${guiado ? 'Ocultar referencias' : 'Mostrar referencias'}</button>
            <a class="btn texto" id="sim-cambiar" href="${enlaceSelector(esc.id, guiado, espejo)}">Cambiar práctica</a>
          </div>
        </details>
      </aside>
    </div>

    <div class="sim-overlay" id="sim-overlay" hidden>
      <div class="panel sim-resultado" role="dialog" aria-modal="true" aria-labelledby="sim-res-titulo"></div>
    </div>
  </section>`);

  const canvas = v.querySelector('.sim-canvas');
  const wrap = v.querySelector('.sim-lienzo-wrap');
  const layout = v.querySelector('.sim-layout');
  const topbar = v.querySelector('.sim-topbar');
  const elPasoNum = v.querySelector('#sim-paso-num');
  const elCoachTitulo = v.querySelector('#sim-coach-titulo');
  // En pantalla completa el coach queda oculto: cada cambio de paso se avisa
  // con un cartel arriba del lienzo. Tocarlo lo deja fijo hasta el paso
  // siguiente; si el auto queda quieto fuera del espacio, vuelve a aparecer.
  const elAvisoPaso = v.querySelector('#sim-aviso-paso');
  const btnAvisoFijar = v.querySelector('#sim-aviso-fijar');
  let avisoPasoTimer = null, avisoFijo = false, quietoFuera = 0;
  function fijarAviso(fijo) {
    avisoFijo = fijo;
    btnAvisoFijar.setAttribute('aria-pressed', String(fijo));
    elAvisoPaso.classList.toggle('fijo', fijo);
  }
  function ocultarAviso() {
    clearTimeout(avisoPasoTimer);
    // un botón escondido deja el foco en body y el teclado deja de manejar
    if (elAvisoPaso.contains(document.activeElement)) wrap.focus();
    fijarAviso(false);
    elAvisoPaso.hidden = true;
  }
  // Sale del estado de la guía y no del DOM, que se refresca unas 8 veces
  // por segundo y puede ir un paso atrás.
  function textoPasoActual() {
    return guiado ? `Paso ${guia.fase + 1} de ${esc.guia.length} · ${esc.guia[guia.fase].texto}` : TEXTO_LIBRE;
  }
  function avisarPaso(texto, pasoNuevo = false) {
    if (!fsActiva) return;
    if (pasoNuevo) fijarAviso(false);
    btnAvisoFijar.textContent = texto;
    elAvisoPaso.hidden = false;
    anunciar(texto);
    clearTimeout(avisoPasoTimer);
    if (!avisoFijo) avisoPasoTimer = setTimeout(ocultarAviso, duracionCartel(texto));
  }
  // no le saca el foco a la escena: se puede tocar sin soltar los pedales
  btnAvisoFijar.addEventListener('pointerdown', e => e.preventDefault());
  btnAvisoFijar.addEventListener('click', () => {
    if (avisoFijo) { ocultarAviso(); return; }
    clearTimeout(avisoPasoTimer);
    fijarAviso(true);
  });
  const elToast = v.querySelector('#sim-toast');
  // Los carteles son visuales; lo que dicen se lee desde #sim-anuncio.
  const escritorAnuncios = crearEscritorAnuncios(v.querySelector('#sim-anuncio'));
  const anunciar = crearAnunciador(escritorAnuncios);
  const elVel = v.querySelector('#sim-vel');
  const elMarcha = v.querySelector('#sim-marcha');
  const elVolante = v.querySelector('#sim-volante-icono');
  const elVolanteEstado = v.querySelector('#sim-volante-estado');
  const elEstadoTexto = v.querySelector('#sim-estado-texto');
  const elChecklistNota = v.querySelector('#sim-checklist-nota');
  // "← Guía" de la barra: en guiado cae en el paso actual
  const elAGuia = v.querySelector('#sim-a-guia');
  const overlay = v.querySelector('#sim-overlay');
  const panelResultado = overlay.querySelector('.sim-resultado');
  const obst = obstaculosColision(esc);
  const obstPts = obst.map(esquinasRect);
  const filasChecklist = [...v.querySelectorAll('[data-criterio]')].map(li => ({
    li, id: li.dataset.criterio, marca: li.querySelector('[data-criterio-marca]'),
    texto: li.querySelector('[data-criterio-texto]'), detalle: li.querySelector('small'),
    estado: li.querySelector('[data-criterio-estado]'),
  }));

  let est, stats, guia, quieto, usoPedal, terminada, pausada, tiempo, faseInicio = faseInicial;
  let ayudas = guiado;
  let usoAyudas = false; // en libre: pidió una pista o mostró las referencias
  let signoVolante = 0, signoMarcha = 0, toastTimer = null;
  const contactos = crearRegistroContactos();
  const avisosBorde = crearRegistroContactos();
  // para el dibujo del resultado: por dónde pasó el eje trasero y dónde tocó
  const recorrido = crearGrabadorRecorrido();
  let marcasContacto = [];
  let sentidoPrediccion = 1, guiaDibujo = {}, faseAnterior = 0, resultadoGuardado = false;
  // criterios de la pose actual: se calculan una vez por paso de física y
  // los reusan el cierre, el cartel de pantalla completa y el refresco
  let criteriosActuales = null;
  const snapshots = new Map();
  const entradas = mandos.entradas;

  function liberarEntradas() {
    mandos.liberar();
    for (const b of v.querySelectorAll('.sim-boton')) {
      b.classList.remove('activo');
      b.setAttribute('aria-pressed', 'false');
    }
  }

  function snapshot() {
    return {
      est: { ...est }, stats: { ...stats }, tiempo, signoVolante, signoMarcha, sentidoPrediccion,
      ultimoContacto: contactos.guardar(), recorrido: recorrido.guardar(), marcasContacto: marcasContacto.slice(),
    };
  }

  function restaurar(snap, fase) {
    Object.assign(est, poseAlRepetir(esc, snap.est, cfg));
    stats = { ...snap.stats };
    tiempo = snap.tiempo;
    signoVolante = snap.signoVolante;
    signoMarcha = snap.signoMarcha;
    sentidoPrediccion = snap.sentidoPrediccion;
    contactos.restaurar(snap.ultimoContacto);
    recorrido.restaurar(snap.recorrido);
    marcasContacto = snap.marcasContacto.slice();
    avisosBorde.reiniciar();
    quieto = 0; usoPedal = false; terminada = false; pausada = false;
    guia.irAFase(fase);
    faseAnterior = fase;
    liberarEntradas();
    cerrarEvaluacion(false);
    actualizarCoach(true);
    avisarPaso(textoPasoActual(), true);
  }

  function reiniciar() {
    // el aviso del intento anterior no sigue en el nuevo
    clearTimeout(toastTimer);
    elToast.hidden = true;
    const inicio = poseInicialPaso(esc, desdePaso || 1);
    est = { ...inicio.est };
    faseInicio = inicio.fase;
    stats = { colisiones: 0, cambiosSentido: 0, cambiosVolante: 0, segundos: 0, primerSentido: 0 };
    guia = crearGuia(esc);
    guia.irAFase(faseInicio);
    quieto = 0; usoPedal = false; terminada = false; pausada = false; tiempo = 0;
    // desde un paso intermedio el volante puede venir girado
    signoVolante = Math.abs(est.delta) > 0.08 ? Math.sign(est.delta) : 0;
    signoMarcha = 0; faseAnterior = faseInicio;
    sentidoPrediccion = esc.guia[faseInicio].receta.atras ? -1 : 1;
    contactos.reiniciar();
    avisosBorde.reiniciar();
    recorrido.reiniciar();
    recorrido.registrar(0, est);
    marcasContacto = [];
    resultadoGuardado = false;
    usoAyudas = !guiado && ayudas;
    snapshots.clear();
    snapshots.set(faseInicio, snapshot());
    liberarEntradas();
    cerrarEvaluacion(false);
    actualizarCoach(true);
    avisarPaso(textoPasoActual(), true);
  }

  function toast(texto, ms = 3400) {
    anunciar(texto);
    elToast.textContent = texto;
    elToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { elToast.hidden = true; }, fsActiva ? duracionCartel(texto) : ms);
  }

  function diagnostico() {
    const c = criteriosActuales;
    if (!c.dentro.ok) return guiado ? `Seguí el paso ${guia.fase + 1}: ${esc.guia[guia.fase].texto}` : 'Todavía falta meter el auto completo dentro del espacio marcado.';
    if (!c.alineado.ok) return `Ya estás dentro, pero el auto quedó torcido ${Math.abs(estadoEnObjetivo(est, esc, cfg).difAngulo * 180 / Math.PI).toFixed(0)}°. Enderezá y corregí despacio.`;
    if (!c.distancia.ok) return 'La posición es válida, pero estás demasiado cerca de un obstáculo. Alejate unos centímetros con las ruedas rectas.';
    if (!c.detenido.ok) return 'La posición está lista. Frená por completo y sostené la parada.';
    return 'Todo listo: mantené el freno un instante para cerrar la maniobra.';
  }

  // Corre en cada paso de física: el snapshot de "Repetir paso" se toma en
  // el paso exacto en que empieza cada fase. Solo escribe en el DOM ante un
  // evento (cambio de paso o aviso de timing), no en cada paso.
  function seguirGuia() {
    const paso = guia.actualizar(est);
    guiaDibujo = paso.dibujo;
    if (paso.indice !== faseAnterior) {
      // si la guía volvió atrás, los pasos siguientes se vuelven a fotografiar
      // al llegar: "Repetir paso" no debe devolver a un giro abandonado
      if (paso.indice < faseAnterior) for (const f of [...snapshots.keys()]) if (f > paso.indice) snapshots.delete(f);
      faseAnterior = paso.indice;
      if (!snapshots.has(paso.indice)) snapshots.set(paso.indice, snapshot());
      avisarPaso(textoPasoActual(), true);
    }
    if (paso.aviso) toast(paso.aviso);
  }

  // Coach, checklist y estado accesible: unas 8 veces por segundo desde
  // frame(), o en el acto (`forzar`) al reiniciar o repetir un paso.
  function actualizarCoach(forzar = false) {
    if (forzar) {
      if (guiado) seguirGuia();
      criteriosActuales = criteriosManiobra(est, esc, stats, cfg);
    }
    if (guiado) {
      escribirTexto(elPasoNum, `Paso ${guia.fase + 1} de ${esc.guia.length}`);
      escribirTexto(elCoachTitulo, esc.guia[guia.fase].texto);
      escribirAtributo(elAGuia, 'href', enlaceGuia(esc.id, espejoActivo, guia.fase + 1));
    } else {
      escribirTexto(elCoachTitulo, TEXTO_LIBRE);
    }

    const checklist = presentarChecklist(criteriosActuales);
    for (const fila of filasChecklist) {
      const item = checklist.items.find(i => i.id === fila.id);
      if (!item) continue;
      if (fila.li.classList.contains('listo') !== item.ok) fila.li.classList.toggle('listo', item.ok);
      escribirTexto(fila.marca, item.ok ? '✓' : '○');
      escribirTexto(fila.texto, item.texto);
      escribirTexto(fila.detalle, item.espera ? '' : item.detalle);
      // un aria-label sobre un <li> no se lee: el estado va como texto oculto
      escribirTexto(fila.estado, `, ${item.estado}`);
    }
    if (elChecklistNota.hidden === checklist.enEspera) elChecklistNota.hidden = !checklist.enEspera;
    escribirTexto(elEstadoTexto, `${checklist.listos} de ${checklist.total} objetivos listos. ${diagnostico()}`);
  }

  function actualizarHud() {
    escribirTexto(elVel, Math.round(Math.abs(est.v) * 3.6));
    escribirTexto(elMarcha, est.v > 0.05 ? 'D' : est.v < -0.05 ? 'R' : 'N');
    const giro = (espejoActivo ? -1 : 1) * est.delta / cfg.fisica.deltaMax;
    const rotacion = `rotate(${Math.round(giro * 120)}deg)`;
    if (elVolante.style.transform !== rotacion) elVolante.style.transform = rotacion;
    escribirTexto(elVolanteEstado, Math.abs(giro) < 0.08 ? ' recto' : ` ${Math.round(Math.abs(giro) * 100)}% ${giro > 0 ? 'derecha' : 'izquierda'}`);
  }

  function pasoSim(dt) {
    if (terminada || pausada) return;
    tiempo += dt;
    stats.segundos = tiempo;
    if (entradas.atras) sentidoPrediccion = -1;
    else if (entradas.avanzar) sentidoPrediccion = 1;

    const previo = { x: est.x, y: est.y, rumbo: est.rumbo, v: est.v, delta: est.delta };
    integrar(est, entradas, dt, cfg);
    const contacto = detectarContacto(est, esc, cfg, obst, obstPts);
    if (contacto) {
      Object.assign(est, previo);
      est.v = 0;
      if (!contacto.examen) {
        if (avisosBorde.registrar(tiempo)) toast('Borde de la zona: volvé con las ruedas rectas.');
      } else {
        const nuevo = contactos.registrar(tiempo);
        if (nuevo) {
          stats.colisiones++;
          marcasContacto.push(puntoDeContacto(est, obst[contacto.indice], cfg));
        } else contactos.sostener(tiempo);
        // mientras se siga apretando, el aviso dice por qué el auto no se mueve
        if (nuevo || elToast.hidden) toast(contacto.tipo === 'auto'
          ? 'Tocaste otro auto. Frená, alejate recto unos centímetros y retomá muy despacio.'
          : 'Tocaste el cordón. Frená y avanzá unos centímetros con las ruedas rectas.');
      }
    }

    recorrido.registrar(tiempo, est);
    const sv = est.delta > 0.08 ? 1 : est.delta < -0.08 ? -1 : 0;
    if (sv && signoVolante && sv !== signoVolante) stats.cambiosVolante++;
    if (sv) signoVolante = sv;
    signoMarcha = contarSentido(stats, signoMarcha, est.v);

    if (guiado) seguirGuia();
    const criterios = criteriosManiobra(est, esc, stats, cfg);
    criteriosActuales = criterios;
    const completa = Object.values(criterios).filter(c => c.requerido).every(c => c.ok);
    // el último paso suelto arranca ya dentro del espacio: la parada cuenta
    // recién cuando la persona usó un pedal (el freno también)
    if (entradas.avanzar || entradas.atras || entradas.freno) usoPedal = true;
    quieto = completa && usoPedal ? quieto + dt : 0;
    if (fsActiva) {
      const quietoAhora = Math.abs(est.v) <= cfg.evaluacion.vDetenido;
      const antes = quietoFuera;
      quietoFuera = quietoAhora && !criterios.dentro.ok ? quietoFuera + dt : 0;
      if (antes < 1.5 && quietoFuera >= 1.5 && elAvisoPaso.hidden) avisarPaso(textoPasoActual());
    }
    if (quieto >= cfg.evaluacion.msDetenidoParaCerrar / 1000) abrirEvaluacion(true);
    if (window.__simDebug) window.__simEstado = { ...est, geo: estadoEnObjetivo(est, esc, cfg) };
  }

  function contenidoEvaluacion(final) {
    const res = evaluar(est, esc, stats, cfg);
    if (!final) {
      return { res, describe: 'sim-res-diagnostico', html: `<h2 id="sim-res-titulo" tabindex="-1">Qué corregir ahora</h2>
        <p class="sim-diagnostico" id="sim-res-diagnostico">${escapar(diagnostico())}</p>
        <div class="acciones"><button type="button" class="btn" id="sim-seguir"><span aria-hidden="true">▶︎</span> Seguir</button></div>` };
    }
    const resumen = resumenIntento(stats);
    const invitaLibre = guiado && !desdePaso && res.nota >= 80;
    const trazo = recorridoResultado();
    const { texto: textoTrazo, cifra: cifraTrazo } = resumenRecorrido(trazo.propio, trazo.ideal, marcasContacto.length);
    // desde un paso, el lector anuncia también que la nota no cuenta
    return { res, describe: `sim-res-nota sim-res-resumen${desdePaso ? ' sim-res-paso' : ''} sim-res-recomendacion`, html: `<h2 id="sim-res-titulo" tabindex="-1">${escapar(resumen.titulo)}</h2>
      <p class="sim-nota" id="sim-res-nota">${res.nota}<span>/100</span></p>
      <p class="sim-resumen-intento" id="sim-res-resumen">${escapar(resumen.linea)}</p>
      ${desdePaso ? `<p class="sim-nota-paso" id="sim-res-paso">Desde el paso ${desdePaso}: no cuenta como mejor nota.</p>` : ''}
      <p class="sim-recomendacion-principal" id="sim-res-recomendacion">${icono('pista')} ${escapar(res.recomendaciones[0])}</p>
      <figure class="sim-recorrido">
        <canvas aria-hidden="true"></canvas>
        <figcaption>
          <span class="sim-recorrido-leyenda" aria-hidden="true"><span><i class="propio"></i>Tu recorrido</span><span><i class="ideal"></i>Ideal</span>${marcasContacto.length ? '<span><i class="contacto">✕</i>Contacto</span>' : ''}</span>
          <span class="sim-recorrido-resumen"><span aria-hidden="true">↔︎ ${escapar(cifraTrazo)}</span><span class="visualmente-oculto">${escapar(textoTrazo)}</span></span>
        </figcaption>
      </figure>
      <details><summary>Puntaje por aspecto</summary><ul class="sim-aspectos">${res.aspectos.map(a => `<li><span class="sim-aspecto-nombre">${escapar(a.nombre)}</span><span class="sim-barra"><span data-ancho="${Math.round(a.puntos / a.max * 100)}"></span></span><span class="sim-aspecto-puntos">${a.puntos}/${a.max}</span><small>${escapar(a.detalle)}</small></li>`).join('')}</ul></details>
      <div class="acciones">
        ${invitaLibre ? `<a class="btn" href="${enlaceSelector(esc.id, false, espejoActivo)}&iniciar=1">Probalo sin ayuda</a>` : ''}
        <button type="button" class="btn${invitaLibre ? ' secundario' : ''}" id="sim-repetir"><span aria-hidden="true">↺</span> ${desdePaso ? `Repetir paso ${desdePaso}` : 'Repetir'}</button>
        ${desdePaso ? `<a class="btn secundario" href="${enlaceSelector(esc.id, true, espejoActivo)}&iniciar=1">Maniobra completa</a>` : ''}
        <a class="btn secundario" href="#/simulador?sentido=${espejoActivo ? 'izq' : 'der'}">Cambiar práctica</a>
      </div>` };
  }

  // Tu recorrido (hasta la pose actual) y el ideal del autopiloto de los
  // fotogramas, desde el mismo paso en que arrancó el intento.
  function recorridoResultado() {
    const fotogramas = fotogramasGuia(esc);
    const idealCompleto = fotogramas[fotogramas.length - 1].recorrido;
    const desde = desdePaso ? fotogramas[desdePaso - 2].recorrido : null;
    return {
      propio: [...recorrido.puntos, { x: est.x, y: est.y }],
      ideal: desde ? [desde[desde.length - 1], ...idealCompleto.slice(desde.length - 1)] : idealCompleto,
    };
  }

  // Se vuelve a pintar si cambia el ancho (girar el teléfono) o el tema con
  // el resultado abierto: el alto del lienzo chico queda fijo en píxeles.
  let paletaRecorrido = null;
  function pintarRecorridoResultado() {
    paletaRecorrido = paletaActual();
    const lienzo = panelResultado.querySelector('.sim-recorrido canvas');
    if (!lienzo) return;
    try {
      const { propio, ideal } = recorridoResultado();
      const mini = crearPintor(lienzo, esc.mundo);
      mini.espejo = espejoActivo;
      pintarEscena(mini, esc, {
        est, ayudas: false, guiaDibujo: {}, marcaVisible: false, prediccion: false, distancias: [], completada: true,
        trazos: [{ puntos: ideal, token: 'sim-guia', discontinuo: true }, { puntos: propio, token: 'sim-auto' }],
        contactos: marcasContacto,
      });
    } catch (err) {
      // el dibujo es un apoyo: el texto de la figura ya dice lo importante
      console.error(err);
    }
  }

  function abrirEvaluacion(final = false) {
    if (!overlay.hidden || (terminada && final)) return;
    if (final) terminada = true;
    pausada = true;
    liberarEntradas();
    const { res, html, describe } = contenidoEvaluacion(final);
    if (final) {
      const intento = resumenIntento(stats);
      medir('simulador_terminado', {
        seccion: 'estacionamiento', maniobra: esc.id, modo: guiado ? 'guiado' : 'libre', ayudas: usoAyudas, nota: res.nota,
        movimientos: intento.movimientos, segundos: intento.segundos, contactos: intento.contactos,
        desde_paso: desdePaso || 0, sentido: espejoActivo ? 'izq' : 'der',
      });
    }
    panelResultado.innerHTML = html;
    // El ancho de cada barra va por CSSOM: la CSP del sitio publicado no deja `style=` en el HTML.
    for (const s of panelResultado.querySelectorAll('[data-ancho]')) s.style.width = `${s.dataset.ancho}%`;
    panelResultado.setAttribute('aria-describedby', describe);
    const abiertoEn = performance.now();
    overlay.hidden = false;
    pintarRecorridoResultado();
    layout.inert = true;
    topbar.inert = true;
    if (final && !resultadoGuardado && !desdePaso) {
      guardarResultadoParking(esc.id, res.nota, guiado ? 'guiado' : 'libre', usoAyudas);
      resultadoGuardado = true;
    }
    panelResultado.querySelector('#sim-seguir')?.addEventListener('click', () => cerrarEvaluacion());
    panelResultado.querySelector('#sim-repetir')?.addEventListener('click', () => {
      // al soltar el Espacio sostenido no se pierde la nota recién obtenida
      if (performance.now() - abiertoEn < GUARDA_REPETIR_MS) return;
      reiniciar();
      wrap.focus();
    });
    // el foco va al título: el lector dice el título y la descripción (nota,
    // resumen y recomendación, o el diagnóstico) y ninguna tecla sostenida
    // activa un botón
    panelResultado.querySelector('#sim-res-titulo').focus();
  }

  function cerrarEvaluacion(restaurarFoco = true) {
    if (overlay.hidden) return;
    overlay.hidden = true;
    layout.inert = false;
    topbar.inert = false;
    if (!terminada) pausada = false;
    // "Seguir" y Escape: el teclado solo maneja con la escena enfocada
    if (restaurarFoco) wrap.focus();
  }

  function reintentarPaso() {
    if (!guiado) { reiniciar(); wrap.focus(); return; }
    const fase = guia.fase;
    restaurar(snapshots.get(fase) || snapshots.get(faseInicio), fase);
    toast(`Paso ${fase + 1} reiniciado.`);
    wrap.focus();
  }

  // -------- reinicio a mano (visible en pantalla completa) --------
  v.querySelector('#sim-reset').addEventListener('click', () => { reiniciar(); wrap.focus(); });

  // -------- cambio de sentido en vivo --------
  const btnSentido = v.querySelector('#sim-sentido');
  btnSentido.addEventListener('click', () => {
    espejoActivo = !espejoActivo;
    mandos.espejo = espejoActivo;
    pintor.espejo = espejoActivo;
    liberarEntradas();
    escribirAtributo(elAGuia, 'href', enlaceGuia(esc.id, espejoActivo, guiado ? guia.fase + 1 : null));
    v.querySelector('#sim-cambiar').href = enlaceSelector(esc.id, guiado, espejoActivo);
    btnSentido.setAttribute('aria-pressed', String(espejoActivo));
    v.querySelector('#sim-sentido-flecha').textContent = espejoActivo ? '←' : '→';
    v.querySelector('#sim-titulo-sentido').textContent = espejoActivo ? ', hacia la izquierda' : '';
    // el deep link sigue al estado sin recargar la vista
    history.replaceState(null, '', `#/simulador?ejercicio=${esc.id}&modo=${guiado ? 'guiado' : 'libre'}&sentido=${espejoActivo ? 'izq' : 'der'}&iniciar=1${desdePaso ? `&paso=${desdePaso}` : ''}`);
    wrap.focus();
  });

  // -------- pantalla completa --------
  let fsActiva = false;
  const btnFs = v.querySelector('#sim-fs');
  async function entrarFs() {
    fsActiva = true;
    // antes de los await: los resize del cambio de pantalla ya miden como
    // pantalla completa (y sin la cámara recortada del celular en vertical)
    pintor.ajustarAlto = true;
    document.body.classList.add('sim-fs');
    v.classList.add('sim-fs-activa');
    btnFs.innerHTML = TEXTO_REDUCIR;
    btnFs.title = 'Reducir';
    try { await v.requestFullscreen({ navigationUI: 'hide' }); } catch { /* fallback CSS */ }
    try { await screen.orientation.lock('landscape'); } catch { /* no soportado */ }
    quietoFuera = 0;
    avisarPaso(textoPasoActual(), true);
    pintor.redimensionar();
    wrap.focus();
  }
  function salirFs() {
    if (!fsActiva) return;
    fsActiva = false;
    document.body.classList.remove('sim-fs');
    v.classList.remove('sim-fs-activa');
    btnFs.innerHTML = TEXTO_AMPLIAR;
    btnFs.removeAttribute('title');
    try { screen.orientation.unlock(); } catch { /* no soportado */ }
    ocultarAviso();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    pintor.ajustarAlto = false;
    aplicarCamara();
  }
  function onFsChange() { if (!document.fullscreenElement && fsActiva) salirFs(); }
  document.addEventListener('fullscreenchange', onFsChange);
  btnFs.addEventListener('click', () => {
    if (!fsActiva) { entrarFs(); return; }
    salirFs();
    wrap.focus();
  });

  // -------- teclado: solo cuando la escena tiene foco --------
  function onKeyDown(e) {
    if (document.activeElement !== wrap) return;
    // En la Mac no llega el aviso de una tecla que se suelta con Cmd apretada: al bajar Cmd se sueltan todas.
    if (e.key === 'Meta') { liberarEntradas(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // la combinación es del navegador: Ctrl+R recarga
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); reiniciar(); return; }
    const accion = TECLAS[e.key];
    if (!accion) return;
    e.preventDefault();
    mandos.pulsar(`tecla:${e.key.toLowerCase()}`, accion);
  }
  function onKeyUp(e) { if (TECLAS[e.key]) mandos.soltar(`tecla:${e.key.toLowerCase()}`); }
  wrap.addEventListener('keydown', onKeyDown);
  wrap.addEventListener('keyup', onKeyUp);
  wrap.addEventListener('blur', liberarEntradas);

  for (const b of v.querySelectorAll('.sim-boton')) {
    const pulsar = () => { mandos.pulsar(b, b.dataset.entrada); b.classList.add('activo'); b.setAttribute('aria-pressed', 'true'); };
    const soltar = () => { mandos.soltar(b); b.classList.remove('activo'); b.setAttribute('aria-pressed', 'false'); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); pulsar(); try { b.setPointerCapture(e.pointerId); } catch {} });
    b.addEventListener('pointerup', soltar);
    b.addEventListener('pointercancel', soltar);
    b.addEventListener('lostpointercapture', soltar);
    b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pulsar(); } });
    b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); soltar(); } });
    b.addEventListener('blur', soltar);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }

  function onVentanaBlur() { liberarEntradas(); }
  function onVisibilidad() { if (document.hidden) liberarEntradas(); }
  window.addEventListener('blur', onVentanaBlur);
  document.addEventListener('visibilitychange', onVisibilidad);

  // -------- coach --------
  const btnReferencias = v.querySelector('#sim-referencias');
  v.querySelector('#sim-ayuda')?.addEventListener('click', () => {
    ayudas = true;
    usoAyudas = true;
    btnReferencias.setAttribute('aria-pressed', 'true');
    btnReferencias.textContent = 'Ocultar referencias';
    toast(diagnostico(), 5200);
    wrap.focus();
  });
  v.querySelector('#sim-evaluar').addEventListener('click', () => abrirEvaluacion(false));
  v.querySelector('#sim-reintentar').addEventListener('click', reintentarPaso);
  btnReferencias.addEventListener('click', () => {
    ayudas = !ayudas;
    if (ayudas && !guiado) usoAyudas = true;
    btnReferencias.setAttribute('aria-pressed', String(ayudas));
    btnReferencias.textContent = ayudas ? 'Ocultar referencias' : 'Mostrar referencias';
    wrap.focus();
  });

  function onModalKeydown(e) {
    if (overlay.hidden) return;
    if (e.key === 'Escape' && !terminada) { e.preventDefault(); cerrarEvaluacion(); return; }
    if (e.key !== 'Tab') return;
    const focos = [...panelResultado.querySelectorAll('a[href], button:not(:disabled), summary, [tabindex]:not([tabindex="-1"])')];
    if (!focos.length) return;
    const primero = focos[0], ultimo = focos[focos.length - 1];
    // desde el título (foco inicial, fuera de la lista) también se queda adentro
    const enLista = focos.includes(document.activeElement);
    if (e.shiftKey && (document.activeElement === primero || !enLista)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  }
  document.addEventListener('keydown', onModalKeydown);

  // -------- dibujo y lazo principal --------
  const pintor = crearPintor(canvas, esc.mundo);
  pintor.espejo = espejoActivo;
  // en el celular en vertical, la cámara recortada (se revisa en cada resize,
  // que también llega al girar el teléfono)
  function aplicarCamara() {
    const vertical = typeof window.matchMedia === 'function' && window.matchMedia(CONSULTA_VERTICAL).matches;
    pintor.recorte = vertical ? recorteVertical(esc) : null;
    const raiz = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    pintor.reservaArriba = vertical ? RESERVA_HUD_REM * raiz : 0;
    pintor.redimensionar();
  }
  aplicarCamara();
  const paso = cfg.fisica.pasoDt;
  let acumulado = 0, tAnterior = performance.now(), raf = 0, ultimoRefresco = -Infinity;

  function distanciasCercanas() {
    if (!ayudas) return [];
    const pts = esquinasAuto(est, cfg);
    return obst.map((o, i) => ({ ...distanciaOBB(pts, obstPts[i]), tipo: o.tipo }))
      .filter(d => d.d > 0.01 && d.d < 1.6).sort((a, b) => a.d - b.d).slice(0, 2);
  }

  function frame(t) {
    if (!canvas.isConnected) { destruirInstancia(); return; }
    if (canvas.width === 0) pintor.redimensionar();
    acumulado += Math.min((t - tAnterior) / 1000, 0.1);
    tAnterior = t;
    while (acumulado >= paso) { pasoSim(paso); acumulado -= paso; }

    // HUD, coach y checklist a ~8 Hz, fuera del paso de física
    if (t - ultimoRefresco >= 125) { actualizarHud(); actualizarCoach(); ultimoRefresco = t; }

    pintarEscena(pintor, esc, {
      est, ayudas, guiaDibujo: guiado ? guiaDibujo : {}, marcaVisible: !guiado,
      prediccion: ayudas, sentidoPrediccion, distancias: distanciasCercanas(), completada: terminada,
    });
    if (!overlay.hidden && paletaActual() !== paletaRecorrido) pintarRecorridoResultado();
    raf = requestAnimationFrame(frame);
  }

  const onResize = () => {
    aplicarCamara();
    if (!overlay.hidden) pintarRecorridoResultado();
  };
  window.addEventListener('resize', onResize);

  instancia = {
    destruir() {
      salirFs();
      clearTimeout(avisoPasoTimer);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onVentanaBlur);
      document.removeEventListener('visibilitychange', onVisibilidad);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('keydown', onModalKeydown);
      document.body.classList.remove('sim-practica', 'sim-fs');
      clearTimeout(toastTimer);
      escritorAnuncios.cancelar();
      liberarEntradas();
    },
  };

  reiniciar();
  setTimeout(aplicarCamara, 0);
  requestAnimationFrame(() => { tAnterior = performance.now(); raf = requestAnimationFrame(frame); });
  return v;
}
