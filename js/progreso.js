const VERSION = 1;
const CLAVE_SESION = 'examen-conducir:sesion-activa';
const CLAVE_RESUMEN = 'examen-conducir:resumen';
const CLAVE_PARKING = 'examen-conducir:estacionamiento';
const CLAVE_ULTIMO = 'examen-conducir:ultimo-resultado';

// Migración desde el prototipo: si la clave nueva no existe y hay datos bajo
// la clave vieja `boceto-ux:*`, se copian tal cual (la validación de formato
// la hace leer() en cada lectura) y se retira la clave vieja.
for (const [nueva, vieja] of [
  [CLAVE_SESION, 'boceto-ux:sesion-activa'],
  [CLAVE_RESUMEN, 'boceto-ux:resumen'],
  [CLAVE_PARKING, 'boceto-ux:estacionamiento'],
]) {
  try {
    const dato = localStorage.getItem(vieja);
    if (dato !== null && localStorage.getItem(nueva) === null) localStorage.setItem(nueva, dato);
    if (dato !== null) localStorage.removeItem(vieja);
  } catch { /* almacenamiento bloqueado: no hay nada para migrar */ }
}

function leer(clave, fallback) {
  try {
    const valor = JSON.parse(localStorage.getItem(clave));
    return valor && valor.version === VERSION ? valor : fallback;
  } catch { return fallback; }
}

// Devuelve false si no se pudo guardar (almacenamiento bloqueado o lleno):
// la aplicación sigue funcionando, pero no hay que prometer que quedó guardado.
function escribir(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify({ version: VERSION, ...valor }));
    return true;
  } catch {
    return false;
  }
}

// Con progreso guardado, se le pide al navegador que no borre el
// almacenamiento del sitio cuando le falte espacio. Una vez por visita; si
// no lo concede (o no lo soporta), todo sigue igual.
let persistenciaPedida = false;
export function pedirPersistencia() {
  if (persistenciaPedida) return;
  persistenciaPedida = true;
  try {
    const almacenamiento = typeof navigator === 'undefined' ? null : navigator.storage;
    if (!almacenamiento || typeof almacenamiento.persist !== 'function') return;
    const yaEs = typeof almacenamiento.persisted === 'function' ? almacenamiento.persisted() : Promise.resolve(false);
    yaEs.then(ya => ya || almacenamiento.persist()).catch(() => { /* sin permiso: queda como estaba */ });
  } catch { /* sin soporte */ }
}

export function guardarSesion(sesion, opts) {
  return escribir(CLAVE_SESION, { sesion, opts, actualizado: Date.now() });
}

// Lo guardado puede haber llegado en un link (js/traspaso.js acepta lo que traiga): lo que no
// tiene la forma que escribe la app se descarta entero, así ninguna vista deja de dibujarse.
const listaONada = x => x === undefined || Array.isArray(x);
const textoONada = x => x === undefined || x === null || typeof x === 'string';
const TEXTOS_DE_ITEM = ['tipo', 'id', 'modo', 'img', 'alt', 'categoria', 'respuestaLarga', 'explicacion', 'notas'];

function optsValidas(opts) {
  return !!opts && typeof opts.feedback === 'boolean' && !!opts.titulo && typeof opts.titulo === 'string'
    && typeof opts.volver === 'string' && opts.volver.startsWith('#/') && textoONada(opts.tipo)
    && listaONada(opts.armado?.categorias) && listaONada(opts.armado?.ids) && Number.isFinite(opts.armado?.n ?? 0);
}

