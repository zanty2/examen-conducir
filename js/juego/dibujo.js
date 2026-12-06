// Dibujo de la escena en Canvas 2D. Lo que no se mueve (suelo, veredas,
// árboles, autos estacionados, columnas) se pinta una vez en una capa aparte;
// cada cuadro solo agrega el auto del jugador, la zona, las guías y las medidas.
// Los colores salen de los tokens --juego-* de css/styles.css (tema claro u
// oscuro); la forma de cada cosa es la que choca: nada sobresale del contorno.

import { AUTO, angulosRuedas, rectAuto, trayectoriaPrevista } from './fisica.js';

// Valores de respaldo (tema claro) por si la hoja de estilos no cargó.
const RESPALDO = {
  'juego-fondo': '#e9e5dc', 'juego-asfalto': '#6e7680', 'juego-asfalto-claro': '#788089',
  'juego-linea': '#ffffff', 'juego-vereda': '#e7e0d2', 'juego-vereda-junta': 'rgba(60,50,30,.10)',
  'juego-cordon': '#f7f4ee', 'juego-pasto': '#a5cf87', 'juego-arbol': '#5c9a4d', 'juego-arbol-luz': '#82c068',
  'juego-piso': '#8b929a', 'juego-piso-pasillo': '#80878f', 'juego-pared': '#5b6169', 'juego-columna': '#ece8df',
  'juego-peligro': '#f2c230', 'juego-propio': '#ff6a2b', 'juego-ok': '#22b35e', 'juego-casi': '#f5b52e',
  'juego-toque': '#e5372c', 'juego-adelante': '#22b35e', 'juego-atras': '#2f8fe0', 'juego-vidrio': '#26313d',
};

let paleta = null;
let versionPaleta = 0;

export function paletaJuego() {
  if (!paleta) {
    paleta = { ...RESPALDO };
    if (typeof document !== 'undefined') {
      const cs = getComputedStyle(document.documentElement);
      for (const k of Object.keys(RESPALDO)) {
        const v = cs.getPropertyValue('--' + k).trim();
        if (v) paleta[k] = v;
      }
    }
  }
  return paleta;
}

function invalidarPaleta() { paleta = null; versionPaleta++; }

if (typeof window !== 'undefined' && typeof MutationObserver !== 'undefined') {
  new MutationObserver(invalidarPaleta).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', invalidarPaleta);
  }
}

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

