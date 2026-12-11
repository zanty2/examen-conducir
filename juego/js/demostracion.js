// «Ver cómo se hace»: la maniobra guardada de cada nivel (js/soluciones.js)
// manejada por el mismo motor del juego, cuadro por cuadro. Sirve para la
// demostración (volante y pedal moviéndose, recorrido en el piso, un texto por
// movimiento) y para la práctica con guía. Sin DOM: la suite la prueba en Node.

import { MANEJO, holgura, rectAuto } from './fisica.js';
import { difAngulo } from './geometria.js';
import { crearPartida } from './partida.js';
import { SOLUCIONES } from './soluciones.js';

const CRUCERO = 1.1;        // m/s (≈ 4 km/h): se sigue con la vista y no aburre
const PAUSA_INICIO = 1.2;   // s quieto antes de arrancar: se lee el primer paso
const PAUSA_CAMBIO = 1.0;   // s quieto al cambiar de sentido: se lee el siguiente
const PAUSA_FINAL = 1.5;    // s después de ganar
const TRAMO_CORTO = 0.25;   // m: los tramos más cortos no se nombran en el texto
const PASO_RUTA = 0.08;     // m entre puntos del recorrido dibujado

export function hayDemostracion(nivel) {
  return !!(nivel && SOLUCIONES[nivel.id]);
}

function palabrasVolante(delta) {
  const f = delta / MANEJO.deltaMax;
  if (Math.abs(f) < 0.15) return 'derecho';
  const lado = f > 0 ? 'derecha' : 'izquierda';
  return Math.abs(f) > 0.75 ? `todo a la ${lado}` : `media vuelta a la ${lado}`;
}

// Texto de un movimiento: sentido, posiciones del volante en orden y hasta
// dónde. Los tramos muy cortos (ajustes de centímetros) no se nombran: la
// demostración igual los hace. `parteDeTramo` dice qué parte del texto se está
// haciendo en cada tramo, para resaltarla mientras se ve.
export function describirMovimiento(mov, numero, total, nivel) {
  let usados = mov.tramos.map((t, j) => j).filter(j => mov.tramos[j].s >= TRAMO_CORTO);
  if (!usados.length) {
    let mayor = 0;
    mov.tramos.forEach((t, j) => { if (t.s > mov.tramos[mayor].s) mayor = j; });
    usados = [mayor];
  }
  const partes = [];
  const parteDeUsado = new Map();
  for (const j of usados) {
    const w = palabrasVolante(mov.tramos[j].delta);
    if (partes[partes.length - 1] !== w) partes.push(w);
    parteDeUsado.set(j, partes.length - 1);
  }
  partes[0] = `volante ${partes[0]}`;
  const parteDeTramo = mov.tramos.map((t, j) => {
    let k = j;
    while (k >= 0 && !parteDeUsado.has(k)) k--;
    return k >= 0 ? parteDeUsado.get(k) : 0;
  });
  const sentido = mov.dir > 0 ? 'Adelante' : 'Atrás';
  const hasta = numero < total ? `hasta la marca ${numero}`
    : nivel.objetivo.hasta || (nivel.objetivo.tipo === 'salir' ? 'hasta salir a la calle' : 'hasta quedar estacionado');
  return { sentido, partes, parteDeTramo, hasta, texto: `${sentido}: ${partes.join(', después ')}, ${hasta}.` };
}