// Sesión o resultado guardados: { sesion, opts } con ítems y respuestas coherentes.
function validarQuiz(valor) {
  if (!valor?.sesion || !optsValidas(valor.opts) || (valor.opts.origen !== undefined && !optsValidas(valor.opts.origen))
      || !Array.isArray(valor.sesion.items) || !Array.isArray(valor.sesion.respuestas) || !listaONada(valor.sesion.marcadas)) return null;
  const total = valor.sesion.items.length;
  if (!total || valor.sesion.respuestas.length !== total) return null;
  const itemsValidos = valor.sesion.items.every(item => item && typeof item.enunciado === 'string'
    && Array.isArray(item.opciones) && item.opciones.every(o => typeof o === 'string') && TEXTOS_DE_ITEM.every(k => textoONada(item[k]))
    && Number.isInteger(item.correcta) && item.correcta >= 0 && item.correcta < item.opciones.length);
  if (!itemsValidos) return null;
  const respuestasValidas = valor.sesion.respuestas.every((r, i) => r === null
    || (Number.isInteger(r) && r >= 0 && r < valor.sesion.items[i].opciones.length));
  if (!respuestasValidas) return null;
  const actual = Number.isFinite(valor.sesion.actual) ? Math.trunc(valor.sesion.actual) : 0;
  valor.sesion.actual = Math.max(0, Math.min(total - 1, actual));
  if (valor.sesion.marcadas) valor.sesion.marcadas = valor.sesion.marcadas.map(Boolean);
  return valor;
}

export function cargarSesion() {
  return validarQuiz(leer(CLAVE_SESION, null));
}

// La sesión que abre #/continuar. La guardada puede venir de otra pestaña y
// es la que anuncian la tarjeta "Continuá…" y el aviso de sesión pendiente;
// la copia en memoria de esta pestaña gana solo si su último guardado falló
// (almacenamiento bloqueado o lleno: la guardada quedó atrasada o no existe).
export function sesionParaContinuar(enMemoria, guardadoOk) {
  return enMemoria && !guardadoOk ? enMemoria : cargarSesion();
}

// Sesión que ya tiene al menos una respuesta: empezar otra la perdería.
// Por defecto, la guardada; app.js pasa la de sesionParaContinuar().
export function sesionSinTerminar(guardada = cargarSesion()) {
  return guardada && guardada.sesion.respuestas.some(r => r !== null) ? guardada : null;
}

export function borrarSesion() {
  try { localStorage.removeItem(CLAVE_SESION); } catch { /* sin storage */ }
}

// El último resultado entregado, para volver a dibujarlo en #/resultado
// (recargar o volver atrás ya no pierden la revisión).
export function guardarUltimoResultado(sesion, opts) {
  return escribir(CLAVE_ULTIMO, { sesion, opts, fecha: Date.now() });
}

export function cargarUltimoResultado() {
  return validarQuiz(leer(CLAVE_ULTIMO, null));
}

// El resultado que abre #/resultado, con el mismo criterio que la sesión: el
// guardado (quizá entregado en otra pestaña) salvo que esta no haya podido guardar.
export function resultadoParaMostrar(enMemoria, guardadoOk) {
  return enMemoria && !guardadoOk ? enMemoria : cargarUltimoResultado();
}

const MAX_EXAMENES = 10;
// Lo que se suma o se compara: un valor que llegó en un link y no es un número cuenta como 0.
const numero = x => (Number.isFinite(x) ? x : 0);

// `examenes`: los porcentajes de los últimos simulacros, del más viejo al más nuevo.
export function guardarResultadoQuiz(tipo, porcentaje) {
  const previo = leer(CLAVE_RESUMEN, { version: VERSION, intentos: 0, mejores: {} });
  const examenes = Array.isArray(previo.examenes) ? previo.examenes.filter(Number.isFinite) : [];
  if (tipo === 'examen') examenes.push(porcentaje);
  const guardado = escribir(CLAVE_RESUMEN, {
    intentos: numero(previo.intentos) + 1,
    mejores: { ...(previo.mejores || {}), [tipo]: Math.max(numero(previo.mejores?.[tipo]), porcentaje) },
    examenes: examenes.slice(-MAX_EXAMENES),
  });
  if (guardado) pedirPersistencia();
}

// Portada: una sola línea con el progreso propio, nunca con totales del banco.
export function partesProgreso(resumen, paraRepasar = 0) {
  const partes = [];
  const mejor = resumen?.mejores?.examen;
  if (Number.isFinite(mejor)) partes.push(`Mejor examen ${mejor}\u00a0%`);
  if (paraRepasar > 0) partes.push(`${paraRepasar} para repasar`);
  return partes;
}

