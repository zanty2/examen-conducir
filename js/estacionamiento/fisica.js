// Modelo de conducción tipo bicicleta y geometría de colisiones.
// Módulo puro: no toca el DOM, así los tests pueden ejecutarlo en Node.
//
// Convenciones: coordenadas en metros con Y hacia abajo (como el canvas).
// `rumbo` 0 apunta a la derecha; positivo gira en sentido horario en pantalla.
// (x, y) es el CENTRO DEL EJE TRASERO, que es el punto que define la
// trayectoria real de un auto al maniobrar.

import { CONFIG } from './config.js';

export function normalizarAngulo(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function difAngulo(a, b) {
  return normalizarAngulo(a - b);
}

export function crearEstado(pose) {
  return { x: pose.x, y: pose.y, rumbo: pose.rumbo, v: 0, delta: 0 };
}

function acercar(valor, objetivo, paso) {
  if (valor < objetivo) return Math.min(objetivo, valor + paso);
  if (valor > objetivo) return Math.max(objetivo, valor - paso);
  return valor;
}

// Avanza la simulación un paso `dt` con las entradas dadas:
// { avanzar, atras, freno, izq, der, enderezar } (booleanos).
export function integrar(est, ent, dt, cfg = CONFIG) {
  const f = cfg.fisica;

  // --- volante ---
  let objetivo = null;
  let ritmo = f.velVolante;
  if (typeof ent.deltaObjetivo === 'number') {
    objetivo = Math.max(-f.deltaMax, Math.min(f.deltaMax, ent.deltaObjetivo));
  } else if (ent.izq && !ent.der) objetivo = -f.deltaMax;
  else if (ent.der && !ent.izq) objetivo = f.deltaMax;
  if (ent.enderezar) {
    objetivo = 0;
    ritmo = f.velVolanteCentrar;
  } else if (objetivo === null && f.autocentrado > 0 && Math.abs(est.v) > 0.25) {
    objetivo = 0;                 // autocentrado al rodar sin girar
    ritmo = f.autocentrado;
  }
  if (objetivo !== null) est.delta = acercar(est.delta, objetivo, ritmo * dt);

  // --- aceleración y freno ---
  let a = 0;
  if (ent.freno) a = -Math.sign(est.v) * f.frenado;
  else if (ent.avanzar) a = est.v < -0.01 ? f.frenado : f.acel;
  else if (ent.atras) a = est.v > 0.01 ? -f.frenado : -f.acel;
  else a = -Math.sign(est.v) * f.rozamiento;

  const vAntes = est.v;
  est.v += a * dt;
  // el freno y el rozamiento detienen: no invierten el sentido
  const frenando = ent.freno || (!ent.avanzar && !ent.atras);
  if (frenando && Math.sign(est.v) !== Math.sign(vAntes)) est.v = 0;
  est.v = Math.max(-f.vMaxAtras, Math.min(f.vMaxAdelante, est.v));

  // --- movimiento (modelo bicicleta) ---
  est.rumbo = normalizarAngulo(est.rumbo + (est.v / cfg.auto.distEjes) * Math.tan(est.delta) * dt);
  est.x += est.v * Math.cos(est.rumbo) * dt;
  est.y += est.v * Math.sin(est.rumbo) * dt;
  return est;
}

// Esquinas del auto del jugador (rectángulo orientado) a partir del estado.
export function esquinasAuto(est, cfg = CONFIG) {
  const { largo, ancho, voladizoTras } = cfg.auto;
  const ux = Math.cos(est.rumbo), uy = Math.sin(est.rumbo);
  const nx = -uy, ny = ux;
  const w = ancho / 2;
  const colaX = est.x - ux * voladizoTras, colaY = est.y - uy * voladizoTras;
  const puntaX = colaX + ux * largo, puntaY = colaY + uy * largo;
  return [
    { x: puntaX + nx * w, y: puntaY + ny * w },
    { x: puntaX - nx * w, y: puntaY - ny * w },
    { x: colaX - nx * w, y: colaY - ny * w },
    { x: colaX + nx * w, y: colaY + ny * w },
  ];
}

export function centroAuto(est, cfg = CONFIG) {
  const { largo, voladizoTras } = cfg.auto;
  const d = largo / 2 - voladizoTras; // del eje trasero al centro geométrico
  return {
    x: est.x + Math.cos(est.rumbo) * d,
    y: est.y + Math.sin(est.rumbo) * d,
  };
}

// Esquinas de un rectángulo orientado genérico (obstáculos, espacio objetivo).
export function esquinasRect(r) {
  const ux = Math.cos(r.ang), uy = Math.sin(r.ang);
  const nx = -uy, ny = ux;
  const l = r.largo / 2, w = r.ancho / 2;
  return [
    { x: r.cx + ux * l + nx * w, y: r.cy + uy * l + ny * w },
    { x: r.cx + ux * l - nx * w, y: r.cy + uy * l - ny * w },
    { x: r.cx - ux * l - nx * w, y: r.cy - uy * l - ny * w },
    { x: r.cx - ux * l + nx * w, y: r.cy - uy * l + ny * w },
  ];
}

// Colisión entre dos rectángulos orientados (SAT con los 4 ejes).
export function chocanOBB(A, B) {
  for (const pts of [A, B]) {
    for (let i = 0; i < 2; i++) {
      const ex = pts[(i + 1) % 4].x - pts[i].x;
      const ey = pts[(i + 1) % 4].y - pts[i].y;
      const ax = -ey, ay = ex; // normal del lado
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of A) { const d = p.x * ax + p.y * ay; minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
      for (const p of B) { const d = p.x * ax + p.y * ay; minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
      if (maxA < minB || maxB < minA) return false;
    }
  }
  return true;
}

export function distPuntoSegmento(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const qx = a.x + t * dx, qy = a.y + t * dy;
  return { d: Math.hypot(p.x - qx, p.y - qy), p: { x: qx, y: qy } };
}

// Distancia mínima entre dos rectángulos (0 si se tocan) y el punto más
// cercano del rectángulo B, para dibujar la etiqueta de distancia.
export function distanciaOBB(A, B) {
  if (chocanOBB(A, B)) return { d: 0, p: B[0] };
  let mejor = { d: Infinity, p: B[0] };
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const r1 = distPuntoSegmento(A[i], B[j], B[(j + 1) % 4]);
      if (r1.d < mejor.d) mejor = r1;
      const r2 = distPuntoSegmento(B[i], A[j], A[(j + 1) % 4]);
      if (r2.d < mejor.d) mejor = { d: r2.d, p: B[i] };
    }
  }
  return mejor;
}

