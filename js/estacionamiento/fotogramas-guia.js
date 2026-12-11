// Fotogramas estáticos de la guía, producidos por la misma física y las
// mismas recetas que usa el simulador. Así la teoría no mantiene una segunda
// geometría aproximada que pueda desincronizarse de la práctica real.

import { CONFIG } from './config.js';
import {
  crearEstado, integrar, esquinasAuto, esquinasRect, chocanOBB, difAngulo, normalizarAngulo,
} from './fisica.js';
import { obstaculosColision } from './escenarios.js';
import { detectarContacto, estadoEnObjetivo, holguraMinima, maniobraCompleta } from './evaluacion.js';

const cache = new WeakMap();

// Un punto del recorrido del eje trasero (con el rumbo, para saber qué
// ocupa la carrocería en ese instante).
const punto = est => ({ x: est.x, y: est.y, rumbo: est.rumbo });

// `recorrido`: el eje trasero desde el inicio hasta esta pose. Cada
// fotograma se lleva su propia copia, que termina exactamente en la pose.
function capturar(esc, paso, est, cfg, recorrido, completada = false) {
  const detenido = { ...est, v: 0 };
  return {
    paso,
    est: detenido,
    guiaDibujo: { ...(esc.guia[paso].dibujo || {}) },
    sentidoPrediccion: esc.guia[paso].receta.atras ? -1 : 1,
    completada,
    holgura: holguraMinima(detenido, esc, cfg),
    recorrido: [...recorrido, punto(detenido)],
  };
}

function estadoFinalCentrado(esc, est, cfg) {
  const rumbos = [esc.objetivo.ang];
  if (esc.permitirInvertido) rumbos.push(normalizarAngulo(esc.objetivo.ang + Math.PI));
  const rumbo = rumbos.reduce((mejor, candidato) =>
    Math.abs(difAngulo(candidato, est.rumbo)) < Math.abs(difAngulo(mejor, est.rumbo)) ? candidato : mejor);
  const delEjeAlCentro = cfg.auto.largo / 2 - cfg.auto.voladizoTras;
  return {
    ...est,
    x: esc.objetivo.cx - Math.cos(rumbo) * delEjeAlCentro,
    y: esc.objetivo.cy - Math.sin(rumbo) * delEjeAlCentro,
    rumbo,
    v: 0,
    delta: 0,
  };
}

// Recorre de forma determinista las instrucciones de la guía. Cada fotograma
// se toma justo cuando se cumple el objetivo de ese paso; el último se toma
// cuando el contrato de evaluación confirma la maniobra completa.
export function generarFotogramasGuia(esc, cfg = CONFIG, factorVelocidad = 0.6) {
  return recorrerGuia(esc, cfg, factorVelocidad, -1);
}

