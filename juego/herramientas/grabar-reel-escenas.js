// Qué se ve en cada cuadro de los clips para reels (sin DOM): dónde está el auto,
// qué luces tiene prendidas y si ya llegó o tocó. Lo usa grabar-reel.mjs, que le
// pasa los cuadros a grabar-reel.html para que los pinte con el dibujo del juego.

import { MANEJO, crearMundo, formaAuto, holgura, tocaAlgo } from '../js/fisica.js';
import { difAngulo, rectEjes } from '../js/geometria.js';
import { COLORES } from '../js/niveles.js';
import { prepararDemostracion } from '../js/demostracion.js';
import { QUIETO_PARA_GANAR, objetivoCumplido } from '../js/partida.js';
import { SOLUCIONES } from '../js/soluciones.js';

export const CPS = 60;        // cuadros por segundo del video
const QUIETO_ANTES = 0.5;     // s quietos al principio y al final, para tener de dónde cortar
const QUIETO_DESPUES = 1;
const AL_TOPE = MANEJO.deltaMax;   // volante a fondo

export const ESCENAS = {
  situacion: 'el nivel quieto, para el gancho y el texto encima; la meta late, como en el juego',
  solucion: 'la maniobra entera, sin marcas en el piso',
  'solucion-con-marcas': 'lo mismo, con el recorrido y los autos fantasma numerados',
  toque: 'la última maniobra de un intento que termina tocando algo, para «¿entra o no entra?»',
};

/* ------------------------- lo propio de cada nivel ------------------------- */

// Las tres listas que siguen son optativas: un nivel nuevo se graba igual sin estar en ellas.

// La solución guardada (js/soluciones.js) con retoques de centímetros para que en video se
// vea bien hasta el final, con los mismos movimientos. Cada vez que se graba, el motor
// comprueba que gane; si el nivel cambió y ya no gana, va la guardada.
export const RETOCADAS = {
  // El último tramo, 20 cm más corto: termina derecho y a 23 cm del cordón (la guardada, 3°
  // torcida y a 6 cm). Después endereza las ruedas.
  cuadra: [
    { dir: 1, delta: 0, s: 8.08 }, { dir: -1, delta: AL_TOPE, s: 3 }, { dir: -1, delta: -AL_TOPE, s: 3 },
    { dir: -1, delta: 0, s: 0 },
  ],
  // Después de ganar termina de enderezar (la guardada queda 6° torcida) y se va por la calle.
  vuelta: [
    { dir: 1, delta: 0, s: 1.5 }, { dir: 1, delta: -AL_TOPE, s: 2.7912 }, { dir: -1, delta: AL_TOPE, s: 4.1217 },
    { dir: 1, delta: -AL_TOPE, s: 4.78 }, { dir: 1, delta: 0, s: 7 },
  ],
  // Lo mismo: se va por el carril en vez de quedar cruzado.
  'doble-fila': [
    { dir: -1, delta: AL_TOPE, s: 0.48 }, { dir: 1, delta: -AL_TOPE, s: 0.6366 }, { dir: -1, delta: AL_TOPE, s: 2.823 },
    { dir: -1, delta: 0, s: 2.68 }, { dir: -1, delta: AL_TOPE, s: 2.8 }, { dir: 1, delta: 0, s: 6 },
    { dir: 1, delta: AL_TOPE, s: 0.9 }, { dir: 1, delta: 0, s: 7 },
  ],
  // La segunda marcha atrás, de un solo tirón (la guardada frena a los 8 cm y sigue: parece un
  // salto de edición) y, en vez de quedar cruzado en el carril, endereza y se va.
  encerrado: [
    { dir: -1, delta: AL_TOPE, s: 0.3064 }, { dir: 1, delta: -AL_TOPE, s: 0.4 }, { dir: -1, delta: AL_TOPE, s: 0.26 },
    { dir: 1, delta: -AL_TOPE, s: 1.6 }, { dir: 1, delta: AL_TOPE / 2, s: 5.7 }, { dir: 1, delta: 0, s: 4.2 },
  ],
  // Cambian solo los dos últimos tramos: termina derecho (la guardada, 3,6° torcida).
  cochera: [
    { dir: 1, delta: 0, s: 6.88 }, { dir: -1, delta: AL_TOPE, s: 4.3562 }, { dir: 1, delta: -AL_TOPE, s: 1.4095 },
    { dir: -1, delta: AL_TOPE, s: 1.4123 }, { dir: 1, delta: -AL_TOPE, s: 2.5 }, { dir: -1, delta: AL_TOPE, s: 4.1 },
    { dir: -1, delta: -AL_TOPE, s: 7.94 }, { dir: -1, delta: 0, s: 2.8 },
  ],
};

