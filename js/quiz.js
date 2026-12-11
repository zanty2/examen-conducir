// Construcción de ítems de quiz (preguntas MC y señales) y motor de examen.
import { barajar, muestra, preguntasParaExamen, preguntasParaPractica, senalesTodas } from './data.js';

const LETRAS = ['A', 'B', 'C', 'D'];

// Opciones que remiten a las otras ("Ambas (a y b)", "Ninguna de las dos"):
// quedan en su índice y se barajan solo las demás, así "a y b" sigue
// apuntando a A y B. Lista explícita porque una regex también atrapa
// opciones que no remiten a nada ("ambas manos", "De ninguna manera").
export const OPCION_REFERENCIAL = {
  q020: 2, q024: 2, q027: 2, q028: 2, q036: 2, q037: 2, q038: 2, q115: 2,
  q127: 1, q132: 1,
};

// Orden de presentación de las opciones como permutación de índices.
function ordenDeOpciones(id, cantidad) {
  const indices = [...Array(cantidad).keys()];
  const fija = OPCION_REFERENCIAL[id];
  if (fija === undefined) return barajar(indices);
  const libres = barajar(indices.filter(i => i !== fija));
  libres.splice(fija, 0, fija);
  return libres;
}

// El material mezcla "Blanco" con "Rojo.", "no" con "Sí." y "SI" con "No":
// esas diferencias delatan la correcta. Se unifican solo al mostrar.
export function presentarOpcion(texto) {
  let t = String(texto).trim().replace(/^(SI|NO)\b/, m => m[0] + m[1].toLowerCase());
  t = t.charAt(0).toLocaleUpperCase('es') + t.slice(1);
  t = t.replace(/\s*[;,:]$/, '');
  return /[.?!…]$/.test(t) ? t : `${t}.`;
}

// ---- Ítems ----

// Pregunta MC del banco -> ítem normalizado. Las notas internas y la fuente
// quedan en el JSON por trazabilidad, pero no llegan a la interfaz: las
// fuentes se citan solo en el pie de página.
export function itemDePregunta(q) {
  const original = q.correcta !== null ? q.correcta : q.correctaSugerida;
  const orden = ordenDeOpciones(q.id, q.opciones.length);
  return {
    tipo: 'pregunta',
    id: q.id,
    enunciado: q.texto,
    opciones: orden.map(i => q.opciones[i]),
    correcta: orden.indexOf(original),
    sugerida: q.correcta === null,
    explicacion: q.explicacion || null,
  };
}

// Señal -> ítem "identificá la señal" con distractores de la misma familia.
export function itemDeSenal(senal, todas, modo = 'nombre') {
  if (modo === 'categoria') {
    const todasCats = [...new Set(todas.map(s => s.categoria))];
    const otras = barajar(todasCats.filter(c => c !== senal.categoria)).slice(0, 3);
    const correctaTxt = senal.categoria;
    const opciones = barajar([senal.categoria, ...otras]);
    return {
      tipo: 'senal',
      id: senal.id,
      modo,
      categoria: senal.categoria,
      enunciado: '¿A qué tipo de señal pertenece? (fijate en su forma)',
      img: senal.img,
      alt: 'Señal de tránsito a identificar por su tipo',
      opciones,
      correcta: opciones.indexOf(correctaTxt),
      respuestaLarga: `${senal.categoria} — ${senal.nombre}`,
      explicacion: senal.descripcion || null,
    };
  }
  // La subcategoría sola no alcanza: las señales que vienen solo de la app
  // comparten una de procedencia en las cuatro categorías, y mezclarlas deja
  // adivinar la respuesta por el color o la forma.
  const mismas = todas.filter(s => s.id !== senal.id && s.nombre !== senal.nombre);
  const mismaCategoria = mismas.filter(s => s.categoria === senal.categoria);
  const familia = mismaCategoria.filter(s => s.subcategoria === senal.subcategoria);
  const resto = mismaCategoria.filter(s => s.subcategoria !== senal.subcategoria);
  const otras = mismas.filter(s => s.categoria !== senal.categoria);
  const pool = [];
  const vistos = new Set([senal.nombre]);
  for (const grupo of [familia, resto, otras]) {
    for (const s of barajar(grupo)) {
      if (!vistos.has(s.nombre)) { vistos.add(s.nombre); pool.push(s.nombre); }
      if (pool.length >= 3) break;
    }
    if (pool.length >= 3) break;
  }
  const opciones = barajar([senal.nombre, ...pool]);
  return {
    tipo: 'senal',
    id: senal.id,
    modo: 'nombre',
    categoria: senal.categoria,
    enunciado: '¿Qué indica esta señal?',
    img: senal.img,
    alt: 'Señal de tránsito a identificar',
    opciones,
    correcta: opciones.indexOf(senal.nombre),
    explicacion: senal.descripcion || null,
  };
}

