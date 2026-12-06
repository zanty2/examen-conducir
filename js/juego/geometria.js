// Geometría 2D pura (sin DOM): rectángulos orientados con esquinas redondeadas,
// separación exacta entre ellos y pruebas de inclusión. Unidades: metros.
//
// Un rectángulo redondeado es un «núcleo» rectangular inflado por un radio
// (suma de Minkowski con un disco). Así la forma que se dibuja es exactamente
// la que choca: dos formas se tocan cuando la distancia entre sus núcleos es
// menor o igual que la suma de los radios.

// Rectángulo: { cx, cy, largo, ancho, ang, radio }. `largo` va a lo largo de
// `ang` (0 = hacia la derecha, positivo = horario en pantalla, Y hacia abajo).

export function esquinasNucleo(r) {
  const rad = r.radio || 0;
  const l = r.largo / 2 - rad, w = r.ancho / 2 - rad;
  const ux = Math.cos(r.ang), uy = Math.sin(r.ang);
  const nx = -uy, ny = ux;
  return [
    { x: r.cx + ux * l + nx * w, y: r.cy + uy * l + ny * w },
    { x: r.cx + ux * l - nx * w, y: r.cy + uy * l - ny * w },
    { x: r.cx - ux * l - nx * w, y: r.cy - uy * l - ny * w },
    { x: r.cx - ux * l + nx * w, y: r.cy - uy * l + ny * w },
  ];
}

// Forma lista para pruebas rápidas: núcleo, radio y círculo envolvente.
export function prepararForma(r) {
  const pts = esquinasNucleo(r);
  return {
    pts,
    radio: r.radio || 0,
    cx: r.cx, cy: r.cy,
    envolvente: Math.hypot(r.largo / 2, r.ancho / 2),
  };
}

// ¿Se superponen dos cuadriláteros convexos? (SAT con los 4 ejes; tocarse cuenta.)
export function solapan(A, B) {
  for (const pts of [A, B]) {
    for (let i = 0; i < 2; i++) {
      const ex = pts[i + 1].x - pts[i].x;
      const ey = pts[i + 1].y - pts[i].y;
      const ax = -ey, ay = ex;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (let k = 0; k < 4; k++) {
        const da = A[k].x * ax + A[k].y * ay;
        if (da < minA) minA = da;
        if (da > maxA) maxA = da;
        const db = B[k].x * ax + B[k].y * ay;
        if (db < minB) minB = db;
        if (db > maxB) maxB = db;
      }
      if (maxA < minB || maxB < minA) return false;
    }
  }
  return true;
}

function puntoSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const qx = ax + t * dx, qy = ay + t * dy;
  return { d: Math.hypot(px - qx, py - qy), x: qx, y: qy };
}

// Distancia entre dos cuadriláteros convexos que no se superponen, con los
// puntos más cercanos de cada uno.
export function distanciaNucleos(A, B) {
  let mejor = Infinity, pa = null, pb = null;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const b1 = B[j], b2 = B[(j + 1) & 3];
      const r1 = puntoSegmento(A[i].x, A[i].y, b1.x, b1.y, b2.x, b2.y);
      if (r1.d < mejor) { mejor = r1.d; pa = A[i]; pb = { x: r1.x, y: r1.y }; }
      const a1 = A[j], a2 = A[(j + 1) & 3];
      const r2 = puntoSegmento(B[i].x, B[i].y, a1.x, a1.y, a2.x, a2.y);
      if (r2.d < mejor) { mejor = r2.d; pa = { x: r2.x, y: r2.y }; pb = B[i]; }
    }
  }
  return { d: mejor, pa, pb };
}

// Separación entre dos formas redondeadas: distancia libre entre sus bordes
// (negativa o cero si se tocan) y los puntos de cada borde más cercanos.
export function separacion(A, B) {
  if (solapan(A.pts, B.pts)) {
    return { d: -(A.radio + B.radio) || -1e-9, pa: { x: A.cx, y: A.cy }, pb: { x: B.cx, y: B.cy } };
  }
  const n = distanciaNucleos(A.pts, B.pts);
  const dx = n.pb.x - n.pa.x, dy = n.pb.y - n.pa.y;
  const largo = Math.hypot(dx, dy) || 1;
  const ux = dx / largo, uy = dy / largo;
  return {
    d: n.d - A.radio - B.radio,
    pa: { x: n.pa.x + ux * A.radio, y: n.pa.y + uy * A.radio },
    pb: { x: n.pb.x - ux * B.radio, y: n.pb.y - uy * B.radio },
  };
}

// Prueba rápida de contacto con descarte por círculos envolventes.
export function seTocan(A, B) {
  const dx = A.cx - B.cx, dy = A.cy - B.cy;
  const alcance = A.envolvente + B.envolvente;
  if (dx * dx + dy * dy > alcance * alcance) return false;
  if (solapan(A.pts, B.pts)) return true;
  return distanciaNucleos(A.pts, B.pts).d <= A.radio + B.radio;
}

// ¿La forma redondeada A queda entera dentro del rectángulo (sin redondeo) `zona`?
export function dentroDe(A, zona) {
  const ux = Math.cos(zona.ang), uy = Math.sin(zona.ang);
  const nx = -uy, ny = ux;
  const l = zona.largo / 2 - A.radio, w = zona.ancho / 2 - A.radio;
  if (l < 0 || w < 0) return false;
  return A.pts.every(p => {
    const dx = p.x - zona.cx, dy = p.y - zona.cy;
    return Math.abs(dx * ux + dy * uy) <= l + 1e-9 && Math.abs(dx * nx + dy * ny) <= w + 1e-9;
  });
}

export function normalizarAngulo(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function difAngulo(a, b) {
  return normalizarAngulo(a - b);
}

// Rectángulo alineado con los ejes a partir de sus bordes.
export function rectEjes(x1, y1, x2, y2, extra = {}) {
  return { cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, largo: x2 - x1, ancho: y2 - y1, ang: 0, radio: 0, ...extra };
}
