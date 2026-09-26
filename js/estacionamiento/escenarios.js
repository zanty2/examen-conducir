// Escenarios del simulador: geometría del mundo, obstáculos, espacio
// objetivo, pose inicial y fases del modo guiado.
//
// Módulo puro (sin DOM). Las marcas de giro no son números mágicos: se
// calculan con el radio de giro real del auto (distEjes / tan(deltaMax)),
// así la guía es geométricamente correcta y los tests pueden verificarla
// manejando el auto con las mismas instrucciones que ve el usuario.

import { CONFIG } from './config.js';
import { esquinasAuto, difAngulo } from './fisica.js';

const A90 = Math.PI / 2;
const A45 = Math.PI / 4;
const RAD = g => g * Math.PI / 180;

// Radio de giro del eje trasero con el volante a fondo.
const R_GIRO = CONFIG.auto.distEjes / Math.tan(CONFIG.fisica.deltaMax);

function autoRect(cx, cy, ang) {
  return { cx, cy, largo: CONFIG.auto.largo, ancho: CONFIG.auto.ancho, ang, tipo: 'auto' };
}

function veredaRect(x, y, ancho, alto) {
  return { cx: x + ancho / 2, cy: y + alto / 2, largo: ancho, ancho: alto, ang: 0, tipo: 'vereda' };
}

// En batería, "volver a empezar" es avanzar derecho por el carril, fuera de
// las bahías y antes de la marca. El arco normal del giro nunca lo cumple:
// va marcha atrás.
function deVueltaAlCarrilBateria(marcaX, bocaY) {
  return (est, cfg = CONFIG) => est.v > 0.15 && est.x < marcaX - 0.3
    && Math.abs(difAngulo(est.rumbo, 0)) < RAD(10)
    && esquinasAuto(est, cfg).every(p => p.y < bocaY);
}

/* ============================== PARALELO ============================== */

function crearParalelo() {
  const mundo = { ancho: 26, alto: 13 };
  const cordonSup = 2, cordonInf = 10.4;
  const filaY = cordonInf - 0.3 - CONFIG.auto.ancho / 2; // 9.2: fila de estacionados
  const autoB = autoRect(5.0, filaY, 0);   // detrás del espacio
  const autoA = autoRect(16.0, filaY, 0);  // adelante del espacio
  const autoC = autoRect(20.7, filaY, 0);  // decorativo
  const colaA = autoA.cx - CONFIG.auto.largo / 2;      // 13.8
  const trompaB = autoB.cx + CONFIG.auto.largo / 2;    // 7.7

  const objetivo = {
    cx: (trompaB + colaA) / 2, cy: filaY,
    largo: colaA - trompaB - 0.5, ancho: 2.0, ang: 0,
  };

  // Pose de referencia "en paralelo al auto A": colas alineadas, ~0,7 m de luz.
  const fantasma = {
    x: colaA + CONFIG.auto.voladizoTras,
    y: autoA.cy - CONFIG.auto.ancho - 0.7,
    rumbo: 0,
  };
  const marcaX = colaA + 0.2; // eje trasero a la altura de la cola de A

  return {
    id: 'paralelo',
    nombre: 'Paralelo al cordón',
    descripcion: 'Retroceder al espacio entre dos autos junto al cordón.',
    mundo,
    inicio: { x: 2.4, y: fantasma.y, rumbo: 0 },
    objetivo,
    tolAngulo: CONFIG.evaluacion.tolAnguloParalelo,
    permitirInvertido: false,
    obstaculos: [autoB, autoA, autoC],
    veredas: [veredaRect(0, 0, mundo.ancho, cordonSup), veredaRect(0, cordonInf, mundo.ancho, mundo.alto - cordonInf)],
    decorado: {
      cordones: [
        { x1: 0, y1: cordonSup, x2: mundo.ancho, y2: cordonSup },
        { x1: 0, y1: cordonInf, x2: mundo.ancho, y2: cordonInf },
      ],
      // Calle de una mano: sin línea central, así el auto no pisa un carril
      // contrario y las dos variantes (→ y ←) son correctas. La flecha se
      // espeja con la escena y siempre acompaña el avance del auto.
      lineas: [],
      sentido: { x: 3, y: 4.2 },
    },
    marca: { x: marcaX, y1: 6.0, y2: cordonInf, faseGiro: 2, tolPronto: 0.8, tolTarde: 1.0 },
    // Desde el giro en adelante el auto solo retrocede: si el eje trasero
    // vuelve a pasar la marca hacia adelante, salió a realinearse.
    deVueltaAlCarril: est => est.x > marcaX + 0.3,
    guia: [
      {
        texto: 'Alineá las colas con el auto de adelante y frená a 0,5–0,7 m.',
        hecho: est => est.x >= fantasma.x - 0.08 && Math.abs(est.y - fantasma.y) < 0.20 && Math.abs(difAngulo(est.rumbo, 0)) < RAD(10),
        dibujo: { fantasma },
        receta: { avanzar: true },
      },
      {
        texto: 'Retrocedé recto hasta que tu eje trasero llegue a la línea amarilla.',
        hecho: est => est.x <= marcaX,
        dibujo: { marca: true },
        receta: { atras: true, enderezar: true },
      },
      {
        texto: 'Girá a fondo hacia el cordón y retrocedé hasta quedar a 35°–45°.',
        hecho: est => est.rumbo <= -RAD(35),
        dibujo: { marca: true },
        receta: { atras: true, der: true, vMax: 1.4 },
      },
      {
        texto: 'Enderezá y retrocedé hasta que tu trompa pase la cola del auto de adelante.',
        hecho: (est, cfg) => {
          const e = esquinasAuto(est, cfg);
          return Math.max(e[0].x, e[1].x) <= colaA + 0.2;
        },
        dibujo: { lineaX: colaA },
        receta: { atras: true, enderezar: true },
      },
      {
        texto: 'Contravolante a fondo hacia la calle y retrocedé hasta quedar paralelo.',
        hecho: est => est.rumbo >= -RAD(6),
        dibujo: {},
        receta: { atras: true, izq: true, vMax: 1.4 },
      },
      {
        texto: 'Enderezá, centrate en el espacio y frená.',
        hecho: () => false, // la cierra la evaluación
        dibujo: {},
        receta: { final: true },
      },
    ],
    refs: { autoA, autoB, colaA, fantasma },
  };
}