// Maneja la solución como un jugador prolijo: con el auto quieto gira el
// volante, acelera hasta el crucero y frena a tiempo. Devuelve los cuadros (a
// 120 por segundo), los pasos (un movimiento cada uno, con su texto, su
// recorrido y la pose donde termina) y si ganó.
export function prepararDemostracion(nivel, { crucero = CRUCERO } = {}) {
  const sol = SOLUCIONES[nivel.id];
  if (!sol) return null;
  const manejo = MANEJO;
  const dt = manejo.dt;
  const p = crearPartida(nivel, { manejo });

  const movimientos = [];
  for (const t of sol.tramos) {
    const u = movimientos[movimientos.length - 1];
    if (u && u.dir === t.dir) u.tramos.push(t);
    else movimientos.push({ dir: t.dir, tramos: [t] });
  }

  const cuadros = [];
  let actual = 0;
  let tramo = 0;
  let cuadroGanado = -1;
  const anotar = pedal => {
    const e = p.est;
    cuadros.push({ x: e.x, y: e.y, rumbo: e.rumbo, delta: e.delta, v: e.v, pedal, mov: actual, tramo });
    if (cuadroGanado < 0 && p.estado === 'ganado') cuadroGanado = cuadros.length - 1;
  };
  const control = (delta, vel) => ({ deltaObjetivo: delta, velVolante: manejo.velVolante, velObjetivo: vel });
  const quieto = segundos => {
    for (let k = Math.round(segundos / dt); k > 0; k--) {
      p.avanzar(control(p.est.delta, 0), dt);
      anotar(0);
    }
  };

  const marcas = [];
  anotar(0);
  quieto(PAUSA_INICIO);
  marcas[0] = { desde: 0 };
  for (let m = 0; m < movimientos.length && p.estado === 'jugando'; m++) {
    if (m > 0) {
      actual = m;
      tramo = 0;
      marcas[m] = { desde: cuadros.length };
      quieto(PAUSA_CAMBIO);
    }
    for (let j = 0; j < movimientos[m].tramos.length; j++) {
      const t = movimientos[m].tramos[j];
      tramo = j;
      let guarda = 0;
      while (Math.abs(p.est.delta - t.delta) > 1e-9 && guarda++ < 2000 && p.estado === 'jugando') {
        p.avanzar(control(t.delta, 0), dt);
        anotar(0);
      }
      let recorrido = 0;
      guarda = 0;
      while (p.estado === 'jugando' && guarda++ < 200000) {
        const v = Math.abs(p.est.v);
        const frenar = t.s - recorrido <= (v * v) / (2 * manejo.frenado) + v * dt;
        const vel = frenar ? 0 : t.dir * crucero;
        p.avanzar(control(t.delta, vel), dt);
        anotar(vel > 0 ? vel / manejo.vMaxAdelante : vel < 0 ? vel / manejo.vMaxAtras : 0);
        recorrido += Math.abs(p.est.v) * dt;
        if (frenar && p.est.v === 0) break;
      }
      if (p.estado !== 'jugando') break;
    }
    marcas[m].parada = cuadros.length - 1;
  }
  // Quieto adentro hasta que el juego lo dé por ganado, y un poco más.
  for (let k = 0; k < 240 && p.estado === 'jugando'; k++) { p.avanzar(control(p.est.delta, 0), dt); anotar(0); }
  quieto(PAUSA_FINAL);

  // Recorrido del centro del auto por movimiento, y la pose donde termina cada uno.
  const pasos = movimientos.map((mov, i) => ({
    dir: mov.dir,
    tramos: mov.tramos,
    desde: marcas[i] ? marcas[i].desde : cuadros.length - 1,
    parada: marcas[i] && marcas[i].parada !== undefined ? marcas[i].parada : cuadros.length - 1,
    ...describirMovimiento(mov, i + 1, movimientos.length, nivel),
    ruta: [],
    pose: null,
  }));
  for (const paso of pasos) {
    const c = cuadros[paso.parada];
    paso.pose = { x: c.x, y: c.y, rumbo: c.rumbo, delta: 0 };
  }
  let ultimo = null;
  for (let i = 0; i < cuadros.length; i++) {
    const c = cuadros[i];
    const paso = pasos[c.mov];
    const r = rectAuto(c);
    const fin = i === paso.parada;
    if (!paso.ruta.length || fin || Math.hypot(r.cx - ultimo.x, r.cy - ultimo.y) >= PASO_RUTA) {
      if (!paso.ruta.length && ultimo) paso.ruta.push(ultimo.x, ultimo.y); // empieza donde terminó el anterior
      paso.ruta.push(r.cx, r.cy);
      ultimo = { x: r.cx, y: r.cy };
    }
  }

  return {
    nivelId: nivel.id,
    dt,
    cuadros,
    duracion: cuadros.length * dt,
    cuadroGanado,
    gana: p.estado === 'ganado',
    movimientos: p.movimientos,
    pasos,
  };
}

// El cuadro de la demostración en el instante t (segundos desde el principio). «Paso siguiente» y «Paso
// anterior» van al principio de un paso con t = desde × dt, y por redondeo t / dt puede quedar apenas debajo
// de desde: el cuadro sería el último del paso anterior y, en pausa, el botón no avanzaba (en «El lugar
// justo», el paso 4). Por eso el millonésimo de cuadro a favor.
export function cuadroEn({ cuadros, dt }, t) {
  return Math.max(0, Math.min(cuadros.length - 1, Math.floor(t / dt + 1e-6)));
}

// Paso a mostrar en la práctica con guía. Un paso queda hecho cuando el auto frena
// en la marca (o apenas pasado, o ya sin lugar para seguir) y también cuando,
// cerca de ella, se aleja más de lo que le faltaba para llegar. Un arranque en
// falso o un ida y vuelta para corregir no adelantan la guía.
export function pasoDeGuia({ pasos }, { est, paradas, seMovio, mundo }) {
  const ultimo = pasos.length - 1;
  const poses = paradas.map(p => p.est);
  if (seMovio || est.v === 0) poses.push(est);    // recién arranca: todavía es la parada
  let i = 0, inicio = poses[0], cerca = poses[0]; // del paso i: dónde empezó y dónde menos le faltó
  // metros que faltan para la altura de la marca (negativo: se pasó)
  const falta = e => {
    const { pose: q, dir } = pasos[i];
    return dir * ((q.x - e.x) * Math.cos(q.rumbo) + (q.y - e.y) * Math.sin(q.rumbo));
  };
  const llego = e => {
    const { pose: q, tramos } = pasos[i];
    if (Math.hypot(e.x - q.x, e.y - q.y) >= 0.5 || Math.abs(difAngulo(e.rumbo, q.rumbo)) >= 0.2) return false;
    // 3 cm, o el 2 % de un paso largo: en los niveles justos, seguir desde más lejos termina en un toque
    if (falta(e) < Math.max(0.03, 0.02 * tramos.reduce((suma, t) => suma + t.s, 0))) return true;
    // Quien se pasó de la marca anterior se queda sin lugar antes de llegar a esta: pedirle más es hacerlo
    // tocar. Recién con menos de 4 cm: quien en el nivel 2 pasa al movimiento siguiente con más, no sale.
    return falta(e) < falta(inicio) / 2 && holgura(e, mundo).d < 0.04;
  };
  for (const e of poses) {
    if (falta(e) <= falta(cerca)) cerca = e;
    else if (i < ultimo && (llego(cerca) || (falta(cerca) < 0.5 && falta(e) > 2 * falta(cerca)))) {
      i++;
      inicio = cerca;
      cerca = e;
    }
  }
  return i < ultimo && !seMovio && llego(cerca) ? i + 1 : i;
}
