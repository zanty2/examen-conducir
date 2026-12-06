// Niveles del prototipo (sin DOM). Medidas en metros, Y hacia abajo y las
// calles en vertical, para que la escena llene una pantalla parada. El auto
// del jugador arranca mirando hacia arriba (rumbo −90°).
//
// Cada nivel define:
//   encuadre   lo que siempre se ve; también es el borde jugable (`limites`)
//   inicio     pose del eje trasero del auto del jugador
//   obstaculos rectángulos redondeados: tocar cualquiera termina el intento
//   objetivo   zona donde tiene que quedar el auto, rumbo y tolerancia
//   decorado   lo que solo se dibuja (veredas, líneas, árboles)

import { rectEjes } from './geometria.js';

const ARRIBA = -Math.PI / 2;
const GRADOS = Math.PI / 180;

export const MODELOS = {
  sedan: { largo: 4.40, ancho: 1.76, radio: 0.28 },
  hatch: { largo: 3.95, ancho: 1.72, radio: 0.30 },
  suv: { largo: 4.55, ancho: 1.85, radio: 0.26 },
  pickup: { largo: 5.33, ancho: 1.86, radio: 0.22 },
  utilitario: { largo: 4.28, ancho: 1.83, radio: 0.24 },
};

export const COLORES = {
  blanco: '#eef0f2', plata: '#b9c0c8', gris: '#6b737c', negro: '#2a2e33',
  rojo: '#c8423b', azul: '#3f66b5', verde: '#4f7d5a', beige: '#cdbb98', amarillo: '#e0b23c',
};

// Auto estacionado mirando hacia arriba; `yDelantero` es la punta de la trompa.
function autoEstacionado(modelo, cx, yDelantero, color) {
  const m = MODELOS[modelo];
  return {
    tipo: 'auto', modelo, color,
    cx, cy: yDelantero + m.largo / 2,
    largo: m.largo, ancho: m.ancho, radio: m.radio, ang: ARRIBA,
  };
}

// Auto cruzado (cochera): `xTrompa` es el borde del lado de la pared.
function autoEnCochera(modelo, xTrompa, cy, color) {
  const m = MODELOS[modelo];
  return { tipo: 'auto', modelo, color, cx: xTrompa - m.largo / 2, cy, largo: m.largo, ancho: m.ancho, radio: m.radio, ang: 0 };
}

function limitesDe(e) {
  const g = 6;
  return [
    rectEjes(e.x1 - g, e.y1 - g, e.x2 + g, e.y1, { tipo: 'limite' }),
    rectEjes(e.x1 - g, e.y2, e.x2 + g, e.y2 + g, { tipo: 'limite' }),
    rectEjes(e.x1 - g, e.y1, e.x1, e.y2, { tipo: 'limite' }),
    rectEjes(e.x2, e.y1, e.x2 + g, e.y2, { tipo: 'limite' }),
  ];
}

/* ------------------------------- la calle ------------------------------- */

// Calle de una mano con autos de los dos lados. Cordones en x = 0,9 y 9,0:
// 8,1 m entre cordones, como muchas calles porteñas.
const CORDON_IZQ = 0.9;
const CORDON_DER = 9.0;
const ENCUADRE_CALLE = { x1: -0.6, y1: 0, x2: 10.5, y2: 14.8 };

function xFilaIzq(modelo, luz = 0.22) { return CORDON_IZQ + luz + MODELOS[modelo].ancho / 2; }
function xFilaDer(modelo, luz = 0.22) { return CORDON_DER - luz - MODELOS[modelo].ancho / 2; }

function filaIzquierda(autos) {
  return autos.map(([modelo, yDel, color]) => autoEstacionado(modelo, xFilaIzq(modelo), yDel, COLORES[color]));
}

