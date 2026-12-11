// Historial por ítem para elegir qué practicar: recomendado (primero lo
// fallado, después lo que toca repasar y lo nunca visto, uno y uno, y al
// final el resto), solo lo
// fallado, solo lo nunca visto o al azar. "Lo que toca" sale de una
// repetición espaciada liviana, con cajas de Leitner. La lógica es pura; leer
// y guardar toleran un almacenamiento bloqueado, lleno o con datos corruptos.
import { GRUPOS_PREGUNTAS, modoDeItem } from './quiz.js';
import { barajar, preguntasParaPractica, senalesTodas } from './data.js';

export const CLAVE_HISTORIAL = 'examen-conducir:historial';
const VERSION = 1;
export const ENFOQUES = ['recomendado', 'fallos', 'nuevas', 'azar'];

// Cajas de Leitner, pensadas para una a tres semanas de preparación: al
// acertar, el ítem sube de caja y vuelve a tocar a los INTERVALOS_DIAS[caja - 1]
// días; al fallar, vuelve a la caja 1, que toca enseguida.
export const INTERVALOS_DIAS = [0, 1, 2, 4, 7];
const CAJA_MAXIMA = INTERVALOS_DIAS.length;

// Los días son de calendario (hora local): lo acertado hoy a las 20:15 vuelve
// a tocar desde mañana a las 0:00, no recién a las 20:15. Así quien practica
// todos los días a la misma hora repasa al día siguiente y no al otro.
function proximaDe(caja, desde) {
  const dia = new Date(desde);
  dia.setHours(0, 0, 0, 0);
  dia.setDate(dia.getDate() + INTERVALOS_DIAS[caja - 1]);
  return dia.getTime();
}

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

// Caja de una entrada sin caja: la guardó la versión anterior (o una pestaña
// con la app vieja, que las descarta al reescribir). Lo que la última vez se
// falló va a la caja 1 y toca ya; lo acertado, a la caja 2, al día siguiente.
// Así la migración no pierde nada: vistas, fallos y fechas quedan igual.
function cajaDeducida(e) {
  const pendiente = e.fallos > 0 && e.ultimoFallo >= e.ultimaVista;
  return pendiente ? { caja: 1, proxima: e.ultimoFallo } : { caja: 2, proxima: proximaDe(2, e.ultimaVista) };
}

// Lo que no tiene forma de historial se descarta entrada por entrada. La
// versión sigue siendo 1: las cajas son campos agregados que la app anterior
// ignora, así una pestaña vieja no borra el historial.
export function normalizarHistorial(valor) {
  const h = historialVacio();
  if (!valor || valor.version !== VERSION || !valor.items || typeof valor.items !== 'object' || Array.isArray(valor.items)) return h;
  for (const [clave, e] of Object.entries(valor.items)) {
    if (!e || typeof e !== 'object') continue;
    const vistas = Math.floor(numero(e.vistas));
    if (!vistas) continue;
    const entrada = {
      vistas,
      fallos: Math.min(vistas, Math.floor(numero(e.fallos))),
      ultimoFallo: numero(e.ultimoFallo),
      ultimaVista: numero(e.ultimaVista),
    };
    const cajaValida = Number.isInteger(e.caja) && e.caja >= 1 && e.caja <= CAJA_MAXIMA && Number.isFinite(e.proxima) && e.proxima >= 0;
    h.items[clave] = { ...entrada, ...(cajaValida ? { caja: e.caja, proxima: e.proxima } : cajaDeducida(entrada)) };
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
    e.caja = Math.min(CAJA_MAXIMA, (previo.caja || 1) + 1); // lo nuevo acertado entra en la 2
  } else {
    e.fallos = previo.fallos + 1;
    e.ultimoFallo = ahora;
    e.ultimaVista = ahora;
    e.caja = 1;
  }
  e.proxima = proximaDe(e.caja, ahora);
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

// Uno y uno: a[0], b[0], a[1], b[1]… y después lo que sobre de la más larga.
function intercalar(a, b) {
  const juntos = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) juntos.push(a[i]);
    if (i < b.length) juntos.push(b[i]);
  }
  return juntos;
}

// Registros crudos (preguntas del banco o señales) -> los n que se practican.
// Recomendado: primero lo fallado (caja 1); después, uno y uno, lo que toca
// repasar de las cajas más altas y lo nunca visto, así una pila de repasos
// vencidos (un historial migrado, unos días sin practicar) no deja afuera lo
// nuevo; al final lo que todavía no toca, lo más próximo primero. `ahora` se
// puede fijar para probarlo con un reloj simulado.
export function elegirPorEnfoque(pool, n, { enfoque = 'azar', historial = null, tipo, modo, ahora = Date.now() } = {}) {
  if (!historial || !ENFOQUES.includes(enfoque) || enfoque === 'azar') return barajar(pool).slice(0, n);
  const conEstado = pool.map(r => {
    const clave = claveDe(tipo, r.id, modo);
    return { r, clave, estado: estadoDe(historial, clave) };
  });
  const en = estado => barajar(conEstado.filter(x => x.estado === estado));
  let orden;
  if (enfoque === 'fallos') orden = unaPorClave(conEstado.filter(x => x.estado === 'pendiente')).unicas;
  else if (enfoque === 'nuevas') orden = en('nueva');
  else {
    const entrada = x => historial.items[x.clave];
    const vistas = conEstado.filter(x => x.estado !== 'nueva');
    // Espera su día solo lo que tiene una fecha que su caja puede dar: una más lejana se anotó
    // con el reloj del celular adelantado, y ese ítem no volvería a tocar hasta entonces.
    const espera = x => entrada(x).proxima > ahora && entrada(x).proxima <= proximaDe(entrada(x).caja, ahora);
    const vencidas = unaPorClave(vistas.filter(x => !espera(x)));
    const resto = unaPorClave(vistas.filter(espera));
    // Con días de calendario, lo visto el mismo día empata en la próxima
    // fecha: desempata lo que se vio hace más tiempo.
    const porProxima = (a, b) => entrada(a).proxima - entrada(b).proxima || entrada(a).ultimaVista - entrada(b).ultimaVista;
    const porCaja = (a, b) => entrada(a).caja - entrada(b).caja || porProxima(a, b);
    const aTiempo = vencidas.unicas.sort(porCaja);
    const fallado = aTiempo.filter(x => entrada(x).caja === 1);
    const repasos = aTiempo.filter(x => entrada(x).caja > 1);
    orden = [...fallado, ...intercalar(repasos, en('nueva')), ...resto.unicas.sort(porProxima), ...vencidas.repetidas, ...resto.repetidas];
  }
  return barajar(orden.slice(0, n).map(x => x.r));
}

// Función `elegir` para nuevaTanda; null (azar) sin historial o sin enfoque.
// El examen no la usa: sigue al azar y solo alimenta el historial.
export function eleccion(historial, enfoque, ahora = Date.now()) {
  if (!historial || !enfoque || enfoque === 'azar') return null;
  return (pool, n, meta) => elegirPorEnfoque(pool, n, { ...meta, enfoque, historial, ahora });
}