/* =========================== PERPENDICULAR ============================ */

function crearPerpendicular() {
  const mundo = { ancho: 24, alto: 14 };
  const cordonSup = 1.6;
  const bocaY = 8.0;            // boca de las bahías
  const fondoY = 13.2;          // cordón del fondo
  const anchoBahia = 2.8;
  const bordes = [3.0, 5.8, 8.6, 11.4, 14.2, 17.0, 19.8];
  const objetivoIdx = 2;        // bahía 8.6–11.4
  const cxObjetivo = (bordes[objetivoIdx] + bordes[objetivoIdx + 1]) / 2; // 10.0

  const profundidad = fondoY - bocaY; // 5.2
  const autosCy = bocaY + profundidad / 2;
  const obstaculos = [];
  for (let i = 0; i < bordes.length - 1; i++) {
    if (i === objetivoIdx) continue;
    // -A90: estacionados de cola, con la trompa hacia el pasillo (como enseña la guía)
    obstaculos.push(autoRect((bordes[i] + bordes[i + 1]) / 2, autosCy, -A90));
  }

  const objetivo = { cx: cxObjetivo, cy: autosCy, largo: profundidad - 0.4, ancho: anchoBahia - 0.4, ang: A90 };

  // La maniobra se enseña MARCHA ATRÁS, como en las autoescuelas: se pasa de
  // largo el espacio y la cola entra con un cuarto de círculo en reversa.
  // El arco del eje trasero con volante a fondo termina en el centro de la
  // bahía si se arranca con el eje trasero R_GIRO más allá del centro.
  // Pose final: cola al fondo, trompa hacia el pasillo (rumbo −90°).
  const rearFinalY = autosCy + (CONFIG.auto.largo / 2 - CONFIG.auto.voladizoTras); // 12.0
  const carrilY = 4.2;
  // 0,3 m de anticipación compensan el frenado entre "llegar a la marca" y
  // empezar a retroceder; el desvío restante se corrige en la entrada
  // "apuntando al centro" (fase 3).
  const marcaX = cxObjetivo + R_GIRO - 0.3;

  return {
    id: 'perpendicular',
    nombre: 'Perpendicular (90°)',
    descripcion: 'Entrar marcha atrás a una bahía en batería a 90°.',
    mundo,
    inicio: { x: 2.0, y: carrilY, rumbo: 0 },
    objetivo,
    tolAngulo: CONFIG.evaluacion.tolAnguloBateria,
    permitirInvertido: true, // entrar de frente también es una posición final válida
    obstaculos,
    veredas: [veredaRect(0, 0, mundo.ancho, cordonSup), veredaRect(0, fondoY, mundo.ancho, mundo.alto - fondoY)],
    decorado: {
      cordones: [
        { x1: 0, y1: cordonSup, x2: mundo.ancho, y2: cordonSup },
        { x1: 0, y1: fondoY, x2: mundo.ancho, y2: fondoY },
      ],
      lineas: bordes.map(x => ({ x1: x, y1: bocaY, x2: x, y2: fondoY, tipo: 'bahia' })),
      sentido: { x: 3, y: 2.9 },
    },
    marca: { x: marcaX, y1: 3.0, y2: bocaY, faseGiro: 1, tolPronto: 0.8, tolTarde: 1.0 },
    deVueltaAlCarril: deVueltaAlCarrilBateria(marcaX, bocaY),
    guia: [
      {
        texto: 'Pasá el espacio y frená cuando tu eje trasero llegue a la línea amarilla.',
        hecho: est => est.x >= marcaX - 0.05,
        dibujo: { marca: true },
        receta: { avanzar: true, vMax: 1.4 },
      },
      {
        texto: 'Volante a fondo hacia el espacio y marcha atrás despacio.',
        hecho: est => Math.abs(difAngulo(est.rumbo, -A90)) < RAD(8),
        dibujo: { marca: true },
        receta: { atras: true, der: true, vMax: 1.2 },
      },
      {
        texto: 'Al quedar derecho entre las líneas, enderezá y retrocedé recto.',
        hecho: est => est.y >= rearFinalY - 0.15,
        dibujo: {},
        receta: { atras: true, apuntar: true, vMax: 1.2 },
      },
      {
        texto: 'Frená antes del cordón del fondo.',
        hecho: () => false,
        dibujo: {},
        receta: { final: true },
      },
    ],
    refs: { rearFinalY, carrilY },
    apuntar(est, cfg) {
      // reversa: corrige el eje trasero hacia el centro de la bahía
      const err = est.x - cxObjetivo;
      const rumboObj = -A90 + Math.max(-0.35, Math.min(0.35, err * 0.6));
      return difAngulo(rumboObj, est.rumbo) * -2.5;
    },
  };
}

