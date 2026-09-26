// Historial por ítem para elegir qué practicar: recomendado (primero lo
// fallado sin recuperar, después lo nunca visto y al final lo más viejo),
// solo lo fallado, solo lo nunca visto o al azar. La lógica es pura; leer y
// guardar toleran un almacenamiento bloqueado, lleno o con datos corruptos.
import { GRUPOS_PREGUNTAS, modoDeItem } from './quiz.js';
import { barajar, preguntasParaPractica, senalesTodas } from './data.js';

export const CLAVE_HISTORIAL = 'examen-conducir:historial';
const VERSION = 1;
export const ENFOQUES = ['recomendado', 'fallos', 'nuevas', 'azar'];

// Las preguntas equivalentes (misma pregunta y misma respuesta con otra
// redacción) comparten estado; las de mismo enunciado con otra respuesta, no.
const CANONICA = new Map(GRUPOS_PREGUNTAS.filter(g => g.tipo === 'equivalente')
  .flatMap(g => g.ids.map(id => [id, g.ids[0]])));

// 'q001', 'senal:<id>' (qué indica) o 'forma:<id>' (qué tipo es por su forma).
export function claveDe(tipo, id, modo = 'nombre') {
  if (tipo === 'pregunta') return CANONICA.get(id) || id;
  return `${modo === 'categoria' ? 'forma' : 'senal'}:${id}`;
}

export function claveDeItem(item) {
  return claveDe(item.tipo, item.id, item.tipo === 'senal' ? modoDeItem(item) : undefined);
}

function historialVacio() {
  return { version: VERSION, items: {} };
}

const numero = v => (Number.isFinite(v) && v >= 0 ? v : 0);

// Lo que no tiene forma de historial se descarta entrada por entrada.
export function normalizarHistorial(valor) {
  const h = historialVacio();
  if (!valor || valor.version !== VERSION || !valor.items || typeof valor.items !== 'object' || Array.isArray(valor.items)) return h;
  for (const [clave, e] of Object.entries(valor.items)) {
    if (!e || typeof e !== 'object') continue;
    const vistas = Math.floor(numero(e.vistas));
    if (!vistas) continue;
    h.items[clave] = {
      vistas,
      fallos: Math.min(vistas, Math.floor(numero(e.fallos))),
      ultimoFallo: numero(e.ultimoFallo),
      ultimaVista: numero(e.ultimaVista),
    };
  }
  return h;
}

// En algunos navegadores, con el almacenamiento bloqueado, hasta leer la
// propiedad localStorage lanza una excepción.
function almacenamiento() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

// null si no hay almacenamiento: entonces no se ofrece elegir y se practica al azar.
export function leerHistorial(almacen = almacenamiento()) {
  if (!almacen) return null;
  let crudo;
  try { crudo = almacen.getItem(CLAVE_HISTORIAL); } catch { return null; }
  try { return normalizarHistorial(JSON.parse(crudo)); } catch { return historialVacio(); }
}

// false si no se pudo guardar (bloqueado o sin cuota): la práctica sigue igual.
export function guardarHistorial(historial, almacen = almacenamiento()) {
  if (!almacen) return false;
  try {
    almacen.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
    return true;
  } catch {
    return false;
  }
}

export function anotar(historial, item, acierto, ahora = Date.now()) {
  // El reintento del final de la tanda llega con la respuesta recién vista:
  // no recupera el fallo (ni suma otro). Lo pendiente se resuelve en otra tanda.
  if (item.reintento) return historial;
  const clave = claveDeItem(item);
  const previo = historial.items[clave] || { vistas: 0, fallos: 0, ultimoFallo: 0, ultimaVista: 0 };
  const e = { ...previo, vistas: previo.vistas + 1 };
  if (acierto) {
    // un acierto posterior recupera el fallo aunque caiga en el mismo milisegundo
    e.ultimaVista = Math.max(ahora, previo.ultimoFallo + 1);
  } else {
    e.fallos = previo.fallos + 1;
    e.ultimoFallo = ahora;
    e.ultimaVista = ahora;
  }
  historial.items[clave] = e;
  return historial;
}