// Con `detenerEnFase` >= 0, al llegar a esa fase frena sin tocar el volante
// hasta quedar quieto y devuelve esa pose en lugar de los fotogramas.
function recorrerGuia(esc, cfg, factorVelocidad, detenerEnFase) {
  const est = crearEstado(esc.inicio);
  const obstaculos = obstaculosColision(esc).map(esquinasRect);
  const fotogramas = new Array(esc.guia.length);
  const dt = cfg.fisica.pasoDt;
  const velocidadTope = cfg.fisica.vMaxAdelante * factorVelocidad;
  let fase = 0;
  let quieto = 0;
  // el eje trasero cada ~0,1 s: alcanza para dibujar curvas suaves
  const recorrido = [punto(est)];
  const pasosPorPunto = Math.max(1, Math.round(0.1 / dt));
  let pasos = 0;

  for (let t = 0; t < 90; t += dt) {
    while (fase < esc.guia.length - 1 && esc.guia[fase].hecho(est, cfg)) {
      fotogramas[fase] = capturar(esc, fase, est, cfg, recorrido);
      fase++;
    }

    const receta = esc.guia[fase].receta;
    let entrada;
    if (fase === detenerEnFase) {
      if (est.v === 0) return { fase, est: { ...est } };
      entrada = { freno: true };
    } else if (receta.final) {
      quieto = maniobraCompleta(est, esc, cfg) ? quieto + dt : 0;
      if (quieto >= cfg.evaluacion.msDetenidoParaCerrar / 1000) {
        // La explicación final muestra el resultado pedagógico ideal: centrado,
        // ruedas rectas y con el rumbo correcto. Es una pose válida del mismo
        // escenario, no una geometría paralela dibujada a mano.
        const centrado = estadoFinalCentrado(esc, est, cfg);
        fotogramas[fase] = capturar(esc, fase,
          maniobraCompleta(centrado, esc, cfg) ? centrado : est, cfg, recorrido, true);
        break;
      }

      const g = estadoEnObjetivo(est, esc, cfg);
      const orientacionDirecta = Math.cos(difAngulo(est.rumbo, esc.objetivo.ang)) >= 0;
      const haciaAdentro = orientacionDirecta
        ? { avanzar: true, enderezar: true }
        : { atras: true, enderezar: true };
      const haciaAfuera = orientacionDirecta
        ? { atras: true, enderezar: true }
        : { avanzar: true, enderezar: true };

      if (Math.abs(est.v) > 0.5) entrada = { freno: true, enderezar: true };
      else if (g.desvioLong < -0.25) entrada = haciaAdentro;
      else if (g.desvioLong > 0.25) entrada = haciaAfuera;
      else entrada = { freno: true, enderezar: true };
    } else {
      entrada = { ...receta };
      const tope = Math.min(velocidadTope, receta.vMax ?? Infinity);
      if (entrada.avanzar && est.v > tope) delete entrada.avanzar;
      if (entrada.atras && -est.v > tope) delete entrada.atras;
      if (entrada.apuntar && esc.apuntar) entrada.deltaObjetivo = esc.apuntar(est, cfg);
    }

    const previo = { ...est };
    integrar(est, entrada, dt, cfg);
    const auto = esquinasAuto(est, cfg);
    const fuera = auto.some(p => p.x < 0 || p.y < 0 || p.x > esc.mundo.ancho || p.y > esc.mundo.alto);
    if (fuera || obstaculos.some(o => chocanOBB(auto, o))) {
      Object.assign(est, previo, { v: 0 });
      throw new Error(`La guía de ${esc.id} produjo una posición inválida en el paso ${fase + 1}.`);
    }
    if (++pasos % pasosPorPunto === 0) recorrido.push(punto(est));
  }

  if (fotogramas.filter(Boolean).length !== esc.guia.length) {
    throw new Error(`No se pudieron generar todos los fotogramas de ${esc.id}.`);
  }
  return fotogramas;
}

// La interfaz reutiliza los fotogramas: son deterministas y no hace falta
// recalcular miles de pasos de física cada vez que se cambia de pestaña.
export function fotogramasGuia(esc) {
  if (!cache.has(esc)) cache.set(esc, generarFotogramasGuia(esc));
  return cache.get(esc);
}

// Pose con la que empieza el paso `paso` (1…n) para practicarlo suelto: la
// del fotograma del paso anterior después de frenar hasta quedar quieto, con
// el volante como quedó. El fotograma se captura en movimiento: tomarlo tal
// cual con v = 0 le quitaría al auto lo que sigue girando mientras frena (en
// el paralelo, el paso 6 arrancaba a −6° en vez de −2°). El paso 1 es el
// inicio del escenario.
const posesPorPaso = new WeakMap();

export function poseInicialPaso(esc, paso = 1) {
  const n = Math.max(1, Math.min(esc.guia.length, Math.round(Number(paso)) || 1));
  if (n === 1) return { fase: 0, est: crearEstado(esc.inicio) };
  if (!posesPorPaso.has(esc)) posesPorPaso.set(esc, []);
  const poses = posesPorPaso.get(esc);
  if (!poses[n]) poses[n] = recorrerGuia(esc, CONFIG, 0.6, n - 1);
  const pose = poses[n];
  return { fase: pose.fase, est: { ...pose.est } };
}

// Pose con la que vuelve "Repetir paso": la foto del momento en que empezó el
// paso, tomada con el auto andando, después de frenar (el porqué, en
// poseInicialPaso). Frena a lo sumo desde 1,4 m/s, la velocidad de las
// recetas, porque quien llegó a fondo se pasaría medio metro de la línea; y
// queda justo antes de lo que iría a tocar.
export function poseAlRepetir(esc, foto, cfg = CONFIG) {
  let est = { ...foto, v: Math.max(-1.4, Math.min(1.4, foto.v)) };
  while (est.v !== 0) {
    const sigue = integrar({ ...est }, { freno: true }, cfg.fisica.pasoDt, cfg);
    est = detectarContacto(sigue, esc, cfg) ? { ...est, v: 0 } : sigue;
  }
  return est;
}