// Texto explicativo que acompaña la corrección. Las sesiones guardadas antes
// de separar la explicación traen la descripción de la señal en `notas`; en
// las preguntas ese campo eran notas internas y no se muestra.
export function explicacionDe(item) {
  if (item.explicacion !== undefined) return item.explicacion;
  return item.tipo === 'senal' ? item.notas || null : null;
}

// Transitorias con forma de rombo (revisadas imagen por imagen): en blanco y
// negro son iguales a las preventivas, así que en "¿qué tipo de señal es?"
// no tienen una única respuesta posible por la forma.
export const TRANSITORIAS_ROMBO = new Set([
  'estrechamiento-en-una-sola-mano-2', 'personas-trabajando', 'app-estrechamiento-mano-izquierda',
  'app-equipo-pesado', 'app-trabajo-en-banquina', 'app-camino-delineado', 'app-banderillero',
]);

export function senalesParaPractica(todas, { categorias, modo = 'nombre', bn = false }) {
  const sinForma = modo === 'categoria' && bn;
  return todas.filter(s => categorias.includes(s.categoria) && !(sinForma && TRANSITORIAS_ROMBO.has(s.id)));
}

// ---- Sesión de quiz ----

export function crearSesion(items) {
  return {
    items,
    actual: 0,
    respuestas: new Array(items.length).fill(null),
    marcadas: new Array(items.length).fill(false),
  };
}

// La respuesta puede cambiarse mientras el ítem siga en pantalla; la UI de
// práctica bloquea los botones tras corregir, así que ahí no hay recambio.
export function responder(sesion, indiceOpcion) {
  sesion.respuestas[sesion.actual] = indiceOpcion;
}

export function irA(sesion, indice) {
  sesion.actual = Math.max(0, Math.min(sesion.items.length - 1, Number(indice) || 0));
}

// En la práctica, el próximo ítem sin responder, dando la vuelta al principio; -1 si no queda
// ninguno. Es el de al lado, salvo que una corrección del contenido (actualizarSesion) haya
// dejado sin respuesta uno anterior: en la práctica no hay mapa ni «Anterior» para volver.
export function proximoSinResponder(sesion) {
  const total = sesion.items.length;
  for (let paso = 1; paso < total; paso++) {
    const i = (sesion.actual + paso) % total;
    if (sesion.respuestas[i] === null) return i;
  }
  return -1;
}

export function alternarMarcada(sesion) {
  if (!Array.isArray(sesion.marcadas) || sesion.marcadas.length !== sesion.items.length) {
    sesion.marcadas = new Array(sesion.items.length).fill(false);
  }
  sesion.marcadas[sesion.actual] = !sesion.marcadas[sesion.actual];
  return sesion.marcadas[sesion.actual];
}

export function resumenSesion(sesion) {
  const respondidas = sesion.respuestas.filter(r => r !== null).length;
  const marcadas = (sesion.marcadas || []).filter(Boolean).length;
  return { respondidas, pendientes: sesion.items.length - respondidas, marcadas, total: sesion.items.length };
}

