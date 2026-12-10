// Ajustes y mejores intentos en el almacenamiento local del navegador. Todo
// va envuelto: en modo privado o con el almacenamiento bloqueado (pasa en
// algunos navegadores internos) el juego funciona igual, sin recordar nada.

const PREFIJO = 'estacionar:';

export const AJUSTES_INICIALES = {
  pantalla: 'auto',       // 'auto' (sigue al celular) | 'horizontal' (aunque no gire)
  direccion: 'volante',   // 'volante' | 'flechas'
  pedal: 'deslizar',      // 'deslizar' | 'botones'
  guias: true,
  sonido: true,
  medir: true,            // medición anónima de uso (ver medicion.js)
  vMaxKmh: 10,            // velocidad máxima hacia adelante
  pxTope: 110,            // px de arrastre del centro al tope del volante
};

function leer(clave) {
  try {
    const t = window.localStorage.getItem(PREFIJO + clave);
    return t ? JSON.parse(t) : null;
  } catch (e) {
    return null;
  }
}

function escribir(clave, valor) {
  try {
    window.localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
    return true;
  } catch (e) {
    return false;
  }
}

export function cargarAjustes() {
  const guardados = leer('ajustes') || {};
  const a = { ...AJUSTES_INICIALES };
  for (const k of Object.keys(a)) {
    if (k in guardados && typeof guardados[k] === typeof a[k]) a[k] = guardados[k];
  }
  if (!['auto', 'horizontal'].includes(a.pantalla)) a.pantalla = AJUSTES_INICIALES.pantalla;
  if (!['volante', 'flechas'].includes(a.direccion)) a.direccion = AJUSTES_INICIALES.direccion;
  if (!['deslizar', 'botones'].includes(a.pedal)) a.pedal = AJUSTES_INICIALES.pedal;
  a.vMaxKmh = Math.min(16, Math.max(5, a.vMaxKmh));
  a.pxTope = Math.min(220, Math.max(60, a.pxTope));
  return a;
}

export function guardarAjustes(a) {
  return escribir('ajustes', a);
}

export function cargarMejores() {
  return leer('mejores') || {};
}

// Mejor = menos movimientos; a igualdad, menos tiempo. Devuelve true si mejoró.
export function registrarResultado(nivelId, r) {
  const mejores = cargarMejores();
  const previo = mejores[nivelId];
  const mejor = !previo || r.movimientos < previo.movimientos
    || (r.movimientos === previo.movimientos && r.tiempo < previo.tiempo);
  if (mejor) {
    mejores[nivelId] = { movimientos: r.movimientos, tiempo: Math.round(r.tiempo * 10) / 10, deshechos: r.deshechos };
    escribir('mejores', mejores);
  }
  return mejor;
}
