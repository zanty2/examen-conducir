// Modelo del auto (sin DOM): cinemática de bicicleta con dirección en las
// ruedas de adelante, y avance con detección exacta del primer contacto.
//
// Convenciones: metros y radianes, Y hacia abajo (como el canvas). `rumbo` 0
// apunta a la derecha y crece en sentido horario en pantalla. (x, y) es el
// CENTRO DEL EJE TRASERO: con dirección delantera, ese punto avanza siempre en
// la dirección del auto y el auto gira alrededor de un centro sobre la línea
// del eje trasero. Por eso el auto no puede rotar sobre su centro: hay que ir y
// volver para cambiar de orientación en poco espacio.
//
// Base: ../web/js/estacionamiento/fisica.js (simulador del sitio publicado).

import { prepararForma, seTocan, separacion, normalizarAngulo } from './geometria.js';

// Sedán compacto (referencias aproximadas: Cronos, Onix Plus, Virtus).
export const AUTO = {
  largo: 4.40,
  ancho: 1.76,          // sin espejos
  radio: 0.28,          // redondeo de las esquinas visto desde arriba
  distEjes: 2.60,
  voladizoTras: 0.95,   // del eje trasero a la cola (adelante quedan 0,85 m)
  trocha: 1.50,
  rueda: { largo: 0.62, ancho: 0.20 },
};

export const MANEJO = {
  acel: 1.6,               // m/s² al acelerar
  frenado: 4.5,            // m/s² al frenar o al soltar el pedal
  vMaxAdelante: 2.8,       // ≈ 10 km/h, velocidad de maniobra
  vMaxAtras: 2.0,          // ≈ 7 km/h
  deltaMax: 0.61,          // ≈ 35° de giro de rueda: radio del eje trasero 3,72 m,
                           // diámetro de giro entre cordones ≈ 10,3 m
  velVolante: 1.2,         // rad/s de rueda al girar con botones (mano rápida)
  velVolanteArrastre: 6,   // tope con el volante arrastrado (evita saltos)
  dt: 1 / 120,             // paso fijo de integración
};

export function radioGiroMinimo(auto = AUTO, manejo = MANEJO) {
  return auto.distEjes / Math.tan(manejo.deltaMax);
}

export function crearEstado(pose) {
  return { x: pose.x, y: pose.y, rumbo: pose.rumbo, v: 0, delta: pose.delta || 0 };
}

export function copiarEstado(e) {
  return { x: e.x, y: e.y, rumbo: e.rumbo, v: e.v, delta: e.delta };
}

function acercar(valor, objetivo, paso) {
  if (valor < objetivo) return Math.min(objetivo, valor + paso);
  if (valor > objetivo) return Math.max(objetivo, valor - paso);
  return valor;
}

// Un paso de integración con el control { deltaObjetivo, velVolante, velObjetivo }.
// El volante va hacia su objetivo con ritmo limitado; la velocidad, hacia la
// pedida: acelera con `acel` y frena con `frenado` (si se pide el sentido
// contrario, primero frena hasta cero). Con el volante y la velocidad
// constantes dentro del paso, la posición se integra con el arco exacto.
export function paso(est, ctrl, dt, auto = AUTO, manejo = MANEJO) {
  pasoVolante(est, ctrl, dt, manejo);
  return pasoMovimiento(est, ctrl, dt, auto, manejo);
}

// El volante se puede girar con el auto quieto (dirección asistida): girarlo
// no mueve el auto, así que nunca provoca un contacto.
export function pasoVolante(est, ctrl, dt, manejo = MANEJO) {
  const dm = manejo.deltaMax;
  const objetivo = typeof ctrl.deltaObjetivo === 'number'
    ? Math.max(-dm, Math.min(dm, ctrl.deltaObjetivo))
    : est.delta;
  const ritmo = ctrl.velVolante || manejo.velVolante;
  est.delta = acercar(est.delta, objetivo, ritmo * dt);
  return est;
}

export function pasoMovimiento(est, ctrl, dt, auto = AUTO, manejo = MANEJO) {
  const vo = Math.max(-manejo.vMaxAtras, Math.min(manejo.vMaxAdelante, ctrl.velObjetivo || 0));
  const v = est.v;
  if (v === 0 || (v > 0 && vo > 0) || (v < 0 && vo < 0)) {
    est.v = acercar(v, vo, (Math.abs(vo) > Math.abs(v) ? manejo.acel : manejo.frenado) * dt);
  } else {
    est.v = acercar(v, 0, manejo.frenado * dt);
  }

  const w = (est.v / auto.distEjes) * Math.tan(est.delta);
  const th = est.rumbo;
  if (Math.abs(w) < 1e-9) {
    est.x += est.v * Math.cos(th) * dt;
    est.y += est.v * Math.sin(th) * dt;
  } else {
    const th2 = th + w * dt;
    const r = est.v / w;
    est.x += r * (Math.sin(th2) - Math.sin(th));
    est.y -= r * (Math.cos(th2) - Math.cos(th));
    est.rumbo = normalizarAngulo(th2);
  }
  return est;
}

// Rectángulo redondeado de la carrocería a partir del estado.
export function rectAuto(est, auto = AUTO) {
  const d = auto.largo / 2 - auto.voladizoTras; // del eje trasero al centro
  return {
    cx: est.x + Math.cos(est.rumbo) * d,
    cy: est.y + Math.sin(est.rumbo) * d,
    largo: auto.largo, ancho: auto.ancho, ang: est.rumbo, radio: auto.radio,
  };
}