// El porcentaje y la revisión miden el primer intento; lo que volvió al
// final de la tanda solo suma a `recuperadas`.
export function resultado(sesion) {
  let ok = 0;
  const detalle = [];
  const recuperadas = { ok: 0, total: 0 };
  sesion.items.forEach((item, i) => {
    const r = sesion.respuestas[i];
    const acierto = r === item.correcta;
    if (item.reintento) {
      recuperadas.total++;
      if (acierto) recuperadas.ok++;
      return;
    }
    if (acierto) ok++;
    detalle.push({ item, respuesta: r, acierto });
  });
  return {
    total: detalle.length,
    correctas: ok,
    porcentaje: detalle.length ? Math.round((ok / detalle.length) * 100) : 0,
    detalle,
    recuperadas,
  };
}

// ---- Volver a preguntar lo fallado ----
// Con las opciones en el mismo orden, el reintento sería una copia exacta de
// lo que se acaba de corregir (con 3 opciones pasa 1 de cada 6 veces; con una
// referencial fija, la mitad): se arma de nuevo hasta que cambie, con tope.
function armadoDistinto(item, rearmar) {
  const orden = x => x.opciones.join('\u0000');
  let nuevo = rearmar(item);
  for (let intento = 0; intento < 30 && orden(nuevo) === orden(item); intento++) nuevo = rearmar(item);
  return nuevo;
}

// Solo en la práctica con corrección inmediata (nunca en el examen): lo
// fallado vuelve una vez al final de la tanda, armado de nuevo por `rearmar`
// (opciones rebarajadas o distractores nuevos). Un reintento no se relanza.
export function relanzarFallado(sesion, opts, rearmar) {
  const i = sesion.actual;
  const item = sesion.items[i];
  const r = sesion.respuestas[i];
  if (!opts.feedback || !item || item.reintento || r === null || r === item.correcta) return false;
  if (sesion.items.some(x => x.reintento && x.de === i)) return false;
  sesion.items.push({ ...armadoDistinto(item, rearmar), reintento: true, de: i });
  sesion.respuestas.push(null);
  if (Array.isArray(sesion.marcadas)) sesion.marcadas.push(false);
  return true;
}

// Sin banco (sesión retomada sin conexión): mismas opciones en otro orden;
// las referenciales ("Ambas…") quedan en su lugar.
export function rebarajarItem(item) {
  const orden = item.tipo === 'pregunta' ? ordenDeOpciones(item.id, item.opciones.length) : barajar([...item.opciones.keys()]);
  return { ...item, opciones: orden.map(i => item.opciones[i]), correcta: orden.indexOf(item.correcta) };
}

// ¿Llegó al `porcentaje` pedido? Con la cuenta exacta (52 de 70 es 74,3 %, aunque se
// muestre redondeado) y sin ítems, no. Solo lo usa la medición del examen.
export function llegaAlUmbral(r, porcentaje) {
  return r.total > 0 && r.correctas * 100 >= porcentaje * r.total;
}

// Aciertos por tipo de ítem y, en las señales, por categoría (de la que más
// cuesta a la que menos). Las sesiones viejas no traen la categoría.
export function desgloseResultado(r) {
  const preguntas = { ok: 0, total: 0 };
  const senales = { ok: 0, total: 0 };
  const porCategoria = new Map();
  for (const { item, acierto } of r.detalle) {
    const grupos = item.tipo === 'senal' ? [senales] : [preguntas];
    if (item.tipo === 'senal' && item.categoria) {
      if (!porCategoria.has(item.categoria)) porCategoria.set(item.categoria, { categoria: item.categoria, ok: 0, total: 0 });
      grupos.push(porCategoria.get(item.categoria));
    }
    for (const g of grupos) { g.total++; if (acierto) g.ok++; }
  }
  const categorias = [...porCategoria.values()]
    .sort((a, b) => a.ok / a.total - b.ok / b.total || a.categoria.localeCompare(b.categoria, 'es'));
  return { preguntas, senales, categorias };
}

// ---- Tiempo del simulacro ----
// Se mide el tiempo activo: cada interacción suma lo que pasó desde la
// anterior, con un tope por tramo, y al retomar no se cuenta la pausa. Sin
// límite ni cuenta regresiva: el tiempo real del examen no está confirmado.
const TOPE_TRAMO_MS = 10 * 60 * 1000;

