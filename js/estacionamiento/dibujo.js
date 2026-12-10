// Render del simulador en Canvas 2D. La paleta sale de las variables CSS,
// así el simulador acompaña el modo claro/oscuro del sitio.

import { CONFIG } from './config.js';
import { esquinasAuto, esquinasRect, trayectoriaPrevista } from './fisica.js';

const VARS = [
  'sim-calzada', 'sim-vereda', 'sim-cordon', 'sim-linea', 'sim-amarillo', 'sim-ribete',
  'sim-auto', 'sim-auto-detalle', 'sim-ajeno', 'sim-ajeno-detalle', 'sim-ajeno-borde',
  'sim-objetivo', 'sim-objetivo-fondo', 'sim-ok', 'sim-peligro',
  'sim-texto', 'sim-texto-fondo', 'sim-guia',
];

let paletaCache = null;

export function paletaActual() {
  if (!paletaCache) {
    const cs = getComputedStyle(document.documentElement);
    paletaCache = {};
    for (const v of VARS) paletaCache[v] = cs.getPropertyValue('--' + v).trim();
  }
  return paletaCache;
}

export function invalidarPaleta() { paletaCache = null; }

// refrescar la paleta cuando cambia el tema (botón o sistema)
if (typeof window !== 'undefined') {
  new MutationObserver(invalidarPaleta)
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', invalidarPaleta);
}

export function crearPintor(canvas, mundo) {
  const ctx = canvas.getContext('2d');
  const pintor = { canvas, ctx, mundo, escala: 1 };

  pintor.offX = 0; // desplazamiento (px) de la escena dentro del lienzo
  pintor.offY = 0;
  pintor.espejo = false; // sentido derecha→izquierda: se dibuja la escena invertida
  // Ventana del mundo que se muestra fuera de pantalla completa ({ x0, x1,
  // y0, y1 } en metros) o null para el mundo entero. Solo la usa el
  // simulador en el celular en vertical; la teoría nunca la pone.
  pintor.recorte = null;
  // Con recorte: alto (px CSS) de una franja de todo el ancho arriba de la
  // ventana, para el HUD que va sobre el lienzo. Muestra lo que haya por
  // encima (la vereda) y nunca tapa nada de la ventana.
  pintor.reservaArriba = 0;

  pintor.redimensionar = () => {
    // Con DPR 3, en pantalla completa eran ~3,4 MP por cuadro: 2 alcanza
    // para líneas nítidas y alivia a los teléfonos de gama baja.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    pintor.dpr = dpr;
    const aspecto = mundo.alto / mundo.ancho;
    if (pintor.ajustarAlto) {
      // Pantalla completa: el lienzo ocupa todo el contenedor; la escena se
      // escala para entrar completa y se centra, y la calle se prolonga
      // hasta los bordes (ver pintarEscena), sin franjas vacías.
      const cont = canvas.parentElement;
      const anchoCss = cont.clientWidth;
      const altoCss = cont.clientHeight > 1 ? cont.clientHeight : anchoCss * aspecto;
      canvas.style.width = anchoCss + 'px';
      canvas.style.height = altoCss + 'px';
      canvas.width = Math.round(anchoCss * dpr);
      canvas.height = Math.round(altoCss * dpr);
      pintor.escala = Math.min(canvas.width / mundo.ancho, canvas.height / mundo.alto);
      pintor.offX = (canvas.width - mundo.ancho * pintor.escala) / 2;
      pintor.offY = (canvas.height - mundo.alto * pintor.escala) / 2;
    } else {
      const r = pintor.recorte;
      const anchoVista = r ? r.x1 - r.x0 : mundo.ancho;
      const altoVista = r ? r.y1 - r.y0 : mundo.alto;
      canvas.style.width = '';
      const anchoCss = canvas.clientWidth;
      const altoCss = anchoCss * altoVista / anchoVista + (r ? pintor.reservaArriba : 0);
      canvas.style.height = altoCss + 'px';
      canvas.width = Math.round(anchoCss * dpr);
      canvas.height = Math.round(altoCss * dpr);
      pintor.escala = canvas.width / anchoVista;
      pintor.offX = 0;
      pintor.offY = 0;
    }
  };

  pintor.redimensionar();
  return pintor;
}

// Margen alrededor del auto cuando sale del recorte y el encuadre se abre.
const MARGEN_AUTO = 0.4;

