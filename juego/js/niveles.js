// Niveles del juego (sin DOM). Medidas en metros, Y hacia abajo y las calles en
// vertical, para que la escena llene una pantalla parada. El auto del jugador
// arranca mirando hacia arriba (rumbo −90°), salvo que el nivel diga otra cosa.
//
// Cada nivel define:
//   encuadre   lo que siempre se ve; también es el borde jugable (`limites`)
//   inicio     pose del eje trasero del auto del jugador
//   obstaculos rectángulos redondeados: tocar cualquiera termina el intento
//   objetivo   zona donde tiene que quedar el auto, rumbo, tolerancia y, si hace
//              falta, cómo se nombra el final en «Ver cómo se hace» (`hasta`) y a
//              cuánto del borde se pinta la flecha de salida (`flecha`)
//   decorado   lo que solo se dibuja (veredas, líneas, árboles, entradas de garaje)
//   idea       el truco en una frase, escrito a mano
//   aire       con cuánta luz contra todo se busca la maniobra que se enseña (m);
//              sin esto, la de siempre (3 cm, ver herramientas/resolver.mjs)
//
// Las medidas están al límite a propósito: mover una puede abrir un atajo o dejar
// el nivel sin salida. Antes de tocarlas, `resolver.mjs <nivel>`.

import { rectEjes } from './geometria.js';

const ARRIBA = -Math.PI / 2;
const ABAJO = Math.PI / 2;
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
  rojo: '#c8423b', azul: '#3f66b5', verde: '#4f7d5a', beige: '#cdbb98',
};

// Auto a lo largo de la calle; `yDelantero` es la punta de la trompa.
function autoEstacionado(modelo, cx, yDelantero, color, rumbo = ARRIBA) {
  const m = MODELOS[modelo];
  return {
    tipo: 'auto', modelo, color,
    cx, cy: yDelantero + (rumbo === ARRIBA ? 1 : -1) * m.largo / 2,
    largo: m.largo, ancho: m.ancho, radio: m.radio, ang: rumbo,
  };
}

// Auto cruzado (cochera o estacionado a 90°): `xTrompa` es el borde de adelante.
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

/* --------------------------- lugar en la cuadra --------------------------- */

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
    id: 'cuadra', par: 2,
    nombre: 'Lugar en la cuadra',
    situacion: 'Hay lugar entre dos autos. Estacioná en paralelo, pegado al cordón.',
    meta: 'Dejalo adentro del lugar, derecho y a menos de 45 cm del cordón.',
    idea: 'Pasate hasta quedar al lado del auto de adelante. Atrás, primero todo a la derecha para meter la cola y después todo a la izquierda para enderezar.',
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

/* ------------------------- entraste de contramano ------------------------- */

