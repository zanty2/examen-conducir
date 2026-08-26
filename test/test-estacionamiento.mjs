// Pruebas del simulador de estacionamiento (módulos puros, sin DOM).
// La prueba clave es un autopiloto que maneja el auto siguiendo las mismas
// instrucciones del modo guiado: si logra estacionar en los tres escenarios,
// la física, la geometría de los escenarios y la guía son coherentes.

import { CONFIG } from '../js/estacionamiento/config.js';
import {
  crearEstado, integrar, esquinasAuto, esquinasRect, chocanOBB,
  distanciaOBB, dentroDeRect, difAngulo,
} from '../js/estacionamiento/fisica.js';
import { ESCENARIOS, obstaculosColision, R_GIRO } from '../js/estacionamiento/escenarios.js';
import { evaluar, maniobraCompleta, estadoEnObjetivo } from '../js/estacionamiento/evaluacion.js';
import { crearGuia } from '../js/estacionamiento/guia.js';

let fallos = 0;
function check(cond, msg) {
  if (!cond) { console.error('  ✘', msg); fallos++; }
}

/* ------------------------- física básica ------------------------- */

function probarFisica() {
  console.log('— Física del auto —');
  const dt = CONFIG.fisica.pasoDt;

  // recto: acelera, avanza en X y no gira
  let est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  for (let t = 0; t < 3; t += dt) integrar(est, { avanzar: true }, dt);
  check(est.x > 4 && Math.abs(est.y) < 0.01 && Math.abs(est.rumbo) < 0.01, 'avanza en línea recta');
  check(est.v <= CONFIG.fisica.vMaxAdelante + 1e-9, 'respeta la velocidad máxima');

  // frenado: se detiene y no invierte el sentido
  for (let t = 0; t < 3; t += dt) integrar(est, { freno: true }, dt);
  check(est.v === 0, 'el freno detiene sin invertir el sentido');

  // giro a la derecha avanzando: rumbo positivo (horario) y radio ≈ L/tanδ
  est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  est.delta = CONFIG.fisica.deltaMax;
  for (let t = 0; t < 20 && est.rumbo < Math.PI / 2; t += dt) {
    integrar(est, { avanzar: true, der: true }, dt);
  }
  check(est.rumbo > 0, 'girar a la derecha avanzando aumenta el rumbo');
  // tras un cuarto de giro, el eje trasero se desplazó ≈ (R, R)
  check(Math.abs(est.x - R_GIRO) < 0.35 && Math.abs(est.y - R_GIRO) < 0.35,
    `radio de giro coherente (esperado ≈${R_GIRO.toFixed(2)}, dio ${est.x.toFixed(2)}, ${est.y.toFixed(2)})`);

  // marcha atrás con el mismo volante: el rumbo gira al revés
  est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  est.delta = CONFIG.fisica.deltaMax;
  for (let t = 0; t < 1.5; t += dt) integrar(est, { atras: true, der: true }, dt);
  check(est.rumbo < 0, 'marcha atrás invierte el sentido de giro');

  // colisiones OBB
  const A = esquinasRect({ cx: 0, cy: 0, largo: 4, ancho: 2, ang: 0 });
  const B = esquinasRect({ cx: 3, cy: 0, largo: 4, ancho: 2, ang: 0 });
  const C = esquinasRect({ cx: 8, cy: 0, largo: 4, ancho: 2, ang: 0.7 });
  check(chocanOBB(A, B), 'OBB superpuestos chocan');
  check(!chocanOBB(A, C), 'OBB separados no chocan');
  const D = esquinasRect({ cx: 3.5, cy: 0, largo: 4, ancho: 2, ang: Math.PI / 4 });
  check(chocanOBB(A, D), 'OBB rotado que pisa la esquina choca');
  const dist = distanciaOBB(A, C);
  check(dist.d > 3.3 && dist.d < 4.3, `distancia entre OBB razonable (${dist.d.toFixed(2)})`);
  check(dentroDeRect(A, { cx: 0, cy: 0, largo: 5, ancho: 3, ang: 0 }, 0), 'dentroDeRect verdadero');
  check(!dentroDeRect(B, { cx: 0, cy: 0, largo: 5, ancho: 3, ang: 0 }, 0), 'dentroDeRect falso');
}