export function marcarTiempo(sesion, ahora = Date.now(), { reanudar = false } = {}) {
  const previo = sesion.tiempo && Number.isFinite(sesion.tiempo.ms) && Number.isFinite(sesion.tiempo.marca) ? sesion.tiempo : null;
  const tramo = previo && !reanudar ? Math.min(Math.max(0, ahora - previo.marca), TOPE_TRAMO_MS) : 0;
  sesion.tiempo = { ms: (previo ? previo.ms : 0) + tramo, marca: ahora };
  return sesion.tiempo.ms;
}

export function textoDuracion(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const min = Math.round(ms / 60000);
  return min < 1 ? 'menos de 1 min' : `${min} min`;
}

// Enunciados del banco escritos en MAYÚSCULAS (más del 80 % de las letras):
// se muestran con otro peso y espaciado, sin tocar el texto.
export function esMayusculas(texto) {
  const letras = String(texto).match(/\p{L}/gu) || [];
  return letras.length >= 4 && letras.filter(l => /\p{Lu}/u.test(l)).length / letras.length > 0.8;
}

// Nombre de la señal de un ítem, para el texto alternativo de la revisión
// (durante la pregunta el alt no la nombra: sería darle la respuesta).
export function nombreDeSenal(item) {
  if (item.tipo !== 'senal') return '';
  if (modoDeItem(item) === 'categoria') return String(item.respuestaLarga || '').split(' — ').slice(1).join(' — ');
  return item.opciones[item.correcta] ?? '';
}

// Atajos opcionales del quiz, sin modificadores: 1-4 o A-D eligen, Enter y →
// siguen, y en el examen ← vuelve y M marca para revisar. La repetición de
// una tecla mantenida no cuenta: cada ítem nuevo toma el foco y → apretada
// pasaría decenas de ítems sin responder.
export function accionDeTecla({ key, ctrlKey, metaKey, altKey, repeat }, { opciones, examen }) {
  if (repeat || ctrlKey || metaKey || altKey || typeof key !== 'string') return null;
  if (key.length === 1) {
    const k = key.toUpperCase();
    const i = '1234'.includes(k) ? '1234'.indexOf(k) : 'ABCD'.indexOf(k);
    if (i >= 0) return i < opciones ? { tipo: 'opcion', i } : null;
    return k === 'M' && examen ? { tipo: 'marcar' } : null;
  }
  if (key === 'Enter' || key === 'ArrowRight') return { tipo: 'siguiente' };
  if (key === 'ArrowLeft' && examen) return { tipo: 'anterior' };
  return null;
}

export function letra(i) {
  return LETRAS[i] ?? String(i + 1);
}

// ---- Armado de exámenes ----

// Preguntas repetidas que el banco no marca con duplicadaDe (verificadas por
// texto normalizado). "equivalente": misma pregunta y misma respuesta con
// otra redacción u orden; "mismoEnunciado": mismo enunciado con otras
// opciones y otra respuesta. Así vienen en el DOCX oficial y se conservan.
// En la práctica aparecen todas; un simulacro toma como máximo una de cada grupo.
export const GRUPOS_PREGUNTAS = [
  { tipo: 'equivalente', ids: ['q008', 'q087'] },
  { tipo: 'equivalente', ids: ['q104', 'q106'] },
  { tipo: 'equivalente', ids: ['q029', 'q081'] },
  { tipo: 'equivalente', ids: ['q038', 'q115'] },
  { tipo: 'mismoEnunciado', ids: ['q088', 'q095'] },
  { tipo: 'mismoEnunciado', ids: ['q120', 'q121', 'q122'] },
];
const GRUPO_DE = new Map(GRUPOS_PREGUNTAS.flatMap((g, i) => g.ids.map(id => [id, i])));

function muestraUnaPorGrupo(preguntas, n) {
  const elegidas = [];
  const grupos = new Set();
  for (const q of barajar(preguntas)) {
    if (elegidas.length >= n) break;
    const grupo = GRUPO_DE.get(q.id);
    if (grupo !== undefined) {
      if (grupos.has(grupo)) continue;
      grupos.add(grupo);
    }
    elegidas.push(q);
  }
  return elegidas;
}