// Pegar la vuelta en tres tiempos. Entre las dos filas quedan 4 m y el auto mide
// 4,40: cruzado solo entra frente a las entradas de garaje, donde no hay nadie
// estacionado. La trompa va a la de la izquierda (5 m) y la cola a la de la
// derecha (3,5 m); para el otro lado no hay salida.
function nivelVuelta() {
  const garajeIzq = { y1: 3.1, y2: 8.1 }, garajeDer = { y1: 5.6, y2: 9.1 };
  const base = calle();
  const deco = {
    ...base,
    arboles: [{ x: -0.05, y: 1.2, r: 1.0 }, { x: -0.05, y: 10.2, r: 0.9 }, { x: 9.95, y: 2.7, r: 1.0 }, { x: 9.95, y: 11.8, r: 0.95 }],
    flechas: [{ x: 4.95, y: 4.9, rumbo: ABAJO }],
    entradas: [{ x: CORDON_IZQ, ...garajeIzq }, { x: CORDON_DER, ...garajeDer }],
  };
  // Todos miran para abajo: es la mano de la calle.
  const enContra = (modelo, cx, yTrompa, color) => autoEstacionado(modelo, cx, yTrompa, COLORES[color], ABAJO);
  return {
    id: 'vuelta', par: 3, aire: 0.16,
    nombre: 'Entraste de contramano',
    situacion: 'Viene uno de frente y la esquina quedó lejos: pegá la vuelta acá.',
    meta: 'Dejalo entero en el carril, mirando para donde va la flecha.',
    idea: 'Cruzado no entrás, salvo frente a los garajes: la trompa casi hasta el cordón de la izquierda, la cola casi hasta el de enfrente, y en cada cambio de marcha das vuelta todo el volante.',
    encuadre: ENCUADRE_CALLE,
    inicio: { x: 4.95, y: 10.4, rumbo: ARRIBA },
    obstaculos: [
      ...deco.veredas,
      enContra('suv', 4.95, 2.8, 'blanco'),                                    // el que viene de frente
      enContra('sedan', xFilaIzq('sedan'), garajeIzq.y1, 'plata'),
      enContra('hatch', xFilaIzq('hatch'), garajeIzq.y2 + MODELOS.hatch.largo, 'azul'),
      enContra('sedan', xFilaIzq('sedan'), 17.2, 'beige'),
      enContra('sedan', xFilaDer('sedan'), 0.95, 'rojo'),
      enContra('hatch', xFilaDer('hatch'), garajeDer.y1, 'verde'),
      enContra('sedan', xFilaDer('sedan'), garajeDer.y2 + MODELOS.sedan.largo, 'gris'),
      enContra('utilitario', xFilaDer('utilitario'), 18.58, 'negro'),
    ],
    objetivo: {
      tipo: 'salir',
      // El carril pasando los garajes: si empezara antes, el auto arrancaría adentro.
      zona: rectEjes(2.9, garajeIzq.y2, 6.9, 40),
      rumbo: ABAJO, tolAngulo: 6 * GRADOS, ambosSentidos: false,
      hasta: 'hasta quedar derecho en el carril',
    },
    decorado: deco,
  };
}

/* ---------------------------- el lugar justo ---------------------------- */

// Paralelo en un hueco de 5,20 m: el auto más 80 cm. Con 5 cm más ya sale en tres
// movimientos, y con 5,10 pide cinco.
function nivelJusto() {
  // La flecha, atrás del auto: adelante asomaba por debajo de la trompa en cada parada.
  const deco = { ...calle(), flechas: [{ x: 4.95, y: 13.2 }] };
  const yHueco1 = 6.40, yHueco2 = yHueco1 + 5.20;
  const yPickup = yHueco1 - MODELOS.pickup.largo;
  // Las dos filas siguen fuera del encuadre: es el único lugar de la cuadra.
  return {
    id: 'justo', par: 4, aire: 0.09,
    nombre: 'El lugar justo',
    situacion: 'El único lugar de la cuadra mide 80 cm más que tu auto. ¿Entra o no entra?',
    meta: 'Dejalo adentro del lugar, derecho y a menos de 45 cm del cordón.',
    idea: 'Meté la cola bien adentro aunque quedes cruzado y enderezalo de a poquito: para adelante con el volante al cordón, para atrás con el volante a la calle.',
    encuadre: ENCUADRE_CALLE,
    inicio: { x: 5.6, y: 10.3, rumbo: ARRIBA },               // al lado del hueco, para comparar los largos a ojo
    obstaculos: [
      ...deco.veredas,
      autoEstacionado('pickup', xFilaDer('pickup'), yPickup, COLORES.azul),
      autoEstacionado('sedan', xFilaDer('sedan'), yHueco2, COLORES.blanco),
      autoEstacionado('hatch', xFilaDer('hatch'), yPickup - 0.6 - MODELOS.hatch.largo, COLORES.gris),
      autoEstacionado('suv', xFilaDer('suv'), yHueco2 + MODELOS.sedan.largo + 0.6, COLORES.negro),
      ...filaIzquierda([
        ['sedan', -3.5, 'plata'], ['hatch', 1.5, 'beige'], ['suv', 6.1, 'gris'], ['sedan', 11.3, 'verde'], ['hatch', 16.3, 'blanco'],
      ]),
    ],
    objetivo: {
      tipo: 'estacionar',
      zona: rectEjes(CORDON_DER - 2.22, yHueco1, CORDON_DER, yHueco2),
      rumbo: ARRIBA, tolAngulo: 4 * GRADOS, ambosSentidos: false,
    },
    decorado: deco,
  };
}