function calle() {
  const veredaIzq = rectEjes(-8, -30, CORDON_IZQ, 45, { tipo: 'cordon' });
  const veredaDer = rectEjes(CORDON_DER, -30, 17, 45, { tipo: 'cordon' });
  return {
    suelo: 'calle',
    cordones: [CORDON_IZQ, CORDON_DER],
    veredas: [veredaIzq, veredaDer],
    arboles: [
      { x: -0.05, y: 2.2, r: 0.9 }, { x: -0.05, y: 9.6, r: 1.0 },
      { x: 9.95, y: 0.6, r: 0.95 }, { x: 9.95, y: 7.9, r: 0.85 }, { x: 9.95, y: 14.2, r: 1.0 },
    ],
    flechas: [{ x: 4.95, y: 3.2 }],
  };
}

/* -------------------------------- nivel 1 -------------------------------- */

function nivelCuadra() {
  const deco = calle();
  const A = autoEstacionado('hatch', xFilaDer('hatch'), 1.95, COLORES.rojo);       // adelante del hueco
  const B = autoEstacionado('sedan', xFilaDer('sedan'), 12.35, COLORES.plata);    // atrás del hueco
  const R0 = autoEstacionado('suv', xFilaDer('suv'), -3.4, COLORES.negro);
  const izquierda = filaIzquierda([
    ['sedan', -2.0, 'blanco'], ['suv', 3.3, 'gris'], ['hatch', 8.7, 'azul'], ['sedan', 13.5, 'beige'],
  ]);
  const yHueco1 = A.cy + A.largo / 2;   // 5,90: cola del auto de adelante
  const yHueco2 = B.cy - B.largo / 2;   // 12,35: trompa del auto de atrás
  return {
    id: 'cuadra', numero: 1, par: 2,
    nombre: 'Lugar en la cuadra',
    situacion: 'Hay lugar entre dos autos. Estacioná en paralelo, pegado al cordón.',
    meta: 'Dejalo adentro del lugar, derecho y a menos de 45 cm del cordón.',
    encuadre: ENCUADRE_CALLE,
    inicio: { x: 5.6, y: 13.65, rumbo: ARRIBA },
    obstaculos: [...deco.veredas, A, B, R0, ...izquierda],
    objetivo: {
      tipo: 'estacionar',
      zona: rectEjes(CORDON_DER - 2.22, yHueco1, CORDON_DER, yHueco2),
      rumbo: ARRIBA, tolAngulo: 6 * GRADOS, ambosSentidos: false,
    },
    decorado: deco,
  };
}

/* -------------------------------- nivel 2 -------------------------------- */

function nivelEncerrado() {
  const deco = { ...calle(), flechas: [] };   // la flecha de salida ya marca el sentido
  const luz = 0.40;
  const yPropioDel = 6.0, largoPropio = 4.40;
  const pickup = autoEstacionado('pickup', xFilaDer('pickup'), yPropioDel - luz - MODELOS.pickup.largo, COLORES.blanco);
  const suv = autoEstacionado('suv', xFilaDer('suv'), yPropioDel + largoPropio + luz, COLORES.negro);
  const izquierda = filaIzquierda([
    ['hatch', -1.6, 'verde'], ['sedan', 3.0, 'plata'], ['utilitario', 8.3, 'blanco'], ['sedan', 13.4, 'rojo'],
  ]);
  const xPropio = CORDON_DER - 0.20 - 0.88;
  return {
    id: 'encerrado', numero: 2, par: 4,
    nombre: 'Te encerraron',
    situacion: 'Te dejaron 40 cm adelante y 40 cm atrás. Salí sin tocar a nadie.',
    meta: 'Sacá el auto entero al carril, mirando para adelante.',
    encuadre: ENCUADRE_CALLE,
    inicio: { x: xPropio, y: yPropioDel + largoPropio - 0.95, rumbo: ARRIBA },
    obstaculos: [...deco.veredas, pickup, suv, ...izquierda],
    objetivo: {
      tipo: 'salir',
      // El carril libre entre las dos filas de autos estacionados.
      zona: rectEjes(3.0, -20, 7.0, 40),
      rumbo: ARRIBA, tolAngulo: 15 * GRADOS, ambosSentidos: false,
    },
    decorado: deco,
  };
}

