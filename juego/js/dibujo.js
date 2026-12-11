// Dibujo de la escena en Canvas 2D. Lo que no se mueve (suelo, autos
// estacionados, columnas) se pinta una vez en una capa aparte; cada cuadro
// solo agrega el auto del jugador, la zona objetivo, las guías y las medidas.

import { AUTO, angulosRuedas, rectAuto, trayectoriaPrevista } from './fisica.js';

const P = {
  fondo: '#1d2126',
  asfalto: '#3b4048',
  asfaltoMarca: '#e8e3d6',
  vereda: '#bdb5a8',
  veredaJunta: 'rgba(0,0,0,0.07)',
  cordon: '#e7e1d4',
  bajada: '#a59e92',
  arbol: '#4d7a46',
  arbolLuz: '#5f8f56',
  piso: '#8f949b',
  pisoPasillo: '#858a91',
  pisoLinea: '#f3f1ea',
  pared: '#4a4f57',
  paredBorde: '#3a3e45',
  columna: '#cfcac0',
  peligro: '#f2c230',
  vidrio: '#202a35',
  propio: '#ff6a2b',
  zona: 'rgba(255,255,255,0.85)',
  zonaOk: '#3ddc84',
  zonaCasi: '#ffc542',
  guiaAdelante: 'rgba(255,214,64,0.85)',
  guiaAtras: 'rgba(120,200,255,0.9)',
  toque: '#ff3b30',
  baliza: '#ffab1f',
};

const ZOOM_MAX_DPR = 2;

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
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = c => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

// Auto visto desde arriba, en su marco local: +x hacia la trompa, +y hacia su derecha.
function pintarAuto(ctx, r, color, opciones = {}) {
  const { largo: L, ancho: W, radio } = r;
  ctx.save();
  ctx.translate(r.cx, r.cy);
  ctx.rotate(r.ang);
  const pickup = r.modelo === 'pickup';

  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  trazarRedondeado(ctx, -L / 2 + 0.06, -W / 2 + 0.1, L, W, radio);
  ctx.fill();

  // ruedas del jugador (se ven por debajo de la carrocería)
  if (opciones.ruedas) pintarRuedas(ctx, opciones.delta || 0, L);

  // carrocería
  ctx.fillStyle = color;
  trazarRedondeado(ctx, -L / 2, -W / 2, L, W, radio);
  ctx.fill();
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();

  // proporciones (desde la trompa)
  const capot = pickup ? 1.15 : L * 0.25;
  const parabrisas = 0.62;
  const techo = pickup ? 1.25 : L * 0.36;
  const luneta = pickup ? 0.18 : 0.42;
  const xf = L / 2;
  const x1 = xf - capot, x2 = x1 - parabrisas, x3 = x2 - techo, x4 = x3 - luneta;
  const m = 0.13; // margen lateral del habitáculo
  const wi = W / 2 - m;

  // parabrisas
  ctx.fillStyle = P.vidrio;
  ctx.beginPath();
  ctx.moveTo(x1, -wi + 0.06); ctx.lineTo(x1, wi - 0.06);
  ctx.lineTo(x2, wi); ctx.lineTo(x2, -wi);
  ctx.closePath(); ctx.fill();
  // techo
  ctx.fillStyle = aclarar(color.startsWith('#') ? color : '#888888', 0.12);
  trazarRedondeado(ctx, x3, -wi, techo, wi * 2, 0.12);
  ctx.fill();
  // ventanillas laterales
  ctx.fillStyle = P.vidrio;
  ctx.fillRect(x3 + 0.08, -wi - 0.02, techo - 0.16, 0.09);
  ctx.fillRect(x3 + 0.08, wi - 0.07, techo - 0.16, 0.09);
  // luneta
  ctx.beginPath();
  ctx.moveTo(x3, -wi); ctx.lineTo(x3, wi);
  ctx.lineTo(x4, wi - 0.08); ctx.lineTo(x4, -wi + 0.08);
  ctx.closePath(); ctx.fill();
  if (pickup) {
    // caja de carga
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 0.05;
    trazarRedondeado(ctx, -L / 2 + 0.12, -wi, x4 - (-L / 2 + 0.12) - 0.12, wi * 2, 0.06);
    ctx.stroke();
  }

  // luces
  const luzW = Math.min(0.34, W * 0.2);
  ctx.fillStyle = opciones.reversa ? '#fff6d8' : '#ffe9a8';
  trazarRedondeado(ctx, xf - 0.11, -W / 2 + 0.1, 0.07, luzW, 0.03); ctx.fill();
  trazarRedondeado(ctx, xf - 0.11, W / 2 - 0.1 - luzW, 0.07, luzW, 0.03); ctx.fill();
  ctx.fillStyle = opciones.freno ? '#ff2a1f' : '#9b2320';
  trazarRedondeado(ctx, -L / 2 + 0.04, -W / 2 + 0.1, 0.07, luzW, 0.03); ctx.fill();
  trazarRedondeado(ctx, -L / 2 + 0.04, W / 2 - 0.1 - luzW, 0.07, luzW, 0.03); ctx.fill();
  if (opciones.reversa) {
    ctx.fillStyle = '#ffffff';
    trazarRedondeado(ctx, -L / 2 + 0.04, -0.28, 0.06, 0.18, 0.02); ctx.fill();
    trazarRedondeado(ctx, -L / 2 + 0.04, 0.10, 0.06, 0.18, 0.02); ctx.fill();
  }
  ctx.restore();
}