/* ----------------------------- te encerraron ----------------------------- */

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
    id: 'encerrado', par: 4,
    nombre: 'Te encerraron',
    situacion: 'Te dejaron 40 cm adelante y 40 cm atrás. Salí sin tocar a nadie.',
    meta: 'Sacá el auto entero al carril, mirando para adelante.',
    idea: 'Con 40 cm por lado el auto no sale: se tuerce. Cada ida y cada vuelta con el volante a fondo para el otro lado te deja la trompa un poco más afuera.',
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

/* ------------------------------ te taparon ------------------------------ */

// Estacionado a 90° contra el cordón, con un auto en doble fila atrás y otro
// esperando el lugar: la única salida es por abajo, entre la cola del que tapa y
// la del vecino. La dificultad la maneja el hueco del vecino de arriba: con
// 1,50 m son 4 movimientos; con 1,00, 5, y con 0,80, 6.
function nivelDobleFila() {
  const cordonIzq = 0.30, y0 = 7.3;                           // y0: eje del auto del jugador
  const xTapa = cordonIzq + 2.90;                             // 2,90 m de carril libre
  const xCola = xTapa + MODELOS.hatch.ancho + 1.50;           // 1,50 m de la cola del jugador al que tapa
  const cordonDer = xCola + 4.40 + 0.30;
  // La fila, desde el lugar del jugador: [modelo, color, luz al auto anterior, luz al cordón]
  const fila = [];
  const sumar = (lado, autos) => {
    let y = y0 + lado * 1.76 / 2;
    for (const [modelo, color, luz, alCordon] of autos) {
      const { ancho } = MODELOS[modelo];
      fila.push(autoEnCochera(modelo, cordonDer - alCordon, y + lado * (luz + ancho / 2), COLORES[color]));
      y += lado * (luz + ancho);
    }
  };
  sumar(-1, [['hatch', 'plata', 1.50, 0.30], ['suv', 'verde', 0.75, 0.22], ['sedan', 'rojo', 0.70, 0.28]]);
  sumar(1, [['sedan', 'gris', 0.90, 0.22], ['hatch', 'beige', 0.75, 0.30], ['suv', 'negro', 0.70, 0.22], ['sedan', 'plata', 0.75, 0.25]]);
  const tapa = autoEstacionado('hatch', xTapa + MODELOS.hatch.ancho / 2, y0 + 0.60 - MODELOS.hatch.largo, COLORES.blanco);
  const espera = autoEstacionado('sedan', cordonIzq + 0.30 + MODELOS.sedan.ancho / 2, y0 + 5.20, COLORES.azul);
  const veredas = [
    rectEjes(-8, -30, cordonIzq, 45, { tipo: 'cordon' }),
    rectEjes(cordonDer, -30, 20, 45, { tipo: 'cordon' }),
  ];
  return {
    id: 'doble-fila', par: 4, aire: 0.12,
    nombre: 'Te taparon',
    situacion: 'Te dejaron un auto en doble fila. Y el que espera tu lugar no retrocede.',
    meta: 'Salí al carril, mirando para adelante.',
    idea: 'Si derecho no salís, torcé el auto adentro del lugar: un poquito para atrás a la derecha, un poquito para adelante a la izquierda, y cuando la cola apunta al hueco salís de una.',
    encuadre: { x1: 0, y1: 0, x2: 11.4, y2: 15.2 },
    inicio: { x: xCola + 0.95, y: y0, rumbo: 0 },
    obstaculos: [...veredas, { ...tapa, balizas: true }, { ...espera, balizas: 'derecha' }, ...fila],
    objetivo: {
      tipo: 'salir',
      zona: rectEjes(cordonIzq + 0.06, -20, xTapa - 0.06, 40),
      rumbo: ARRIBA, tolAngulo: 15 * GRADOS, ambosSentidos: false,
      hasta: 'hasta salir al carril',
      flecha: 2.5,   // m desde el borde: más cerca, parado la tapa el tiempo
    },
    decorado: {
      suelo: 'calle',
      cordones: [cordonIzq, cordonDer],
      veredas,
      arboles: [
        { x: -0.62, y: 5.3, r: 0.88 }, { x: -0.60, y: 11.5, r: 0.85 },
        { x: cordonDer + 1.02, y: 3.0, r: 1.0 }, { x: cordonDer + 0.92, y: 8.5, r: 0.9 }, { x: cordonDer + 1.02, y: 13.9, r: 1.0 },
      ],
      flechas: [],
    },
  };
}