// Un intento creíble que termina tocando algo. `desde` es el tramo (contando desde 0) en que
// empieza el clip: la última maniobra, porque un gancho tiene que ir al grano. `contra` y
// `punto` (m) dicen qué tiene que tocar y dónde: se comprueba con el motor cada vez que se
// graba, por si cambió la geometría del nivel.
export const TOQUES = {
  // Endereza antes de tiempo: la trompa engancha al auto de adelante.
  cuadra: {
    tramos: [{ dir: 1, delta: 0, s: 8.6 }, { dir: -1, delta: AL_TOPE, s: 3 }, { dir: -1, delta: -AL_TOPE, s: 3 }],
    desde: 1, contra: 'hatch', punto: { x: 7.09, y: 5.72 },
  },
  // Igual que la retocada, pero en la segunda marcha atrás se queda 6 cm corto: casi pasa, y
  // toca la camioneta de adelante.
  encerrado: {
    tramos: [{ dir: -1, delta: AL_TOPE, s: 0.3064 }, { dir: 1, delta: -AL_TOPE, s: 0.4 }, { dir: -1, delta: AL_TOPE, s: 0.2 }, { dir: 1, delta: -AL_TOPE, s: 2.4 }],
    desde: 3, contra: 'pickup', punto: { x: 7.12, y: 5.6 },
  },
  // Sale para adelante antes de tiempo: con un metro y medio más de marcha atrás pasaba.
  vuelta: {
    tramos: [{ dir: 1, delta: 0, s: 1.5 }, { dir: 1, delta: -AL_TOPE, s: 2.79 }, { dir: -1, delta: AL_TOPE, s: 2.6 }, { dir: 1, delta: -AL_TOPE, s: 7 }],
    desde: 2, contra: 'hatch', punto: { x: 2.68, y: 8.14 },
  },
  // La maniobra de manual, la de un hueco normal: acá la cola llega antes de enderezar.
  justo: {
    tramos: [{ dir: 1, delta: 0, s: 4.3 }, { dir: -1, delta: AL_TOPE, s: 3 }, { dir: -1, delta: -AL_TOPE, s: 3.2 }],
    desde: 1, contra: 'sedan', punto: { x: 7.36, y: 11.6 },
  },
  // Lo encara de trompa: se come el pilar.
  porton: {
    tramos: [{ dir: 1, delta: 0, s: 3.2 }, { dir: 1, delta: AL_TOPE, s: 8 }],
    desde: 0, contra: 'columna', punto: { x: 6, y: 6.4 },
  },
  // Acomoda el auto y sale para atrás sin enderezar: le roza la cola al que lo tapa.
  'doble-fila': {
    tramos: [{ dir: -1, delta: AL_TOPE, s: 0.48 }, { dir: 1, delta: -AL_TOPE, s: 0.6366 }, { dir: -1, delta: AL_TOPE, s: 8 }],
    desde: 2, contra: 'hatch', punto: { x: 4.9, y: 7.72 },
  },
  // Entra de trompa, lo primero que probaría cualquiera: se come la columna.
  cochera: {
    tramos: [{ dir: 1, delta: 0, s: 7.6 }, { dir: 1, delta: AL_TOPE, s: 4 }],
    desde: 1, contra: 'columna', punto: { x: 5, y: 2.85 },
  },
};

