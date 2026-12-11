// Evaluación de la maniobra: detección de "estacionado" y nota final.
// Módulo puro, testeable en Node.

import { CONFIG } from './config.js';
import {
  esquinasAuto, esquinasRect, centroAuto, dentroDeRect,
  distanciaOBB, difAngulo, chocanOBB, distPuntoSegmento,
} from './fisica.js';
import { obstaculosColision } from './escenarios.js';

// Estado geométrico del auto respecto del espacio objetivo.
export function estadoEnObjetivo(est, esc, cfg = CONFIG) {
  const ev = cfg.evaluacion;
  const auto = esquinasAuto(est, cfg);
  const dentro = dentroDeRect(auto, esc.objetivo, ev.margenObjetivo);

  let dif = difAngulo(est.rumbo, esc.objetivo.ang);
  if (esc.permitirInvertido) {
    const difInv = difAngulo(est.rumbo, esc.objetivo.ang + Math.PI);
    if (Math.abs(difInv) < Math.abs(dif)) dif = difInv;
  }

  // desvíos del centro del auto en el marco del objetivo
  const c = centroAuto(est, cfg);
  const ux = Math.cos(esc.objetivo.ang), uy = Math.sin(esc.objetivo.ang);
  const dx = c.x - esc.objetivo.cx, dy = c.y - esc.objetivo.cy;

  return {
    dentro,
    difAngulo: dif,
    anguloOk: Math.abs(dif) <= esc.tolAngulo,
    detenido: Math.abs(est.v) <= ev.vDetenido,
    desvioLong: dx * ux + dy * uy,
    desvioLat: dx * -uy + dy * ux,
  };
}

export function holguraMinima(est, esc, cfg = CONFIG, obstaculos = obstaculosColision(esc)) {
  const auto = esquinasAuto(est, cfg);
  let min = Infinity;
  for (const o of obstaculos) {
    const { d } = distanciaOBB(auto, esquinasRect(o));
    if (d < min) min = d;
  }
  return min;
}

// Solo contra los otros autos: quedar a 15-35 cm del cordón es lo correcto,
// no un "obstáculo demasiado cerca". Tocar el cordón sigue siendo un contacto.
export function holguraAutos(est, esc, cfg = CONFIG) {
  return holguraMinima(est, esc, cfg, esc.obstaculos.filter(o => o.tipo === 'auto'));
}

// Contrato único entre checklist, cierre automático y evaluación. Así la
// interfaz nunca promete que un criterio está listo si la física dice otra cosa.
export function criteriosManiobra(est, esc, stats = {}, cfg = CONFIG) {
  const g = estadoEnObjetivo(est, esc, cfg);
  const holgura = holguraMinima(est, esc, cfg);
  return {
    dentro: { ok: g.dentro, texto: 'Dentro del espacio', requerido: true },
    alineado: { ok: g.anguloOk, texto: 'Auto alineado', requerido: true },
    distancia: { ok: holgura >= 0.10, texto: 'Distancia segura', requerido: true, detalle: `${holgura.toFixed(2)} m` },
    detenido: { ok: g.detenido, texto: 'Vehículo detenido', requerido: true },
    sinChoques: { ok: (stats.colisiones || 0) === 0, texto: 'Sin contactos', requerido: false },
  };
}

// ¿La maniobra puede darse por completada en este instante?
// (la interfaz además exige que la parada se sostenga unos instantes)
export function maniobraCompleta(est, esc, cfg = CONFIG) {
  const criterios = criteriosManiobra(est, esc, {}, cfg);
  return Object.values(criterios).filter(c => c.requerido).every(c => c.ok);
}

// Qué toca el auto en esta pose: nada (null), el borde de la zona de
// práctica o un obstáculo. El borde detiene el auto pero no es un contacto
// de examen: no es un objeto de la calle y en pantalla completa ni se ve.
export function detectarContacto(est, esc, cfg = CONFIG, obstaculos = obstaculosColision(esc),
  obstaculosPts = obstaculos.map(esquinasRect)) {
  const pts = esquinasAuto(est, cfg);
  const m = 0.05;
  if (pts.some(p => p.x < m || p.y < m || p.x > esc.mundo.ancho - m || p.y > esc.mundo.alto - m)) {
    return { tipo: 'borde', examen: false };
  }
  const indice = obstaculosPts.findIndex(o => chocanOBB(pts, o));
  return indice < 0 ? null : { tipo: obstaculos[indice].tipo, indice, examen: true };
}