/* --------------------------- el portón de casa --------------------------- */

// Pasaje con autos enfrente y un portón de 2,40 m entre pilares. De trompa la cola
// corta camino y se come el pilar (cinco movimientos o más); de cola entra en cuatro,
// usando el hueco que hay enfrente para la trompa.
function nivelPorton() {
  const cordonEnfrente = 0.50, costadoFila = 0.10;            // los de enfrente, con dos ruedas sobre la vereda
  const xCordon = costadoFila + MODELOS.suv.ancho + 3.30;     // 3,30 m libres: con 3,35 ya se puede en dos
  const xFrente = xCordon + 0.80;                             // línea del frente de las casas
  const xFondo = xFrente + 5.10;
  const y0 = 7.60;                                            // eje del portón
  const yArriba = y0 - 1.50, yAbajo = y0 + 1.50;              // garaje de 3 m de ancho
  const x2 = xFondo + 0.10, alto = x2 / 0.75, lejos = x2 + 6;
  const enfrente = (modelo, yTrompa, color) => autoEstacionado(modelo, costadoFila + MODELOS[modelo].ancho / 2, yTrompa, COLORES[color]);
  const yCola = y0 - 2.75, ySigue = yCola + 2.70;             // el hueco de enfrente
  const pared = (x1, y1, xb, yb) => rectEjes(x1, y1, xb, yb, { tipo: 'pared' });
  const pilar = y1 => rectEjes(xFrente - 0.05, y1, xFrente + 0.20, y1 + 0.40, { tipo: 'columna', nombre: 'el pilar' });
  const bajada = { y1: y0 - 1.70, y2: y0 + 1.70 };            // cordón rebajado frente al portón
  const veredaEnfrente = rectEjes(-8, -30, cordonEnfrente, 45, { tipo: 'cordon' });
  return {
    id: 'porton', par: 4, aire: 0.11,
    nombre: 'El portón de casa',
    situacion: 'Llegaste a casa: calle angosta y autos enfrente. Guardá el auto.',
    meta: 'Pasá el portón y dejalo adentro, derecho. De trompa o de cola.',
    idea: 'No lo encares de trompa: pasate y entrá de cola. Cuando el pilar no te deje seguir, meté la trompa en el hueco de enfrente y terminá de doblar para atrás.',
    encuadre: { x1: 0, y1: 0, x2, y2: alto },
    inicio: { x: 3.97, y: alto - 0.41 - 0.95, rumbo: ARRIBA },
    obstaculos: [
      veredaEnfrente,
      rectEjes(xCordon, -30, xFrente, bajada.y1, { tipo: 'cordon' }),
      rectEjes(xCordon, bajada.y2, xFrente, 45, { tipo: 'cordon' }),
      pared(xFrente, yArriba - 0.20, xFondo + 0.20, yArriba), // medianeras
      pared(xFrente, yAbajo, xFondo + 0.20, yAbajo + 0.20),
      pared(xFondo, yArriba, xFondo + 0.20, yAbajo),          // fondo del garaje
      pared(xFrente, -30, xFrente + 0.20, yArriba - 0.20),    // frentes
      pared(xFrente, yAbajo + 0.20, xFrente + 0.20, 45),
      pilar(y0 - 1.20 - 0.40), pilar(y0 + 1.20),              // portón de 2,40 m
      enfrente('sedan', yCola - MODELOS.suv.largo - 0.7 - MODELOS.sedan.largo, 'blanco'),
      enfrente('suv', yCola - MODELOS.suv.largo, 'gris'),
      enfrente('hatch', ySigue, 'azul'),
      enfrente('sedan', ySigue + MODELOS.hatch.largo + 0.75, 'beige'),
    ],
    objetivo: {
      tipo: 'estacionar',
      zona: rectEjes(xFrente + 0.24, yArriba, xFondo, yAbajo),
      rumbo: 0, tolAngulo: 5 * GRADOS, ambosSentidos: true,
    },
    decorado: {
      suelo: 'calle',
      cordones: [cordonEnfrente, { x: xCordon, y1: -30, y2: bajada.y1 }, { x: xCordon, y1: bajada.y2, y2: 45 }],
      pisos: [
        { x1: xCordon, y1: bajada.y1, x2: xFrente, y2: bajada.y2, color: 'bajada' },
        { x1: xFrente, y1: yArriba, x2: xFondo, y2: yAbajo, color: 'piso' },
      ],
      // Del lado de la casa, vereda y patio van juntos: los separa el muro.
      veredas: [
        veredaEnfrente, rectEjes(xCordon, -30, lejos, bajada.y1), rectEjes(xCordon, bajada.y2, lejos, 45),
        rectEjes(xFondo + 0.20, bajada.y1, lejos, bajada.y2),
      ],
      arboles: [
        { x: xFrente + 1.45, y: 1.9, r: 0.90 }, { x: xFrente + 3.55, y: 4.1, r: 1.10 },
        { x: xFrente + 1.55, y: 11.3, r: 1.00 }, { x: xFrente + 3.85, y: 13.2, r: 1.15 },
      ],
      flechas: [{ x: 3.97, y: 3.7 }],   // en la línea del auto: cuando para encima, la tapa entera
    },
  };
}