function rgb(color) {
  if (color.startsWith('#')) {
    const n = parseInt(color.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = color.match(/[\d.]+/g);
  return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
}

// k > 0 aclara hacia el blanco; k < 0 oscurece.
function tono(color, k, alfa = 1) {
  const f = c => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
  const [r, g, b] = rgb(color);
  return alfa < 1 ? `rgba(${f(r)},${f(g)},${f(b)},${alfa})` : `rgb(${f(r)},${f(g)},${f(b)})`;
}

function conAlfa(color, a) {
  const [r, g, b] = rgb(color);
  return `rgba(${r},${g},${b},${a})`;
}

// Pseudoazar fijo: el mismo nivel siempre se ve igual.
function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Auto visto desde arriba, en su marco local: +x hacia la trompa, +y hacia su
// derecha. Carrocería con volumen (más clara en el centro), vidrios con
// reflejo, techo, faros y luces de freno. Todo dentro del contorno que choca.
function pintarAuto(ctx, r, color, P, opciones = {}) {
  const { largo: L, ancho: W, radio } = r;
  ctx.save();
  ctx.translate(r.cx, r.cy);
  ctx.rotate(r.ang);
  const pickup = r.modelo === 'pickup';
  const utilitario = r.modelo === 'utilitario';

  // sombra suave sobre el piso
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  trazarRedondeado(ctx, -L / 2 + 0.05, -W / 2 + 0.12, L + 0.02, W + 0.02, radio + 0.04);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  trazarRedondeado(ctx, -L / 2 + 0.02, -W / 2 + 0.06, L, W, radio);
  ctx.fill();

  if (opciones.ruedas) pintarRuedas(ctx, opciones.delta || 0, L);

  // carrocería: degradé de los costados (más oscuros) al centro (más claro)
  const g = ctx.createLinearGradient(0, -W / 2, 0, W / 2);
  g.addColorStop(0, tono(color, -0.22));
  g.addColorStop(0.28, tono(color, 0.06));
  g.addColorStop(0.5, tono(color, 0.16));
  g.addColorStop(0.72, tono(color, 0.06));
  g.addColorStop(1, tono(color, -0.22));
  ctx.fillStyle = g;
  trazarRedondeado(ctx, -L / 2, -W / 2, L, W, radio);
  ctx.fill();
  ctx.lineWidth = opciones.borde ? 0.07 : 0.03;
  ctx.strokeStyle = opciones.borde || 'rgba(0,0,0,0.38)';
  ctx.stroke();

  // proporciones (desde la trompa)
  const capot = pickup ? 1.1 : utilitario ? 0.75 : L * 0.25;
  const parabrisas = utilitario ? 0.5 : 0.62;
  const techo = pickup ? 1.25 : utilitario ? L * 0.52 : L * 0.36;
  const luneta = pickup ? 0.16 : utilitario ? 0.12 : 0.42;
  const xf = L / 2;
  const x1 = xf - capot, x2 = x1 - parabrisas, x3 = x2 - techo, x4 = x3 - luneta;
  const wi = W / 2 - 0.14;

  // línea del capot
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 0.025;
  ctx.beginPath();
  ctx.moveTo(xf - 0.12, 0); ctx.lineTo(x1 + 0.08, 0);
  ctx.stroke();

  // vidrios
  const vidrio = ctx.createLinearGradient(x2, 0, x1, 0);
  vidrio.addColorStop(0, tono(P['juego-vidrio'], 0.05));
  vidrio.addColorStop(1, tono(P['juego-vidrio'], 0.28));
  ctx.fillStyle = vidrio;
  ctx.beginPath();
  ctx.moveTo(x1, -wi + 0.07); ctx.quadraticCurveTo(x1 + 0.08, 0, x1, wi - 0.07);
  ctx.lineTo(x2, wi); ctx.lineTo(x2, -wi);
  ctx.closePath(); ctx.fill();
  // reflejo del parabrisas
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(x1 - 0.12, -wi * 0.55); ctx.lineTo(x2 + 0.12, -wi * 0.15);
  ctx.stroke();

  // techo
  const gt = ctx.createLinearGradient(0, -wi, 0, wi);
  gt.addColorStop(0, tono(color, 0.0));
  gt.addColorStop(0.5, tono(color, 0.26));
  gt.addColorStop(1, tono(color, 0.0));
  ctx.fillStyle = gt;
  trazarRedondeado(ctx, x3, -wi, techo, wi * 2, 0.16);
  ctx.fill();
  // ventanillas laterales
  ctx.fillStyle = P['juego-vidrio'];
  trazarRedondeado(ctx, x3 + 0.06, -wi - 0.03, techo - 0.12, 0.1, 0.04); ctx.fill();
  trazarRedondeado(ctx, x3 + 0.06, wi - 0.07, techo - 0.12, 0.1, 0.04); ctx.fill();
  // luneta
  ctx.fillStyle = tono(P['juego-vidrio'], 0.12);
  ctx.beginPath();
  ctx.moveTo(x3, -wi); ctx.lineTo(x3, wi);
  ctx.lineTo(x4, wi - 0.08); ctx.lineTo(x4, -wi + 0.08);
  ctx.closePath(); ctx.fill();

  if (pickup) {
    // caja de carga con sus nervios
    const xc = -L / 2 + 0.12, wc = x4 - xc - 0.1;
    ctx.fillStyle = tono(color, -0.12);
    trazarRedondeado(ctx, xc, -wi, wc, wi * 2, 0.06);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    for (let y = -wi + 0.22; y < wi - 0.1; y += 0.22) { ctx.moveTo(xc + 0.08, y); ctx.lineTo(xc + wc - 0.08, y); }
    ctx.stroke();
  }

  // faros y luces traseras
  const luzW = Math.min(0.36, W * 0.21);
  ctx.fillStyle = opciones.reversa ? '#fffbe8' : '#fff1bf';
  trazarRedondeado(ctx, xf - 0.12, -W / 2 + 0.1, 0.09, luzW, 0.04); ctx.fill();
  trazarRedondeado(ctx, xf - 0.12, W / 2 - 0.1 - luzW, 0.09, luzW, 0.04); ctx.fill();
  ctx.fillStyle = opciones.freno ? '#ff2a1f' : '#a52a24';
  trazarRedondeado(ctx, -L / 2 + 0.03, -W / 2 + 0.1, 0.08, luzW, 0.03); ctx.fill();
  trazarRedondeado(ctx, -L / 2 + 0.03, W / 2 - 0.1 - luzW, 0.08, luzW, 0.03); ctx.fill();
  if (opciones.freno) {
    ctx.fillStyle = 'rgba(255,60,40,0.28)';
    for (const y of [-W / 2 + 0.1 + luzW / 2, W / 2 - 0.1 - luzW / 2]) {
      ctx.beginPath(); ctx.arc(-L / 2 + 0.06, y, 0.22, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (opciones.reversa) {
    ctx.fillStyle = '#ffffff';
    trazarRedondeado(ctx, -L / 2 + 0.03, -0.28, 0.07, 0.18, 0.02); ctx.fill();
    trazarRedondeado(ctx, -L / 2 + 0.03, 0.10, 0.07, 0.18, 0.02); ctx.fill();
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
    ctx.fillStyle = '#16181b';
    trazarRedondeado(ctx, -rueda.largo / 2, -rueda.ancho / 2 - 0.05, rueda.largo, rueda.ancho + 0.1, 0.07);
    ctx.fill();
    ctx.restore();
  }
}

// Las ruedas delanteras se marcan encima del capot para que se vea hacia
// dónde apuntan: es la información que más importa al maniobrar.
function pintarRuedasEncima(ctx, est) {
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
    ctx.fillStyle = 'rgba(18,20,23,0.85)';
    trazarRedondeado(ctx, -rueda.largo / 2, -rueda.ancho / 2, rueda.largo, rueda.ancho, 0.07);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function pintarArbol(ctx, a, P, r) {
  // cantero de tierra
  ctx.fillStyle = 'rgba(120,90,60,0.35)';
  trazarRedondeado(ctx, a.x - 0.45, a.y - 0.45, 0.9, 0.9, 0.12);
  ctx.fill();
  // sombra de la copa
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.arc(a.x + 0.25, a.y + 0.3, a.r, 0, Math.PI * 2); ctx.fill();
  // copa: varios círculos, uno más claro arriba a la izquierda
  const bolas = [];
  for (let k = 0; k < 6; k++) {
    const ang = k / 6 * Math.PI * 2 + r() * 0.6;
    const d = a.r * (0.42 + r() * 0.12);
    bolas.push([a.x + Math.cos(ang) * d, a.y + Math.sin(ang) * d, a.r * (0.5 + r() * 0.12)]);
  }
  ctx.fillStyle = tono(P['juego-arbol'], -0.18);
  for (const [x, y, rr] of bolas) { ctx.beginPath(); ctx.arc(x + 0.05, y + 0.06, rr, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = P['juego-arbol'];
  for (const [x, y, rr] of bolas) { ctx.beginPath(); ctx.arc(x, y, rr * 0.94, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.arc(a.x, a.y, a.r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = P['juego-arbol-luz'];
  ctx.beginPath(); ctx.arc(a.x - a.r * 0.28, a.y - a.r * 0.3, a.r * 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.arc(a.x - a.r * 0.36, a.y - a.r * 0.4, a.r * 0.18, 0, Math.PI * 2); ctx.fill();
}

// Puntitos del asfalto: le sacan lo de plano liso sin distraer.
function pintarGrano(ctx, x1, y1, x2, y2, semilla, claro) {
  const r = azar(semilla);
  const n = Math.min(1600, Math.round((x2 - x1) * (y2 - y1) * 4));
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = r() < 0.5 ? `rgba(255,255,255,${claro ? 0.07 : 0.04})` : 'rgba(0,0,0,0.07)';
    const s = 0.03 + r() * 0.05;
    ctx.fillRect(x1 + r() * (x2 - x1), y1 + r() * (y2 - y1), s, s);
  }
}

function pintarVereda(ctx, v, vis, P, haciaCalle) {
  const x1 = v.cx - v.largo / 2, y1 = Math.max(v.cy - v.ancho / 2, vis.y1);
  const x2 = x1 + v.largo, y2 = Math.min(v.cy + v.ancho / 2, vis.y2);
  ctx.fillStyle = P['juego-vereda'];
  ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
  // baldosas de 40 cm
  ctx.strokeStyle = P['juego-vereda-junta'];
  ctx.lineWidth = 0.025;
  ctx.beginPath();
  for (let x = Math.ceil(x1 / 0.4) * 0.4; x < x2; x += 0.4) { ctx.moveTo(x, y1); ctx.lineTo(x, y2); }
  for (let y = Math.ceil(y1 / 0.4) * 0.4; y < y2; y += 0.4) { ctx.moveTo(x1, y); ctx.lineTo(x2, y); }
  ctx.stroke();
  // franja de pasto del lado de afuera
  const anchoPasto = 0.9;
  ctx.fillStyle = P['juego-pasto'];
  const xp = haciaCalle > 0 ? x2 - 2.2 - anchoPasto : x1 + 2.2;
  if (x2 - x1 > 4) ctx.fillRect(xp, y1, anchoPasto, y2 - y1);
  // cordón: borde claro con su sombra sobre la calle
  const xc = haciaCalle > 0 ? x2 - 0.16 : x1;
  ctx.fillStyle = P['juego-cordon'];
  ctx.fillRect(xc, y1, 0.16, y2 - y1);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(haciaCalle > 0 ? x2 : x1 - 0.07, y1, 0.07, y2 - y1);
}

function pintarFlecha(ctx, f, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(f.x, f.y - 1.3);
  ctx.lineTo(f.x + 0.55, f.y - 0.45);
  ctx.lineTo(f.x + 0.18, f.y - 0.45);
  ctx.lineTo(f.x + 0.18, f.y + 1.1);
  ctx.lineTo(f.x - 0.18, f.y + 1.1);
  ctx.lineTo(f.x - 0.18, f.y - 0.45);
  ctx.lineTo(f.x - 0.55, f.y - 0.45);
  ctx.closePath();
  ctx.fill();
}

// Calle o playa: asfalto, veredas con cordón, árboles, flechas y (en la playa)
// las líneas de cada lugar.
function pintarExterior(ctx, nivel, vis, P) {
  const d = nivel.decorado;
  ctx.fillStyle = P['juego-asfalto'];
  ctx.fillRect(vis.x1, vis.y1, vis.x2 - vis.x1, vis.y2 - vis.y1);
  if (d.pasillo) {
    ctx.fillStyle = P['juego-asfalto-claro'];
    ctx.fillRect(d.pasillo.x1, vis.y1, d.pasillo.x2 - d.pasillo.x1, vis.y2 - vis.y1);
  }
  pintarGrano(ctx, vis.x1, vis.y1, vis.x2, vis.y2, nivel.numero * 97 + 13, true);
  const e = nivel.encuadre;
  const medio = (e.x1 + e.x2) / 2;
  for (const v of d.veredas) {
    const izquierda = v.cx < medio;
    pintarVereda(ctx, v, vis, P, izquierda ? 1 : -1);
  }
  if (d.lineas) {
    ctx.strokeStyle = P['juego-linea'];
    ctx.lineWidth = 0.1;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    for (const l of d.lineas) { ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); }
    ctx.stroke();
  }
  for (const f of d.flechas || []) pintarFlecha(ctx, f, conAlfa(P['juego-linea'], 0.6));
  const r = azar(nivel.numero * 31 + 7);
  for (const a of d.arboles || []) pintarArbol(ctx, a, P, r);
}

function pintarCochera(ctx, nivel, vis, P) {
  const d = nivel.decorado;
  ctx.fillStyle = P['juego-piso'];
  ctx.fillRect(vis.x1, vis.y1, vis.x2 - vis.x1, vis.y2 - vis.y1);
  ctx.fillStyle = P['juego-piso-pasillo'];
  ctx.fillRect(d.pasillo.x1, vis.y1, d.pasillo.x2 - d.pasillo.x1, vis.y2 - vis.y1);
  pintarGrano(ctx, vis.x1, vis.y1, vis.x2, vis.y2, 4242, false);
  // juntas del hormigón
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  for (let y = Math.ceil(vis.y1 / 3) * 3; y < vis.y2; y += 3) { ctx.moveTo(d.pasillo.x1, y); ctx.lineTo(d.pasillo.x2, y); }
  ctx.stroke();
  // manchas de aceite
  ctx.fillStyle = 'rgba(30,30,30,0.10)';
  for (const [x, y, r] of [[1.6, 3.0, 0.5], [3.3, 9.0, 0.7], [2.2, 12.5, 0.45], [7.4, 7.2, 0.6]]) {
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = P['juego-linea'];
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  for (const y of d.lineas) { ctx.moveTo(d.pasillo.x2, y); ctx.lineTo(d.fondo, y); }
  ctx.stroke();
  ctx.fillStyle = conAlfa(P['juego-linea'], 0.8);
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

function pintarObstaculo(ctx, o, P) {
  if (o.tipo === 'auto') { pintarAuto(ctx, o, o.color, P); return; }
  const x1 = o.cx - o.largo / 2, y1 = o.cy - o.ancho / 2;
  if (o.tipo === 'pared') {
    ctx.fillStyle = P['juego-pared'];
    ctx.fillRect(x1, y1, o.largo, o.ancho);
    ctx.strokeStyle = tono(P['juego-pared'], 0.18);
    ctx.lineWidth = 0.1;
    ctx.strokeRect(x1 + 0.05, y1 + 0.05, o.largo - 0.1, o.ancho - 0.1);
  } else if (o.tipo === 'columna') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x1 + 0.06, y1 + 0.08, o.largo, o.ancho);
    ctx.fillStyle = P['juego-columna'];
    ctx.fillRect(x1, y1, o.largo, o.ancho);
    ctx.save();
    ctx.beginPath(); ctx.rect(x1, y1, o.largo, o.ancho); ctx.clip();
    ctx.strokeStyle = P['juego-peligro'];
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    for (let k = -1; k < 3; k += 0.25) { ctx.moveTo(x1 + k, y1); ctx.lineTo(x1 + k + o.ancho, y1 + o.ancho); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 0.03;
    ctx.strokeRect(x1, y1, o.largo, o.ancho);
  }
}

function pintarZona(ctx, nivel, cumple, quietoFrac, destello, P) {
  const ob = nivel.objetivo;
  const z = ob.zona;
  ctx.save();
  if (ob.tipo === 'salir') {
    const e = nivel.encuadre;
    const x1 = z.cx - z.largo / 2;
    const color = cumple.dentro ? P['juego-ok'] : P['juego-linea'];
    ctx.setLineDash([0.45, 0.35]);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.6 + 0.4 * destello;
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(x1, e.y1); ctx.lineTo(x1, e.y2);
    ctx.moveTo(x1 + z.largo, e.y1); ctx.lineTo(x1 + z.largo, e.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.6 + 0.4 * destello;
    pintarFlecha(ctx, { x: z.cx, y: e.y1 + 2.0 }, color);
    ctx.restore();
    return;
  }
  ctx.translate(z.cx, z.cy);
  ctx.rotate(z.ang || 0);
  const x1 = -z.largo / 2, y1 = -z.ancho / 2;
  let color = P['juego-linea'];
  if (cumple.ok) color = P['juego-ok'];
  else if (cumple.dentro) color = P['juego-casi'];
  ctx.globalAlpha = cumple.ok ? 0.22 + 0.4 * quietoFrac : 0.12 + 0.15 * destello;
  ctx.fillStyle = cumple.ok ? P['juego-ok'] : P['juego-linea'];
  trazarRedondeado(ctx, x1, y1, z.largo, z.ancho, 0.12);
  ctx.fill();
  ctx.globalAlpha = 0.85 + 0.15 * destello;
  ctx.setLineDash([0.35, 0.22]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.restore();
}

function pintarGuias(ctx, est, sentido) {
  const t = trayectoriaPrevista(est, sentido, 3.4);
  ctx.save();
  ctx.lineWidth = 0.08;
  ctx.lineCap = 'round';
  const color = sentido > 0 ? '255,214,64' : '130,205,255';
  for (const linea of [t.izq, t.der]) {
    for (let i = 1; i < linea.length; i++) {
      ctx.strokeStyle = `rgba(${color},${(0.9 * (1 - i / linea.length)).toFixed(3)})`;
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
  const cctx = capa.getContext('2d');
  let nivel = null;
  let cssW = 1, cssH = 1, dpr = 1;
  let girar = false;
  let cam = { s: 1, girar: false, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  let versionCapa = -1;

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
    const P = paletaJuego();
    versionCapa = versionPaleta;
    capa.width = canvas.width;
    capa.height = canvas.height;
    const c = cctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = P['juego-fondo'];
    c.fillRect(0, 0, capa.width, capa.height);
    aMundo(c);
    const vis = visible();
    if (nivel.decorado.suelo === 'cochera') pintarCochera(c, nivel, vis, P);
    else pintarExterior(c, nivel, vis, P);
    for (const o of nivel.obstaculos) pintarObstaculo(c, o, P);
    // fuera del área jugable, velado con el fondo de la página
    const e = nivel.encuadre;
    c.fillStyle = conAlfa(P['juego-fondo'], 0.55);
    c.beginPath();
    c.rect(vis.x1, vis.y1, vis.x2 - vis.x1, vis.y2 - vis.y1);
    c.rect(e.x1, e.y1, e.x2 - e.x1, e.y2 - e.y1);
    c.fill('evenodd');
  }

  // Recorrido de la demostración o de la guía: el camino de cada movimiento
  // (verde adelante, celeste atrás), el auto fantasma donde termina y su número
  // (en píxeles de pantalla, derecho aunque el nivel esté girado).
  function colorPaso(paso) {
    const P = paletaJuego();
    return rgb(paso.dir > 0 ? P['juego-adelante'] : P['juego-atras']).join(',');
  }

  function pintarRuta(ruta) {
    const rgb = colorPaso;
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
    const rgb = colorPaso;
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
      const P = paletaJuego();
      if (versionCapa !== versionPaleta) pintarCapaFija();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(capa, 0, 0);
      aMundo(ctx);
      const quietoFrac = Math.min(1, p.quieto / 0.5);
      pintarZona(ctx, nivel, p.cumple, quietoFrac, vista.destello || 0, P);
      if (vista.ruta) pintarRuta(vista.ruta);
      if (vista.guias && p.estado === 'jugando') pintarGuias(ctx, p.est, vista.sentidoGuia || 1);
      const r = rectAuto(p.est);
      pintarAuto(ctx, { ...r, modelo: 'sedan' }, P['juego-propio'], P, { freno: vista.freno, reversa: vista.reversa, borde: '#ffffff' });
      pintarRuedasEncima(ctx, p.est);
      if (vista.ruta) pintarNumeros(vista.ruta, [vista.ruta.actual]);

      const h = vista.holgura;
      if (p.estado === 'tocado' && p.contacto) {
        const c = p.contacto.punto;
        const pulso = 0.35 + 0.25 * Math.sin(performance.now() / 120);
        ctx.fillStyle = 'rgba(255,59,48,0.25)';
        ctx.beginPath(); ctx.arc(c.x, c.y, pulso + 0.25, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = P['juego-toque'];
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