// Un contacto sostenido cuenta una sola vez: después de registrar uno, los
// siguientes `pausa` segundos no suman, y `sostener` renueva esa pausa
// mientras el auto siga apretado contra lo que tocó. El último instante
// registrado viaja en los snapshots y vuelve a cero al reiniciar, porque el
// reloj del intento también vuelve a cero.
export function crearRegistroContactos(pausa = 1.2) {
  let ultimo = -Infinity;
  return {
    registrar(tiempo) {
      if (tiempo - ultimo <= pausa) return false;
      ultimo = tiempo;
      return true;
    },
    sostener(tiempo) { ultimo = tiempo; },
    reiniciar() { ultimo = -Infinity; },
    guardar() { return ultimo; },
    restaurar(valor) { ultimo = valor; },
  };
}

// Recorrido del intento para el resultado: el eje trasero cada `intervalo`
// segundos del reloj del intento. Si pasa de `maximo` puntos se queda con uno
// de cada dos y duplica el intervalo, así un intento largo sigue entrando
// entero en `maximo` puntos. Con el auto quieto no suma puntos (un rato
// leyendo no le quita detalle al dibujo). guardar/restaurar acompañan a
// "Repetir paso".
export function crearGrabadorRecorrido(maximo = 900, intervalo = 0.1) {
  let puntos = [], cada = intervalo, ultimo = -Infinity;
  return {
    registrar(tiempo, est) {
      if (tiempo - ultimo < cada - 1e-9) return false;
      const previo = puntos[puntos.length - 1];
      if (previo && Math.hypot(est.x - previo.x, est.y - previo.y) < 0.02) return false;
      ultimo = tiempo;
      puntos.push({ x: est.x, y: est.y });
      if (puntos.length > maximo) {
        puntos = puntos.filter((_, i) => i % 2 === 0);
        cada *= 2;
      }
      return true;
    },
    get puntos() { return puntos; },
    reiniciar() { puntos = []; cada = intervalo; ultimo = -Infinity; },
    guardar() { return { puntos: puntos.slice(), cada, ultimo }; },
    restaurar(g) { puntos = g.puntos.slice(); cada = g.cada; ultimo = g.ultimo; },
  };
}

// Dónde marcar un contacto: la esquina del auto más cercana al obstáculo.
export function puntoDeContacto(est, obstaculo, cfg = CONFIG) {
  const ux = Math.cos(obstaculo.ang), uy = Math.sin(obstaculo.ang);
  const distancia = p => {
    const dx = p.x - obstaculo.cx, dy = p.y - obstaculo.cy;
    const fueraL = Math.max(0, Math.abs(dx * ux + dy * uy) - obstaculo.largo / 2);
    const fueraA = Math.max(0, Math.abs(-dx * uy + dy * ux) - obstaculo.ancho / 2);
    return Math.hypot(fueraL, fueraA);
  };
  const { x, y } = esquinasAuto(est, cfg).reduce((a, b) => (distancia(b) < distancia(a) ? b : a));
  return { x, y };
}

function distanciaAPolilinea(p, linea) {
  if (linea.length === 1) return Math.hypot(p.x - linea[0].x, p.y - linea[0].y);
  let min = Infinity;
  for (let i = 1; i < linea.length; i++) min = Math.min(min, distPuntoSegmento(p, linea[i - 1], linea[i]).d);
  return min;
}

// Texto que acompaña (y reemplaza, para el lector de pantalla) el dibujo del
// resultado: cuánto se apartó el intento del recorrido ideal y los contactos.
export function resumenRecorrido(propio, ideal, contactos = 0) {
  const desvio = propio.length && ideal.length
    ? propio.reduce((max, p) => Math.max(max, distanciaAPolilinea(p, ideal)), 0) : 0;
  const metros = n => n.toFixed(1).replace('.', ',');
  const cierre = contactos ? `${plural(contactos, 'contacto, marcado', 'contactos, marcados')} con una cruz` : 'sin contactos';
  return {
    desvio,
    // lo que se ve debajo del dibujo; el texto completo queda para el lector
    cifra: `${metros(desvio)} m del ideal`,
    texto: `Tu recorrido del eje trasero contra el ideal: te apartaste hasta ${metros(desvio)} m del ideal; ${cierre}.`,
  };
}