/* -------------------------------- nivel 3 -------------------------------- */

// Subsuelo de edificio: pasillo sin salida a la izquierda y cocheras en
// batería a la derecha, con una columna de 50 cm cada dos cocheras, en la boca.
// La del jugador es la última: arriba tiene la pared del fondo (no hay lugar
// para pasarse y entrar de cola) y abajo una columna y la camioneta del vecino.
// Parámetros (m): `pasillo` ancho del pasillo, `paso` ancho entre líneas,
// `luzPared` de la línea de la cochera a la pared del fondo, `invade` cuánto
// entra la camioneta en la cochera del jugador, `fondo` largo de las cocheras.
export function crearNivelCochera({ pasillo = 5.0, paso = 2.4, luzPared = 0.10, invade = -0.05, fondo = 5.2 } = {}) {
  const x2 = pasillo;
  const xFondo = x2 + fondo;
  const yPared = 0.6;                              // cara de la pared del fondo
  const y0 = yPared + luzPared;                    // línea de arriba de la cochera del jugador
  const lineas = [0, 1, 2, 3, 4, 5, 6].map(k => y0 + k * paso);
  const columnas = [1, 3, 5].map(k => y0 + k * paso)
    .map(y => rectEjes(x2, y - 0.25, x2 + 0.5, y + 0.25, { tipo: 'columna' }));
  const ySuv = y0 + paso - invade;                 // borde de arriba de la camioneta
  const autos = [
    autoEnCochera('suv', xFondo - 0.04, ySuv + MODELOS.suv.ancho / 2, COLORES.negro),
    autoEnCochera('sedan', xFondo - 0.15, y0 + 2.5 * paso, COLORES.plata),
    autoEnCochera('hatch', xFondo - 0.30, y0 + 3.5 * paso, COLORES.azul),
    autoEnCochera('utilitario', xFondo - 0.20, y0 + 4.5 * paso, COLORES.blanco),
    autoEnCochera('sedan', xFondo - 0.15, y0 + 5.5 * paso, COLORES.rojo),
  ];
  const ancho = xFondo + 0.8;
  const encuadre = { x1: -0.4, y1: yPared - 0.4, x2: xFondo + 0.4, y2: yPared - 0.4 + ancho / 0.75 };
  const boca = (y0 + paso - 0.25) - yPared;
  return {
    id: 'cochera', numero: 3, par: 6,
    nombre: 'La última cochera',
    situacion: 'Es la última del pasillo: pared al fondo, una columna y la camioneta del vecino.',
    meta: 'Dejalo adentro de las líneas y derecho. De trompa o de cola.',
    encuadre,
    inicio: { x: pasillo / 2 + 0.1, y: encuadre.y2 - 1.15, rumbo: ARRIBA },
    obstaculos: [
      rectEjes(-6, -10, 0, 40, { tipo: 'pared' }),
      rectEjes(xFondo, -10, xFondo + 6, 40, { tipo: 'pared' }),
      rectEjes(-6, -10, xFondo + 6, yPared, { tipo: 'pared' }),
      ...columnas, ...autos,
    ],
    objetivo: {
      tipo: 'estacionar',
      zona: rectEjes(x2 + 0.05, y0, xFondo, y0 + paso),
      rumbo: 0, tolAngulo: 4 * GRADOS, ambosSentidos: true,
    },
    decorado: { suelo: 'cochera', pasillo: { x1: 0, x2 }, fondo: xFondo, lineas, numeros: [{ y: y0 + paso / 2, texto: '14' }] },
    medidas: { pasillo, boca, paso, luzPared },
  };
}


/* -------------------------- playas de estacionamiento -------------------------- */