export function formaAuto(est, auto = AUTO) {
  return prepararForma(rectAuto(est, auto));
}

// Ángulos reales de las dos ruedas delanteras (Ackermann): la de adentro de la
// curva dobla más que la de afuera. Positivo = hacia la derecha del auto.
export function angulosRuedas(delta, auto = AUTO) {
  if (Math.abs(delta) < 1e-6) return { izq: 0, der: 0 };
  const R = auto.distEjes / Math.tan(Math.abs(delta));
  const adentro = Math.atan(auto.distEjes / (R - auto.trocha / 2));
  const afuera = Math.atan(auto.distEjes / (R + auto.trocha / 2));
  return delta > 0
    ? { der: adentro, izq: afuera }
    : { izq: -adentro, der: -afuera };
}

// Mundo de colisión: obstáculos (tocarlos termina el intento) y límites
// (bordes del área jugable: frenan el auto sin contar como choque).
export function crearMundo(obstaculos, limites = []) {
  return {
    obstaculos: obstaculos.map(o => ({ def: o, forma: prepararForma(o) })),
    limites: limites.map(o => ({ def: o, forma: prepararForma(o) })),
  };
}

function primerToque(forma, lista) {
  for (const o of lista) if (seTocan(forma, o.forma)) return o;
  return null;
}

export function tocaAlgo(est, mundo, auto = AUTO) {
  const f = formaAuto(est, auto);
  return primerToque(f, mundo.obstaculos) || primerToque(f, mundo.limites);
}

// Avanza un paso. Si en ese paso el auto toca algo, busca por bisección el
// instante exacto del contacto (precisión ≈ dt / 2^16), deja el auto ahí,
// quieto, y devuelve el contacto. Sin contacto devuelve null.
export function avanzar(est, ctrl, dt, mundo, auto = AUTO, manejo = MANEJO) {
  pasoVolante(est, ctrl, dt, manejo);
  const antes = copiarEstado(est);
  pasoMovimiento(est, ctrl, dt, auto, manejo);
  if (est.x === antes.x && est.y === antes.y && est.rumbo === antes.rumbo) return null;
  const golpe = tocaAlgo(est, mundo, auto);
  if (!golpe) return null;

  let lo = 0, hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    const prueba = pasoMovimiento(copiarEstado(antes), ctrl, dt * mid, auto, manejo);
    if (tocaAlgo(prueba, mundo, auto)) hi = mid; else lo = mid;
  }
  const fin = pasoMovimiento(copiarEstado(antes), ctrl, dt * lo, auto, manejo);
  const toque = pasoMovimiento(copiarEstado(antes), ctrl, dt * hi, auto, manejo);
  const contra = tocaAlgo(toque, mundo, auto) || golpe;
  Object.assign(est, fin);
  est.v = 0;
  const sep = separacion(formaAuto(est, auto), contra.forma);
  return {
    obstaculo: contra.def,
    esLimite: mundo.limites.some(l => l === contra),
    punto: { x: (sep.pa.x + sep.pb.x) / 2, y: (sep.pa.y + sep.pb.y) / 2 },
  };
}

// Distancia libre mínima a los obstáculos (no a los límites), con los puntos
// más cercanos del auto y del obstáculo, para el sensor y la etiqueta en cm.
export function holgura(est, mundo, auto = AUTO) {
  const f = formaAuto(est, auto);
  let mejor = { d: Infinity, pa: null, pb: null, obstaculo: null };
  for (const o of mundo.obstaculos) {
    const dx = f.cx - o.forma.cx, dy = f.cy - o.forma.cy;
    const lejos = Math.hypot(dx, dy) - f.envolvente - o.forma.envolvente;
    if (lejos > mejor.d) continue;
    const s = separacion(f, o.forma);
    if (s.d < mejor.d) mejor = { d: s.d, pa: s.pa, pb: s.pb, obstaculo: o.def };
  }
  return mejor;
}

// Trayectoria prevista con el volante actual: bordes izquierdo y derecho de la
// carrocería (barrido) durante `metros` en el sentido dado (+1 adelante, −1 atrás).
export function trayectoriaPrevista(est, sentido, metros = 3.2, auto = AUTO) {
  const sim = copiarEstado(est);
  sim.v = sentido;
  const izq = [], der = [];
  const pasoM = 0.08;
  const dDel = auto.largo - auto.voladizoTras, dTras = -auto.voladizoTras;
  const w = auto.ancho / 2;
  for (let s = 0; s <= metros + 1e-9; s += pasoM) {
    const ux = Math.cos(sim.rumbo), uy = Math.sin(sim.rumbo);
    const nx = -uy, ny = ux;
    const d = sentido > 0 ? dDel : dTras;
    const bx = sim.x + ux * d, by = sim.y + uy * d;
    izq.push({ x: bx - nx * w, y: by - ny * w });
    der.push({ x: bx + nx * w, y: by + ny * w });
    paso(sim, { deltaObjetivo: sim.delta, velObjetivo: sentido }, pasoM, auto, { ...MANEJO, acel: 1e9, frenado: 1e9 });
    sim.v = sentido;
  }
  return { izq, der };
}
