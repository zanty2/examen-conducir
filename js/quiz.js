// Construcción de ítems de quiz (preguntas MC y señales) y motor de examen.
import { barajar, muestra } from './data.js';

const LETRAS = ['A', 'B', 'C', 'D'];

// ---- Ítems ----

// Pregunta MC del banco -> ítem normalizado. Las notas internas y la fuente
// quedan en el JSON por trazabilidad, pero no llegan a la interfaz: las
// fuentes se citan solo en el pie de página.
export function itemDePregunta(q) {
  const correcta = q.correcta !== null ? q.correcta : q.correctaSugerida;
  return {
    tipo: 'pregunta',
    id: q.id,
    enunciado: q.texto,
    opciones: q.opciones,
    correcta,
    sugerida: q.correcta === null,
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
      enunciado: '¿A qué tipo de señal pertenece? (fijate en su forma)',
      img: senal.img,
      alt: 'Señal de tránsito a identificar por su tipo',
      opciones,
      correcta: opciones.indexOf(correctaTxt),
      respuestaLarga: `${senal.categoria} — ${senal.nombre}`,
      explicacion: senal.descripcion || null,
    };
  }
  const mismas = todas.filter(s => s.id !== senal.id && s.nombre !== senal.nombre);
  const familia = mismas.filter(s => s.subcategoria === senal.subcategoria);
  const resto = mismas.filter(s => s.subcategoria !== senal.subcategoria && s.categoria === senal.categoria);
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

export function resultado(sesion) {
  let ok = 0;
  const detalle = sesion.items.map((item, i) => {
    const r = sesion.respuestas[i];
    const acierto = r === item.correcta;
    if (acierto) ok++;
    return { item, respuesta: r, acierto };
  });
  return {
    total: sesion.items.length,
    correctas: ok,
    porcentaje: sesion.items.length ? Math.round((ok / sesion.items.length) * 100) : 0,
    detalle,
  };
}

export function letra(i) {
  return LETRAS[i] ?? String(i + 1);
}

// ---- Armado de exámenes ----
// Formato del examen real: 50 preguntas y después 20 señales.
// Con mezclado=true, las señales quedan entreveradas entre las preguntas.
export function armarExamenCompleto(preguntas, senales, todasSenales, opts = {}) {
  const nP = opts.nPreguntas ?? 50;
  const nS = opts.nSenales ?? 20;
  const itemsP = muestra(preguntas, Math.min(nP, preguntas.length)).map(itemDePregunta);
  const itemsS = muestra(senales, Math.min(nS, senales.length)).map(s => itemDeSenal(s, todasSenales));
  return opts.mezclado ? barajar([...itemsP, ...itemsS]) : [...itemsP, ...itemsS];
}