// Auto estacionado en cualquier ángulo (`ang` = hacia dónde mira la trompa).
function autoEn(modelo, cx, cy, ang, color) {
  const m = MODELOS[modelo];
  return { tipo: 'auto', modelo, color, cx, cy, largo: m.largo, ancho: m.ancho, radio: m.radio, ang };
}

// Playa de supermercado con lugares a 45°: pasillo de 5 m a la izquierda y
// los lugares a la derecha, inclinados hacia atrás. Es la maniobra «oblicuo a
// 45°» del examen: se pasa el lugar y se entra marcha atrás.
function nivelDiagonal() {
  const boca = 5.0;                         // borde del pasillo
  const largoLinea = 7.6;                   // largo de cada línea, a 45°
  const s45 = Math.SQRT1_2;
  const fondo = boca + largoLinea * s45;    // cordón del fondo (10,37)
  const paso = 2.6 / s45;                   // 3,68 entre líneas sobre el borde del pasillo
  const y0 = -1.2;
  const ys = [0, 1, 2, 3, 4].map(k => y0 + k * paso);
  const lineas = ys.map(y => ({ x1: boca, y1: y, x2: fondo, y2: y + largoLinea * s45 }));
  // Centro de cada lugar (paralelogramo entre dos líneas), sobre su eje a 45°.
  const centro = (k, hondo = 0) => ({ x: (boca + fondo) / 2 + hondo * s45, y: ys[k] + paso / 2 + (fondo - boca) / 2 + hondo * s45 });
  const ADENTRO = Math.PI / 4, AFUERA = -3 * Math.PI / 4;
  const c0 = centro(0, 0.25), c2 = centro(2, 0.3), c3 = centro(3, 0.2);
  const autos = [
    autoEn('suv', c0.x, c0.y, ADENTRO, COLORES.rojo),
    autoEn('sedan', c2.x, c2.y, AFUERA, COLORES.blanco),
    autoEn('hatch', c3.x, c3.y, ADENTRO, COLORES.amarillo),
  ];
  const cZona = centro(1);
  const ancho = 11.6;
  const encuadre = { x1: -0.6, y1: -2.4, x2: 11.0, y2: -2.4 + ancho / 0.75 };
  return {
    id: 'diagonal', par: 2,
    nombre: 'Lugar en diagonal',
    situacion: 'Lugares a 45° en una playa. Entrá marcha atrás, como en el examen.',
    meta: 'Dejalo adentro de las líneas, derecho y con la trompa hacia el pasillo.',
    encuadre,
    inicio: { x: 2.4, y: encuadre.y2 - 1.3, rumbo: ARRIBA },
    obstaculos: [
      rectEjes(-8, -30, 0, 45, { tipo: 'cordon' }),
      rectEjes(fondo, -30, fondo + 8, 45, { tipo: 'cordon' }),
      ...autos,
    ],
    objetivo: {
      tipo: 'estacionar',
      zona: { cx: cZona.x, cy: cZona.y, largo: 5.0, ancho: 2.45, ang: ADENTRO, radio: 0 },
      rumbo: AFUERA, tolAngulo: 7 * GRADOS, ambosSentidos: false,
    },
    decorado: {
      suelo: 'playa',
      pasillo: { x1: 0, x2: boca },
      veredas: [rectEjes(-8, -30, 0, 45), rectEjes(fondo, -30, fondo + 8, 45)],
      cordones: [0, fondo],
      lineas,
      bocaLinea: null,
      arboles: [{ x: -0.35, y: 1.5, r: 0.8 }, { x: -0.35, y: 9.0, r: 0.9 }, { x: fondo + 0.55, y: 4.5, r: 0.85 }],
      flechas: [{ x: 2.5, y: 4.2 }],
    },
  };
}

