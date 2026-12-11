// Lógica de un intento (sin DOM): física, contactos, movimientos, tiempo,
// deshacer y condición de victoria. La usan el juego y los tests por igual.

import { AUTO, MANEJO, crearEstado, copiarEstado, avanzar, crearMundo, formaAuto, holgura } from './fisica.js';
import { dentroDe, difAngulo } from './geometria.js';

export const QUIETO_PARA_GANAR = 0.5;   // s quieto y bien ubicado para dar por estacionado
const V_MOVIENDO = 0.02;                // m/s: por debajo, cuenta como quieto al estacionar
const ROCE = 0.01;                      // m desde la última parada: menos es un roce del pedal, no un movimiento

export function objetivoCumplido(est, nivel, auto = AUTO) {
  const ob = nivel.objetivo;
  const dentro = dentroDe(formaAuto(est, auto), ob.zona);
  let dAng = Math.abs(difAngulo(est.rumbo, ob.rumbo));
  if (ob.ambosSentidos) dAng = Math.min(dAng, Math.abs(difAngulo(est.rumbo, ob.rumbo + Math.PI)));
  const alineado = dAng <= ob.tolAngulo;
  return { dentro, alineado, ok: dentro && alineado, dAng };
}

function foto(p) {
  return {
    est: copiarEstado(p.est), movimientos: p.movimientos, signo: p.signo,
    largoRecorrido: p.recorrido.length, holguraMin: p.holguraMin,
  };
}

export function crearPartida(nivel, opciones = {}) {
  const auto = opciones.auto || AUTO;
  const manejo = opciones.manejo || MANEJO;
  const p = {
    nivel, auto, manejo,
    mundo: crearMundo(nivel.obstaculos, nivel.limites),
    est: null,
    estado: 'jugando',     // 'jugando' | 'tocado' | 'ganado'
    movimientos: 0,        // tramos en un mismo sentido (adelante o atrás)
    signo: 0,              // sentido del último tramo
    tiempo: 0,             // s desde que el auto se movió por primera vez
    enMarcha: false,
    seMovio: false,        // se movió desde la última parada
    deshechos: 0,
    quieto: 0,
    contacto: null,
    limite: false,         // está apoyado contra el borde del área jugable
    paradas: [],
    cumple: { dentro: false, alineado: false, ok: false, dAng: Math.PI },
    holguraMin: Infinity,
    pasos: 0,
    resultado: null,
    recorrido: [],         // pose en cada paso, para la repetición (sin lo deshecho)

    reiniciar() {
      p.est = crearEstado(nivel.inicio);
      p.estado = 'jugando';
      p.movimientos = 0; p.signo = 0; p.tiempo = 0;
      p.enMarcha = false; p.seMovio = false; p.deshechos = 0; p.quieto = 0;
      p.contacto = null; p.limite = false; p.resultado = null; p.pasos = 0;
      p.holguraMin = Infinity;
      p.recorrido = [copiarEstado(p.est)];
      p.paradas = [foto(p)];
      p.cumple = objetivoCumplido(p.est, nivel, auto);
    },

    // Un paso de física con el control { deltaObjetivo, velVolante, velObjetivo }.
    avanzar(ctrl, dt = manejo.dt) {
      if (p.estado !== 'jugando') return p.estado;
      const golpe = avanzar(p.est, ctrl, dt, p.mundo, auto, manejo);
      p.pasos++;
      const v = p.est.v;
      // Antes de arrancar solo se guarda lo que cambia (el volante): lo que la
      // persona tardó en arrancar no es parte de la maniobra.
      const ultima = p.recorrido[p.recorrido.length - 1];
      if (p.movimientos > 0 || v !== 0 || p.est.delta !== ultima.delta) p.recorrido.push(copiarEstado(p.est));
      const parada = p.paradas[p.paradas.length - 1].est;
      if (v !== 0 && Math.hypot(p.est.x - parada.x, p.est.y - parada.y) > ROCE) {
        const s = v > 0 ? 1 : -1;
        if (s !== p.signo) { p.movimientos++; p.signo = s; }
        p.enMarcha = true;
        p.seMovio = true;
      }
      if (p.enMarcha) p.tiempo += dt;
      p.limite = !!(golpe && golpe.esLimite);

      if (golpe && !golpe.esLimite) {
        p.estado = 'tocado';
        p.contacto = golpe;
        p.holguraMin = 0;
        return p.estado;
      }
      if (p.pasos % 4 === 0 || v === 0) {
        const h = holgura(p.est, p.mundo, auto).d;
        if (h < p.holguraMin && p.enMarcha) p.holguraMin = h;
      }
      if (v === 0 && p.seMovio) {
        p.paradas.push(foto(p));
        p.seMovio = false;
      }

      p.cumple = objetivoCumplido(p.est, nivel, auto);
      if (nivel.objetivo.tipo === 'salir') {
        if (p.cumple.ok) p.ganar();
      } else if (p.cumple.ok && Math.abs(v) < V_MOVIENDO) {
        p.quieto += dt;
        if (p.quieto >= QUIETO_PARA_GANAR) p.ganar();
      } else {
        p.quieto = 0;
      }
      return p.estado;
    },

    ganar() {
      p.estado = 'ganado';
      p.est.v = 0;
      p.resultado = {
        movimientos: p.movimientos,
        tiempo: p.tiempo,
        deshechos: p.deshechos,
        holguraMin: p.holguraMin,
      };
    },

    // Vuelve a la última parada (o a la anterior, si el auto ya está quieto
    // ahí). Saca el intento de «tocado». Devuelve false si no hay adónde volver.
    deshacer() {
      if (p.estado === 'ganado' || p.paradas.length === 0) return false;
      let destino = p.paradas[p.paradas.length - 1];
      if (p.estado === 'jugando' && !p.seMovio) {
        if (p.paradas.length === 1) return false;
        p.paradas.pop();
        destino = p.paradas[p.paradas.length - 1];
      }
      p.est = copiarEstado(destino.est);
      p.est.v = 0;
      p.recorrido.length = Math.max(1, destino.largoRecorrido);
      p.movimientos = destino.movimientos;
      p.signo = destino.signo;
      p.holguraMin = destino.holguraMin;
      p.estado = 'jugando';
      p.contacto = null;
      p.quieto = 0;
      p.seMovio = false;
      p.deshechos++;
      p.cumple = objetivoCumplido(p.est, nivel, auto);
      return true;
    },

    medirHolgura() {
      return holgura(p.est, p.mundo, auto);
    },
  };
  p.reiniciar();
  return p;
}