// Formato del examen real: 50 preguntas y después 20 señales.
// Con mezclado=true, las señales quedan entreveradas entre las preguntas.
export function armarExamenCompleto(preguntas, senales, todasSenales, opts = {}) {
  const nP = opts.nPreguntas ?? 50;
  const nS = opts.nSenales ?? 20;
  const itemsP = muestraUnaPorGrupo(preguntas, nP).map(itemDePregunta);
  const itemsS = muestra(senales, Math.min(nS, senales.length)).map(s => itemDeSenal(s, todasSenales));
  return opts.mezclado ? barajar([...itemsP, ...itemsS]) : [...itemsP, ...itemsS];
}

// ---- Tandas nuevas y repeticiones ----
// `armado` guarda cómo se eligió una tanda para poder pedir otra igual con
// ítems nuevos: { tipo: 'examen', mezclado } | { tipo: 'preguntas', n, enfoque? }
// | { tipo: 'senales', n, modo, bn, categorias?, ids?, enfoque? }.
// `elegir(pool, n, { tipo, modo })` decide qué registros entran según el
// historial (repaso.js); sin él, o en el examen, se elige al azar.
export function nuevaTanda(datos, armado, elegir = null) {
  const todas = senalesTodas(datos);
  if (armado.tipo === 'examen') {
    return armarExamenCompleto(preguntasParaExamen(datos), todas, todas, { mezclado: !!armado.mezclado });
  }
  const tomar = (pool, n, meta) => (elegir ? elegir(pool, n, meta) : muestra(pool, n));
  if (armado.tipo === 'preguntas') {
    return tomar(preguntasParaPractica(datos), armado.n, { tipo: 'pregunta' }).map(itemDePregunta);
  }
  const pool = poolDeSenales(datos, armado);
  return tomar(pool, Math.min(armado.n, pool.length), { tipo: 'senal', modo: armado.modo })
    .map(s => itemDeSenal(s, todas, armado.modo));
}

// Señales entre las que se elige una tanda (también para contar las falladas).
export function poolDeSenales(datos, armado) {
  const todas = senalesTodas(datos);
  const base = armado.ids ? todas.filter(s => armado.ids.includes(s.id)) : todas;
  const categorias = armado.categorias ?? [...new Set(base.map(s => s.categoria))];
  return senalesParaPractica(base, { categorias, modo: armado.modo, bn: armado.bn });
}

export function modoDeItem(item) {
  return item.modo ?? (item.respuestaLarga ? 'categoria' : 'nombre');
}

// Sesiones guardadas antes de que existiera `armado`: se deduce de los ítems.
export function armadoDe(opts, items) {
  if (opts.armado) return opts.armado;
  if (opts.tipo === 'examen') {
    const nS = items.filter(i => i.tipo === 'senal').length;
    return { tipo: 'examen', mezclado: !items.slice(items.length - nS).every(i => i.tipo === 'senal') };
  }
  if (opts.tipo === 'preguntas') return { tipo: 'preguntas', n: items.length };
  if (opts.tipo === 'senales') return { tipo: 'senales', n: items.length, modo: modoDeItem(items[0]), bn: !!opts.bn };
  return null;
}

// Mismos ítems (por id) armados de nuevo: cambian el orden de las opciones y
// los distractores de las señales. Sin banco (sesión retomada que no pudo
// descargarlo) se repiten los ítems guardados tal cual.
export function rearmarItems(datos, items) {
  if (!datos) return items.slice();
  const preguntas = new Map(datos.preguntas.preguntas.map(q => [q.id, q]));
  const todas = senalesTodas(datos);
  const senales = new Map(todas.map(s => [s.id, s]));
  return items.map(item => {
    if (item.tipo === 'pregunta') {
      const q = preguntas.get(item.id);
      return q ? itemDePregunta(q) : item;
    }
    const s = senales.get(item.id);
    return s ? itemDeSenal(s, todas, modoDeItem(item)) : item;
  });
}

// ---- Sesiones guardadas con otra versión del contenido ----