// Cuenta los tramos por sentido de marcha para resumenIntento: suma un cambio
// cuando el auto pasa de avanzar a retroceder (o al revés) y recuerda con qué
// sentido arrancó. Muta `stats` y devuelve el signo de marcha a conservar.
// El simulador y el autopiloto de los tests usan esta misma función.
export function contarSentido(stats, signoMarcha, v) {
  const sm = v > 0.15 ? 1 : v < -0.15 ? -1 : 0;
  if (!sm) return signoMarcha;
  if (signoMarcha && sm !== signoMarcha) stats.cambiosSentido++;
  if (!signoMarcha) stats.primerSentido = sm;
  return sm;
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Lo que se ve debajo de la nota. Movimientos = tramos en un mismo sentido
// sin contar el avance de aproximación (el 90° y el 45° de manual dan 1).
// Los contactos son solo con autos y cordón: el borde de la zona de práctica
// no suma. No hay máximos: dependen de la jurisdicción.
export function resumenIntento(stats) {
  const tramos = (stats.cambiosSentido || 0) + (stats.primerSentido ? 1 : 0);
  const movimientos = Math.max(0, tramos - (stats.primerSentido === 1 ? 1 : 0));
  const segundos = Math.round(stats.segundos || 0);
  const contactos = stats.colisiones || 0;
  return {
    movimientos, segundos, contactos,
    titulo: contactos ? `Completada, con ${plural(contactos, 'contacto', 'contactos')}` : 'Maniobra completada',
    linea: `${plural(movimientos, 'movimiento', 'movimientos')} · ${segundos} s · ${plural(contactos, 'contacto', 'contactos')}`,
  };
}

const puntos = (valor, lleno, vacio, max) => {
  if (valor <= lleno) return max;
  if (valor >= vacio) return 0;
  return Math.round(max * (vacio - valor) / (vacio - lleno));
};

// Nota y desglose. `stats` = { colisiones, cambiosSentido, cambiosVolante, segundos, primerSentido }.
export function evaluar(est, esc, stats, cfg = CONFIG) {
  const ev = cfg.evaluacion;
  const g = estadoEnObjetivo(est, esc, cfg);
  const holgura = holguraMinima(est, esc, cfg);
  const holguraConAutos = holguraAutos(est, esc, cfg);
  const correcciones = stats.cambiosSentido + stats.cambiosVolante;

  const grados = Math.abs(g.difAngulo) * 180 / Math.PI;
  const desvio = Math.hypot(g.desvioLong, g.desvioLat);
  // posición medida contra el margen que deja el espacio: 0 = centrado,
  // 1 = tocando el límite de lo aceptable
  const slackLong = Math.max(0.15, esc.objetivo.largo / 2 + ev.margenObjetivo - cfg.auto.largo / 2);
  const slackLat = Math.max(0.15, esc.objetivo.ancho / 2 + ev.margenObjetivo - cfg.auto.ancho / 2);
  const uso = Math.max(Math.abs(g.desvioLong) / slackLong, Math.abs(g.desvioLat) / slackLat);

  const aspectos = [
    {
      nombre: 'Posición en el espacio',
      puntos: puntos(uso, 0.35, 1.05, 25), max: 25,
      detalle: `desvío del centro: ${desvio.toFixed(2)} m`,
    },
    {
      nombre: 'Alineación',
      puntos: puntos(grados, 2, esc.tolAngulo * 180 / Math.PI + 4, 25), max: 25,
      detalle: `${grados.toFixed(1)}° respecto del espacio`,
    },
    {
      nombre: 'Distancia a los otros autos',
      puntos: puntos(-holguraConAutos, -ev.holguraIdeal, -0.05, 20), max: 20,
      detalle: `holgura mínima: ${holguraConAutos.toFixed(2)} m`,
    },
    {
      nombre: 'Sin choques',
      puntos: Math.max(0, 20 - stats.colisiones * 7), max: 20,
      detalle: stats.colisiones === 0 ? 'ningún contacto' : `${stats.colisiones} contacto(s)`,
    },
    {
      nombre: 'Prolijidad',
      puntos: puntos(correcciones, 7, 18, 10), max: 10,
      detalle: `${correcciones} correcciones de volante o de sentido`,
    },
  ];

  const nota = aspectos.reduce((s, a) => s + a.puntos, 0);

  const recomendaciones = [];
  if (stats.colisiones > 0) recomendaciones.push('Movete más despacio cerca de los obstáculos: el freno es parte de la maniobra.');
  if (grados > 4) recomendaciones.push(esc.id === 'paralelo'
    ? 'Para terminar alineado, hacé el contravolante un poco antes y enderezá al final.'
    : 'Enderezá el volante apenas el auto quede apuntando al centro del espacio.');
  if (desvio > 0.4) recomendaciones.push('Usá las referencias del espacio para centrarte: podés corregir con un movimiento corto adelante o atrás.');
  if (holguraConAutos < 0.2) recomendaciones.push('Quedaste muy pegado a otro auto: dejá más margen al elegir el punto de giro.');
  if (correcciones > 10) recomendaciones.push('Muchas correcciones: repasá el momento exacto de giro en el modo guiado.');
  if (!recomendaciones.length) recomendaciones.push('Muy buena maniobra. Repetila un par de veces para fijarla.');

  return {
    completada: g.dentro && g.anguloOk && g.detenido && holgura >= 0.10,
    nota,
    aspectos,
    recomendaciones,
    segundos: stats.segundos,
    geometria: g,
    holgura,
    holguraAutos: holguraConAutos,
  };
}
