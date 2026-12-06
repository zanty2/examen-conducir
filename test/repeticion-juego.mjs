// Maneja el juego con una lista de tramos { dir, delta, s } como lo haría un
// jugador: con el auto quieto gira el volante, después acelera hasta una
// velocidad de crucero y frena a tiempo para recorrer `s` metros. Usa la misma
// partida (física, contactos y victoria) que el juego.

import { MANEJO } from '../js/juego/fisica.js';
import { crearPartida } from '../js/juego/partida.js';

export function repetir(nivel, tramos, { crucero = 0.9, registrar = null } = {}) {
  const p = crearPartida(nivel);
  const dt = MANEJO.dt;
  const paso = ctrl => { if (registrar) registrar(ctrl); return p.avanzar(ctrl, dt); };
  for (const t of tramos) {
    let guarda = 0;
    while (Math.abs(p.est.delta - t.delta) > 1e-9 && guarda++ < 2000 && p.estado === 'jugando') {
      paso({ deltaObjetivo: t.delta, velVolante: MANEJO.velVolante, velObjetivo: 0 });
    }
    let recorrido = 0;
    guarda = 0;
    while (p.estado === 'jugando' && guarda++ < 200000) {
      const v = Math.abs(p.est.v);
      const resto = t.s - recorrido;
      const frenar = resto <= (v * v) / (2 * MANEJO.frenado) + v * dt;
      paso({ deltaObjetivo: t.delta, velVolante: MANEJO.velVolante, velObjetivo: frenar ? 0 : t.dir * crucero });
      recorrido += Math.abs(p.est.v) * dt;
      if (frenar && p.est.v === 0) break;
    }
    if (p.estado !== 'jugando') break;
  }
  for (let i = 0; i < 240 && p.estado === 'jugando'; i++) {
    paso({ deltaObjetivo: p.est.delta, velVolante: MANEJO.velVolante, velObjetivo: 0 });
  }
  return p;
}