// Escala y desplazamiento con que se pinta un cuadro. Sin recorte (teoría,
// pantalla completa, pantallas anchas) son los de redimensionar. Con
// recorte se muestra esa ventana; si el auto sale de ella, la ventana se
// abre lo justo para que entre (nunca más allá del mundo) y lo que sobra
// del lienzo se reparte a los dos lados.
export function encuadre(p, est = null) {
  const r = p.recorte;
  if (!r || p.ajustarAlto) return { e: p.escala, offX: p.offX, offY: p.offY };
  const { ancho: MA, alto: MH } = p.mundo;
  let { x0, x1, y0, y1 } = r;
  if (est) {
    for (const q of esquinasAuto(est)) {
      x0 = Math.min(x0, q.x - MARGEN_AUTO);
      x1 = Math.max(x1, q.x + MARGEN_AUTO);
      y0 = Math.min(y0, q.y - MARGEN_AUTO);
      y1 = Math.max(y1, q.y + MARGEN_AUTO);
    }
    x0 = Math.max(0, x0); x1 = Math.min(MA, x1);
    y0 = Math.max(0, y0); y1 = Math.min(MH, y1);
  }
  const reserva = (p.reservaArriba || 0) * (p.dpr || 1);
  const w = p.canvas.width, h = p.canvas.height - reserva;
  const e = Math.min(w / (x1 - x0), h / (y1 - y0));
  // con la escena espejada, lo que queda a la izquierda es el final del mundo
  const izquierda = p.espejo ? MA - x1 : x0;
  return {
    e,
    offX: (w - (x1 - x0) * e) / 2 - izquierda * e,
    offY: reserva + (h - (y1 - y0) * e) / 2 - y0 * e,
  };
}

// Tamaño (px del lienzo) de los rótulos de distancia: proporcional a la
// escena, pero nunca menos de 12 px CSS, aunque la escena sea chica.
export function tamanoRotulo(e, dpr = 1) {
  return Math.max(0.62 * e, 12 * dpr);
}

function trazarRect(ctx, e, r) {
  const pts = esquinasRect(r);
  ctx.beginPath();
  ctx.moveTo(pts[0].x * e, pts[0].y * e);
  for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x * e, pts[i].y * e);
  ctx.closePath();
}

/* ------------- autos con el dibujo del juego «¿Cómo salís de esta?» -------------
   Mismas formas y proporciones que `juego/js/dibujo.js`: sombra, carrocería,
   parabrisas, techo, ventanillas, luneta y luces. Solo presentación: la física,
   los escenarios y la evaluación usan el rectángulo de CONFIG.auto. */

const JUEGO = {
  sombra: 'rgba(0,0,0,0.28)',
  contorno: 'rgba(0,0,0,0.35)',
  luzDelantera: '#ffe9a8',
  luzDelanteraReversa: '#fff6d8',
  luzTrasera: '#9b2320',
  luzReversa: '#ffffff',
  rueda: '#121417',
  ruedaEncima: 'rgba(14,16,19,0.82)',
  ruedaBorde: 'rgba(255,255,255,0.5)',
  veredaJunta: 'rgba(0,0,0,0.07)',
};

// Los autos estacionados toman, en orden, colores de los autos del juego.
const COLORES_AJENOS = ['#c8423b', '#b9c0c8', '#3f66b5', '#eef0f2', '#2a2e33', '#4f7d5a', '#cdbb98', '#6b737c'];

const RADIO_AUTO = 0.28;                     // esquinas de la carrocería (m)
const TROCHA = 1.5;                          // distancia entre ruedas de un eje (m)
const RUEDA = { largo: 0.62, ancho: 0.2 };   // m

function trazarRedondeado(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function aclarar(hex, k) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) hex = '#888888';
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.round(c + (255 - c) * k);
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// Ángulo de cada rueda delantera (Ackermann), solo para dibujarlas: la física
// usa un único ángulo (modelo de bicicleta). delta > 0 gira a la derecha.
function angulosRuedas(delta) {
  if (Math.abs(delta) < 1e-6) return { izq: 0, der: 0 };
  const { distEjes } = CONFIG.auto;
  const R = distEjes / Math.tan(Math.abs(delta));
  const adentro = Math.atan(distEjes / (R - TROCHA / 2));
  const afuera = Math.atan(distEjes / (R + TROCHA / 2));
  return delta > 0 ? { der: adentro, izq: afuera } : { izq: -adentro, der: -afuera };
}