/* --------------------- escenarios bien formados --------------------- */

function probarEscenarios() {
  console.log('— Escenarios —');
  for (const esc of Object.values(ESCENARIOS)) {
    const est = crearEstado(esc.inicio);
    const auto = esquinasAuto(est);
    const obst = obstaculosColision(esc).map(esquinasRect);
    check(!obst.some(o => chocanOBB(auto, o)), `${esc.id}: la pose inicial no colisiona`);
    check(auto.every(p => p.x > 0 && p.y > 0 && p.x < esc.mundo.ancho && p.y < esc.mundo.alto),
      `${esc.id}: la pose inicial está dentro del mundo`);
    const objetivo = esquinasRect(esc.objetivo);
    check(!esc.obstaculos.some(o => chocanOBB(objetivo, esquinasRect(o))),
      `${esc.id}: el espacio objetivo no pisa otros autos`);
    check(esc.guia.length >= 4 && esc.guia.every(f => f.texto && typeof f.hecho === 'function'),
      `${esc.id}: fases de guía completas`);
    check(esc.marca && esc.marca.x > 0 && esc.marca.x < esc.mundo.ancho, `${esc.id}: marca de giro dentro del mundo`);
  }
}

/* ------------------- autopiloto que sigue la guía ------------------- */

function conducirSegunGuia(esc, factorVel = 1) {
  const est = crearEstado(esc.inicio);
  const stats = { colisiones: 0, cambiosSentido: 0, cambiosVolante: 0, segundos: 0 };
  const obst = obstaculosColision(esc).map(esquinasRect);
  const dt = CONFIG.fisica.pasoDt;
  const vTope = CONFIG.fisica.vMaxAdelante * factorVel;
  let fase = 0;
  let quieto = 0; // el cierre exige parada sostenida, como en la interfaz

  for (let t = 0; t < 90; t += dt) {
    while (fase < esc.guia.length - 1 && esc.guia[fase].hecho(est, CONFIG)) fase++;
    const receta = esc.guia[fase].receta;
    let ent;
    if (receta.final) {
      quieto = maniobraCompleta(est, esc) ? quieto + dt : 0;
      if (quieto >= CONFIG.evaluacion.msDetenidoParaCerrar / 1000) { stats.segundos = t; break; }
      const g = estadoEnObjetivo(est, esc);
      // si quedó con la cola hacia adentro (invertido), adelante y atrás se espejan
      const alineado = Math.cos(difAngulo(est.rumbo, esc.objetivo.ang)) >= 0;
      const haciaAdentro = alineado ? { avanzar: true, enderezar: true } : { atras: true, enderezar: true };
      const haciaAfuera = alineado ? { atras: true, enderezar: true } : { avanzar: true, enderezar: true };
      if (Math.abs(est.v) > 0.5) ent = { freno: true, enderezar: true };
      else if (g.desvioLong < -0.25) ent = haciaAdentro;
      else if (g.desvioLong > 0.25) ent = haciaAfuera;
      else ent = { freno: true, enderezar: true };
    } else {
      ent = { ...receta };
      const tope = Math.min(vTope, receta.vMax ?? Infinity);
      if (ent.avanzar && est.v > tope) delete ent.avanzar;   // simula ir más despacio
      if (ent.atras && -est.v > tope) delete ent.atras;
      if (ent.apuntar && esc.apuntar) ent.deltaObjetivo = esc.apuntar(est, CONFIG);
    }
    const previo = { x: est.x, y: est.y, rumbo: est.rumbo, v: est.v, delta: est.delta };
    integrar(est, ent, dt);
    const pts = esquinasAuto(est);
    const fuera = pts.some(p => p.x < 0 || p.y < 0 || p.x > esc.mundo.ancho || p.y > esc.mundo.alto);
    if (fuera || obst.some(o => chocanOBB(pts, o))) {
      Object.assign(est, previo);
      est.v = 0;
      stats.colisiones++;
    }
    stats.segundos = t;
  }
  return { est, stats, fase };
}