// Configuración del examen: "62 → 70 → 78 %".
export function tendenciaExamenes(resumen) {
  const examenes = Array.isArray(resumen?.examenes) ? resumen.examenes.filter(Number.isFinite) : [];
  return examenes.length ? `${examenes.join(' → ')}\u00a0%` : '';
}

export function cargarResumen() {
  return leer(CLAVE_RESUMEN, { version: VERSION, intentos: 0, mejores: {} });
}

export function guardarPasoParking(tipo, paso) {
  const previo = leer(CLAVE_PARKING, { version: VERSION, pasos: {}, intentos: {}, mejores: {} });
  escribir(CLAVE_PARKING, { ...previo, pasos: { ...(previo.pasos || {}), [tipo]: paso } });
}

export function cargarParking() {
  const guardado = leer(CLAVE_PARKING, { version: VERSION, pasos: {}, intentos: {}, mejores: {} });
  // Con un paso que no sea un entero, la guía quedaría sin ninguno a la vista.
  return { ...guardado, pasos: Object.fromEntries(Object.entries(guardado.pasos || {}).filter(([, paso]) => Number.isInteger(paso))) };
}

// Portada: "Paralelo 92 · Oblicuo 88". Solo las maniobras que existen y solo números: se
// dibuja como HTML y lo guardado puede haber llegado en un link.
const MANIOBRAS = { paralelo: 'Paralelo', oblicuo: 'Oblicuo', perpendicular: 'Perpendicular' };
export function mejoresParking(parking) {
  return Object.entries(MANIOBRAS).filter(([id]) => Number.isFinite(parking.mejores?.[id]))
    .map(([id, nombre]) => `${nombre} ${parking.mejores[id]}`).join(' · ');
}

// Mejor nota de cada modo. `mejores` sigue guardando la mejor de todas (la
// lee la portada). Lo guardado antes de separar los modos no dice con cuánta
// ayuda se hizo: se lee como guiado, el modo por defecto, así nunca se le
// atribuye al alumno un intento sin ayuda que no se puede comprobar.
export function mejoresParkingPorModo(tipo, progreso = cargarParking()) {
  const guardado = progreso.mejoresPorModo?.[tipo];
  if (guardado) {
    return {
      guiado: Number.isFinite(guardado.guiado) ? guardado.guiado : null,
      libre: Number.isFinite(guardado.libre) ? guardado.libre : null,
      libreConAyudas: guardado.libreConAyudas === true,
    };
  }
  const viejo = progreso.mejores?.[tipo];
  return { guiado: Number.isFinite(viejo) ? viejo : null, libre: null, libreConAyudas: false };
}

// `usoAyudas`: en libre, si se pidió una pista o se mostraron las referencias.
// A igual nota, un intento libre sin ayudas reemplaza a uno con ayudas.
export function guardarResultadoParking(tipo, nota, modo = 'guiado', usoAyudas = false) {
  const previo = cargarParking();
  const porModo = mejoresParkingPorModo(tipo, previo);
  if (modo === 'libre') {
    if (porModo.libre === null || nota > porModo.libre || (nota === porModo.libre && porModo.libreConAyudas && !usoAyudas)) {
      porModo.libre = nota;
      porModo.libreConAyudas = Boolean(usoAyudas);
    }
  } else {
    porModo.guiado = Math.max(porModo.guiado ?? 0, nota);
  }
  const guardado = escribir(CLAVE_PARKING, {
    ...previo,
    intentos: { ...(previo.intentos || {}), [tipo]: numero(previo.intentos?.[tipo]) + 1 },
    mejores: { ...(previo.mejores || {}), [tipo]: Math.max(numero(previo.mejores?.[tipo]), nota) },
    mejoresPorModo: { ...(previo.mejoresPorModo || {}), [tipo]: porModo },
  });
  if (guardado) pedirPersistencia();
}