// El campo `version` de la raíz de preguntas.json y de senales.json.
export function versionDatos(datos) {
  return `${datos?.preguntas?.version ?? ''}|${datos?.senales?.version ?? ''}`;
}

// El ítem guardado vs. el banco actual: null si ya no está; si no, si se
// corrige igual (mismo enunciado, opciones, respuesta e imagen) y cómo
// quedaría armado de nuevo.
function vigenteDe(item, preguntas, senales, todas) {
  if (item.tipo === 'pregunta') {
    const q = preguntas.get(item.id);
    if (!q) return null;
    const correcta = q.opciones[q.correcta !== null ? q.correcta : q.correctaSugerida];
    const igual = item.enunciado === q.texto && item.opciones[item.correcta] === correcta
      && [...item.opciones].sort().join('\u0000') === [...q.opciones].sort().join('\u0000');
    return { igual, nuevo: () => itemDePregunta(q), actual: item };
  }
  const s = senales.get(item.id);
  if (!s) return null;
  const modo = modoDeItem(item);
  const igual = item.img === s.img && item.opciones[item.correcta] === (modo === 'categoria' ? s.categoria : s.nombre);
  // Una explicación corregida no cambia la respuesta: se actualiza sin borrarla.
  const actual = item.explicacion === undefined ? item : { ...item, explicacion: s.descripcion || null };
  return { igual, nuevo: () => itemDeSenal(s, todas, modo), actual };
}

// Pone al día una sesión guardada con otra versión (o sin versión): los
// ítems que no cambiaron conservan orden y respuesta; los que cambiaron se
// arman de nuevo y pierden la respuesta; los que ya no están se quitan
// (con su reintento, si lo tenían). Devuelve la sesión original si la
// versión coincide.
export function actualizarSesion(sesion, datos) {
  const version = versionDatos(datos);
  if (sesion.version === version) return { sesion, cambiados: 0, quitados: 0 };
  const preguntas = new Map(preguntasParaPractica(datos).map(q => [q.id, q]));
  const todas = senalesTodas(datos);
  const senales = new Map(todas.map(s => [s.id, s]));
  const nueva = { ...sesion, items: [], respuestas: [], marcadas: [], version };
  const indice = new Map();
  let cambiados = 0;
  let quitados = 0;
  let actual = 0;
  sesion.items.forEach((item, i) => {
    const vigente = vigenteDe(item, preguntas, senales, todas);
    if (!vigente || (item.reintento && !indice.has(item.de))) {
      quitados++;
      return;
    }
    if (i <= sesion.actual) actual = nueva.items.length;
    indice.set(i, nueva.items.length);
    let queda = vigente.actual;
    if (vigente.igual) {
      nueva.respuestas.push(sesion.respuestas[i]);
    } else {
      cambiados++;
      queda = vigente.nuevo();
      nueva.respuestas.push(null);
    }
    // el original siempre va antes que su reintento: su índice nuevo ya se conoce
    nueva.items.push(item.reintento ? { ...queda, reintento: true, de: indice.get(item.de) } : queda);
    nueva.marcadas.push(!!sesion.marcadas?.[i]);
  });
  nueva.actual = actual;
  return { sesion: nueva, cambiados, quitados };
}

// Sin ítems cambiados ni quitados (a lo sumo, otra explicación), la sesión
// abierta se pone al día en su lugar: la vista en pantalla sigue usando los
// mismos objetos.
export function actualizarEnSuLugar(sesion, actualizada) {
  sesion.items.forEach((item, i) => Object.assign(item, actualizada.items[i]));
  sesion.version = actualizada.version;
}

// Repaso de errores: guarda la sesión de origen con su armado ya resuelto;
// deducido de los ítems errados, "Otra tanda" saldría del tamaño del repaso.
// Una sesión guardada antes de `origen` puede ser ya un repaso: su título
// trae el sufijo y no se le vuelve a sumar.
export function opcionesRepaso(base, armado) {
  const origen = armado ? { ...base, armado } : base;
  const titulo = base.tipo === 'errores' ? base.titulo : base.titulo + ' — repaso de errores';
  return { ...origen, feedback: true, tipo: 'errores', titulo, origen };
}