// Cambios del dibujo, solo en los clips: el juego queda como está.
export const DIBUJO = {
  // Sin la flecha pintada en la calle: el auto se detiene encima, asoma por debajo de la
  // trompa y parece un pedazo suelto del auto.
  cuadra: { flechas: [] },
  // El borde derecho del carril, 14 cm más acá: en su lugar corre por encima de los autos que
  // encierran. Y la camioneta de atrás, que es la mitad de la historia, en azul: negra sobre
  // el asfalto no se ve en el celular.
  encerrado: { zona: rectEjes(3, -20, 6.86, 40), colores: { suv: COLORES.azul } },
};

/* ------------------------------ las maniobras ------------------------------ */

const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

// Maneja una lista de tramos con la demostración del juego: mismos frenos y mismas pausas.
// La demostración busca los tramos en SOLUCIONES por el id del nivel: se anotan un momento
// con otro id. Va sin el borde del área jugable: contra el borde el auto no avanza y la
// demostración insiste un minuto entero (ver `pasaElBorde`). Devuelve además qué tocó y
// dónde, o null si no tocó nada.
function manejar(nivel, tramos, objetivo, crucero) {
  const id = `${nivel.id}:reel`;
  SOLUCIONES[id] = { tramos };
  const datos = prepararDemostracion({ ...nivel, id, objetivo, limites: [] }, { crucero });
  delete SOLUCIONES[id];
  const final = datos.cuadros[datos.cuadros.length - 1];
  const h = holgura(final, crearMundo(nivel.obstaculos));
  const contacto = h.d < 0.002   // el motor lo deja a menos de 1 mm de lo que tocó
    ? { punto: { x: (h.pa.x + h.pb.x) / 2, y: (h.pa.y + h.pb.y) / 2 }, obstaculo: h.obstaculo } : null;
  return { tramos, datos, final, contacto };
}

// Con este objetivo no se gana nunca: el auto termina de frenar solo (al ganar, el juego lo
// clava en el lugar, aunque venga andando) y puede seguir viaje.
const sinGanar = nivel => ({ ...nivel.objetivo, tolAngulo: -1 });

// En el juego, el borde del área jugable frena el auto: una maniobra que lo pasa no vale.
function pasaElBorde(nivel, { datos }) {
  const borde = crearMundo([], nivel.limites);
  return datos.cuadros.some(c => tocaAlgo(c, borde));
}

// Una solución, si gana en el juego (si no, null). Cada paso lleva la pose en que lo deja el
// juego, que es donde va su auto fantasma.
function manejarSolucion(nivel, tramos, crucero) {
  const enElJuego = manejar(nivel, tramos, nivel.objetivo, crucero);
  if (!enElJuego.datos.gana || pasaElBorde(nivel, enElJuego)) return null;
  const { pasos } = enElJuego.datos;
  const libre = manejar(nivel, tramos, sinGanar(nivel), crucero);
  const sirve = !libre.contacto && objetivoCumplido(libre.final, nivel).ok && libre.datos.pasos.length === pasos.length;
  const maniobra = sirve ? libre : enElJuego;
  return {
    ...maniobra,
    movimientos: enElJuego.datos.movimientos,
    pasos: maniobra.datos.pasos.map(({ dir, ruta }, i) => ({ dir, ruta, pose: pasos[i].pose })),
  };
}

// El intento definido del nivel, si sigue tocando lo que tiene que tocar.
function toqueDefinido(nivel, crucero) {
  const t = TOQUES[nivel.id];
  if (!t) return null;
  const intento = manejar(nivel, t.tramos, nivel.objetivo, crucero);
  const c = intento.contacto;
  const bien = c && [c.obstaculo.tipo, c.obstaculo.modelo].includes(t.contra)
    && Math.hypot(c.punto.x - t.punto.x, c.punto.y - t.punto.y) < 0.15;
  return bien ? { ...intento, desde: t.desde } : null;
}