// ¿El rectángulo A está completamente dentro del rectángulo `r` (expandido
// en `margen`)? Se evalúa en el marco local de `r`.
export function dentroDeRect(A, r, margen = 0) {
  const ux = Math.cos(r.ang), uy = Math.sin(r.ang);
  const nx = -uy, ny = ux;
  const l = r.largo / 2 + margen, w = r.ancho / 2 + margen;
  return A.every(p => {
    const dx = p.x - r.cx, dy = p.y - r.cy;
    return Math.abs(dx * ux + dy * uy) <= l && Math.abs(dx * nx + dy * ny) <= w;
  });
}

// Trayectoria prevista: integra una copia del estado con el volante actual
// fijo y devuelve las huellas de las dos ruedas traseras.
export function trayectoriaPrevista(est, sentido, cfg = CONFIG, segundos = 2.6) {
  const sim = { ...est, v: 1.2 * sentido };
  const izq = [], der = [];
  const dt = 1 / 30;
  const w = cfg.auto.ancho / 2;
  for (let t = 0; t < segundos; t += dt) {
    sim.rumbo = normalizarAngulo(sim.rumbo + (sim.v / cfg.auto.distEjes) * Math.tan(sim.delta) * dt);
    sim.x += sim.v * Math.cos(sim.rumbo) * dt;
    sim.y += sim.v * Math.sin(sim.rumbo) * dt;
    const nx = -Math.sin(sim.rumbo), ny = Math.cos(sim.rumbo);
    izq.push({ x: sim.x - nx * w, y: sim.y - ny * w });
    der.push({ x: sim.x + nx * w, y: sim.y + ny * w });
  }
  return { izq, der };
}