// Ubica el contexto en el centro del auto, en metros: +x hacia la trompa, +y
// hacia su derecha. pose.x/y del jugador es el eje trasero; de los otros, el centro.
function marcoDelAuto(ctx, e, pose) {
  const { largo, voladizoTras } = CONFIG.auto;
  ctx.translate(pose.x * e, pose.y * e);
  ctx.rotate(pose.rumbo);
  ctx.scale(e, e);
  if (pose.esEjeTrasero) ctx.translate(largo / 2 - voladizoTras, 0);
}

// Las cuatro ruedas, debajo de la carrocería (asoman apenas), o solo las
// delanteras por encima del capot, para que se vea hacia dónde apuntan.
function dibujarRuedas(ctx, delta, encima, px) {
  const { largo, distEjes, voladizoTras } = CONFIG.auto;
  const xTras = -largo / 2 + voladizoTras;
  const xDel = xTras + distEjes;
  const a = angulosRuedas(delta);
  const ruedas = encima
    ? [[xDel, -TROCHA / 2, a.izq], [xDel, TROCHA / 2, a.der]]
    : [[xTras, -TROCHA / 2, 0], [xTras, TROCHA / 2, 0], [xDel, -TROCHA / 2, a.izq], [xDel, TROCHA / 2, a.der]];
  for (const [x, y, ang] of ruedas) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    if (encima) {
      trazarRedondeado(ctx, -RUEDA.largo / 2, -RUEDA.ancho / 2, RUEDA.largo, RUEDA.ancho, 0.06);
      ctx.fillStyle = JUEGO.ruedaEncima;
      ctx.fill();
      ctx.strokeStyle = JUEGO.ruedaBorde;
      ctx.lineWidth = Math.max(0.025, px);
      ctx.stroke();
    } else {
      trazarRedondeado(ctx, -RUEDA.largo / 2, -RUEDA.ancho / 2 - 0.05, RUEDA.largo, RUEDA.ancho + 0.1, 0.07);
      ctx.fillStyle = JUEGO.rueda;
      ctx.fill();
    }
    ctx.restore();
  }
}

// Auto visto desde arriba. opciones: { vidrio, borde (contorno claro de los
// estacionados, que los separa del asfalto), delta (solo el auto propio: dibuja
// las ruedas, las delanteras giradas), reversa (luces de marcha atrás) }.
function dibujarAuto(ctx, e, pose, color, opciones = {}) {
  const { largo: L, ancho: W } = CONFIG.auto;
  const px = 1 / e; // un píxel del lienzo, en metros
  const conRuedas = typeof opciones.delta === 'number';
  ctx.save();
  marcoDelAuto(ctx, e, pose);

  // sombra
  ctx.fillStyle = JUEGO.sombra;
  trazarRedondeado(ctx, -L / 2 + 0.06, -W / 2 + 0.1, L, W, RADIO_AUTO);
  ctx.fill();
  if (conRuedas) dibujarRuedas(ctx, opciones.delta, false, px);

  // carrocería
  ctx.fillStyle = color;
  trazarRedondeado(ctx, -L / 2, -W / 2, L, W, RADIO_AUTO);
  ctx.fill();
  ctx.strokeStyle = opciones.borde || JUEGO.contorno;
  ctx.lineWidth = opciones.borde ? Math.max(0.06, 1.2 * px) : Math.max(0.035, px);
  ctx.stroke();

  // habitáculo, desde la trompa: capot, parabrisas, techo y luneta
  const capot = L * 0.25, parabrisas = 0.62, techo = L * 0.36, luneta = 0.42;
  const xf = L / 2;
  const x1 = xf - capot, x2 = x1 - parabrisas, x3 = x2 - techo, x4 = x3 - luneta;
  const wi = W / 2 - 0.13;
  ctx.fillStyle = opciones.vidrio;
  ctx.beginPath();
  ctx.moveTo(x1, -wi + 0.06); ctx.lineTo(x1, wi - 0.06);
  ctx.lineTo(x2, wi); ctx.lineTo(x2, -wi);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = aclarar(color, 0.12);
  trazarRedondeado(ctx, x3, -wi, techo, wi * 2, 0.12);
  ctx.fill();
  ctx.fillStyle = opciones.vidrio;
  ctx.fillRect(x3 + 0.08, -wi - 0.02, techo - 0.16, 0.09);
  ctx.fillRect(x3 + 0.08, wi - 0.07, techo - 0.16, 0.09);
  ctx.beginPath();
  ctx.moveTo(x3, -wi); ctx.lineTo(x3, wi);
  ctx.lineTo(x4, wi - 0.08); ctx.lineTo(x4, -wi + 0.08);
  ctx.closePath(); ctx.fill();

  // luces
  const luzW = Math.min(0.34, W * 0.2);
  ctx.fillStyle = opciones.reversa ? JUEGO.luzDelanteraReversa : JUEGO.luzDelantera;
  trazarRedondeado(ctx, xf - 0.11, -W / 2 + 0.1, 0.07, luzW, 0.03); ctx.fill();
  trazarRedondeado(ctx, xf - 0.11, W / 2 - 0.1 - luzW, 0.07, luzW, 0.03); ctx.fill();
  ctx.fillStyle = JUEGO.luzTrasera;
  trazarRedondeado(ctx, -L / 2 + 0.04, -W / 2 + 0.1, 0.07, luzW, 0.03); ctx.fill();
  trazarRedondeado(ctx, -L / 2 + 0.04, W / 2 - 0.1 - luzW, 0.07, luzW, 0.03); ctx.fill();
  if (opciones.reversa) {
    ctx.fillStyle = JUEGO.luzReversa;
    trazarRedondeado(ctx, -L / 2 + 0.04, -0.28, 0.06, 0.18, 0.02); ctx.fill();
    trazarRedondeado(ctx, -L / 2 + 0.04, 0.10, 0.06, 0.18, 0.02); ctx.fill();
  }

  if (conRuedas) dibujarRuedas(ctx, opciones.delta, true, px);
  ctx.restore();
}