// Para un nivel sin intento definido: la solución con el último movimiento cada vez más
// torcido, hasta que toque algo después de andar al menos medio metro. Va con el objetivo
// del nivel: si en el camino gana, en el juego terminaba ahí y no sirve.
export function armarToque(nivel, crucero) {
  const sol = SOLUCIONES[nivel.id];
  if (!sol) return null;
  const ultimo = sol.tramos.length - 1;
  let k = ultimo;
  while (k > 0 && sol.tramos[k - 1].dir === sol.tramos[ultimo].dir) k--;
  for (const giro of [0.08, -0.08, 0.16, -0.16, 0.3, -0.3, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2]) {
    const tramos = sol.tramos.map((t, i) => (i < k ? t
      : { ...t, delta: limitar(t.delta + giro, -AL_TOPE, AL_TOPE), s: i === ultimo ? t.s + 2 : t.s }));
    const intento = manejar(nivel, tramos, nivel.objetivo, crucero);
    if (!intento.contacto || pasaElBorde(nivel, intento)) continue;
    const mov = intento.datos.pasos[intento.datos.pasos.length - 1];
    const salida = intento.datos.cuadros[mov.desde];
    if (Math.hypot(intento.final.x - salida.x, intento.final.y - salida.y) > 0.5) return { ...intento, desde: k };
  }
  return null;
}

/* ------------------------------- los cuadros ------------------------------- */

// Pose entre dos cuadros del motor (van a 120 por segundo): a cualquier velocidad el
// movimiento sale parejo.
function poseEn(cuadros, pos) {
  const i = Math.floor(pos);
  const a = cuadros[i], b = cuadros[Math.min(i + 1, cuadros.length - 1)];
  const f = pos - i;
  return {
    x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    rumbo: a.rumbo + difAngulo(b.rumbo, a.rumbo) * f, delta: a.delta + (b.delta - a.delta) * f,
  };
}

const mismoLugar = (a, b) => a.x === b.x && a.y === b.y && a.rumbo === b.rumbo;
const mismaPose = (a, b) => mismoLugar(a, b) && a.delta === b.delta;

// Una luz que se apaga menos de una décima (12 cuadros del motor) queda prendida: la
// demostración frena a toques y, en un video, ese parpadeo de un cuadro se nota.
function sinParpadeos(prendida) {
  let ultima = -Infinity;
  prendida.forEach((v, i) => {
    if (!v) return;
    if (i - ultima <= 12) prendida.fill(true, ultima, i);
    ultima = i;
  });
  return prendida;
}

// Los cuadros del motor con otra pausa (s) en cada cambio de sentido. La demostración
// espera 1 s para que se lea el paso siguiente, y en el clip ese texto no está.
function conPausa({ cuadros, dt }, pausa) {
  if (pausa === undefined) return cuadros;
  const salida = [];
  for (let i = 0; i < cuadros.length; i++) {
    if (i === 0 || cuadros[i].mov === cuadros[i - 1].mov) { salida.push(cuadros[i]); continue; }
    for (let k = Math.round(pausa / dt); k > 0; k--) salida.push(cuadros[i]);
    while (i + 1 < cuadros.length && mismaPose(cuadros[i + 1], cuadros[i])) i++;
  }
  return salida;
}

// Cuadro del motor en que el auto está parado por empezar el tramo número `k`.
function antesDelTramo(cuadros, tramos, k) {
  let mov = 0, tramo = 0;
  for (let i = 1; i <= k; i++) {
    if (tramos[i].dir === tramos[i - 1].dir) tramo++;
    else { mov++; tramo = 0; }
  }
  return Math.max(0, cuadros.findIndex(c => c.mov === mov && c.tramo === tramo) - 1);
}

// Con balizas en la escena, el reloj del dibujo corre con el clip, de a medio parpadeo
// (420 ms, como en js/dibujo.js): así titilan y los cuadros iguales se siguen agrupando.
const relojBalizas = (nivel, k) => (nivel.obstaculos.some(o => o.balizas) ? Math.floor(k * 1000 / CPS / 420) * 420 : 0);