function probarAutopiloto() {
  console.log('— Autopiloto siguiendo el modo guiado —');
  for (const esc of Object.values(ESCENARIOS)) {
    for (const factor of [1, 0.6]) {
      const { est, stats, fase } = conducirSegunGuia(esc, factor);
      const res = evaluar(est, esc, stats);
      const g = res.geometria;
      const et = `${esc.id} (vel ×${factor})`;
      check(stats.colisiones === 0, `${et}: sin colisiones (hubo ${stats.colisiones})`);
      check(res.completada,
        `${et}: maniobra completa — fase ${fase}, desvíoLong ${g.desvioLong.toFixed(2)}, `
        + `desvíoLat ${g.desvioLat.toFixed(2)}, áng ${(g.difAngulo * 180 / Math.PI).toFixed(1)}°, `
        + `dentro=${g.dentro}, v=${est.v.toFixed(2)}`);
      if (res.completada) {
        check(res.nota >= 60, `${et}: nota razonable siguiendo la guía (${res.nota})`);
      }
      // las tres maniobras se enseñan de cola: el auto termina con la trompa
      // hacia la calle (en el paralelo, alineado con el cordón)
      const rumboEsperado = { perpendicular: -Math.PI / 2, oblicuo: -Math.PI / 4 }[esc.id];
      if (rumboEsperado !== undefined) {
        check(Math.abs(difAngulo(est.rumbo, rumboEsperado)) < 0.2,
          `${et}: terminó marcha atrás, con la trompa hacia el carril (rumbo ${(est.rumbo * 180 / Math.PI).toFixed(0)}°)`);
      }
    }
  }
}

/* --------------------------- evaluación --------------------------- */

function probarEvaluacion() {
  console.log('— Evaluación —');
  const esc = ESCENARIOS.paralelo;
  const stats0 = { colisiones: 0, cambiosSentido: 2, cambiosVolante: 3, segundos: 30 };

  // colocado perfecto en el objetivo
  const perfecto = crearEstado({
    x: esc.objetivo.cx - (CONFIG.auto.largo / 2 - CONFIG.auto.voladizoTras),
    y: esc.objetivo.cy,
    rumbo: 0,
  });
  const rPerf = evaluar(perfecto, esc, stats0);
  check(rPerf.completada, 'estado perfecto se considera completado');
  check(rPerf.nota >= 85, `estado perfecto con nota alta (${rPerf.nota})`);

  // cruzado a 30°: no completado
  const cruzado = crearEstado({ x: esc.objetivo.cx, y: esc.objetivo.cy, rumbo: 0.5 });
  check(!evaluar(cruzado, esc, stats0).completada, 'a 30° no se considera estacionado');

  // en movimiento: no completado
  const moviendose = { ...perfecto, v: 1 };
  check(!evaluar(moviendose, esc, stats0).completada, 'en movimiento no se considera estacionado');

  // choques bajan la nota
  const rChoques = evaluar(perfecto, esc, { ...stats0, colisiones: 2 });
  check(rChoques.nota < rPerf.nota, 'las colisiones bajan la nota');
  check(rChoques.recomendaciones.length > 0, 'siempre hay recomendaciones');

  // la guía es un objeto utilizable
  const guia = crearGuia(esc);
  const paso = guia.actualizar(crearEstado(esc.inicio));
  check(paso.indice === 0 && paso.texto.length > 10 && paso.total === esc.guia.length, 'guía inicial coherente');
}

export function probar() {
  probarFisica();
  probarEscenarios();
  probarAutopiloto();
  probarEvaluacion();
  return fallos;
}