// Silueta guía (dónde tiene que quedar el auto): como el auto fantasma de la
// demostración del juego, relleno tenue y contorno discontinuo opaco, más el
// parabrisas para que se vea hacia dónde apunta.
function dibujarSilueta(ctx, e, pose, color) {
  const { largo: L, ancho: W } = CONFIG.auto;
  const px = 1 / e;
  ctx.save();
  marcoDelAuto(ctx, e, pose);
  trazarRedondeado(ctx, -L / 2, -W / 2, L, W, RADIO_AUTO);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.18;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.setLineDash([0.22, 0.14]);
  ctx.lineWidth = Math.max(0.07, 1.5 * px);
  ctx.strokeStyle = color;
  ctx.stroke();
  const x1 = L / 2 - L * 0.25, x2 = x1 - 0.62, wi = W / 2 - 0.13;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.moveTo(x1, -wi + 0.06); ctx.lineTo(x1, wi - 0.06);
  ctx.lineTo(x2, wi); ctx.lineTo(x2, -wi);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// `ribete`: color de un borde lateral que separa la línea de la calzada
// (el amarillo y el blanco casi no contrastan con el gris claro).
function lineaDiscontinua(ctx, e, l, patron, color, grosor, ribete = null) {
  ctx.save();
  ctx.setLineDash(patron);
  ctx.beginPath();
  ctx.moveTo(l.x1 * e, l.y1 * e);
  ctx.lineTo(l.x2 * e, l.y2 * e);
  if (ribete) {
    ctx.strokeStyle = ribete;
    ctx.lineWidth = grosor + 0.07 * e;
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.stroke();
  ctx.restore();
}

// Un recorrido del eje trasero (puntos en metros). Opaco: el contraste
// contra la calzada es el del token, que la suite comprueba en los dos temas.
function trazarRecorrido(ctx, e, puntos, color, grosor, patron) {
  if (!puntos || puntos.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(patron);
  ctx.beginPath();
  puntos.forEach((pt, i) => i ? ctx.lineTo(pt.x * e, pt.y * e) : ctx.moveTo(pt.x * e, pt.y * e));
  ctx.stroke();
  ctx.restore();
}

// opts: { est, guiaDibujo, ayudas, prediccion, sentidoPrediccion,
//         distancias, completada, marcaVisible,
//         trazos: [{ puntos, token, discontinuo }], contactos: [{ x, y }] }
export function pintarEscena(p, esc, opts) {
  const { ctx, canvas } = p;
  const pal = paletaActual();
  const est = opts.est;
  const { e, offX, offY } = encuadre(p, est);

  // fondo
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = pal['sim-calzada'];
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // En pantalla completa la escena va centrada y la calle se prolonga hasta
  // los bordes del lienzo: lo que toca un borde del mundo se extiende (de
  // más: lo que cae fuera del lienzo no se ve).
  ctx.save();
  ctx.translate(offX, offY);
  if (p.espejo) {
    // la misma escena, mirada desde el otro lado: espejo horizontal
    ctx.translate(esc.mundo.ancho * e, 0);
    ctx.scale(-1, 1);
  }
  const mx = Math.max(canvas.width, canvas.height) / e + 0.5, my = mx;
  const { ancho: MA, alto: MH } = esc.mundo;
  const extenderX = (x1, x2) => [x1 <= 0.01 ? x1 - mx : x1, x2 >= MA - 0.01 ? x2 + mx : x2];
  const extenderY = (y1, y2) => [y1 <= 0.01 ? y1 - my : y1, y2 >= MH - 0.01 ? y2 + my : y2];
  // lo que se ve del mundo (m), con un metro de sobra; con espejo, x se invierte
  const vis = {
    x1: (p.espejo ? MA - (canvas.width - offX) / e : -offX / e) - 1,
    x2: (p.espejo ? MA + offX / e : (canvas.width - offX) / e) + 1,
    y1: -offY / e - 1,
    y2: (canvas.height - offY) / e + 1,
  };

  // veredas, con las juntas de las baldosas cada 0,6 m (como en el juego)
  for (const v of esc.veredas) {
    ctx.fillStyle = pal['sim-vereda'];
    const [x1, x2] = extenderX(v.cx - v.largo / 2, v.cx + v.largo / 2);
    const [y1, y2] = extenderY(v.cy - v.ancho / 2, v.cy + v.ancho / 2);
    ctx.fillRect(x1 * e, y1 * e, (x2 - x1) * e, (y2 - y1) * e);
    const visX1 = Math.max(x1, vis.x1), visX2 = Math.min(x2, vis.x2);
    const visY1 = Math.max(y1, vis.y1), visY2 = Math.min(y2, vis.y2);
    ctx.save();
    ctx.strokeStyle = JUEGO.veredaJunta;
    ctx.lineWidth = Math.max(0.03 * e, 1);
    ctx.beginPath();
    for (let x = Math.ceil(visX1 / 0.6) * 0.6; x < visX2; x += 0.6) { ctx.moveTo(x * e, visY1 * e); ctx.lineTo(x * e, visY2 * e); }
    for (let y = Math.ceil(visY1 / 0.6) * 0.6; y < visY2; y += 0.6) { ctx.moveTo(visX1 * e, y * e); ctx.lineTo(visX2 * e, y * e); }
    ctx.stroke();
    ctx.restore();
  }

  // líneas de las bahías
  for (const l of esc.decorado.lineas) {
    lineaDiscontinua(ctx, e, l, [], pal['sim-linea'], 0.09 * e, pal['sim-ribete']);
  }

  // cordones
  for (const c of esc.decorado.cordones) {
    const [x1, x2] = extenderX(c.x1, c.x2);
    lineaDiscontinua(ctx, e, { ...c, x1, x2 }, [], pal['sim-cordon'], 0.14 * e);
  }

  // flecha del sentido de circulación
  const s = esc.decorado.sentido;
  ctx.save();
  ctx.translate(s.x * e, s.y * e);
  ctx.fillStyle = pal['sim-linea'];
  ctx.globalAlpha = 0.55; // pintada en el asfalto, como la del juego
  ctx.beginPath();
  ctx.moveTo(0, -0.16 * e); ctx.lineTo(1.6 * e, -0.16 * e); ctx.lineTo(1.6 * e, -0.4 * e);
  ctx.lineTo(2.5 * e, 0); ctx.lineTo(1.6 * e, 0.4 * e); ctx.lineTo(1.6 * e, 0.16 * e);
  ctx.lineTo(0, 0.16 * e);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // espacio objetivo
  ctx.save();
  trazarRect(ctx, e, esc.objetivo);
  ctx.fillStyle = pal['sim-objetivo-fondo'];
  ctx.fill();
  ctx.strokeStyle = opts.completada ? pal['sim-ok'] : pal['sim-objetivo'];
  ctx.lineWidth = Math.max((opts.completada ? 0.12 : 0.08) * e, 1);
  ctx.setLineDash(opts.completada ? [] : [0.35 * e, 0.25 * e]);
  ctx.stroke();
  ctx.restore();

  // autos estacionados, cada uno con un color del juego
  esc.obstaculos.filter(o => o.tipo === 'auto').forEach((o, i) => {
    dibujarAuto(ctx, e, { x: o.cx, y: o.cy, rumbo: o.ang }, COLORES_AJENOS[i % COLORES_AJENOS.length], {
      vidrio: pal['sim-ajeno-detalle'], borde: pal['sim-ajeno-borde'],
    });
  });

  // recorridos del eje trasero, debajo de las referencias y del auto
  const dpr = p.dpr || 1;
  for (const t of opts.trazos || []) {
    trazarRecorrido(ctx, e, t.puntos, pal[t.token] || pal['sim-guia'], Math.max(0.09 * e, 2.5 * dpr),
      t.discontinuo ? [0.4 * e, 0.28 * e] : []);
  }

  // --- ayudas visuales ---
  if (opts.ayudas) {
    const g = opts.guiaDibujo || {};

    if ((g.marca || opts.marcaVisible) && esc.marca) {
      lineaDiscontinua(ctx, e,
        { x1: esc.marca.x, y1: esc.marca.y1, x2: esc.marca.x, y2: esc.marca.y2 },
        [0.35 * e, 0.25 * e], pal['sim-amarillo'], 0.09 * e, pal['sim-ribete']);
    }
    if (g.lineaX !== undefined) {
      lineaDiscontinua(ctx, e,
        { x1: g.lineaX, y1: esc.objetivo.cy - 3.5, x2: g.lineaX, y2: esc.objetivo.cy + 1.5 },
        [0.3 * e, 0.22 * e], pal['sim-guia'], 0.07 * e);
    }
    if (g.fantasma) dibujarSilueta(ctx, e, { ...g.fantasma, esEjeTrasero: true }, pal['sim-guia']);

    // trayectoria prevista (huellas de las ruedas traseras)
    if (opts.prediccion && Math.abs(est.delta) > 0.02) {
      const tr = trayectoriaPrevista(est, opts.sentidoPrediccion || 1);
      ctx.save();
      ctx.strokeStyle = pal['sim-guia'];
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 0.05 * e;
      ctx.setLineDash([0.25 * e, 0.3 * e]);
      for (const linea of [tr.izq, tr.der]) {
        ctx.beginPath();
        linea.forEach((pt, i) => i ? ctx.lineTo(pt.x * e, pt.y * e) : ctx.moveTo(pt.x * e, pt.y * e));
        ctx.stroke();
      }
      ctx.restore();
    }

    // distancias a los obstáculos cercanos
    for (const d of opts.distancias || []) {
      ctx.save();
      ctx.translate(d.p.x * e, d.p.y * e);
      if (p.espejo) ctx.scale(-1, 1); // el rótulo se lee derecho aunque la escena esté espejada
      // el recuadro acompaña al tamaño de la letra (con el piso de 12 px)
      const tam = tamanoRotulo(e, dpr);
      ctx.font = `600 ${tam}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const texto = d.d.toFixed(1).replace('.', ',') + ' m'; // coma decimal, como los textos de la guía
      const ancho = ctx.measureText(texto).width + tam * 0.48;
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = pal['sim-texto-fondo'];
      trazarRedondeado(ctx, -ancho / 2, -tam * 0.73, ancho, tam * 1.45, tam * 0.32);
      ctx.fill();
      ctx.fillStyle = d.d < 0.35 ? pal['sim-peligro'] : pal['sim-texto'];
      ctx.fillText(texto, 0, 0);
      ctx.restore();
    }
  }

  // auto del jugador, con las ruedas y las luces de marcha atrás si retrocede
  dibujarAuto(ctx, e, { x: est.x, y: est.y, rumbo: est.rumbo, esEjeTrasero: true }, pal['sim-auto'], {
    vidrio: pal['sim-auto-detalle'], delta: est.delta, reversa: est.v < -0.05,
  });

  // contactos del intento: una cruz roja con halo, encima de todo
  for (const c of opts.contactos || []) {
    const r = Math.max(0.3 * e, 5 * dpr);
    ctx.save();
    ctx.translate(c.x * e, c.y * e);
    ctx.lineCap = 'round';
    for (const [color, grosor] of [[pal['sim-texto-fondo'], Math.max(0.18 * e, 4.5 * dpr)], [pal['sim-peligro'], Math.max(0.08 * e, 2 * dpr)]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = grosor;
      ctx.beginPath();
      ctx.moveTo(-r, -r); ctx.lineTo(r, r);
      ctx.moveTo(r, -r); ctx.lineTo(-r, r);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore(); // fin del desplazamiento de la escena
}