// Los cuadros de una maniobra, con medio segundo quieto antes y uno después.
function cuadrosDe(nivel, { tramos, datos, contacto, desde: tramoInicial = 0 }, { velocidad = 1, pausa }) {
  const { dt } = datos;
  const cuadros = conPausa(datos, pausa);
  const ultimo = cuadros.length - 1;
  let desde = antesDelTramo(cuadros, tramos, tramoInicial), hasta = ultimo, parada = ultimo;
  while (desde < ultimo && mismaPose(cuadros[desde + 1], cuadros[desde])) desde++;
  while (hasta > 0 && mismaPose(cuadros[hasta - 1], cuadros[ultimo])) hasta--;
  while (parada > 0 && mismoLugar(cuadros[parada - 1], cuadros[ultimo])) parada--;   // después puede enderezar las ruedas
  const freno = sinParpadeos(cuadros.map((c, i) => i > 0 && Math.abs(c.v) < Math.abs(cuadros[i - 1].v) - 1e-6));
  const reversa = sinParpadeos(cuadros.map(c => c.v < -0.02 || c.pedal < 0));
  const segundos = n => n * dt / velocidad;
  const dura = segundos(hasta - desde);
  const total = Math.round((QUIETO_ANTES + dura + QUIETO_DESPUES) * CPS);
  return Array.from({ length: total }, (_, k) => {
    const t = k / CPS - QUIETO_ANTES;
    const pos = limitar(desde + t * velocidad / dt, desde, ultimo);
    const i = Math.floor(pos + 1e-6);
    const est = poseEn(cuadros, pos);
    const tocado = !!contacto && i >= hasta;
    return {
      est,
      cumple: objetivoCumplido(est, nivel),
      quieto: limitar(t - segundos(parada - desde), 0, QUIETO_PARA_GANAR),   // la zona se va llenando de verde, como al ganar
      destello: 0,
      freno: t > 0 && freno[i] && !tocado,          // al tocar el auto se clava: no está frenando
      reversa: t > 0 && reversa[tocado ? hasta : i],   // pero si venía marcha atrás, esa luz queda prendida
      contacto: tocado ? { punto: contacto.punto } : null,
      reloj: tocado ? Math.max(0, t - dura) * 1000 : relojBalizas(nivel, k),   // ms desde el toque: mueve el pulso de la marca roja
      paso: cuadros[Math.max(i, Math.min(desde + 1, ultimo))].mov,   // antes de arrancar, ya es el que viene
    };
  });
}

// El nivel quieto. La meta late como en el juego al empezar el nivel, en vueltas enteras de
// un segundo: empieza y termina apagada, así el clip empalma con los otros y consigo mismo.
function cuadrosQuietos(nivel, segundos, quieta) {
  const { x, y, rumbo, delta = 0 } = nivel.inicio;
  const est = { x, y, rumbo, delta };
  const cuadro = { est, cumple: objetivoCumplido(est, nivel), quieto: 0, destello: 0, freno: false, reversa: false, contacto: null, reloj: 0, paso: 0 };
  const total = Math.round(segundos * CPS), vueltas = quieta ? 0 : Math.round(segundos);
  return Array.from({ length: total }, (_, k) => ({
    ...cuadro, destello: 0.5 - 0.5 * Math.cos(2 * Math.PI * vueltas * k / total), reloj: relojBalizas(nivel, k),
  }));
}

// Los cuadros seguidos iguales se pintan una sola vez.
function agrupar(cuadros) {
  const grupos = [];
  let previo = '';
  for (const c of cuadros) {
    const texto = JSON.stringify(c);
    if (texto === previo) grupos[grupos.length - 1].veces++;
    else grupos.push({ ...c, veces: 1 });
    previo = texto;
  }
  return grupos;
}

/* -------------------------------- el guion -------------------------------- */

const NOMBRES = {
  sedan: 'el sedán', hatch: 'el hatch', suv: 'la SUV', pickup: 'la pickup', utilitario: 'el utilitario',
  cordon: 'el cordón', columna: 'la columna', pared: 'la pared',
};
const nombreDe = o => NOMBRES[o.modelo || o.tipo] || o.modelo || o.tipo;