// Las cuatro ruedas; las de adelante con su ángulo real (Ackermann).
function pintarRuedas(ctx, delta, L) {
  const { trocha, distEjes, voladizoTras, rueda } = AUTO;
  const xTras = -L / 2 + voladizoTras;
  const xDel = xTras + distEjes;
  const a = angulosRuedas(delta);
  const ruedas = [
    [xTras, -trocha / 2, 0], [xTras, trocha / 2, 0],
    [xDel, -trocha / 2, a.izq], [xDel, trocha / 2, a.der],
  ];
  for (const [x, y, ang] of ruedas) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = '#121417';
    trazarRedondeado(ctx, -rueda.largo / 2, -rueda.ancho / 2 - 0.05, rueda.largo, rueda.ancho + 0.1, 0.07);
    ctx.fill();
    ctx.restore();
  }
}

function pintarRuedasEncima(ctx, est) {
  // Las ruedas delanteras se marcan encima del capot para que se vea hacia
  // dónde apuntan: es la información que más importa al maniobrar.
  const r = rectAuto(est);
  ctx.save();
  ctx.translate(r.cx, r.cy);
  ctx.rotate(r.ang);
  const { trocha, distEjes, voladizoTras, rueda } = AUTO;
  const xDel = -r.largo / 2 + voladizoTras + distEjes;
  const a = angulosRuedas(est.delta);
  for (const [y, ang] of [[-trocha / 2, a.izq], [trocha / 2, a.der]]) {
    ctx.save();
    ctx.translate(xDel, y);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(14,16,19,0.82)';
    trazarRedondeado(ctx, -rueda.largo / 2, -rueda.ancho / 2, rueda.largo, rueda.ancho, 0.06);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 0.025;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// Luces de giro: las cuatro (balizas del que está en doble fila) o solo las de
// la derecha (el guiño del que espera un lugar).
function pintarBalizas(ctx, r) {
  ctx.save();
  ctx.translate(r.cx, r.cy);
  ctx.rotate(r.ang);
  for (const y of r.balizas === 'derecha' ? [1] : [-1, 1]) {
    for (const x of [-1, 1]) {
      const cx = x * (r.largo / 2 - 0.1), cy = y * (r.ancho / 2 - 0.14);
      ctx.fillStyle = 'rgba(255,171,31,0.35)';
      ctx.beginPath(); ctx.arc(cx, cy, 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.baliza;
      ctx.beginPath(); ctx.arc(cx, cy, 0.12, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Flecha centrada en (x, y) que apunta a `rumbo`. Medidas desde el centro: punta,
// hombro y cola a lo largo; media ala y media caña a lo ancho.
function pintarFlecha(ctx, x, y, rumbo, { punta, hombro, cola, ala, cana }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rumbo);
  ctx.beginPath();
  ctx.moveTo(punta, 0);
  ctx.lineTo(hombro, ala);
  ctx.lineTo(hombro, cana);
  ctx.lineTo(-cola, cana);
  ctx.lineTo(-cola, -cana);
  ctx.lineTo(hombro, -cana);
  ctx.lineTo(hombro, -ala);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function pintarCalle(ctx, nivel, vis) {
  const d = nivel.decorado;
  ctx.fillStyle = P.asfalto;
  ctx.fillRect(vis.x1, vis.y1, vis.x2 - vis.x1, vis.y2 - vis.y1);
  for (const p of d.pisos || []) {
    ctx.fillStyle = P[p.color];
    ctx.fillRect(p.x1, p.y1, p.x2 - p.x1, p.y2 - p.y1);
  }
  for (const v of d.veredas) {
    const x1 = v.cx - v.largo / 2, y1 = v.cy - v.ancho / 2;
    ctx.fillStyle = P.vereda;
    ctx.fillRect(x1, y1, v.largo, v.ancho);
    ctx.strokeStyle = P.veredaJunta;
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    const yDesde = Math.max(y1, vis.y1), yHasta = Math.min(y1 + v.ancho, vis.y2);
    for (let x = Math.ceil(x1 / 0.6) * 0.6; x < x1 + v.largo; x += 0.6) { ctx.moveTo(x, yDesde); ctx.lineTo(x, yHasta); }
    for (let y = Math.ceil(yDesde / 0.6) * 0.6; y < yHasta; y += 0.6) { ctx.moveTo(x1, y); ctx.lineTo(x1 + v.largo, y); }
    ctx.stroke();
  }
  // Cordón de punta a punta (un número) o cortado en una bajada ({ x, y1, y2 }).
  ctx.fillStyle = P.cordon;
  for (const c of d.cordones) {
    const { x, y1, y2 } = typeof c === 'number' ? { x: c, y1: vis.y1, y2: vis.y2 } : c;
    ctx.fillRect(x < 5 ? x - 0.16 : x, y1, 0.16, y2 - y1);
  }
  // Entrada de garaje: el cordón amarillo en todo el hueco (por eso no hay nadie
  // estacionado) y el portón cerrado, de 2,5 m. Sin la bajada pintada: se toca como
  // cualquier cordón, y gris parecía que se podía subir.
  for (const g of d.entradas || []) {
    const lado = g.x < 5 ? -1 : 1, centro = (g.y1 + g.y2) / 2;
    const franja = (desde, hasta, y1, y2) => ctx.fillRect(g.x + lado * (lado < 0 ? hasta : desde), y1, hasta - desde, y2 - y1);
    ctx.fillStyle = P.peligro;
    franja(0, 0.16, g.y1, g.y2);
    ctx.fillStyle = P.pared;
    franja(1.1, 1.3, centro - 1.25, centro + 1.25);
  }
  for (const a of d.arboles) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.arc(a.x + 0.12, a.y + 0.16, a.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.arbol;
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.arbolLuz;
    ctx.beginPath(); ctx.arc(a.x - a.r * 0.25, a.y - a.r * 0.25, a.r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // flechas de mano única pintadas en el asfalto (hacia arriba, si no dicen otra cosa)
  ctx.fillStyle = 'rgba(232,227,214,0.55)';
  for (const f of d.flechas) {
    pintarFlecha(ctx, f.x, f.y, f.rumbo === undefined ? -Math.PI / 2 : f.rumbo, { punta: 1.3, hombro: 0.45, cola: 1.1, ala: 0.55, cana: 0.18 });
  }
}

function pintarCochera(ctx, nivel, vis) {
  const d = nivel.decorado;
  ctx.fillStyle = P.piso;
  ctx.fillRect(vis.x1, vis.y1, vis.x2 - vis.x1, vis.y2 - vis.y1);
  ctx.fillStyle = P.pisoPasillo;
  ctx.fillRect(d.pasillo.x1, vis.y1, d.pasillo.x2 - d.pasillo.x1, vis.y2 - vis.y1);
  // manchas de aceite, para que el piso no sea un plano liso
  ctx.fillStyle = 'rgba(40,40,40,0.08)';
  for (const [x, y, r] of [[1.6, 3.0, 0.5], [3.3, 9.0, 0.7], [2.2, 12.5, 0.45], [7.4, 7.2, 0.6]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = P.pisoLinea;
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  for (const y of d.lineas) { ctx.moveTo(d.pasillo.x2, y); ctx.lineTo(d.fondo, y); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(243,241,234,0.75)';
  ctx.font = 'bold 0.9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const n of d.numeros) {
    ctx.save();
    ctx.translate(d.fondo - 0.8, n.y);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(n.texto, 0, 0);
    ctx.restore();
  }
}

function pintarObstaculo(ctx, o) {
  if (o.tipo === 'auto') { pintarAuto(ctx, o, o.color); return; }
  const x1 = o.cx - o.largo / 2, y1 = o.cy - o.ancho / 2;
  if (o.tipo === 'pared') {
    ctx.fillStyle = P.pared;
    ctx.fillRect(x1, y1, o.largo, o.ancho);
    ctx.strokeStyle = P.paredBorde;
    ctx.lineWidth = 0.12;
    ctx.strokeRect(x1 + 0.06, y1 + 0.06, o.largo - 0.12, o.ancho - 0.12);
  } else if (o.tipo === 'columna') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x1 + 0.06, y1 + 0.08, o.largo, o.ancho);
    ctx.fillStyle = P.columna;
    ctx.fillRect(x1, y1, o.largo, o.ancho);
    // cinta de peligro en las caras
    ctx.save();
    ctx.beginPath(); ctx.rect(x1, y1, o.largo, o.ancho); ctx.clip();
    ctx.strokeStyle = P.peligro;
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    for (let k = -1; k < 3; k += 0.25) { ctx.moveTo(x1 + k, y1); ctx.lineTo(x1 + k + o.ancho, y1 + o.ancho); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 0.03;
    ctx.strokeRect(x1, y1, o.largo, o.ancho);
  }
}

function pintarZona(ctx, nivel, cumple, quietoFrac, destello) {
  const ob = nivel.objetivo;
  const z = ob.zona;
  const x1 = z.cx - z.largo / 2, y1 = z.cy - z.ancho / 2;
  ctx.save();
  // Verde: listo. Amarillo: adentro, pero todavía torcido o para el otro lado.
  const color = cumple.ok ? P.zonaOk : cumple.dentro ? P.zonaCasi : P.zona;
  if (ob.tipo === 'salir') {
    const e = nivel.encuadre;
    const baja = ob.rumbo > 0;   // se sale por abajo
    const borde = ob.flecha || 1.6;
    const desde = Math.max(e.y1, y1), hasta = Math.min(e.y2, y1 + z.ancho);
    ctx.setLineDash([0.45, 0.35]);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55 + 0.45 * destello;
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.moveTo(x1, hasta);
    ctx.lineTo(x1, desde);
    // si empieza adentro del encuadre, se cierra: hay que pasar esa línea
    if (desde > e.y1) ctx.lineTo(x1 + z.largo, desde); else ctx.moveTo(x1 + z.largo, desde);
    ctx.lineTo(x1 + z.largo, hasta);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.5 + 0.5 * destello;
    ctx.fillStyle = color;
    pintarFlecha(ctx, z.cx, baja ? e.y2 - borde : e.y1 + borde, ob.rumbo, { punta: 1.1, hombro: 0, cola: 1.0, ala: 0.8, cana: 0.28 });
    ctx.restore();
    return;
  }
  ctx.globalAlpha = cumple.ok ? 0.18 + 0.4 * quietoFrac : 0.10 + 0.15 * destello;
  ctx.fillStyle = cumple.ok ? P.zonaOk : '#ffffff';
  ctx.fillRect(x1, y1, z.largo, z.ancho);
  ctx.globalAlpha = 0.75 + 0.25 * destello;
  ctx.setLineDash([0.35, 0.25]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.08;
  ctx.strokeRect(x1, y1, z.largo, z.ancho);
  ctx.restore();
}

function pintarGuias(ctx, est, sentido) {
  const t = trayectoriaPrevista(est, sentido, 3.4);
  ctx.save();
  ctx.lineWidth = 0.07;
  ctx.lineCap = 'round';
  const color = sentido > 0 ? P.guiaAdelante : P.guiaAtras;
  for (const linea of [t.izq, t.der]) {
    for (let i = 1; i < linea.length; i++) {
      ctx.globalAlpha = 0.85 * (1 - i / linea.length);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(linea[i - 1].x, linea[i - 1].y);
      ctx.lineTo(linea[i].x, linea[i].y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Cámara: encaja el encuadre del nivel en la escena. Con `girar` (pantalla
// horizontal) el mundo se dibuja rotado 90° en sentido horario: lo que en el
// nivel va hacia arriba, en pantalla va hacia la derecha, y la vereda de la
// derecha queda abajo. La física no cambia: solo cambia cómo se mira.
// Devuelve la matriz pantalla = (a·x + c·y + e, b·x + d·y + f), en px CSS.
export function calcularCamara(encuadre, ancho, alto, girar = false) {
  const ew = encuadre.x2 - encuadre.x1, eh = encuadre.y2 - encuadre.y1;
  const cx = (encuadre.x1 + encuadre.x2) / 2, cy = (encuadre.y1 + encuadre.y2) / 2;
  if (!girar) {
    const s = Math.min(ancho / ew, alto / eh);
    return { s, girar, a: s, b: 0, c: 0, d: s, e: ancho / 2 - s * cx, f: alto / 2 - s * cy };
  }
  const s = Math.min(ancho / eh, alto / ew);
  return { s, girar, a: 0, b: s, c: -s, d: 0, e: ancho / 2 + s * cy, f: alto / 2 - s * cx };
}

export function camaraAPantalla(cam, x, y) {
  return { x: cam.a * x + cam.c * y + cam.e, y: cam.b * x + cam.d * y + cam.f };
}

export function camaraAMundo(cam, px, py) {
  const det = cam.a * cam.d - cam.b * cam.c;
  const dx = px - cam.e, dy = py - cam.f;
  return { x: (cam.d * dx - cam.c * dy) / det, y: (-cam.b * dx + cam.a * dy) / det };
}

export function crearPintor(canvas) {
  const ctx = canvas.getContext('2d');
  const capa = document.createElement('canvas');
  const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');
  const cctx = capa.getContext('2d');
  let nivel = null;
  let cssW = 1, cssH = 1, dpr = 1;
  let girar = false;
  let cam = { s: 1, girar: false, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

  function recalcular() {
    cam = calcularCamara(nivel.encuadre, cssW, cssH, girar);
  }

  // Rectángulo del mundo que se ve en la escena (con un metro de sobra).
  function visible() {
    const esquinas = [[0, 0], [cssW, 0], [0, cssH], [cssW, cssH]].map(([x, y]) => camaraAMundo(cam, x, y));
    const xs = esquinas.map(p => p.x), ys = esquinas.map(p => p.y);
    return { x1: Math.min(...xs) - 1, y1: Math.min(...ys) - 1, x2: Math.max(...xs) + 1, y2: Math.max(...ys) + 1 };
  }

  function aPantalla(x, y) {
    return camaraAPantalla(cam, x, y);
  }

  function aMundo(c) {
    c.setTransform(dpr * cam.a, dpr * cam.b, dpr * cam.c, dpr * cam.d, dpr * cam.e, dpr * cam.f);
  }

  function pintarCapaFija() {
    capa.width = canvas.width;
    capa.height = canvas.height;
    const c = cctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = P.fondo;
    c.fillRect(0, 0, capa.width, capa.height);
    aMundo(c);
    const vis = visible();
    if (nivel.decorado.suelo === 'calle') pintarCalle(c, nivel, vis);
    else pintarCochera(c, nivel, vis);
    for (const o of nivel.obstaculos) pintarObstaculo(c, o);
    // fuera del área jugable, más oscuro
    const e = nivel.encuadre;
    c.fillStyle = 'rgba(10,12,15,0.45)';
    c.beginPath();
    c.rect(vis.x1, vis.y1, vis.x2 - vis.x1, vis.y2 - vis.y1);
    c.rect(e.x1, e.y1, e.x2 - e.x1, e.y2 - e.y1);
    c.fill('evenodd');
  }

  // Recorrido de la demostración o de la guía: el camino de cada movimiento
  // (verde adelante, celeste atrás), el auto fantasma donde termina y su número
  // (en píxeles de pantalla, derecho aunque el nivel esté girado).
  function pintarRuta(ruta) {
    const rgb = paso => (paso.dir > 0 ? '61,220,132' : '120,200,255');
    const alfa = i => (i === ruta.actual ? 0.95 : i < ruta.actual ? 0.2 : 0.42);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ruta.pasos.forEach((paso, i) => {
      const actual = i === ruta.actual;
      const r = rectAuto(paso.pose);
      ctx.save();
      ctx.translate(r.cx, r.cy);
      ctx.rotate(r.ang);
      trazarRedondeado(ctx, -r.largo / 2, -r.ancho / 2, r.largo, r.ancho, r.radio);
      ctx.fillStyle = `rgba(${rgb(paso)},${actual ? 0.18 : 0.06})`;
      ctx.fill();
      ctx.setLineDash([0.22, 0.14]);
      ctx.lineWidth = actual ? 0.07 : 0.045;
      ctx.strokeStyle = `rgba(${rgb(paso)},${alfa(i)})`;
      ctx.stroke();
      ctx.restore();
      const pts = paso.ruta;
      if (pts.length < 4) return;
      ctx.setLineDash([0.32, 0.22]);
      ctx.lineWidth = actual ? 0.1 : 0.06;
      ctx.strokeStyle = `rgba(${rgb(paso)},${alfa(i)})`;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
      ctx.stroke();
    });
    ctx.restore();
    // el número de la marca actual va después del auto (pintarNumeros), para que no lo tape
    pintarNumeros(ruta, ruta.pasos.map((p, i) => i).filter(i => i !== ruta.actual));
  }

  function pintarNumeros(ruta, indices) {
    const rgb = paso => (paso.dir > 0 ? '61,220,132' : '120,200,255');
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '800 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const i of indices) {
      if (i < 0 || i >= ruta.pasos.length) continue;
      const paso = ruta.pasos[i];
      const r = rectAuto(paso.pose);
      const q = aPantalla(r.cx, r.cy);
      const actual = i === ruta.actual;
      ctx.globalAlpha = actual ? 1 : i < ruta.actual ? 0.35 : 0.75;
      ctx.fillStyle = actual ? `rgb(${rgb(paso)})` : 'rgba(15,17,20,0.85)';
      ctx.beginPath();
      ctx.arc(q.x, q.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgb(${rgb(paso)})`;
      ctx.stroke();
      ctx.fillStyle = actual ? '#16191d' : `rgb(${rgb(paso)})`;
      ctx.fillText(String(i + 1), q.x, q.y + 0.5);
    }
    ctx.restore();
  }

  return {
    get escala() { return cam.s; },

    get girada() { return girar; },

    ajustar(ancho, alto, girada = false) {
      cssW = Math.max(1, ancho);
      cssH = Math.max(1, alto);
      girar = !!girada;
      dpr = Math.min(window.devicePixelRatio || 1, ZOOM_MAX_DPR);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      if (nivel) { recalcular(); pintarCapaFija(); }
    },

    fijarNivel(n) {
      nivel = n;
      recalcular();
      pintarCapaFija();
    },

    aPantalla,

    // vista: { partida, sentidoGuia, guias, holgura, destello, freno, reversa, ruta }
    // ruta (demostración o guía): { pasos: [{ dir, ruta: [x, y, …], pose }], actual }
    pintar(vista) {
      const p = vista.partida;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(capa, 0, 0);
      aMundo(ctx);
      const quietoFrac = Math.min(1, p.quieto / 0.5);
      pintarZona(ctx, nivel, p.cumple, quietoFrac, vista.destello || 0);
      if (sinMovimiento.matches || Math.floor(performance.now() / 420) % 2 === 0) {   // o quedan prendidas
        for (const o of nivel.obstaculos) if (o.balizas) pintarBalizas(ctx, o);
      }
      if (vista.ruta) pintarRuta(vista.ruta);
      if (vista.guias && p.estado === 'jugando') pintarGuias(ctx, p.est, vista.sentidoGuia || 1);
      const r = rectAuto(p.est);
      pintarAuto(ctx, { ...r, modelo: 'sedan' }, P.propio, { freno: vista.freno, reversa: vista.reversa });
      pintarRuedasEncima(ctx, p.est);
      if (vista.ruta) pintarNumeros(vista.ruta, [vista.ruta.actual]);

      const h = vista.holgura;
      if (p.estado === 'tocado' && p.contacto) {
        const c = p.contacto.punto;
        const pulso = 0.35 + 0.25 * Math.sin(performance.now() / 120);
        ctx.fillStyle = 'rgba(255,59,48,0.25)';
        ctx.beginPath(); ctx.arc(c.x, c.y, pulso + 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = P.toque;
        ctx.lineWidth = 0.08;
        ctx.beginPath(); ctx.arc(c.x, c.y, 0.28, 0, Math.PI * 2); ctx.stroke();
      } else if (h && h.pa && h.d < 1.0) {
        const color = h.d < 0.2 ? '#ff5a4f' : h.d < 0.5 ? '#ffc542' : '#3ddc84';
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.05;
        ctx.beginPath(); ctx.moveTo(h.pa.x, h.pa.y); ctx.lineTo(h.pb.x, h.pb.y); ctx.stroke();
        ctx.fillStyle = color;
        for (const q of [h.pa, h.pb]) { ctx.beginPath(); ctx.arc(q.x, q.y, 0.06, 0, Math.PI * 2); ctx.fill(); }
        // etiqueta en píxeles de pantalla
        const m = aPantalla((h.pa.x + h.pb.x) / 2, (h.pa.y + h.pb.y) / 2);
        const texto = `${Math.max(0, Math.round(h.d * 100))} cm`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.font = '600 13px system-ui, -apple-system, sans-serif';
        const tw = ctx.measureText(texto).width;
        let lx = m.x + 12, ly = m.y - 14;
        lx = Math.min(Math.max(lx, 4), cssW - tw - 16);
        ly = Math.min(Math.max(ly, 14), cssH - 6);
        ctx.fillStyle = 'rgba(15,17,20,0.82)';
        trazarRedondeado(ctx, lx - 6, ly - 11, tw + 12, 20, 10);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(texto, lx, ly - 1);
      }
    },
  };
}