// Lee, anota y guarda de una vez. `respuestas`: [{ item, acierto }].
export function registrarRespuestas(respuestas, ahora = Date.now(), almacen = almacenamiento()) {
  const h = leerHistorial(almacen);
  if (!h || !respuestas.length) return false;
  for (const { item, acierto } of respuestas) anotar(h, item, acierto, ahora);
  return guardarHistorial(h, almacen);
}

// 'pendiente' (la última vez se falló), 'nueva' (nunca vista) o 'vista'.
export function estadoDe(historial, clave) {
  const e = historial?.items[clave];
  if (!e) return 'nueva';
  return e.fallos > 0 && e.ultimoFallo >= e.ultimaVista ? 'pendiente' : 'vista';
}

// Cada cuenta es lo que traería ese filtro sin límite de cantidad: las
// pendientes, una por clave (ver elegirPorEnfoque).
export function contarPorEstado(pool, { historial, tipo, modo }) {
  const cuenta = { pendiente: 0, nueva: 0, vista: 0 };
  const pendientes = new Set();
  for (const r of pool) {
    const clave = claveDe(tipo, r.id, modo);
    const estado = estadoDe(historial, clave);
    if (estado === 'pendiente') pendientes.add(clave);
    else cuenta[estado]++;
  }
  cuenta.pendiente = pendientes.size;
  return cuenta;
}

// Las preguntas equivalentes comparten clave: un solo fallo las deja
// pendientes a todas. Se repasa una sola, al azar; las otras redacciones
// quedan aparte (la práctica completa las muestra igual).
function unaPorClave(lista) {
  const claves = new Set();
  const unicas = [];
  const repetidas = [];
  for (const x of barajar(lista)) {
    if (claves.has(x.clave)) repetidas.push(x);
    else { claves.add(x.clave); unicas.push(x); }
  }
  return { unicas, repetidas };
}

// Todo lo fallado sin recuperar: preguntas y señales, por nombre y por forma.
export function contarParaRepasar(historial, datos) {
  if (!historial) return 0;
  const senales = senalesTodas(datos);
  return contarPorEstado(preguntasParaPractica(datos), { historial, tipo: 'pregunta' }).pendiente
    + contarPorEstado(senales, { historial, tipo: 'senal', modo: 'nombre' }).pendiente
    + contarPorEstado(senales, { historial, tipo: 'senal', modo: 'categoria' }).pendiente;
}

// Registros crudos (preguntas del banco o señales) -> los n que se practican.
export function elegirPorEnfoque(pool, n, { enfoque = 'azar', historial = null, tipo, modo } = {}) {
  if (!historial || !ENFOQUES.includes(enfoque) || enfoque === 'azar') return barajar(pool).slice(0, n);
  const conEstado = pool.map(r => {
    const clave = claveDe(tipo, r.id, modo);
    return { r, clave, estado: estadoDe(historial, clave) };
  });
  const en = estado => barajar(conEstado.filter(x => x.estado === estado));
  const pendientes = unaPorClave(conEstado.filter(x => x.estado === 'pendiente'));
  let orden;
  if (enfoque === 'fallos') orden = pendientes.unicas;
  else if (enfoque === 'nuevas') orden = en('nueva');
  else {
    const vistas = en('vista').sort((a, b) => historial.items[a.clave].ultimaVista - historial.items[b.clave].ultimaVista);
    orden = [...pendientes.unicas, ...en('nueva'), ...vistas, ...pendientes.repetidas];
  }
  return barajar(orden.slice(0, n).map(x => x.r));
}

// Función `elegir` para nuevaTanda; null (azar) sin historial o sin enfoque.
export function eleccion(historial, enfoque) {
  if (!historial || !enfoque || enfoque === 'azar') return null;
  return (pool, n, meta) => elegirPorEnfoque(pool, n, { ...meta, enfoque, historial });
}