/* --------------------------- la última cochera --------------------------- */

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
    id: 'cochera', par: 6,
    nombre: 'La última cochera',
    situacion: 'Es la última del pasillo: pared al fondo, una columna y la camioneta del vecino.',
    meta: 'Dejalo adentro de las líneas y derecho. De trompa o de cola.',
    idea: 'Como no te podés pasar, entrá de cola: primero das la vuelta en el pasillo, de a poco, y recién con la cola apuntando a la cochera vas para atrás.',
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

/* ------------------------------------------------------------------------- */

export function completarNivel(n) {
  return { ...n, limites: limitesDe(n.encuadre) };
}

// En orden de dificultad (medida: cuántas veces sale la maniobra con errores de
// centímetros). El número es solo el lugar en la lista: lo que no cambia es el `id`,
// que usan la dirección, los récords y la medición.
export const NIVELES = [
  nivelCuadra(), nivelVuelta(), nivelJusto(), nivelPorton(), nivelDobleFila(), nivelEncerrado(), crearNivelCochera(),
].map((n, i) => completarNivel({ ...n, numero: i + 1 }));

// Los links por número («#/3», «?n=3») son de cuando había tres niveles: siguen
// llevando a esos tres, aunque hoy estén en otro lugar de la lista.
const POR_NUMERO = { 1: 'cuadra', 2: 'encerrado', 3: 'cochera' };

// Busca por el nombre corto («encerrado») o por el número de los links viejos.
export function nivelPorClave(clave) {
  if (clave === null || clave === undefined) return null;
  const k = String(clave).trim().toLowerCase();
  const id = POR_NUMERO[k] || k;
  return NIVELES.find(n => n.id === id) || null;
}

// Ruta del nivel: «#/encerrado»; también «?n=encerrado» (por si un acortador
// pierde el fragmento). Devuelve el nivel o null (menú). «#/» es siempre el
// menú: ahí va «Niveles», y la dirección puede seguir trayendo el ?n= del link.
export function nivelDeRuta(hash, search = '') {
  const h = String(hash || '').replace(/^#\/?/, '').split(/[/?]/)[0];
  const porHash = nivelPorClave(h || null);
  if (porHash || hash === '#/') return porHash;
  const n = new URLSearchParams(search).get('n');
  return nivelPorClave(n);
}

export function rutaDe(nivel) {
  return `#/${nivel.id}`;
}
