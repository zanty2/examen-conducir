// Modo guiado: sigue las fases del escenario, sin bloquear al usuario.
// Si una fase posterior ya se cumple, la guía salta hacia adelante; si el
// auto vuelve al carril para empezar de nuevo, vuelve al primer paso.
// También detecta si el giro clave empezó demasiado pronto o tarde.

import { CONFIG } from './config.js';

export function crearGuia(esc, cfg = CONFIG) {
  let fase = 0;
  let avisoTiming = null;      // 'pronto' | 'tarde' (una sola vez por intento)
  let xGiro = -Infinity;       // dónde empezó el giro, en el paso actual

  function irAFase(indice) {
    fase = Math.max(0, Math.min(esc.guia.length - 1, Number(indice) || 0));
    avisoTiming = null;
    xGiro = -Infinity;
  }

  function actualizar(est) {
    // Quien giró a destiempo y se corrige como enseña la teoría (vuelve a
    // salir y se alinea) retoma desde el primer paso; el while de abajo lo
    // adelanta hasta el paso que corresponda a su pose.
    if (esc.marca && fase >= esc.marca.faseGiro && esc.deVueltaAlCarril?.(est, cfg)) irAFase(0);

    // avanzar todas las fases ya cumplidas (permite saltear pasos)
    while (fase < esc.guia.length - 1 && esc.guia[fase].hecho(est, cfg)) {
      fase++;
      xGiro = -Infinity;
    }

    // aviso de timing en la fase de giro clave
    let aviso = null;
    if (!avisoTiming && esc.marca) {
      const girando = Math.abs(est.delta) > cfg.fisica.deltaMax * 0.55;
      const enMovimiento = Math.abs(est.v) > 0.15;
      // Los tres giros van marcha atrás: empezaron en el punto más adelantado
      // con el volante girado. La posición de ahora no sirve: el arco aleja el
      // eje de la marca en paralelo y lo trae de vuelta en los demás.
      if (girando) xGiro = Math.max(xGiro, est.x);
      if (girando && enMovimiento) {
        // "pronto" solo cuenta si todavía se viene ACERCANDO a la marca
        // (en paralelo se llega marcha atrás; en los demás, de frente)
        const haciaLaMarca = esc.id === 'paralelo'
          ? est.v < 0 && est.x > esc.marca.x + esc.marca.tolPronto
          : est.v > 0 && xGiro < esc.marca.x - esc.marca.tolPronto;
        const pasadoDeLargo = esc.id === 'paralelo'
          ? xGiro < esc.marca.x - esc.marca.tolTarde
          : est.x > esc.marca.x + esc.marca.tolTarde;
        if (fase <= esc.marca.faseGiro && haciaLaMarca) {
          avisoTiming = 'pronto';
          aviso = 'Empezaste a girar demasiado pronto: la referencia es la línea amarilla.';
        } else if (fase === esc.marca.faseGiro && pasadoDeLargo) {
          avisoTiming = 'tarde';
          aviso = 'Giraste un poco tarde: no pasa nada, corregí con un movimiento extra.';
        }
      }
    }

    const f = esc.guia[fase];
    return {
      indice: fase,
      total: esc.guia.length,
      texto: f.texto,
      dibujo: f.dibujo || {},
      aviso,
    };
  }

  return {
    actualizar,
    reiniciar() { irAFase(0); },
    irAFase,
    get fase() { return fase; },
  };
}