// Los momentos que sirven para cortar y para ponerle sonido, en segundos del clip.
function momentosDe(nivel, cuadros) {
  const mundo = crearMundo(nivel.obstaculos);
  const en = k => (k < 0 ? null : k / CPS);
  let justo = { d: Infinity };
  cuadros.forEach((c, k) => {
    const h = holgura(c.est, mundo);
    if (h.d < justo.d - 1e-5) justo = { d: h.d, en: k / CPS, contra: nombreDe(h.obstaculo) };
  });
  const toca = en(cuadros.findIndex(c => c.contacto));
  return {
    cambios: cuadros.flatMap((c, k) => (k && c.paso !== cuadros[k - 1].paso ? [k / CPS] : [])),
    toca,
    justo: toca === null ? justo : null,
    gana: en(cuadros.findIndex(c => c.cumple.ok && (nivel.objetivo.tipo === 'salir' || c.quieto > 0))),
  };
}

// En cuántos cuadros el borde de lo que se ve (`visto`) corta el auto: pasa con mucho zoom.
// En los niveles de salir, irse del cuadro después de ganar es a propósito.
export function cuadrosCortados(nivel, cuadros, visto) {
  const salir = nivel.objetivo.tipo === 'salir';
  return cuadros.reduce((n, c) => {
    const { pts, radio } = formaAuto(c.est), r = radio - 0.01;
    const corta = pts.some(p => p.x - r < visto.x1 || p.x + r > visto.x2 || p.y - r < visto.y1 || p.y + r > visto.y2);
    return n + (corta && !(salir && c.cumple.ok) ? c.veces : 0);
  }, 0);
}

// Todo lo que hace falta para pintar una escena: { cuadros, pasos, total, nota, momentos }
// o, si no se puede, { aviso } con el motivo.
export function guionDe(nivel, escena, op = {}) {
  const { crucero, segundos = 4, quieta, entero, original } = op;
  if (escena === 'situacion') {
    const cuadros = cuadrosQuietos(nivel, segundos, quieta);
    return { cuadros: agrupar(cuadros), pasos: null, total: cuadros.length, nota: '', momentos: null };
  }
  const guion = (maniobra, nota, pasos = null) => {
    const cuadros = cuadrosDe(nivel, maniobra, op);
    return { cuadros: agrupar(cuadros), pasos, total: cuadros.length, nota, momentos: momentosDe(nivel, cuadros) };
  };
  if (escena === 'toque') {
    const definido = toqueDefinido(nivel, crucero);
    const intento = definido || armarToque(nivel, crucero);
    if (!intento) return { aviso: 'no encontré un intento que termine tocando algo: definilo en TOQUES (grabar-reel-escenas.js)' };
    const armado = definido ? '' : TOQUES[nivel.id] ? '; armado solo: el de TOQUES ya no toca donde decía' : '; armado solo, a partir de la solución';
    return guion(entero ? { ...intento, desde: 0 } : intento, `toca ${nombreDe(intento.contacto.obstaculo)}${armado}`);
  }
  const sol = SOLUCIONES[nivel.id];
  if (!sol) return { aviso: 'no tiene solución guardada: correr node juego/herramientas/resolver.mjs' };
  const retocada = !original && RETOCADAS[nivel.id];
  let maniobra = retocada ? manejarSolucion(nivel, retocada, crucero) : null;
  if (maniobra && maniobra.movimientos > sol.movimientos) maniobra = null;
  const cambio = retocada && !maniobra ? '; va la guardada: la de RETOCADAS ya no gana' : '';
  if (!maniobra) maniobra = manejarSolucion(nivel, sol.tramos, crucero);
  if (!maniobra) return { aviso: 'la solución guardada ya no llega al objetivo: correr node juego/herramientas/resolver.mjs' };
  const n = maniobra.movimientos;
  return guion(maniobra, `${n} movimiento${n === 1 ? '' : 's'}${cambio}`, escena === 'solucion-con-marcas' ? maniobra.pasos : null);
}