// Playa con lugares a 90°: pasillo de 6 m y lugares de 2,6 × 5,2 m con autos
// a los dos lados del libre. Es la maniobra «perpendicular» del examen: de culata.
function nivelBateria() {
  const boca = 6.0, fondo = 11.2, paso = 2.6, y0 = 0.4;
  const ys = [0, 1, 2, 3, 4, 5, 6].map(k => y0 + k * paso);
  const lineas = ys.map(y => ({ x1: boca, y1: y, x2: fondo, y2: y }));
  const centroY = k => ys[k] + paso / 2;
  const autos = [
    autoEnCochera('sedan', fondo - 0.25, centroY(0), COLORES.verde),
    autoEn('hatch', boca + 0.25 + MODELOS.hatch.largo / 2 + 0.3, centroY(1) + 0.08, Math.PI, COLORES.plata),
    autoEnCochera('suv', fondo - 0.2, centroY(3) - 0.1, COLORES.negro),
    autoEnCochera('sedan', fondo - 0.3, centroY(4), COLORES.beige),
    autoEn('hatch', boca + 0.4 + MODELOS.hatch.largo / 2, centroY(5), Math.PI, COLORES.rojo),
  ];
  const encuadre = { x1: -0.4, y1: -0.5, x2: 11.6, y2: -0.5 + 12 / 0.75 };
  return {
    id: 'bateria', par: 2,
    nombre: 'Lugar en batería',
    situacion: 'Un lugar libre entre dos autos, a 90°. Entrá de culata, como en el examen.',
    meta: 'Dejalo adentro de las líneas, derecho y con la trompa hacia el pasillo.',
    encuadre,
    inicio: { x: 3.0, y: encuadre.y2 - 1.4, rumbo: ARRIBA },
    obstaculos: [
      rectEjes(-8, -30, 0, 45, { tipo: 'cordon' }),
      rectEjes(fondo, -30, fondo + 8, 45, { tipo: 'cordon' }),
      ...autos,
    ],
    objetivo: {
      tipo: 'estacionar',
      zona: rectEjes(boca, ys[2] + 0.05, fondo, ys[3] - 0.05),
      rumbo: Math.PI, tolAngulo: 6 * GRADOS, ambosSentidos: false,
    },
    decorado: {
      suelo: 'playa',
      pasillo: { x1: 0, x2: boca },
      veredas: [rectEjes(-8, -30, 0, 45), rectEjes(fondo, -30, fondo + 8, 45)],
      cordones: [0, fondo],
      lineas,
      arboles: [{ x: -0.3, y: 3.0, r: 0.85 }, { x: -0.3, y: 11.5, r: 0.95 }, { x: fondo + 0.5, y: 7.0, r: 0.8 }],
      flechas: [{ x: 3.0, y: 5.0 }],
    },
  };
}

/* ------------------------------------------------------------------------- */

export function completarNivel(n) {
  return { ...n, limites: limitesDe(n.encuadre) };
}

// Orden de dificultad (movimientos mínimos y precisión): las tres maniobras
// del examen primero y después las situaciones de la calle.
export const NIVELES = [nivelDiagonal(), nivelBateria(), nivelCuadra(), nivelEncerrado(), crearNivelCochera()]
  .map((n, i) => completarNivel({ ...n, numero: i + 1 }));

// Acepta el número («2») o el nombre corto («encerrado»).
export function nivelPorClave(clave) {
  if (clave === null || clave === undefined) return null;
  const k = String(clave).trim().toLowerCase();
  return NIVELES.find(n => String(n.numero) === k || n.id === k) || null;
}

// Ruta del nivel: «#/2» o «#/encerrado»; también «?n=2» (por si un acortador
// pierde el fragmento). Devuelve el nivel o null (menú).
export function nivelDeRuta(hash, search = '') {
  const h = String(hash || '').replace(/^#\/?/, '').split(/[/?]/)[0];
  const porHash = nivelPorClave(h || null);
  if (porHash) return porHash;
  const n = new URLSearchParams(search).get('n');
  return nivelPorClave(n);
}

export function rutaDe(nivel) {
  return `#/${nivel.id}`;
}