/* ============================= OBLICUO 45° ============================ */

function crearOblicuo() {
  const mundo = { ancho: 26, alto: 14 };
  const cordonSup = 1.6;
  const bocaY = 8.2;
  const cordonFondo = 12.8; // deja lugar a la diagonal del auto a 45°
  const largoBahia = 5.0, anchoBahia = 2.7;
  const pasoX = anchoBahia / Math.sin(A45); // 3.82 entre bocas
  const bocas = [6.0, 6.0 + pasoX, 6.0 + 2 * pasoX, 6.0 + 3 * pasoX, 6.0 + 4 * pasoX];
  const objetivoIdx = 2;
  // Diagonal en contra del sentido de circulación: se pasa de largo la bahía
  // y se entra de cola con un solo giro de 45°, como el resto de las
  // maniobras. `u` apunta hacia el fondo de la bahía.
  const u = { x: -Math.cos(A45), y: Math.sin(A45) };
  const rumboFinal = -A45; // estacionado de cola: la trompa mira al carril

  const centroBahia = bx => ({ x: bx + u.x * largoBahia / 2, y: bocaY + u.y * largoBahia / 2 });

  const obstaculos = [];
  bocas.forEach((bx, i) => {
    if (i === objetivoIdx) return;
    const c = centroBahia(bx);
    obstaculos.push(autoRect(c.x + u.x * 0.4, c.y + u.y * 0.4, rumboFinal)); // bien metidos al fondo
  });

  const cObj = centroBahia(bocas[objetivoIdx]);
  const objetivo = { cx: cObj.x, cy: cObj.y, largo: largoBahia - 0.4, ancho: anchoBahia - 0.35, ang: rumboFinal };

  // Entrando de cola el eje trasero queda MÁS adentro que el centro del auto.
  // Arco de 45° en reversa: Δx = −R·sin45, Δy = R·(1−cos45); después el tramo
  // recto s por el eje de la bahía.
  const dEje = CONFIG.auto.largo / 2 - CONFIG.auto.voladizoTras;
  const rearFinal = {
    x: cObj.x + u.x * (dEje - 0.1),
    y: cObj.y + u.y * (dEje - 0.1),
  };
  const carrilY = 6.2;
  const s = (rearFinal.y - carrilY - R_GIRO * (1 - Math.cos(A45))) / u.y;
  // 0,4 m de anticipación cubren lo que el auto sigue avanzando mientras
  // frena; el desvío que quede se corrige entrando "apuntando al centro".
  const marcaX = rearFinal.x + R_GIRO * Math.sin(A45) - s * u.x - 0.4;

  return {
    id: 'oblicuo',
    nombre: 'Oblicuo (45°)',
    descripcion: 'Entrar marcha atrás a una bahía en diagonal a 45°.',
    mundo,
    inicio: { x: 2.5, y: carrilY, rumbo: 0 },
    objetivo,
    tolAngulo: CONFIG.evaluacion.tolAnguloBateria,
    permitirInvertido: true,
    obstaculos,
    veredas: [veredaRect(0, 0, mundo.ancho, cordonSup), veredaRect(0, cordonFondo, mundo.ancho, mundo.alto - cordonFondo)],
    decorado: {
      cordones: [
        { x1: 0, y1: cordonSup, x2: mundo.ancho, y2: cordonSup },
        { x1: 0, y1: cordonFondo, x2: mundo.ancho, y2: cordonFondo },
      ],
      // las bocas son los CENTROS de cada bahía: las líneas pintadas van a
      // media bahía de cada centro (y hace falta una más para cerrar la última)
      lineas: [...bocas, bocas[bocas.length - 1] + pasoX].map(bx => ({
        x1: bx - pasoX / 2, y1: bocaY,
        x2: bx - pasoX / 2 + u.x * largoBahia, y2: bocaY + u.y * largoBahia,
        tipo: 'bahia',
      })),
      sentido: { x: 3, y: 3.5 },
    },
    marca: { x: marcaX, y1: 4.4, y2: bocaY, faseGiro: 1, tolPronto: 0.8, tolTarde: 1.0 },
    deVueltaAlCarril: deVueltaAlCarrilBateria(marcaX, bocaY),
    guia: [
      {
        texto: 'Pasá la bahía y frená cuando tu eje trasero llegue a la línea amarilla.',
        hecho: est => est.x >= marcaX - 0.05,
        dibujo: { marca: true },
        receta: { avanzar: true, vMax: 1.4 },
      },
      {
        texto: 'Volante a fondo hacia la bahía y marcha atrás despacio.',
        hecho: est => Math.abs(difAngulo(est.rumbo, rumboFinal)) < RAD(8),
        dibujo: { marca: true },
        receta: { atras: true, der: true, vMax: 1.2 },
      },
      {
        texto: 'Al tomar la diagonal, enderezá y retrocedé por el centro.',
        hecho: (est) => {
          const d = (est.x - rearFinal.x) * u.x + (est.y - rearFinal.y) * u.y;
          return d >= -0.15;
        },
        dibujo: {},
        receta: { atras: true, apuntar: true, vMax: 1.2 },
      },
      {
        texto: 'Frená antes del cordón del fondo.',
        hecho: () => false,
        dibujo: {},
        receta: { final: true },
      },
    ],
    refs: { rearFinal, carrilY, u },
    apuntar(est) {
      // seguir el eje de la bahía: error lateral respecto de la línea central
      const nx = u.y, ny = -u.x;
      const errLat = (est.x - rearFinal.x) * nx + (est.y - rearFinal.y) * ny;
      const rumboObj = rumboFinal + Math.max(-0.4, Math.min(0.4, errLat * 0.9));
      return difAngulo(rumboObj, est.rumbo) * -2.5;
    },
  };
}

/* ============================== EXPORTS =============================== */

export const ESCENARIOS = {
  paralelo: crearParalelo(),
  perpendicular: crearPerpendicular(),
  oblicuo: crearOblicuo(),
};

export const ORDEN_ESCENARIOS = ['paralelo', 'oblicuo', 'perpendicular'];

// Todos los rectángulos contra los que se puede chocar.
export function obstaculosColision(esc) {
  return [...esc.obstaculos, ...esc.veredas];
}

export { R_GIRO };
