// Pruebas de integridad de datos y lógica de quiz (node web/test/test.mjs)
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { itemDePregunta, itemDeSenal, crearSesion, responder, resultado, armarExamenCompleto, alternarMarcada, irA, resumenSesion, explicacionDe, presentarOpcion, OPCION_REFERENCIAL, senalesParaPractica, TRANSITORIAS_ROMBO, nuevaTanda, armadoDe, rearmarItems, opcionesRepaso, desgloseResultado, GRUPOS_PREGUNTAS, relanzarFallado, rebarajarItem, versionDatos, actualizarSesion, actualizarEnSuLugar, proximoSinResponder, marcarTiempo, textoDuracion, nombreDeSenal, accionDeTecla, esMayusculas } from '../js/quiz.js';
import { armarRuta, esLinkDelJuego, leerRuta, seccionDeQuiz } from '../js/ruta.js';
import { preguntasParaPractica, buscarSenales, rutaImagenWebp, rutasParaPrecargar } from '../js/data.js';
import { ESCENARIOS } from '../js/estacionamiento/escenarios.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const preguntas = JSON.parse(readFileSync(join(raiz, 'data/preguntas.json'), 'utf8'));
const senales = JSON.parse(readFileSync(join(raiz, 'data/senales.json'), 'utf8'));
const estacionamiento = JSON.parse(readFileSync(join(raiz, 'data/estacionamiento.json'), 'utf8'));

let fallos = 0;
function check(cond, msg) {
  if (!cond) { console.error('  ✘', msg); fallos++; }
}

console.log('— Integridad de preguntas —');
check(preguntas.preguntas.length === preguntas.total, 'total coincide');
for (const q of preguntas.preguntas) {
  check(q.texto && q.texto.length > 5, `${q.id}: texto no vacío`);
  check(Array.isArray(q.opciones) && q.opciones.length >= 3, `${q.id}: >=3 opciones`);
  check(q.opciones.every(o => o && o.length > 0), `${q.id}: opciones no vacías`);
  if (q.correcta !== null) {
    check(Number.isInteger(q.correcta) && q.correcta >= 0 && q.correcta < q.opciones.length, `${q.id}: correcta en rango`);
  } else {
    check(q.sinRespuestaMarcada === true, `${q.id}: null implica sinRespuestaMarcada`);
  }
  if (q.correctaSugerida != null) {
    check(q.correctaSugerida >= 0 && q.correctaSugerida < q.opciones.length, `${q.id}: sugerida en rango`);
    check(q.notas, `${q.id}: sugerida lleva notas`);
  }
}
const usables = preguntas.preguntas.filter(q => !q.duplicadaDe && q.correcta !== null);
const porIdPregunta = id => preguntas.preguntas.find(q => q.id === id);
check(usables.length >= 50, `banco usable >= 50 (hay ${usables.length})`);

console.log('— Integridad de señales —');
check(senales.senales.length === senales.total, 'total coincide');
const ids = new Set();
for (const s of senales.senales) {
  check(!ids.has(s.id), `id único: ${s.id}`);
  ids.add(s.id);
  check(s.nombre && s.categoria && s.subcategoria, `${s.id}: campos completos`);
  check(senales.categorias.includes(s.categoria), `${s.id}: categoría válida`);
  check(existsSync(join(raiz, s.img)), `${s.id}: imagen existe (${s.img})`);
  if (s.verificacion === 'app-examen-de-reglas') {
    check(s.fuente && s.fuente.video, `${s.id}: fuente app con video de origen`);
  } else {
    check(s.fuente && s.fuente.pagina >= 184 && s.fuente.pagina <= 195, `${s.id}: página fuente en rango`);
  }
}

console.log('— Ítems de quiz —');
for (const q of usables.slice(0, 20)) {
  const it = itemDePregunta(q);
  check(it.correcta >= 0 && it.correcta < it.opciones.length, `item ${q.id}: correcta válida`);
}
for (const s of senales.senales) {
  const it = itemDeSenal(s, senales.senales);
  check(it.opciones.length === 4, `senal ${s.id}: 4 opciones`);
  check(new Set(it.opciones).size === 4, `senal ${s.id}: opciones únicas`);
  check(it.opciones[it.correcta] === s.nombre, `senal ${s.id}: correcta apunta al nombre`);
  const itCat = itemDeSenal(s, senales.senales, 'categoria');
  check(itCat.opciones[itCat.correcta] === s.categoria, `senal ${s.id}: categoría correcta`);
}

console.log('— Distractores de señales —');
{
  const visibles = senales.senales.filter(s => s.verificacion === 'app-examen-de-reglas' || s.nombreApp);
  check(visibles.length === 137, `la interfaz usa las 137 señales de la app (hay ${visibles.length})`);
  const categoriaDe = new Map();
  for (const s of visibles) {
    if (!categoriaDe.has(s.nombre)) categoriaDe.set(s.nombre, new Set());
    categoriaDe.get(s.nombre).add(s.categoria);
  }
  for (const s of visibles) {
    for (let rep = 0; rep < 5; rep++) {
      const it = itemDeSenal(s, visibles);
      const distractores = it.opciones.filter((_, i) => i !== it.correcta);
      const deLaMisma = distractores.filter(n => categoriaDe.get(n)?.has(s.categoria)).length;
      check(deLaMisma >= 2, `senal ${s.id}: al menos 2 de 3 distractores de ${s.categoria} (${deLaMisma})`);
    }
  }
}

console.log('— Tipo de señal en blanco y negro —');
{
  const visibles = senales.senales.filter(s => s.verificacion === 'app-examen-de-reglas' || s.nombreApp);
  const porId = new Map(visibles.map(s => [s.id, s]));
  check(TRANSITORIAS_ROMBO.size === 7, 'hay 7 transitorias con forma de rombo');
  for (const id of TRANSITORIAS_ROMBO) check(porId.get(id)?.categoria === 'Transitorias', `${id}: es una transitoria visible`);
  const categorias = [...new Set(visibles.map(s => s.categoria))];
  const bnForma = senalesParaPractica(visibles, { categorias, modo: 'categoria', bn: true });
  check(bnForma.length === visibles.length - 7 && !bnForma.some(s => TRANSITORIAS_ROMBO.has(s.id)),
    'categoría + B/N: no aparece ninguna transitoria con forma de rombo');
  check(bnForma.some(s => s.categoria === 'Transitorias'), 'categoría + B/N: siguen las transitorias de otra forma');
  check(senalesParaPractica(visibles, { categorias, modo: 'categoria', bn: false }).length === visibles.length, 'a color no se excluye nada');
  check(senalesParaPractica(visibles, { categorias, modo: 'nombre', bn: true }).length === visibles.length, 'por nombre no se excluye nada');
  check(senalesParaPractica(visibles, { categorias: ['Transitorias'], modo: 'nombre' }).every(s => s.categoria === 'Transitorias'), 'filtra por categorías');
}

console.log('— Opciones barajadas —');
{
  const porId = new Map(preguntas.preguntas.map(q => [q.id, q]));
  for (const [id, indice] of Object.entries(OPCION_REFERENCIAL)) {
    const q = porId.get(id);
    check(q && /ambas|a y b|ninguna de las dos/i.test(q.opciones[indice]), `${id}: la opción fija ${indice} remite a las otras`);
  }
  const posiciones = new Map();
  for (let rep = 0; rep < 50; rep++) {
    for (const q of usables) {
      const it = itemDePregunta(q);
      check(it.opciones[it.correcta] === q.opciones[q.correcta], `${q.id}: la correcta conserva su texto (rep ${rep})`);
      check([...it.opciones].sort().join('|') === [...q.opciones].sort().join('|'), `${q.id}: mismas opciones (rep ${rep})`);
      const fija = OPCION_REFERENCIAL[q.id];
      if (fija !== undefined) check(it.opciones[fija] === q.opciones[fija], `${q.id}: la referencial queda en su índice (rep ${rep})`);
      if (!posiciones.has(q.id)) posiciones.set(q.id, new Set());
      posiciones.get(q.id).add(it.correcta);
    }
  }
  const movidas = [...posiciones.values()].filter(p => p.size > 1).length;
  check(movidas > usables.length * 0.8, `la correcta cambia de posición entre tandas (${movidas}/${usables.length})`);
  const marcaFinal = t => (/[.?!…]$/.test(t) ? 'punto' : 'sin');
  for (const q of usables) {
    const presentadas = q.opciones.map(presentarOpcion);
    const correcta = presentadas[q.correcta];
    const otras = presentadas.filter((_, i) => i !== q.correcta);
    const distinta = otras.every(o => marcaFinal(o) !== marcaFinal(correcta));
    check(!distinta, `${q.id}: la correcta no es la única con otra puntuación final`);
    check(presentadas.every(o => !/^\p{Ll}/u.test(o)), `${q.id}: todas las opciones empiezan en mayúscula`);
  }
  check(presentarOpcion('SI') === 'Si.' && presentarOpcion('no') === 'No.' && presentarOpcion('Blanco') === 'Blanco.',
    'presentarOpcion unifica mayúscula y punto sin cambiar Si por Sí');
  check(presentarOpcion('La intención de la conducta dañosa;') === 'La intención de la conducta dañosa.', 'el punto y coma final pasa a punto');
  check(presentarOpcion('60 km./h.') === '60 km./h.', 'no agrega un segundo punto');
  // Una sesión guardada con el orden anterior sigue siendo válida: el ítem trae sus opciones y su índice.
  const viejo = { tipo: 'pregunta', id: 'q002', opciones: porId.get('q002').opciones, correcta: porId.get('q002').correcta };
  const sesionVieja = crearSesion([viejo]);
  responder(sesionVieja, viejo.correcta);
  check(resultado(sesionVieja).correctas === 1, 'una sesión guardada antes de barajar se corrige igual');
}

console.log('— Sin notas internas ni fuentes en la interfaz —');
for (const q of preguntas.preguntas) {
  // El enunciado y las opciones son contenido ("usuarios de la vía"): se revisa el resto del ítem.
  const { enunciado, opciones, ...resto } = itemDePregunta(q);
  check(!/DOCX|usuario|marcada en rojo/i.test(JSON.stringify(resto)), `item ${q.id}: no expone notas internas ni la fuente`);
}
for (const s of senales.senales) {
  const it = itemDeSenal(s, senales.senales);
  check(!('fuente' in it) && !/fuente complementaria|Manual CABA/.test(JSON.stringify(it)), `senal ${s.id}: sin cita de fuente`);
  check(explicacionDe(it) === (s.descripcion || null), `senal ${s.id}: conserva la descripción`);
}
check(explicacionDe({ tipo: 'pregunta', notas: 'Respuesta confirmada por el usuario' }) === null,
  'sesión guardada vieja: las notas internas de preguntas no se muestran');
check(explicacionDe({ tipo: 'senal', notas: 'Descripción' }) === 'Descripción',
  'sesión guardada vieja: la descripción de la señal se sigue mostrando');
{
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  check(!fuenteApp.includes('Fuente:'), 'la corrección no cita fuentes (solo el pie)');
}

console.log('— Examen completo —');
const soloApp = senales.senales.filter(s => s.verificacion === 'app-examen-de-reglas' || s.nombreApp);
for (let rep = 0; rep < 5; rep++) {
  const ex = armarExamenCompleto(usables, soloApp, soloApp);
  check(ex.length === 70, `examen tiene 70 ítems (rep ${rep})`);
  check(ex.filter(i => i.tipo === 'senal').length === 20, `20 señales (rep ${rep})`);
  check(ex.filter(i => i.tipo === 'pregunta').length === 50, `50 preguntas (rep ${rep})`);
  check(ex.slice(0, 50).every(i => i.tipo === 'pregunta') && ex.slice(50).every(i => i.tipo === 'senal'),
    `formato real: señales al final (rep ${rep})`);
  const idsEx = ex.map(i => i.tipo + ':' + i.id);
  check(new Set(idsEx).size === 70, `sin ítems repetidos (rep ${rep})`);
  const mez = armarExamenCompleto(usables, soloApp, soloApp, { mezclado: true });
  check(mez.length === 70 && mez.filter(i => i.tipo === 'senal').length === 20, `mezclado 70/20 (rep ${rep})`);
}

console.log('— Nuevo examen, otra tanda y repetir —');
{
  const datos = { preguntas, senales };
  for (let rep = 0; rep < 5; rep++) {
    const ex = nuevaTanda(datos, { tipo: 'examen', mezclado: false });
    check(ex.length === 70 && ex.slice(50).every(i => i.tipo === 'senal') && ex.slice(0, 50).every(i => i.tipo === 'pregunta'),
      `nuevo examen con mezclado=false: las 20 señales quedan al final (rep ${rep})`);
    const mez = nuevaTanda(datos, { tipo: 'examen', mezclado: true });
    check(mez.length === 70 && mez.filter(i => i.tipo === 'senal').length === 20, `nuevo examen mezclado: 50 + 20 (rep ${rep})`);
  }
  check(nuevaTanda(datos, { tipo: 'preguntas', n: 10 }).filter(i => i.tipo === 'pregunta').length === 10, 'otra tanda de 10 preguntas');
  const tandaSen = nuevaTanda(datos, { tipo: 'senales', n: 10, modo: 'categoria', bn: true, categorias: ['Transitorias'] });
  check(tandaSen.length === 7 && tandaSen.every(i => i.modo === 'categoria' && !TRANSITORIAS_ROMBO.has(i.id)),
    'otra tanda de señales respeta modo, categorías y blanco y negro');
  const ids = ['pare', 'no-avanzar', 'app-conos'].filter(id => senales.senales.some(s => s.id === id));
  const tandaIds = nuevaTanda(datos, { tipo: 'senales', n: 20, modo: 'nombre', ids });
  check(tandaIds.length === ids.length && tandaIds.every(i => ids.includes(i.id)), 'otra tanda del catálogo sale de los mismos resultados');

  const original = nuevaTanda(datos, { tipo: 'examen', mezclado: false });
  const repetida = rearmarItems(datos, original);
  check(repetida.map(i => i.id).join() === original.map(i => i.id).join(), 'repetir estas conserva los ítems');
  check(repetida.every((it, i) => it.opciones[it.correcta] === original[i].opciones[original[i].correcta]),
    'repetir estas conserva la respuesta correcta de cada ítem');
  const opcionesMovidas = repetida.filter((it, i) => it.opciones.join('|') !== original[i].opciones.join('|')).length;
  check(opcionesMovidas > 30, `repetir estas rebaraja las opciones (${opcionesMovidas}/70)`);
  const porCategoria = rearmarItems(datos, [{ tipo: 'senal', id: 'app-conos', respuestaLarga: 'Transitorias — Conos', opciones: [], correcta: 0 }]);
  check(porCategoria[0].modo === 'categoria', 'una señal guardada sin modo se rearma por su tipo');

  check(armadoDe({ tipo: 'examen' }, original).mezclado === false, 'examen guardado sin armado: se deduce el orden real');
  check(armadoDe({ tipo: 'examen' }, [...original].reverse()).mezclado === true, 'examen guardado sin armado: se deduce el mezclado');
  check(armadoDe({ tipo: 'preguntas' }, original.slice(0, 25)).n === 25, 'práctica guardada sin armado: misma cantidad');
  check(armadoDe({ tipo: 'errores' }, original) === null, 'un repaso viejo no ofrece otra tanda');

  const sinBanco = rearmarItems(null, original.slice(0, 3));
  check(sinBanco.length === 3 && sinBanco.every((it, i) => it === original[i]),
    'sin banco, repetir y repasar usan los ítems guardados');

  const practicaVieja = { tipo: 'preguntas', titulo: 'Práctica' };
  const veinte = nuevaTanda(datos, { tipo: 'preguntas', n: 20 });
  const repaso = opcionesRepaso(practicaVieja, armadoDe(practicaVieja, veinte));
  check(repaso.tipo === 'errores' && repaso.feedback && repaso.titulo === 'Práctica — repaso de errores', 'opciones del repaso de errores');
  check(armadoDe(repaso.origen, veinte.slice(0, 3)).n === 20,
    'después de repasar 3 errores de una práctica vieja, otra tanda vuelve a tener 20');
  check(opcionesRepaso({ tipo: 'errores', titulo: 'R' }, null).origen.armado === undefined, 'sin armado, el repaso no inventa uno');
  const repasoViejo = { tipo: 'errores', titulo: 'Práctica de preguntas — repaso de errores' };
  check(opcionesRepaso(repasoViejo, armadoDe(repasoViejo, veinte)).titulo === repasoViejo.titulo,
    'repasar los errores de un repaso guardado antes de `origen` no duplica el sufijo del título');
}

console.log('— Preguntas repetidas —');
{
  const normal = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const bigramas = t => { const b = []; for (let i = 0; i < t.length - 1; i++) b.push(t.slice(i, i + 2)); return b; };
  const parecido = (a, b) => {
    const ba = bigramas(a); const resto = bigramas(b); let comunes = 0;
    for (const x of ba) { const j = resto.indexOf(x); if (j >= 0) { comunes++; resto.splice(j, 1); } }
    return (2 * comunes) / (ba.length + bigramas(b).length);
  };
  const porId = new Map(usables.map(q => [q.id, q]));
  const respuesta = q => normal(q.opciones[q.correcta]);
  for (const g of GRUPOS_PREGUNTAS) {
    const qs = g.ids.map(id => porId.get(id));
    check(qs.every(Boolean), `grupo ${g.ids}: todas son usables`);
    if (!qs.every(Boolean)) continue;
    if (g.tipo === 'equivalente') {
      check(qs.every(q => respuesta(q) === respuesta(qs[0])), `grupo ${g.ids}: misma respuesta correcta`);
      check(qs.every(q => parecido(normal(q.texto), normal(qs[0].texto)) > 0.95), `grupo ${g.ids}: mismo enunciado salvo erratas`);
    } else {
      check(qs.every(q => normal(q.texto) === normal(qs[0].texto)), `grupo ${g.ids}: mismo enunciado`);
      check(new Set(qs.map(respuesta)).size === qs.length, `grupo ${g.ids}: respuestas correctas distintas`);
    }
  }
  const grupoDe = new Map(GRUPOS_PREGUNTAS.flatMap((g, i) => g.ids.map(id => [id, i])));
  for (let i = 0; i < usables.length; i++) {
    for (let j = i + 1; j < usables.length; j++) {
      const [a, b] = [usables[i], usables[j]];
      if (normal(a.texto) !== normal(b.texto)) continue;
      check(grupoDe.has(a.id) && grupoDe.get(a.id) === grupoDe.get(b.id), `${a.id} y ${b.id} repiten enunciado y no están agrupadas`);
    }
  }
  for (let rep = 0; rep < 300; rep++) {
    const ex = armarExamenCompleto(usables, soloApp, soloApp);
    const grupos = ex.filter(i => i.tipo === 'pregunta' && grupoDe.has(i.id)).map(i => grupoDe.get(i.id));
    check(new Set(grupos).size === grupos.length, `examen sin dos preguntas del mismo grupo (rep ${rep})`);
    check(ex.filter(i => i.tipo === 'pregunta').length === 50, `el examen sigue teniendo 50 preguntas (rep ${rep})`);
  }
  const practica = new Set(preguntasParaPractica({ preguntas }).map(q => q.id));
  check(GRUPOS_PREGUNTAS.every(g => g.ids.every(id => practica.has(id))), 'en la práctica aparecen todas las del grupo');
}

console.log('— Sesión y resultado —');
{
  const ex = armarExamenCompleto(usables, soloApp, soloApp, { nPreguntas: 8, nSenales: 2 });
  const s = crearSesion(ex);
  for (let i = 0; i < ex.length; i++) {
    responder(s, ex[i].correcta);
    if (i < ex.length - 1) s.actual++;
  }
  const r = resultado(s);
  check(r.correctas === 10 && r.porcentaje === 100, 'todo correcto = 100%');
  const s2 = crearSesion(ex);
  const r2 = resultado(s2);
  check(r2.correctas === 0 && r2.porcentaje === 0, 'sin responder = 0%');
  responder(s2, 0);
  responder(s2, ex[0].correcta); // en examen se puede cambiar antes de avanzar
  check(s2.respuestas[0] === ex[0].correcta, 'la respuesta puede cambiarse antes de avanzar');
  alternarMarcada(s2);
  check(s2.marcadas[0] === true, 'un ítem se puede marcar para revisar');
  irA(s2, 999);
  check(s2.actual === s2.items.length - 1, 'navegación acotada al último ítem');
  const resumen = resumenSesion(s2);
  check(resumen.respondidas === 1 && resumen.pendientes === 9 && resumen.marcadas === 1, 'resumen de sesión coherente');
}

console.log('— Volver a preguntar lo fallado —');
{
  const datos = { preguntas, senales };
  const items = nuevaTanda(datos, { tipo: 'preguntas', n: 4 });
  const s = crearSesion(items);
  const practica = { feedback: true };
  const rearmar = it => rearmarItems(datos, [it])[0];
  responder(s, items[0].correcta);
  check(!relanzarFallado(s, practica, rearmar) && s.items.length === 4, 'lo acertado no vuelve');
  s.actual = 1;
  responder(s, (items[1].correcta + 1) % items[1].opciones.length);
  check(relanzarFallado(s, practica, rearmar) && s.items.length === 5 && s.respuestas.length === 5 && s.marcadas.length === 5,
    'lo fallado vuelve al final de la tanda');
  const copia = s.items[4];
  check(copia.reintento && copia.de === 1 && copia.id === items[1].id && copia.opciones[copia.correcta] === items[1].opciones[items[1].correcta],
    'la copia es el mismo ítem con la misma respuesta correcta');
  check(!relanzarFallado(s, practica, rearmar) && s.items.length === 5, 'un ítem vuelve una sola vez');
  s.actual = 2; responder(s, items[2].correcta);
  s.actual = 3; responder(s, (items[3].correcta + 1) % items[3].opciones.length);
  relanzarFallado(s, practica, rearmar);
  s.actual = 4; responder(s, s.items[4].correcta);
  check(!relanzarFallado(s, practica, rearmar), 'un reintento no se relanza');
  s.actual = 5; responder(s, (s.items[5].correcta + 1) % s.items[5].opciones.length);
  check(!relanzarFallado(s, practica, rearmar) && s.items.length === 6, 'un reintento fallado tampoco vuelve');
  const r = resultado(s);
  check(r.total === 4 && r.correctas === 2 && r.porcentaje === 50, `el % mide el primer intento (${r.correctas}/${r.total})`);
  check(r.recuperadas.ok === 1 && r.recuperadas.total === 2, 'recuperaste 1 de 2');
  check(r.detalle.every(d => !d.item.reintento), 'la revisión muestra los primeros intentos');

  for (const id of ['q127', 'q132', 'q010']) {
    const original = itemDePregunta(preguntas.preguntas.find(q => q.id === id));
    let iguales = 0;
    for (let rep = 0; rep < 200; rep++) {
      for (const volverAArmar of [rearmar, rebarajarItem]) {
        const sr = crearSesion([original]);
        responder(sr, (original.correcta + 1) % original.opciones.length);
        relanzarFallado(sr, practica, volverAArmar);
        const otra = sr.items[1];
        if (otra.opciones.join('|') === original.opciones.join('|')) iguales++;
        if (otra.opciones[otra.correcta] !== original.opciones[original.correcta]) iguales = Infinity;
      }
    }
    check(iguales === 0, `${id}: el reintento vuelve con las opciones en otro orden y la misma respuesta (${iguales} iguales)`);
  }

  const ex = crearSesion(nuevaTanda(datos, { tipo: 'examen' }));
  responder(ex, (ex.items[0].correcta + 1) % ex.items[0].opciones.length);
  check(!relanzarFallado(ex, { feedback: false }, rearmar) && ex.items.length === 70, 'nunca en el examen');

  const conRef = itemDePregunta(preguntas.preguntas.find(q => q.id === 'q020'));
  for (let rep = 0; rep < 20; rep++) {
    const otra = rebarajarItem(conRef);
    check(otra.opciones[otra.correcta] === conRef.opciones[conRef.correcta] && otra.opciones[2] === conRef.opciones[2],
      `sin banco se rebarajan las opciones y la referencial queda fija (rep ${rep})`);
  }
  const senal = itemDeSenal(senales.senales[0], soloApp);
  const otraSenal = rebarajarItem(senal);
  check(otraSenal.opciones[otraSenal.correcta] === senal.opciones[senal.correcta], 'sin banco, la señal conserva su respuesta');
}

console.log('— Sesión guardada con otra versión del contenido —');
{
  const datos = { preguntas, senales };
  check(versionDatos(datos) === `${preguntas.version}|${senales.version}` && preguntas.version && senales.version,
    'la versión sale del campo version de preguntas.json y senales.json');
  const porId = new Map(preguntas.preguntas.map(q => [q.id, q]));
  const pare = senales.senales.find(s => s.id === 'pare');
  const items = [itemDePregunta(porId.get('q001')), itemDePregunta(porId.get('q002')), itemDePregunta(porId.get('q003')),
    itemDeSenal(pare, soloApp), itemDeSenal(pare, soloApp, 'categoria')];
  const s = crearSesion(items);
  s.version = versionDatos(datos);
  items.forEach((it, i) => { s.respuestas[i] = it.correcta; });
  s.actual = 3;
  check(actualizarSesion(s, datos).sesion === s, 'misma versión: la sesión queda igual');
  const sinVersion = { ...s, version: undefined };
  const igual = actualizarSesion(sinVersion, datos);
  check(igual.cambiados === 0 && igual.quitados === 0 && igual.sesion.version === versionDatos(datos)
    && igual.sesion.respuestas.join() === s.respuestas.join() && igual.sesion.items.every((it, i) => it.opciones.join() === items[i].opciones.join()),
    'una sesión sin versión con el contenido igual conserva orden y respuestas');

  {
    // Solo cambió la explicación de "pare": nada que volver a preguntar, pero la explicación nueva queda.
    const soloExplicacion = JSON.parse(JSON.stringify(datos));
    soloExplicacion.senales.version = 'otra';
    soloExplicacion.senales.senales.find(x => x.id === 'pare').descripcion = 'Explicación nueva';
    const abierta = { ...s, items: items.map(it => ({ ...it })), respuestas: s.respuestas.slice() };
    const itemEnPantalla = abierta.items[3];
    const act = actualizarSesion(abierta, soloExplicacion);
    check(act.cambiados === 0 && act.quitados === 0, 'otra explicación no cambia ni quita ítems');
    actualizarEnSuLugar(abierta, act.sesion);
    check(abierta.items[3] === itemEnPantalla && itemEnPantalla.explicacion === 'Explicación nueva' && abierta.items[4].explicacion === 'Explicación nueva'
      && abierta.version === versionDatos(soloExplicacion) && abierta.respuestas.join() === s.respuestas.join(),
      'la explicación corregida se pone al día en su lugar, sin perder respuestas');
    check(/if \(!cambiados && !quitados\) \{\s*actualizarEnSuLugar\(guardado\.sesion, sesion\);/.test(readFileSync(join(raiz, 'js/app.js'), 'utf8')),
      'al continuar, una explicación corregida se guarda en la sesión abierta');
  }

  // Contenido corregido: otra respuesta en q002, q003 fuera del banco, otro nombre y otra explicación en "pare".
  const copia = JSON.parse(JSON.stringify(datos));
  copia.preguntas.version = 'otra';
  const q2 = copia.preguntas.preguntas.find(q => q.id === 'q002');
  q2.correcta = (q2.correcta + 1) % q2.opciones.length;
  copia.preguntas.preguntas = copia.preguntas.preguntas.filter(q => q.id !== 'q003');
  const pareCopia = copia.senales.senales.find(x => x.id === 'pare');
  pareCopia.descripcion = 'Explicación corregida';
  // relanzado de q003 (se va) y de q002 (cambia)
  s.items.push({ ...items[2], reintento: true, de: 2 }, { ...items[1], reintento: true, de: 1 });
  s.respuestas.push(null, null);
  s.marcadas.push(false, false);
  let r = actualizarSesion(s, copia);
  check(r.cambiados === 2 && r.quitados === 2, `ítems cambiados y quitados (${r.cambiados}/${r.quitados})`);
  check(r.sesion.items.map(i => i.id).join() === 'q001,q002,pare,pare,q002', 'se quita la que ya no está (y su reintento)');
  check(r.sesion.respuestas[0] === items[0].correcta && r.sesion.respuestas[1] === null, 'la que no cambió conserva la respuesta; la corregida se vuelve a preguntar');
  check(r.sesion.items[1].opciones[r.sesion.items[1].correcta] === q2.opciones[q2.correcta], 'la corregida se corrige con la respuesta nueva');
  check(r.sesion.respuestas[2] === items[3].correcta && r.sesion.items[2].explicacion === 'Explicación corregida', 'una explicación corregida no borra la respuesta');
  check(r.sesion.items[4].reintento && r.sesion.items[4].de === 1, 'el reintento de un ítem corregido apunta a su nuevo índice');
  check(r.sesion.actual === 2 && s.items.length === 7 && s.items[1] === items[1], 'el ítem actual sigue siendo el mismo y la sesión original no se toca');
  pareCopia.nombre = 'Otro nombre';
  r = actualizarSesion(s, copia);
  check(r.sesion.respuestas[2] === null && r.sesion.respuestas[3] === items[4].correcta, 'otro nombre cambia la señal por nombre, no por forma');
  const vacia = JSON.parse(JSON.stringify(copia));
  vacia.preguntas.preguntas = [];
  vacia.senales.senales = [];
  check(actualizarSesion(s, vacia).sesion.items.length === 0, 'si no queda nada, la sesión queda vacía (la interfaz avisa y la descarta)');

  {
    // En la práctica no hay mapa ni «Anterior»: si se corrigió una que ya había pasado, «Siguiente» tiene que volver a ella.
    const practica = crearSesion(nuevaTanda(datos, { tipo: 'preguntas', n: 10 }));
    practica.version = versionDatos(datos);
    for (let i = 0; i < 4; i++) { irA(practica, i); responder(practica, practica.items[i].correcta); }
    irA(practica, 4);
    const corregido = JSON.parse(JSON.stringify(datos));
    corregido.preguntas.version = 'otra';
    corregido.preguntas.preguntas.find(q => q.id === practica.items[1].id).texto += ' (corregida)';
    const alDia = actualizarSesion(practica, corregido).sesion;
    const recorrido = [];
    for (let i = alDia.actual; i >= 0 && recorrido.length < 20; i = proximoSinResponder(alDia)) {
      irA(alDia, i);
      recorrido.push(i + 1);
      responder(alDia, alDia.items[i].correcta);
    }
    check(recorrido.join() === '5,6,7,8,9,10,2' && resultado(alDia).porcentaje === 100,
      `práctica: la corregida que ya había pasado se pregunta antes del resultado (${recorrido.join()})`);
  }
}

console.log('— Tiempo del simulacro —');
{
  const s = crearSesion([]);
  const min = 60000;
  marcarTiempo(s, 1000);
  marcarTiempo(s, 1000 + 3 * min);
  check(s.tiempo.ms === 3 * min, 'suma el tiempo entre interacciones');
  marcarTiempo(s, 1000 + 3 * min + 60 * min);
  check(s.tiempo.ms === 13 * min, 'una pausa larga cuenta como mucho 10 min');
  marcarTiempo(s, 1000 + 24 * 60 * min, { reanudar: true });
  marcarTiempo(s, 1000 + 24 * 60 * min + 2 * min);
  check(s.tiempo.ms === 15 * min, 'al retomar otro día no se cuenta la pausa');
  const rota = { tiempo: { ms: 'x', marca: null } };
  check(marcarTiempo(rota, 5) === 0, 'un tiempo guardado ilegible vuelve a empezar');
  check(textoDuracion(23 * min + 10000) === '23 min' && textoDuracion(20000) === 'menos de 1 min' && textoDuracion(undefined) === '',
    'texto del tiempo: "23 min" (el resultado le antepone ⏱)');
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  const css = readFileSync(join(raiz, 'css/styles.css'), 'utf8');
  check(!/porcentaje\s*>=\s*(80|60)/.test(fuenteApp) && !/\.resultado-nota\.(ok|regular|mal)/.test(css),
    'el % del resultado se muestra en color neutro (no hay umbral oficial confirmado)');
  check(!/cuenta regresiva|tiempoLimite|setInterval/.test(fuenteApp), 'sin límite ni cuenta regresiva');
}

console.log('— Accesibilidad del quiz —');
{
  const pare = senales.senales.find(s => s.id === 'pare');
  check(nombreDeSenal(itemDeSenal(pare, soloApp)) === pare.nombre && nombreDeSenal(itemDeSenal(pare, soloApp, 'categoria')) === pare.nombre,
    'la revisión nombra la señal (por nombre y por forma)');
  check(nombreDeSenal(itemDePregunta(usables[0])) === '', 'las preguntas no tienen nombre de señal');
  check(!itemDeSenal(pare, soloApp).alt.includes(pare.nombre), 'durante la pregunta el alt no da la respuesta');
  const t = (key, extra = {}) => accionDeTecla({ key, ...extra }, { opciones: 3, examen: extra.examen ?? false });
  check(t('1')?.i === 0 && t('c')?.i === 2 && t('B')?.i === 1, 'atajos 1-4 y A-D eligen la opción');
  check(t('4') === null && t('d') === null, 'un atajo sin opción no hace nada');
  check(t('Enter')?.tipo === 'siguiente' && t('ArrowRight')?.tipo === 'siguiente', 'Enter y → siguen');
  check(t('ArrowLeft') === null && t('m') === null, 'en la práctica no hay ← ni marcar');
  check(t('ArrowLeft', { examen: true })?.tipo === 'anterior' && t('m', { examen: true })?.tipo === 'marcar', 'en el examen ← vuelve y M marca');
  check(t('1', { ctrlKey: true }) === null && t('a', { metaKey: true }) === null && t('Enter', { altKey: true }) === null, 'con modificadores no hay atajos');
  check(t('ArrowRight', { repeat: true, examen: true }) === null && t('Enter', { repeat: true }) === null && t('1', { repeat: true }) === null,
    'una tecla mantenida no repite el atajo');
  check(/accionDeTecla\(e, /.test(readFileSync(join(raiz, 'js/app.js'), 'utf8')), 'el quiz pasa el evento entero (con repeat) a accionDeTecla');
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  const quiz = fuenteApp.slice(fuenteApp.indexOf('function renderPregunta('), fuenteApp.indexOf('function renderRevisionEntrega('));
  check(/<div id="feedback" role="status"><\/div>/.test(quiz) && (quiz.match(/role="status"/g) || []).length === 1,
    'la región viva del resultado existe vacía desde el principio y no se reinserta');
  check(/aria-valuetext="Ítem \$\{n\} de \$\{total\}"/.test(quiz), 'la barra de progreso se lee "Ítem n de N"');
  check(/render\(v, tituloPestana\(total\)\)/.test(quiz) && /`Ítem \$\{n\} de \$\{t\} — \$\{opts\.titulo\}`/.test(quiz), 'título de pestaña corto durante el quiz');
  check(/aria-keyshortcuts=/.test(quiz) && /addEventListener\('keydown'/.test(quiz), 'atajos de teclado anunciados con aria-keyshortcuts');
  check(!/Marcado para revisar/.test(quiz) && /id="marcar" aria-pressed/.test(quiz), 'marcar para revisar: nombre estable con aria-pressed');
  const inicio = fuenteApp.slice(fuenteApp.indexOf('function iniciarQuiz('), fuenteApp.indexOf('const pendiente = avisarDespuesDe'));
  check(/class="estado-vacio"><h1>/.test(inicio), 'sin ítems para practicar, la pantalla tiene h1: recibe el foco y cambia el título');
  check(!/alt(?:="\$\{escapar\(|: )nombreDeSenal/.test(quiz) && /imagenSenal\(d\.item\.img, \{[^}]*alt: nombreDeSenal\(d\.item\)/.test(fuenteApp), 'el nombre de la señal va en el alt de la revisión, no de la pregunta');
}

console.log('— Caché de los módulos —');
{
  // El ?v de index.html renueva solo app.js y styles.css: los módulos que importa app.js
  // se piden sin versión y tienen que revalidarse en cada carga.
  const { encabezadosDe, archivoEncabezados } = await import('../herramientas/encabezados.mjs');
  const { DESTINO } = await import('../js/medicion.js');
  const valor = encabezadosDe('/js/estacionamiento/simulador.js', archivoEncabezados(DESTINO.host)).get('cache-control') || '';
  check(valor === 'public, max-age=0, must-revalidate', 'el _headers del sitio publicado revalida /js/* en cada carga (un solo Cache-Control)', valor);
}

console.log('— Nombres accesibles y legibilidad —');
{
  const html = readFileSync(join(raiz, 'index.html'), 'utf8');
  const tema = readFileSync(join(raiz, 'js/tema.js'), 'utf8');
  const css = readFileSync(join(raiz, 'css/styles.css'), 'utf8');
  check(/<html lang="es-AR">/.test(html), 'el documento declara lang="es-AR"');
  check(/<a href="#\/" class="brand">/.test(html), 'el logo se llama por su texto visible (sin aria-label "Inicio")');
  // Rediseño 12-2026: la barra usa íconos de línea propios (js/iconos.js) en lugar de emoji de color.
  const navHtml = html.slice(html.indexOf('<nav aria-label="Secciones">'), html.indexOf('</nav>'));
  {
    // Decisión del dueño del 10-12-2026: sin emoji en el sitio, íconos de línea (js/iconos.js).
    // Quedan los glifos de texto del vocabulario (▶︎ ↺ ← → ✕ ⋯ ⓘ ⛶ ✓ ✗ ⚐ ⚑ ⇄).
    const fuentes = ['index.html', ...readdirSync(join(raiz, 'js')).filter(f => f.endsWith('.js')).map(f => `js/${f}`),
      ...readdirSync(join(raiz, 'js/estacionamiento')).filter(f => f.endsWith('.js')).map(f => `js/estacionamiento/${f}`)];
    const conEmoji = fuentes.filter(f => /[\u{1F000}-\u{1FAFF}]|\uFE0F/u.test(readFileSync(join(raiz, f), 'utf8')));
    check(!conEmoji.length, `el sitio no usa emoji de color (${conEmoji.join(', ') || 'ninguno'})`);
  }
  check(!/[\u{1F300}-\u{1FAFF}]/u.test(navHtml) && (navHtml.match(/<svg class="ico"[^>]*aria-hidden="true"/g) || []).length === 6
    && /<a href="juego\/">/.test(navHtml),
    'la barra de secciones usa los seis íconos de línea (con Juego), decorativos, sin emoji de color');
  {
    // El juego (juego/index.html) es una sección más: lleva el encabezado del sitio tal cual
    // (marca, las seis secciones con sus íconos y el botón de tema), con las direcciones
    // desde juego/ y «Juego» como página actual, y pide la misma versión de la hoja de estilos.
    const juego = readFileSync(join(raiz, 'juego/index.html'), 'utf8');
    const encabezado = h => (h.match(/<header class="site-header">[^]*?<\/header>/) || [''])[0];
    const esperado = encabezado(html)
      .replace('href="juego/"', 'href="@@juego@@"')
      .replace(/href="#\//g, 'href="../#/')
      .replace(/src="img\//g, 'src="../img/')
      .replace('href="@@juego@@"', 'href="#/" aria-current="page"');
    check(!!esperado && encabezado(juego) === esperado,
      'el juego lleva el encabezado del sitio (marca, secciones y tema) con «Juego» como página actual');
    const version = h => (h.match(/css\/styles\.css\?v=(\d+)/) || [])[1];
    check(!!version(html) && version(juego) === version(html),
      `el juego pide la misma versión de la hoja de estilos que el sitio (?v=${version(html)} y ${version(juego)})`);
  }
  {
    // Los casos (también #/1…#/3 y ?n=) están en test-publicacion.mjs, con esLinkDelJuego() de js/ruta.js.
    const app = readFileSync(join(raiz, 'js/app.js'), 'utf8');
    check(/if \(esLinkDelJuego\(ruta, location\.search\)\) \{[\s\S]{0,400}?location\.replace\(`juego\/\$\{location\.search\}\$\{location\.hash\}`\)/.test(app)
      && ['/cuadra', '/encerrado', '/cochera', '/cochera/como', '/cuadra/'].every(r => esLinkDelJuego(r)) && !['/', '/preguntas', '/simulador'].some(r => esLinkDelJuego(r)),
      'los links viejos de los niveles del juego (#/cochera, #/cochera/como) llevan a juego/ con su ?r= y su #');
  }
  check(/id="btn-tema"[^>]*title="Modo oscuro"[^]*?<span class="visualmente-oculto">Modo oscuro<\/span>/.test(html) && !/btn\.title\s*=/.test(tema)
    && /setAttribute\('aria-pressed'/.test(tema), 'el botón de tema se llama siempre "Modo oscuro" y usa aria-pressed');
  const tamanos = [...css.matchAll(/\.site-header nav a\s*\{[^}]*?font-size:\s*([\d.]+)rem/g)].map(m => Number(m[1]));
  check(tamanos.length >= 2 && tamanos.every(t => t >= 0.75), `las etiquetas de la barra miden al menos .75rem (${tamanos.join(', ')})`);
  check(/\.enunciado\.mayus\s*\{[^}]*font-weight:\s*600[^}]*letter-spacing:\s*\.01em/.test(css), 'estilo de los enunciados en mayúsculas');
  const mayus = usables.filter(q => esMayusculas(q.texto));
  check(mayus.length > 60 && mayus.length < usables.length, `enunciados en mayúsculas detectados (${mayus.length})`);
  check(esMayusculas('¿ESTÁ PERMITIDO?') && !esMayusculas(porIdPregunta('q001').texto) && !esMayusculas('SI') && !esMayusculas('Uso de la VTV'),
    'más del 80 % de las letras en mayúscula, con un mínimo de letras');
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  check(!/aria-label="Ítem \$\{i \+ 1\}/.test(fuenteApp) && /aria-label="\$\{i \+ 1\}, \$\{estadoTxt\}"/.test(fuenteApp),
    'los botones del mapa se llaman empezando por el número visible');
}

console.log('— Resultado por tipo y categoría —');
{
  const ex = armarExamenCompleto(usables, soloApp, soloApp);
  const s = crearSesion(ex);
  // Acierta las preguntas y las señales reglamentarias; erra el resto.
  ex.forEach((it, i) => {
    s.actual = i;
    const bien = it.tipo === 'pregunta' || it.categoria === 'Reglamentarias';
    responder(s, bien ? it.correcta : (it.correcta + 1) % it.opciones.length);
  });
  const r = resultado(s);
  const d = desgloseResultado(r);
  check(d.preguntas.ok === 50 && d.preguntas.total === 50, 'desglose: preguntas 50/50');
  check(d.senales.total === 20 && d.senales.ok === ex.filter(i => i.categoria === 'Reglamentarias').length, 'desglose: señales por aciertos');
  check(d.categorias.reduce((n, c) => n + c.total, 0) === 20, 'desglose: las categorías suman las 20 señales');
  check(d.categorias.every((c, i, arr) => i === 0 || arr[i - 1].ok / arr[i - 1].total <= c.ok / c.total), 'desglose: primero la categoría que más cuesta');
  check(ex.every(i => i.tipo !== 'senal' || i.categoria), 'cada señal del examen lleva su categoría');
  const viejo = desgloseResultado({ detalle: [{ item: { tipo: 'senal' }, acierto: true }] });
  check(viejo.senales.ok === 1 && viejo.categorias.length === 0, 'sesiones viejas sin categoría: solo el total de señales');
}

console.log('— Sesión guardada —');
{
  const almacen = new Map();
  globalThis.localStorage = {
    getItem: k => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => { almacen.set(k, String(v)); },
    removeItem: k => { almacen.delete(k); },
  };
  const progreso = await import('../js/progreso.js');
  const items = armarExamenCompleto(usables, soloApp, soloApp, { nPreguntas: 3, nSenales: 1 });
  const opts = { feedback: false, titulo: 'Examen completo', tipo: 'examen', volver: '#/examen', armado: { tipo: 'examen', mezclado: false } };
  const sesion = crearSesion(items);
  progreso.guardarSesion(sesion, opts);
  check(progreso.cargarSesion()?.opts.armado?.mezclado === false, 'la sesión guardada conserva cómo se armó');
  check(progreso.sesionSinTerminar() === null, 'una sesión sin respuestas se puede reemplazar sin aviso');
  responder(sesion, 0);
  progreso.guardarSesion(sesion, opts);
  const pendiente = progreso.sesionSinTerminar();
  check(pendiente && resumenSesion(pendiente.sesion).respondidas === 1, 'una sesión con respuestas pide aviso antes de pisarla');
  progreso.borrarSesion();
  check(progreso.sesionSinTerminar() === null, 'descartar borra la sesión');
  check(progreso.guardarSesion(sesion, opts) === true, 'guardarSesion avisa que guardó');

  // Último resultado: sobrevive a que se borre la sesión y se valida al leerlo.
  check(progreso.guardarUltimoResultado(sesion, opts) === true, 'se guarda el último resultado');
  progreso.borrarSesion();
  const ultimo = progreso.cargarUltimoResultado();
  check(ultimo && ultimo.sesion.items.length === items.length && ultimo.sesion.respuestas[0] === 0 && ultimo.opts.titulo === 'Examen completo',
    'el último resultado se vuelve a leer después de borrar la sesión');
  almacen.set('examen-conducir:ultimo-resultado', JSON.stringify({ version: 1, sesion: { items: [{ opciones: [], correcta: 3 }], respuestas: [null] }, opts }));
  check(progreso.cargarUltimoResultado() === null, 'un último resultado corrupto no se dibuja');
  almacen.set('examen-conducir:ultimo-resultado', '{roto');
  check(progreso.cargarUltimoResultado() === null, 'un último resultado ilegible tampoco');

  // Portada y configuración del examen: solo progreso propio.
  check(progreso.partesProgreso(progreso.cargarResumen(), 0).length === 0, 'sin datos, la portada no muestra progreso');
  for (const p of [70, 62, 78]) progreso.guardarResultadoQuiz('examen', p);
  progreso.guardarResultadoQuiz('preguntas', 90);
  const resumen = progreso.cargarResumen();
  check(resumen.intentos === 4 && resumen.mejores.examen === 78 && resumen.examenes.join() === '70,62,78', 'se guardan los últimos simulacros en orden');
  check(progreso.tendenciaExamenes(resumen) === '70 → 62 → 78\u00a0%', 'tendencia de simulacros: "70 → 62 → 78 %"');
  for (let i = 0; i < 12; i++) progreso.guardarResultadoQuiz('examen', i);
  check(progreso.cargarResumen().examenes.length === 10 && progreso.cargarResumen().examenes[9] === 11, 'se conservan los 10 más recientes');
  const partes = progreso.partesProgreso({ mejores: { examen: 84 } }, 12);
  check(partes.join(' · ') === 'Mejor examen 84\u00a0% · 12 para repasar', 'línea de progreso: mejor examen y para repasar');
  check(!partes.some(t => /\/|133|137|disponibles|Viste/.test(t)), 'la línea de progreso no muestra totales del banco');
  check(progreso.partesProgreso({ mejores: { preguntas: 90 } }, 0).length === 0, 'sin examen ni errores, no hay línea');
  check(progreso.tendenciaExamenes({ examenes: [] }) === '' && progreso.tendenciaExamenes({}) === '', 'sin simulacros no hay tendencia');
  // #/continuar con dos pestañas: la guardada (de la otra) gana, salvo que esta no haya podido guardar.
  const deEstaPestana = { sesion: crearSesion(items.slice(0, 2)), opts: { feedback: true, titulo: 'Práctica de preguntas', tipo: 'preguntas', volver: '#/preguntas' } };
  progreso.guardarSesion(sesion, opts);
  check(progreso.sesionParaContinuar(deEstaPestana, true)?.opts.titulo === 'Examen completo', '#/continuar abre la sesión guardada, que puede ser de otra pestaña');
  check(progreso.sesionParaContinuar(deEstaPestana, false) === deEstaPestana, 'si el último guardado falló, #/continuar abre la copia en memoria');
  check(progreso.sesionParaContinuar(null, false)?.opts.titulo === 'Examen completo', 'sin copia en memoria, la guardada');
  progreso.borrarSesion();
  check(progreso.sesionParaContinuar(deEstaPestana, true) === null, 'si otra pestaña terminó o descartó la sesión, no se revive la vieja');
  check(/ruta === '\/continuar' \? sesionParaContinuar\(sesionEnMemoria, guardadoOk\)/.test(readFileSync(join(raiz, 'js/app.js'), 'utf8')),
    'el router de #/continuar usa sesionParaContinuar');
  // La tarjeta "Continuá…" y el aviso de sesión pendiente anuncian la misma sesión que abre #/continuar.
  const respondida = { sesion: crearSesion(items.slice(0, 2)), opts: deEstaPestana.opts };
  responder(respondida.sesion, 0);
  check(progreso.sesionSinTerminar(respondida) === respondida && progreso.sesionSinTerminar(deEstaPestana) === null,
    'sesionSinTerminar revisa la sesión que se le pasa (la copia en memoria si no se pudo guardar)');
  {
    const fuente = readFileSync(join(raiz, 'js/app.js'), 'utf8');
    check(/function tarjetaContinuar\(\) \{\s*const activa = sesionParaContinuar\(sesionEnMemoria, guardadoOk\)/.test(fuente),
      'la tarjeta "Continuá…" usa sesionParaContinuar');
    check(/sesionSinTerminar\(sesionParaContinuar\(sesionEnMemoria, guardadoOk\)\)/.test(fuente),
      'el aviso antes de pisar una sesión usa sesionParaContinuar');
    check(!/cargarSesion\(\)|sesionSinTerminar\(\)|cargarUltimoResultado\(\)/.test(fuente),
      'app.js no lee la sesión ni el resultado sin pasar por la copia en memoria');
    check(/resultadoGuardadoOk = guardarUltimoResultado\(/.test(fuente)
      && (fuente.match(/resultadoParaMostrar\(resultadoEnMemoria, resultadoGuardadoOk\)/g) || []).length === 2,
      'portada y #/resultado eligen el resultado con resultadoParaMostrar');
  }
  // #/resultado: el último entregado (quizá en otra pestaña) gana a la copia en memoria, salvo que no se haya podido guardar.
  const resultadoA = { sesion: crearSesion(items.slice(0, 2)), opts: deEstaPestana.opts };
  progreso.guardarUltimoResultado(sesion, opts);
  check(progreso.resultadoParaMostrar(resultadoA, true)?.opts.titulo === 'Examen completo', '#/resultado abre el último guardado, aunque venga de otra pestaña');
  check(progreso.resultadoParaMostrar(resultadoA, false) === resultadoA, 'si no se pudo guardar el resultado, #/resultado abre la copia en memoria');
  check(progreso.resultadoParaMostrar(null, true)?.opts.titulo === 'Examen completo', 'sin copia en memoria, el guardado');
  // Lo guardado puede haber llegado en un link (#traspaso=) o estar dañado: lo que no tiene la
  // forma que escribe la app no llega a ninguna pantalla.
  {
    const leida = cambiar => {
      const v = JSON.parse(JSON.stringify({ version: 1, sesion, opts: { ...opts, origen: opts } }));
      cambiar(v.sesion, v.opts);
      almacen.set('examen-conducir:sesion-activa', JSON.stringify(v));
      return progreso.cargarSesion();
    };
    check(leida(() => {})?.opts.origen.titulo === 'Examen completo', 'una sesión sana (un repaso, con su origen) se abre');
    check(leida((s, o) => {
      for (const i of s.items) { delete i.explicacion; i.notas = 'Ver el artículo 48'; i.fuente = 'x'; }
      delete s.marcadas;
      delete o.armado;
      delete o.origen;
    })?.sesion.items.length === items.length, 'una sesión de una versión anterior (con notas; sin marcadas, armado ni origen) se sigue abriendo');
    for (const [que, cambiar] of [
      ['las marcadas no son una lista', s => { s.marcadas = 5; }],
      ['el título no es texto', (s, o) => { o.titulo = { a: 1 }; }],
      ['«Salir» lleva a otro sitio', (s, o) => { o.volver = 'https://otro.invalid/'; }],
      ['«Salir» no lleva a ningún lado', (s, o) => { delete o.volver; }],
      ['las categorías no son una lista', (s, o) => { o.armado.categorias = 5; }],
      ['el origen del repaso no es una sesión', (s, o) => { o.origen = 5; }],
      ['el origen del repaso vuelve a otro sitio', (s, o) => { o.origen.volver = 'https://otro.invalid/'; }],
      ['un enunciado no es texto', s => { s.items[0].enunciado = { a: 1 }; }],
      ['una opción no es texto', s => { s.items[0].opciones[0] = null; }],
      ['una explicación no es texto', s => { s.items[0].explicacion = { a: 1 }; }],
      ['una imagen no es texto', s => { s.items[0].img = 5; }],
      // Con {"toString":0} en vez de un texto o un número, la vista tiraba un error y quedaba en «Cargando…».
      ['un ítem respondido no es un ítem', s => { s.items[0] = null; s.respuestas[0] = 0; }],
      ['un ítem respondido no tiene opciones', s => { delete s.items[0].opciones; s.respuestas[0] = 0; }],
      ['«Salir» no es texto', (s, o) => { o.volver = { toString: 0 }; }],
      ['el tipo no es texto', (s, o) => { o.tipo = { toString: 0 }; }],
      ['el tipo del origen no es texto', (s, o) => { o.origen.tipo = { toString: 0 }; }],
      ['la cantidad de la tanda no es un número', (s, o) => { o.armado.n = { toString: 0 }; }],
      ['el tipo de un ítem no es texto', s => { s.items[0].tipo = { toString: 0 }; }],
      ['el id de un ítem no es texto', s => { s.items[0].id = { toString: 0 }; }],
      ['el modo de un ítem no es texto', s => { s.items[0].modo = { toString: 0 }; }],
    ]) check(leida(cambiar) === null, `una sesión guardada en la que ${que} se descarta`);
    check(leida(s => { s.actual = 0.5; })?.sesion.actual === 0, 'una posición con decimales se lleva a un ítem que existe');
    check(leida(s => { s.actual = { toString: 0 }; })?.sesion.actual === 0, 'una posición que no es un número abre el primer ítem');
    check(leida(s => { s.marcadas = s.items.map(() => '"><meta http-equiv="refresh" content="0;url=https://otro.invalid/">'); })
      ?.sesion.marcadas.every(m => m === true), 'las marcadas se leen como sí o no: van en un atributo del HTML');
  }
  // Un resumen o unas notas con valores que no son números (un link #traspaso=): la práctica
  // que se entrega se guarda igual, como si fuera la primera.
  {
    const raro = { toString: 0 };
    almacen.set('examen-conducir:resumen', JSON.stringify({ version: 1, intentos: raro, mejores: { examen: raro }, examenes: [] }));
    progreso.guardarResultadoQuiz('examen', 80);
    const r = progreso.cargarResumen();
    check(r.intentos === 1 && r.mejores.examen === 80 && r.examenes.join() === '80', 'un resumen con valores raros no impide guardar el examen entregado');
    almacen.set('examen-conducir:estacionamiento', JSON.stringify({ version: 1, pasos: {}, intentos: { paralelo: raro }, mejores: { paralelo: raro } }));
    progreso.guardarResultadoParking('paralelo', 90);
    const pk = progreso.cargarParking();
    check(pk.intentos.paralelo === 1 && pk.mejores.paralelo === 90, 'unas notas de estacionamiento con valores raros no impiden guardar la nueva');
  }
  // Portada: las notas de estacionamiento van como HTML, así que salen solo números.
  almacen.set('examen-conducir:estacionamiento', JSON.stringify({ version: 1, pasos: { paralelo: 1.5, oblicuo: 2, perpendicular: 'x' },
    mejores: { inventada: 100, perpendicular: 92, oblicuo: 0, paralelo: '<meta http-equiv="refresh" content="0;url=https://otro.invalid/">' } }));
  const parking = progreso.cargarParking();
  check(progreso.mejoresParking(parking) === 'Oblicuo 0 · Perpendicular 92', 'la portada muestra solo las notas que son números, de las maniobras que existen');
  check(progreso.mejoresParking({}) === '' && progreso.mejoresParking({ mejores: null }) === '', 'sin intentos de estacionamiento, la portada no muestra nada');
  check(JSON.stringify(parking.pasos) === '{"oblicuo":2}', 'un paso guardado que no es un número entero se ignora: la guía quedaría sin ningún paso a la vista');
  progreso.guardarSesion(sesion, opts);
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  check(progreso.guardarSesion(sesion, opts) === false, 'guardarSesion avisa si no pudo guardar');
  delete globalThis.localStorage;
  check(progreso.guardarSesion(sesion, opts) === false, 'sin almacenamiento no promete que quedó guardado');
}

console.log('— Historial y qué practicar —');
{
  const repaso = await import('../js/repaso.js');
  const { claveDe, claveDeItem, anotar, estadoDe, leerHistorial, guardarHistorial, registrarRespuestas, elegirPorEnfoque, contarPorEstado, eleccion, normalizarHistorial, CLAVE_HISTORIAL } = repaso;
  const datos = { preguntas, senales };
  const almacenDe = (inicial = {}) => {
    const m = new Map(Object.entries(inicial));
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, m };
  };
  const porId = new Map(preguntas.preguntas.map(q => [q.id, q]));
  const item = id => itemDePregunta(porId.get(id));

  check(claveDe('pregunta', 'q087') === 'q008' && claveDe('pregunta', 'q106') === 'q104', 'las preguntas equivalentes comparten clave');
  check(claveDe('pregunta', 'q095') === 'q095' && claveDe('pregunta', 'q121') === 'q121', 'las de mismo enunciado con otra respuesta no comparten clave');
  const pare = senales.senales.find(s => s.id === 'pare');
  check(claveDeItem(itemDeSenal(pare, soloApp)) === 'senal:pare' && claveDeItem(itemDeSenal(pare, soloApp, 'categoria')) === 'forma:pare',
    'la señal por nombre y por forma se registran aparte');

  const h = normalizarHistorial(null);
  anotar(h, item('q087'), false, 1000);
  check(estadoDe(h, 'q008') === 'pendiente', 'fallar q087 deja pendiente a su equivalente q008');
  anotar(h, item('q008'), true, 1000);
  check(estadoDe(h, claveDe('pregunta', 'q087')) === 'vista', 'acertar en el mismo milisegundo recupera el fallo');
  anotar(h, item('q088'), false, 2000);
  check(estadoDe(h, 'q088') === 'pendiente' && estadoDe(h, 'q095') === 'nueva', 'fallar q088 no toca a q095 (mismo enunciado, otra respuesta)');
  check(h.items.q008.vistas === 2 && h.items.q008.fallos === 1, 'se cuentan vistas y fallos');
  {
    const hr = normalizarHistorial(null);
    const s = crearSesion([item('q010')]);
    responder(s, (s.items[0].correcta + 1) % s.items[0].opciones.length);
    anotar(hr, s.items[0], false, 100);
    relanzarFallado(s, { feedback: true }, it => rearmarItems(datos, [it])[0]);
    anotar(hr, s.items[1], true, 200);
    check(estadoDe(hr, 'q010') === 'pendiente' && hr.items.q010.vistas === 1,
      'acertar el reintento de la misma tanda no recupera el fallo');
    anotar(hr, item('q010'), true, 300);
    check(estadoDe(hr, 'q010') === 'vista', 'acertarla en otra tanda sí lo recupera');
  }

  const pool = preguntasParaPractica(datos);
  const cuenta = contarPorEstado(pool, { historial: h, tipo: 'pregunta' });
  check(cuenta.pendiente === 1 && cuenta.vista === 2 && cuenta.nueva === pool.length - 3, `cuentas por estado (${JSON.stringify(cuenta)})`);
  const fallos = elegirPorEnfoque(pool, 10, { enfoque: 'fallos', historial: h, tipo: 'pregunta' });
  check(fallos.length === 1 && fallos[0].id === 'q088', 'solo las que fallé: únicamente las pendientes');
  const nuevas = elegirPorEnfoque(pool, 500, { enfoque: 'nuevas', historial: h, tipo: 'pregunta' });
  check(nuevas.length === pool.length - 3 && !nuevas.some(q => ['q008', 'q087', 'q088'].includes(q.id)), 'nunca vistas: sin las vistas ni sus equivalentes');
  const recomendado = elegirPorEnfoque(pool, pool.length, { enfoque: 'recomendado', historial: h, tipo: 'pregunta' });
  check(recomendado.length === pool.length, 'recomendado con todas: no pierde ninguna');
  // Reloj simulado: q008 se acertó a los 1000 ms y vuelve a tocar un día después.
  for (let rep = 0; rep < 20; rep++) {
    const dos = elegirPorEnfoque(pool, 2, { enfoque: 'recomendado', historial: h, tipo: 'pregunta', ahora: 5000 }).map(q => q.id);
    check(dos.includes('q088') && !dos.some(id => id === 'q008' || id === 'q087'), `recomendado: primero lo fallado, después lo nuevo (rep ${rep})`);
  }
  const soloVistas = normalizarHistorial(null);
  pool.forEach((q, i) => anotar(soloVistas, item(q.id), true, 10 + i));
  check(elegirPorEnfoque(pool, 3, { enfoque: 'recomendado', historial: soloVistas, tipo: 'pregunta' }).every(q => pool.indexOf(q) < 5 || ['q087', 'q106', 'q081', 'q115'].includes(q.id)),
    'recomendado sin fallos ni nuevas: primero lo visto hace más tiempo');

  {
    const he = normalizarHistorial(null);
    anotar(he, item('q087'), false, 50);
    check(contarPorEstado(pool, { historial: he, tipo: 'pregunta' }).pendiente === 1 && repaso.contarParaRepasar(he, datos) === 1,
      'un fallo en una pregunta equivalente cuenta una sola vez');
    const elegidas = new Set();
    for (let rep = 0; rep < 30; rep++) {
      const tanda = elegirPorEnfoque(pool, 10, { enfoque: 'fallos', historial: he, tipo: 'pregunta' });
      check(tanda.length === 1 && ['q008', 'q087'].includes(tanda[0].id), `la tanda de fallos trae una sola redacción (rep ${rep})`);
      elegidas.add(tanda[0].id);
    }
    check(elegidas.size === 2, 'la redacción que se repasa sale al azar entre las equivalentes');
    const todas = elegirPorEnfoque(pool, pool.length, { enfoque: 'recomendado', historial: he, tipo: 'pregunta' });
    check(todas.length === pool.length && todas.some(q => q.id === 'q008') && todas.some(q => q.id === 'q087'),
      'recomendado con todas sigue mostrando las dos redacciones');
  }

  // Filtros vacíos: sin pendientes la tanda sale vacía (la interfaz lo explica), sin historial es al azar.
  const vacio = normalizarHistorial(null);
  check(nuevaTanda(datos, { tipo: 'preguntas', n: 10, enfoque: 'fallos' }, eleccion(vacio, 'fallos')).length === 0, 'sin errores guardados, "solo las que fallé" queda vacía');
  check(nuevaTanda(datos, { tipo: 'senales', n: 10, modo: 'nombre', categorias: [], enfoque: 'nuevas' }, eleccion(vacio, 'nuevas')).length === 0, 'sin categorías no hay señales');
  check(eleccion(null, 'fallos') === null && eleccion(h, 'azar') === null, 'sin historial o al azar no se filtra');
  check(nuevaTanda(datos, { tipo: 'preguntas', n: 10, enfoque: 'fallos' }, eleccion(null, 'fallos')).length === 10, 'sin almacenamiento se cae al azar');
  const hs = normalizarHistorial(null);
  anotar(hs, itemDeSenal(pare, soloApp, 'categoria'), false, 5);
  const tandaForma = nuevaTanda(datos, { tipo: 'senales', n: 10, modo: 'categoria', bn: false, enfoque: 'fallos' }, eleccion(hs, 'fallos'));
  check(tandaForma.length === 1 && tandaForma[0].id === 'pare' && tandaForma[0].modo === 'categoria', 'las señales falladas por forma se repasan por forma');
  check(nuevaTanda(datos, { tipo: 'senales', n: 10, modo: 'nombre', bn: false, enfoque: 'fallos' }, eleccion(hs, 'fallos')).length === 0, 'fallar la forma no marca el nombre');
  check(nuevaTanda(datos, { tipo: 'examen' }, () => { throw new Error('el examen no usa el historial'); }).length === 70, 'el examen sigue al azar');
  check(repaso.contarParaRepasar(hs, datos) === 1 && repaso.contarParaRepasar(h, datos) === 1 && repaso.contarParaRepasar(null, datos) === 0,
    'para repasar cuenta lo fallado sin recuperar (preguntas y señales)');

  // Repetición espaciada (cajas de Leitner) con reloj simulado.
  {
    const DIA = 24 * 60 * 60 * 1000;
    check(repaso.INTERVALOS_DIAS.join() === '0,1,2,4,7', 'cajas de Leitner a 0, 1, 2, 4 y 7 días');
    // Los días son de calendario, en hora local: "vuelve en N días" es desde las 0:00 de ese día.
    const diaLocal = (t, dias) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + dias); return d.getTime(); };
    const hl = normalizarHistorial(null);
    const t0 = new Date(2026, 8, 1, 12).getTime();
    anotar(hl, item('q010'), true, t0);
    check(hl.items.q010.caja === 2 && hl.items.q010.proxima === diaLocal(t0, 1) && hl.items.q010.proxima === new Date(2026, 8, 2).getTime(),
      'lo nuevo acertado entra en la caja 2 y vuelve al día siguiente, desde las 0:00');
    const cajas = [];
    for (const [i, dias] of [[1, 2], [2, 4], [3, 7], [4, 7]]) {
      anotar(hl, item('q010'), true, t0 + i * DIA);
      cajas.push(hl.items.q010.caja);
      check(hl.items.q010.proxima === diaLocal(t0 + i * DIA, dias), `acierto ${i + 1}: vuelve a los ${dias} días`);
    }
    check(cajas.join() === '3,4,5,5', `cada acierto sube una caja hasta la 5 (${cajas})`);
    anotar(hl, item('q010'), false, t0 + 10 * DIA);
    check(hl.items.q010.caja === 1 && hl.items.q010.proxima <= t0 + 10 * DIA && estadoDe(hl, 'q010') === 'pendiente',
      'al fallar vuelve a la caja 1 y toca enseguida');
    check(hl.items.q010.vistas === 6 && hl.items.q010.fallos === 1, 'las cajas no cambian cómo se cuentan vistas y fallos');

    // Quien practica todos los días a la misma hora repasa al día siguiente: 23 h 50 min después ya toca.
    {
      const hd = normalizarHistorial(null);
      anotar(hd, item('q001'), true, new Date(2026, 8, 1, 20, 15).getTime());
      const par = [{ id: 'q001' }, { id: 'q002' }];
      const primera = ahora => elegirPorEnfoque(par, 1, { enfoque: 'recomendado', historial: hd, tipo: 'pregunta', ahora })[0].id;
      let bien = true;
      for (let rep = 0; rep < 20; rep++) {
        bien = bien && primera(new Date(2026, 8, 2, 20, 5).getTime()) === 'q001' && primera(new Date(2026, 8, 2, 0, 0).getTime()) === 'q001'
          && primera(new Date(2026, 8, 1, 23, 59).getTime()) === 'q002';
      }
      check(bien, 'lo acertado ayer a las 20:15 ya toca hoy a las 20:05 (y desde las 0:00), no antes');
    }

    // Recomendado: vencido (caja 1 antes que las altas), después lo nuevo, después lo que todavía no toca.
    const mini = ['q001', 'q002', 'q003', 'q004', 'q005'].map(id => ({ id }));
    const hr = normalizarHistorial(null);
    anotar(hr, item('q001'), true, t0);                  // caja 2, toca en t0 + 1 día
    anotar(hr, item('q001'), true, t0 + DIA);            // caja 3, toca en t0 + 3 días
    anotar(hr, item('q002'), false, t0 + DIA);           // caja 1, toca ya
    anotar(hr, item('q003'), true, t0 + DIA);            // caja 2, toca en t0 + 2 días
    // q004 y q005: nunca vistas
    const primeros = (n, ahora) => new Set(elegirPorEnfoque(mini, n, { enfoque: 'recomendado', historial: hr, tipo: 'pregunta', ahora }).map(q => q.id));
    const igual = (a, b) => a.size === b.length && b.every(x => a.has(x));
    let ok = true;
    for (let rep = 0; rep < 20; rep++) {
      ok = ok && igual(primeros(1, t0 + DIA + 1), ['q002']) && igual(primeros(3, t0 + DIA + 1), ['q002', 'q004', 'q005'])
        && igual(primeros(4, t0 + DIA + 1), ['q002', 'q004', 'q005', 'q003']);
    }
    check(ok, 'recomendado hoy: lo fallado, después lo nunca visto y al final lo que toca antes');
    ok = true;
    for (let rep = 0; rep < 20; rep++) {
      const tres = primeros(3, t0 + 3 * DIA);
      ok = ok && igual(primeros(2, t0 + 3 * DIA), ['q002', 'q003']) && tres.has('q002') && tres.has('q003') && (tres.has('q004') !== tres.has('q005'))
        && igual(primeros(5, t0 + 3 * DIA), ['q001', 'q002', 'q003', 'q004', 'q005']) && primeros(4, t0 + 3 * DIA).has('q001');
    }
    check(ok, 'dos días después: lo fallado primero; después lo vencido de las cajas altas (la más baja antes) y lo nunca visto, uno y uno');

    // Un historial migrado grande (todo acertado hace días, así que todo vence
    // junto) no deja afuera lo nunca visto: repasos y nuevas entran uno y uno.
    {
      const ahora = new Date(2026, 8, 20, 18).getTime();
      const ids = Array.from({ length: 138 }, (_, i) => `x${String(i + 1).padStart(3, '0')}`);
      const items = {};
      ids.slice(0, 100).forEach((id, i) => { items[id] = { vistas: 1, fallos: 0, ultimoFallo: 0, ultimaVista: ahora - 5 * DIA + i }; });
      ids.slice(100, 105).forEach(id => { items[id] = { vistas: 2, fallos: 1, ultimoFallo: ahora - 5 * DIA, ultimaVista: ahora - 5 * DIA }; });
      const hm = normalizarHistorial({ version: 1, items });
      const poolGrande = ids.map(id => ({ id }));
      let bien = true;
      for (let rep = 0; rep < 20; rep++) {
        const veinte = elegirPorEnfoque(poolGrande, 20, { enfoque: 'recomendado', historial: hm, tipo: 'pregunta', ahora }).map(q => ids.indexOf(q.id));
        const fallidas = veinte.filter(i => i >= 100 && i < 105).length;
        const nuevas = veinte.filter(i => i >= 105).length;
        const repasos = veinte.filter(i => i < 100);
        bien = bien && veinte.length === 20 && fallidas === 5 && nuevas === 7 && repasos.length === 8 && repasos.every(i => i < 8);
      }
      check(bien, 'recomendado con un historial migrado grande: las 5 falladas, 8 repasos (los más viejos) y 7 nunca vistas');
    }

    // Lo anotado con el reloj del celular adelantado no queda esperando hasta esa fecha.
    for (const dias of [1, 5, 30]) {
      const ahora = new Date(2026, 8, 20, 18).getTime();
      const ha = normalizarHistorial(null);
      const falladas = ['q001', 'q002', 'q003', 'q004', 'q005'];
      falladas.forEach(id => anotar(ha, item(id), false, ahora + dias * DIA));
      anotar(ha, item('q010'), true, ahora + dias * DIA);
      let primero = true;
      let vuelve = true;
      for (let rep = 0; rep < 20; rep++) {
        const diez = elegirPorEnfoque(pool, 10, { enfoque: 'recomendado', historial: ha, tipo: 'pregunta', ahora }).map(q => q.id);
        primero = primero && falladas.every(id => diez.includes(id));
        vuelve = vuelve && diez.includes('q010');
      }
      check(primero && vuelve, `con el reloj adelantado ${dias} día(s) y después corregido, recomendado trae lo fallado y lo acertado`);
    }

    check(nuevaTanda(datos, { tipo: 'preguntas', n: 5, enfoque: 'recomendado' }, eleccion(hr, 'recomendado', t0 + DIA + 1))
      .some(i => i.id === 'q002'), 'la tanda recomendada usa el reloj que se le pasa');

    // Migración: el historial de antes (sin cajas) se lee sin perder nada.
    const viejo = { version: 1, items: {
      q001: { vistas: 3, fallos: 1, ultimoFallo: 100, ultimaVista: 500 },
      q002: { vistas: 2, fallos: 2, ultimoFallo: 900, ultimaVista: 900 },
      q003: { vistas: 1, fallos: 0, ultimoFallo: 0, ultimaVista: 700, caja: 9, proxima: 1 },
      q004: { vistas: 4, fallos: 0, ultimoFallo: 0, ultimaVista: 800, caja: 4, proxima: 'x' },
      q005: { vistas: 5, fallos: 1, ultimoFallo: 10, ultimaVista: 600, caja: 4, proxima: 600 + 4 * DIA },
    } };
    const alm = almacenDe({ [CLAVE_HISTORIAL]: JSON.stringify(viejo) });
    const migrado = leerHistorial(alm);
    check(Object.keys(migrado.items).join() === 'q001,q002,q003,q004,q005'
      && Object.keys(viejo.items).every(k => ['vistas', 'fallos', 'ultimoFallo', 'ultimaVista'].every(c => migrado.items[k][c] === viejo.items[k][c])),
      'migración: se conservan todas las entradas con sus vistas, fallos y fechas');
    check(migrado.items.q001.caja === 2 && migrado.items.q001.proxima === diaLocal(500, 1), 'migración: lo acertado la última vez va a la caja 2');
    check(migrado.items.q002.caja === 1 && migrado.items.q002.proxima === 900, 'migración: lo fallado la última vez va a la caja 1 y toca ya');
    check(migrado.items.q003.caja === 2 && migrado.items.q004.caja === 2, 'una caja corrupta se deduce de nuevo');
    check(migrado.items.q005.caja === 4 && migrado.items.q005.proxima === 600 + 4 * DIA, 'una caja válida se respeta');
    check(registrarRespuestas([{ item: item('q001'), acierto: true }], 1000 + DIA, alm) === true, 'se guarda sobre el historial migrado');
    const guardado = JSON.parse(alm.m.get(CLAVE_HISTORIAL));
    check(guardado.version === 1 && guardado.items.q001.caja === 3 && guardado.items.q001.vistas === 4 && guardado.items.q002.fallos === 2,
      'el historial guardado suma las cajas sin cambiar de versión (la app anterior lo sigue leyendo)');
  }

  // Almacenamiento: corrupto, bloqueado y lleno.
  const correcto = almacenDe();
  check(registrarRespuestas([{ item: item('q001'), acierto: false }], 1, correcto) === true && estadoDe(leerHistorial(correcto), 'q001') === 'pendiente', 'registra y vuelve a leer');
  check(JSON.parse(correcto.m.get(CLAVE_HISTORIAL)).items.q001.fallos === 1, `se guarda en ${CLAVE_HISTORIAL}`);
  for (const crudo of ['{roto', '"texto"', '[]', JSON.stringify({ version: 99, items: { q001: { vistas: 1 } } }), JSON.stringify({ version: 1, items: [] })]) {
    const hc = leerHistorial(almacenDe({ [CLAVE_HISTORIAL]: crudo }));
    check(hc && Object.keys(hc.items).length === 0, `historial corrupto (${crudo.slice(0, 20)}): se empieza de cero`);
  }
  const mezcla = leerHistorial(almacenDe({ [CLAVE_HISTORIAL]: JSON.stringify({ version: 1, items: { q001: { vistas: 2, fallos: 9, ultimoFallo: 'x', ultimaVista: -3 }, q002: null, q003: { vistas: 'a' } } }) }));
  check(Object.keys(mezcla.items).join() === 'q001' && mezcla.items.q001.fallos === 2 && mezcla.items.q001.ultimoFallo === 0,
    'entradas corruptas: se descartan o se acotan una por una');
  const bloqueado = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); } };
  check(leerHistorial(bloqueado) === null, 'almacenamiento bloqueado: no hay historial');
  check(registrarRespuestas([{ item: item('q001'), acierto: true }], 1, bloqueado) === false, 'almacenamiento bloqueado: registrar no falla');
  check(leerHistorial(null) === null && guardarHistorial(h, null) === false, 'sin almacenamiento: nada que leer ni guardar');
  const lleno = almacenDe();
  lleno.setItem = () => { throw Object.assign(new Error('cuota'), { name: 'QuotaExceededError' }); };
  check(registrarRespuestas([{ item: item('q001'), acierto: true }], 1, lleno) === false, 'cuota llena: registrar avisa y no falla');
  check(leerHistorial(lleno) !== null, 'cuota llena: se sigue pudiendo leer');
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  check(leerHistorial() === null && registrarRespuestas([{ item: item('q001'), acierto: true }]) === false, 'si hasta leer localStorage falla, se practica al azar');
  if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor); else delete globalThis.localStorage;
}

console.log('— Carga de datos —');
{
  const { cargarDatos } = await import('../js/data.js');
  const fetchOriginal = globalThis.fetch;
  let pedidos = 0;
  let modo = 'demora';
  globalThis.fetch = async (url, init) => {
    pedidos++;
    check(init?.signal instanceof AbortSignal, 'cada pedido lleva tiempo límite');
    if (modo === 'demora') throw Object.assign(new Error('signal timed out'), { name: 'TimeoutError' });
    if (modo === 'sin-red') throw new TypeError('Failed to fetch');
    if (modo === 'http') return { ok: false, status: 404, json: async () => null };
    if (url.includes('explicaciones')) return { ok: true, status: 200, json: async () => ({ preguntas: {} }) };
    return { ok: true, status: 200, json: async () => (url.includes('preguntas') ? preguntas : senales) };
  };
  const error = async () => { try { await cargarDatos(); return null; } catch (e) { return e; } };
  check(/tardó más de 15 s/.test((await error())?.message), 'la demora se explica con un mensaje legible');
  modo = 'http';
  check(/HTTP 404/.test((await error())?.message), 'un error HTTP queda en el detalle');
  modo = 'sin-red';
  check((await error()) instanceof TypeError, 'sin red, falla y no queda cacheado');
  modo = 'ok';
  pedidos = 0;
  const [a, b] = await Promise.all([cargarDatos(), cargarDatos()]);
  const c = await cargarDatos();
  check(a === b && b === c && a.preguntas === preguntas && pedidos === 3, `reintentar vuelve a pedir y después usa una sola descarga (${pedidos} pedidos)`);
  globalThis.fetch = fetchOriginal;
}

console.log('— Explicaciones —');
{
  const { sumarExplicaciones } = await import('../js/data.js');
  const banco = { preguntas: [{ id: 'q001', texto: 'A', opciones: ['x', 'y'], correcta: 1 }, { id: 'q002', texto: 'B', opciones: ['x', 'y'], correcta: 0 }] };
  sumarExplicaciones(banco, { preguntas: { q001: '  Porque sí.  ', q999: 'no existe', q002: '   ' } });
  check(banco.preguntas[0].explicacion === 'Porque sí.' && banco.preguntas[1].explicacion === undefined,
    'las explicaciones se copian por id, recortadas; vacías o de ids que no existen no aparecen');
  const it = itemDePregunta(banco.preguntas[0]);
  check(it.explicacion === 'Porque sí.' && itemDePregunta(banco.preguntas[1]).explicacion === null, 'el ítem de pregunta lleva su explicación (o null)');
  sumarExplicaciones(banco, null);
  check(banco.preguntas[0].explicacion === 'Porque sí.', 'sin archivo de explicaciones no se rompe nada');
  const archivo = JSON.parse(readFileSync(join(raiz, 'data/explicaciones.json'), 'utf8'));
  const utilizables = new Set(JSON.parse(readFileSync(join(raiz, 'data/preguntas.json'), 'utf8')).preguntas.filter(q => !q.duplicadaDe).map(q => q.id));
  const claves = Object.keys(archivo.preguntas || {});
  const ajenas = claves.filter(id => !utilizables.has(id));
  check(archivo.preguntas && typeof archivo.preguntas === 'object' && !ajenas.length, 'data/explicaciones.json solo tiene ids de preguntas utilizables', ajenas.join(', '));
  const malas = claves.filter(id => typeof archivo.preguntas[id] !== 'string' || !archivo.preguntas[id].trim() || /\.docx|confirmada por el usuario|marcada en rojo/i.test(archivo.preguntas[id]));
  check(!malas.length, 'cada explicación es texto no vacío y sin notas internas', malas.join(', '));
}

console.log('— Señales en WebP —');
{
  // Contrato WebP: cada imagen visible X.png tiene al lado X.webp, no vacío,
  // más liviano y con las mismas medidas (la señal no cambia de aspecto).
  const medidasPng = b => [b.readUInt32BE(16), b.readUInt32BE(20)];
  const medidasWebp = b => {
    if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
    const tipo = b.toString('ascii', 12, 16);
    if (tipo === 'VP8L') { const bits = b.readUInt32LE(21); return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]; }
    if (tipo === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (tipo === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    return null;
  };
  let pesoPng = 0;
  let pesoWebp = 0;
  for (const s of soloApp) {
    const webp = rutaImagenWebp(s.img);
    check(webp === s.img.replace(/\.png$/, '.webp'), `${s.id}: el WebP va junto al PNG, con el mismo nombre`);
    const abs = webp && join(raiz, webp);
    if (!abs || !existsSync(abs)) { check(false, `${s.id}: existe ${webp}`); continue; }
    const png = readFileSync(join(raiz, s.img));
    const b = readFileSync(abs);
    check(b.length > 0 && b.length < png.length, `${s.id}: el WebP pesa menos que el PNG (${b.length} contra ${png.length} bytes)`);
    check(String(medidasWebp(b)) === String(medidasPng(png)), `${s.id}: el WebP mide lo mismo que el PNG (${medidasWebp(b)} contra ${medidasPng(png)})`);
    pesoPng += png.length;
    pesoWebp += b.length;
  }
  check(pesoWebp < pesoPng * 0.5, `las señales visibles bajan a menos de la mitad (${Math.round(pesoPng / 1024)} → ${Math.round(pesoWebp / 1024)} KB)`);
  check(senales.senales.every(s => /\.png$/.test(s.img)), 'senales.json sigue apuntando a los PNG');
  check(rutaImagenWebp('img/senales/pare.png') === 'img/senales/pare.webp' && rutaImagenWebp('img/volante.svg') === null && rutaImagenWebp(undefined) === null,
    'rutaImagenWebp: solo para los .png');
  // Todas las señales se pintan con <picture> (quiz, revisión y catálogo).
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  const imagen = fuenteApp.slice(fuenteApp.indexOf('function imagenSenal('), fuenteApp.indexOf('\n}\n', fuenteApp.indexOf('function imagenSenal(')));
  check(/<picture class="senal-img">\$\{webp \? `<source type="image\/webp" srcset="\$\{escapar\(webp\)\}">` : ''\}<img [^`]*src="\$\{escapar\(ruta\)\}"/.test(imagen),
    'imagenSenal pinta <picture><source type="image/webp" srcset="…X.webp"><img src="…X.png"></picture>');
  check((fuenteApp.match(/<img\s+[\w-]+=/g) || []).length === 1, 'app.js no pinta señales con un <img> suelto');
  for (const clase of ['img-senal-quiz', 'img-senal-revision', 'img-senal-cat']) {
    check(new RegExp(`imagenSenal\\([^)]*clase: '${clase}'`).test(fuenteApp), `la señal de ${clase.replace('img-senal-', '')} usa imagenSenal`);
  }
  // Volante del encabezado: se muestra a 24 px; la versión chica mide 96 px.
  const volanteChico = join(raiz, 'img/volante-96.png');
  check(existsSync(volanteChico) && String(medidasPng(readFileSync(volanteChico))) === '96,96'
    && statSync(volanteChico).size < statSync(join(raiz, 'img/volante.png')).size / 3, 'img/volante-96.png: 96 × 96 y liviano');
}

console.log('— Imagen de la señal: lugar, precarga y reintento —');
{
  const items = [{ img: 'img/senales/a.png' }, { tipo: 'pregunta' }, { img: 'img/senales/b.png' }, { img: 'img/senales/a.png' }, { img: 'img/senales/c.png' }];
  check(rutasParaPrecargar(items).join() === 'img/senales/a.png,img/senales/b.png,img/senales/c.png', 'se precargan todas las imágenes de la sesión, sin repetir');
  check(rutasParaPrecargar(items, 2, true).join() === 'img/senales/b.webp,img/senales/a.webp,img/senales/c.webp',
    'la precarga empieza por el ítem actual y pide el WebP si el navegador lo decodifica');
  check(rutasParaPrecargar([{ tipo: 'pregunta' }]).length === 0, 'una práctica de preguntas no precarga nada');
  check(rutasParaPrecargar(nuevaTanda({ preguntas, senales }, { tipo: 'examen' }), 0, true).length === 20, 'un examen precarga sus 20 señales');
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  const cuerpo = nombre => fuenteApp.slice(fuenteApp.indexOf(`function ${nombre}(`), fuenteApp.indexOf('\n}\n', fuenteApp.indexOf(`function ${nombre}(`)));
  check(/decoding="async"/.test(cuerpo('imagenSenal')), 'las señales se decodifican sin frenar el dibujo (decoding="async")');
  check(/precargarImagenes\(sesion\.items, sesion\.actual\)/.test(cuerpo('renderPregunta')) && !/new Image\(\)\.src = siguienteItem/.test(fuenteApp),
    'al empezar o retomar un examen o una práctica se precarga toda la sesión (y no el PNG del siguiente)');
  for (const vista of ['renderPregunta', 'renderResultado', 'vistaCatalogo']) {
    check(/vigilarImagenes\(/.test(cuerpo(vista)), `${vista}: si una señal no carga, se ofrece reintentar`);
  }
  const vigilar = cuerpo('vigilarImagenes');
  check(/addEventListener\('error', [^]*, true\)/.test(vigilar) && /querySelector\('source'\)[^]*\.remove\(\)/.test(vigilar),
    'un error de imagen se escucha en captura y primero se prueba el PNG');
  check(/No se pudo cargar la imagen/.test(vigilar) && />Reintentar</.test(vigilar), 'aviso "No se pudo cargar la imagen" con Reintentar');
  const css = readFileSync(join(raiz, 'css/styles.css'), 'utf8');
  const regla = selector => (css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*]/g, '\\$&')} \\{([^}]*)\\}`)) || [])[1] || '';
  const alto = (selector, px) => new RegExp(`(?:^|[;\\s])height: ${px}px`).test(regla(selector)); // no vale max-height
  check(alto('.img-senal-quiz', 200) && alto('.item-revision img', 90), 'la imagen del quiz y la de la revisión tienen el alto reservado');
  check(alto('.senal-img-error-quiz', 200) && alto('.senal-img-error-revision', 90),
    'el aviso de imagen que no cargó ocupa el mismo lugar que la imagen');
  // En el catálogo: el alto de la imagen de la tarjeta (el de la última
  // regla, la del catálogo compacto), sin alto fijo para que no corte el
  // botón. Con el espaciado justo, dos líneas y Reintentar (44 px) entran en
  // 78 px (medido en el navegador a 375 y 1280 px de ancho).
  const altoTarjeta = Number(([...css.matchAll(/(?:^|\n)\.tarjeta-senal img \{[^}]*?(?:^|[;\s])height: (\d+)px/g)].pop() || [])[1]);
  const minimoAviso = Number((regla('.senal-img-error-cat').match(/(?:^|[;\s])min-height: (\d+)px/) || [])[1]);
  check(altoTarjeta > 0 && minimoAviso === altoTarjeta && !/(?:^|[;\s])height:/.test(regla('.senal-img-error-cat')),
    'en el catálogo, el aviso de imagen que no cargó mide lo mismo que la imagen y no corta el botón', `imagen ${altoTarjeta} px, aviso ${minimoAviso} px`);
}

console.log('— Bordes de los controles y barras fijas —');
{
  const css = readFileSync(join(raiz, 'css/styles.css'), 'utf8');
  // Tokens por tema, como los resuelve la cascada (igual que el contraste de la escena).
  const bloques = { ':root': {}, ':root[data-tema="oscuro"]': {}, ':root:not([data-tema="claro"])': {} };
  for (const [, selector, cuerpo] of css.matchAll(/(:root(?:\[data-tema="oscuro"\]|:not\(\[data-tema="claro"\]\))?)\s*\{([^}]*)\}/g)) {
    for (const [, nombre, valor] of cuerpo.matchAll(/--([\w-]+):\s*([^;]+);/g)) bloques[selector][nombre] = valor.trim();
  }
  const temas = {
    claro: bloques[':root'],
    'oscuro (botón)': { ...bloques[':root'], ...bloques[':root[data-tema="oscuro"]'] },
    'oscuro (sistema)': { ...bloques[':root'], ...bloques[':root:not([data-tema="claro"])'] },
  };
  const lum = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a, b) => {
    if (![a, b].every(c => /^#[0-9a-f]{6}$/i.test(c || ''))) return 0;
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  check(temas.claro['borde-control'] === '#8792a2' && temas['oscuro (botón)']['borde-control'] === '#5d6b7d'
    && temas['oscuro (sistema)']['borde-control'] === '#5d6b7d', '--borde-control: #8792a2 en claro y #5d6b7d en los dos oscuros');
  // Los controles tienen fondo --superficie y están sobre paneles (--tarjeta).
  for (const [tema, t] of Object.entries(temas)) {
    for (const fondo of ['superficie', 'tarjeta']) {
      const valor = contraste(t['borde-control'], t[fondo]);
      check(valor >= 3, `${tema}: el borde de los controles contra --${fondo} (${valor.toFixed(2)}:1, mínimo 3:1)`);
    }
  }
  const regla = selector => (css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*[\]()"]/g, '\\$&')} \\{([^}]*)\\}`)) || [])[1] || '';
  check(/border: 2px solid var\(--borde-control\)/.test(regla('.opcion')), 'las opciones del quiz usan --borde-control');
  check(/border: 1px solid var\(--borde-control\)/.test(regla('.controles-catalogo select,\n.controles-catalogo input[type="search"]')), 'el buscador y el select del catálogo usan --borde-control');
  check(/border: 1px solid var\(--borde-control\)/.test(regla('.mapa-examen-grid button')), 'los botones del mapa del examen usan --borde-control');

  // Texto de los botones: 16 px en negrita no es «texto grande», así que necesita 4,5:1 en los
  // dos temas. Cada variante hereda de .btn lo que no declara.
  const enTema = (t, valor) => {
    const v = (valor || '').trim(), token = (v.match(/^var\(--([\w-]+)\)$/) || [])[1];
    return (token ? t[token] || '' : v).replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3');
  };
  const declara = (selector, prop) => (regla(selector).match(new RegExp(`(?:^|[;\\s])${prop}: ([^;]+);`)) || [])[1];
  for (const [tema, t] of Object.entries(temas)) {
    for (const boton of ['.btn', '.btn.secundario', '.btn.peligro']) {
      const valor = contraste(...['color', 'background'].map(p => enTema(t, declara(boton, p) || declara('.btn', p))));
      check(valor >= 4.5, `${tema}: el texto de ${boton} sobre su fondo (${valor.toFixed(2)}:1, mínimo 4,5:1)`);
    }
  }
  check(/background: [^;]*var\(--rojo\)/.test(regla('.btn.peligro:hover')),
    'con el mouse encima, «Entregar examen» sigue rojo (.btn:hover le cambiaba el fondo)');

  // Pantallas bajas: encabezado, navegación y pestañas se van con el scroll;
  // el simulador (práctica y pantalla completa) no se toca.
  const bloquesBajos = [...css.matchAll(/@media \(max-height: 500px\)(?: and \(max-width: 700px\))? \{\n([\s\S]*?)\n\}\n/g)].map(m => m[1]);
  const bajo = bloquesBajos.join('\n');
  check(bloquesBajos.length === 2, 'hay un bloque para pantallas bajas y otro para las bajas y angostas');
  check(/body:not\(\.sim-practica\) \.site-header,\s*body:not\(\.sim-practica\) \.teo-tabs \{ position: static; \}/.test(bajo),
    'en pantallas bajas el encabezado y las pestañas no quedan fijos');
  check(/body:not\(\.sim-practica\) \.site-header nav \{ position: static;/.test(bajo) && /body:not\(\.sim-practica\) \{ padding-bottom: 0; \}/.test(bajo),
    'en pantallas bajas y angostas la navegación de abajo deja de estar fija');
  check(!/sim-fs|sim-/.test(bajo.replace(/:not\(\.sim-practica\)|:not\(:has\(body\.sim-practica\)\)/g, '')),
    'el bloque de pantallas bajas no toca el simulador ni su pantalla completa');
  check(/(?:^|\n)html:not\(:has\(body\.sim-practica\)\) \{ scroll-padding-top: 5rem; \}/.test(css) && /scroll-padding-bottom: calc\(70px/.test(css),
    'scroll-padding: las barras fijas no tapan el foco (salvo en el simulador)');
  // scroll-padding del html y scroll-margin de las opciones se suman: cada barra se reserva una sola vez.
  const margenesOpcion = [...css.matchAll(/(?:^|\n)\s*\.opcion \{ scroll-margin-bottom: ([^;]+); \}/g)].map(m => m[1]);
  check(margenesOpcion.length === 2 && margenesOpcion.every(m => !/63px/.test(m)),
    `las opciones reservan solo la barra de acción; la navegación de abajo la reserva el html (${margenesOpcion.join(' | ')})`);
  check(!/scroll-padding-bottom/.test(bloquesBajos[1] || 'scroll-padding-bottom'),
    'en pantallas bajas y angostas el html no vuelve a reservar la barra de acción que ya reservan las opciones');

  // Teoría: al cambiar de paso, el fotograma queda justo debajo de lo que está
  // pegado arriba. mostrarFotograma se prueba con un DOM mínimo simulado.
  const teoria = readFileSync(join(raiz, 'js/estacionamiento/teoria.js'), 'utf8');
  const inicio = teoria.indexOf('function mostrarFotograma(');
  const fuenteMostrar = teoria.slice(inicio, teoria.indexOf('\n}\n', inicio) + 2);
  const probarMostrar = ({ header, tabs, figuraTop, alto = 768, scrollY = 1000, nav = 'sticky' }) => {
    const llamadas = [];
    const caja = (bottom, position) => ({ position, getBoundingClientRect: () => ({ bottom }) });
    const elHeader = { ...caja(header.bottom, header.position), querySelector: () => ({ position: nav, offsetHeight: 63 }) };
    const elTabs = caja(tabs.bottom, tabs.position);
    const figura = {
      closest: () => ({ querySelector: () => elTabs }),
      getBoundingClientRect: () => ({ top: figuraTop, bottom: figuraTop + 400 }),
      scrollIntoView: () => llamadas.push('scrollIntoView'),
      style: {},
    };
    const ventana = {
      innerHeight: alto, scrollY,
      matchMedia: () => ({ matches: true }),
      scrollTo: o => llamadas.push(o.top),
    };
    // eslint-disable-next-line no-new-func
    const mostrar = new Function('document', 'window', 'getComputedStyle', `${fuenteMostrar}\nreturn mostrarFotograma;`)(
      { querySelector: () => elHeader }, ventana, e => ({ position: e.position }));
    mostrar(figura);
    return llamadas;
  };
  // escritorio: encabezado (70) y pestañas (130) pegados, fotograma arriba de la vista
  let pasos = probarMostrar({ header: { bottom: 70, position: 'sticky' }, tabs: { bottom: 130, position: 'sticky' }, figuraTop: -300 });
  check(pasos.length === 1 && pasos[0] === 1000 - 300 - 130 - 8,
    `teoría en escritorio: el fotograma queda 8 px debajo de las pestañas, sin sumar el scroll-padding (${pasos})`);
  // pantalla baja: encabezado y pestañas se fueron con el scroll (static)
  pasos = probarMostrar({ header: { bottom: -250, position: 'static' }, tabs: { bottom: -180, position: 'static' }, figuraTop: -200, alto: 390 });
  check(pasos.length === 1 && pasos[0] === 1000 - 200 - 8,
    `teoría en pantalla baja: el encabezado que no está pegado no cuenta y el fotograma no queda arriba del borde (${pasos})`);
  pasos = probarMostrar({ header: { bottom: -250, position: 'static' }, tabs: { bottom: -180, position: 'static' }, figuraTop: -20, alto: 390 });
  check(pasos.length === 1 && pasos[0] === 1000 - 20 - 8, 'teoría en pantalla baja: un fotograma cortado arriba se trae a la vista');
  pasos = probarMostrar({ header: { bottom: 70, position: 'sticky' }, tabs: { bottom: 130, position: 'sticky' }, figuraTop: 200 });
  check(pasos.length === 0, 'teoría: si el fotograma ya se ve entero, no se mueve nada');
}

console.log('— Búsqueda del catálogo —');
{
  for (const [texto, id] of [['lomo de burro', 'perfil-irregular-lomada'], ['escuela cerca', 'escolares'],
    ['cruce de caminos', 'encrucijada-cruce'], ['pare o alto', 'pare'], ['gasolinera', 'estacion-de-servicio'], ['prohibido girar', 'no-girar-izquierda']]) {
    check(buscarSenales(soloApp, { texto }).some(s => s.id === id), `"${texto}" encuentra la señal por el nombre de la app`);
  }
  check(buscarSenales(soloApp, { texto: 'SEÑAL' }).length === buscarSenales(soloApp, { texto: 'senal' }).length, 'la búsqueda ignora tildes y mayúsculas');
  check(buscarSenales(soloApp, { categoria: 'Transitorias' }).length === 14, 'filtra por categoría');
  check(buscarSenales(soloApp, { texto: 'zzzz' }).length === 0, 'sin coincidencias devuelve vacío');
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  check(!/nombreApp/.test(fuenteApp), 'el nombre de la app no se muestra en la interfaz');
  const r = leerRuta(armarRuta('/catalogo', { cat: 'Preventivas', q: 'lomo de burro', bn: '1', pag: '2' }));
  check(r.ruta === '/catalogo' && r.params.get('q') === 'lomo de burro' && r.params.get('pag') === '2', 'los filtros del catálogo viajan en el hash');
}

console.log('— Rutas con parámetros —');
{
  const r = leerRuta('#/simulador?ejercicio=paralelo&modo=guiado&iniciar=1');
  check(r.ruta === '/simulador', 'separa la ruta de sus parámetros');
  check(r.params.get('ejercicio') === 'paralelo' && r.params.get('iniciar') === '1', 'conserva los parámetros');
  check(armarRuta('/estacionamiento', { tipo: 'oblicuo', paso: '3' }) === '#/estacionamiento?tipo=oblicuo&paso=3', 'arma deep-link reproducible');
  check(leerRuta('#contenido').ruta === '/contenido', 'el parser tolera hashes no enrutables');
  check(seccionDeQuiz({ volver: '#/catalogo?q=pare&pag=2' }) === '/catalogo' && seccionDeQuiz({ volver: '#/examen' }) === '/examen'
    && seccionDeQuiz(null) === '/', 'el quiz y su resultado marcan la sección de la que salieron');
  const fuenteApp = readFileSync(join(raiz, 'js/app.js'), 'utf8');
  check(/function entregar\([^]*?guardarUltimoResultado\([^]*?abrirRuta\('#\/resultado', true\)/.test(fuenteApp),
    'al entregar se guarda el resultado y #/resultado reemplaza al quiz en el historial');
  check(/abrirRuta\('#\/continuar'/.test(fuenteApp) && /ruta === '\/continuar' \|\| ruta === '\/resultado'/.test(fuenteApp),
    'el quiz y el resultado tienen ruta propia');
}

console.log('— Contrato de pasos de estacionamiento —');
for (const tipo of estacionamiento.tipos) {
  check(ESCENARIOS[tipo.id], `${tipo.id}: existe escenario interactivo`);
  check(tipo.pasos.length === ESCENARIOS[tipo.id]?.guia.length,
    `${tipo.id}: teoría y práctica tienen la misma cantidad de pasos`);
  check(tipo.pasos.every(p => p.referencia && p.referencia.length > 20),
    `${tipo.id}: cada paso tiene su propia referencia visual`);
}
check(estacionamiento.tipos.reduce((n, tipo) => n + tipo.pasos.length, 0) === 14,
  'hay 14 pasos de estacionamiento revisados');
check(estacionamiento.tipos.every(tipo => tipo.preparacion.length === 3),
  'cada maniobra concentra preparación y seguridad en 3 puntos');

const fuenteSimulador = readFileSync(join(raiz, 'js/estacionamiento/simulador.js'), 'utf8');
const fuenteTeoria = readFileSync(join(raiz, 'js/estacionamiento/teoria.js'), 'utf8');
check(!fuenteSimulador.includes('id="sim-mensaje"'),
  'el coach muestra una sola instrucción por paso');
check(!fuenteSimulador.includes('Sin intentos todavía'),
  'el selector no repite estados vacíos');
check(/class="sim-carteles">\s*<div class="sim-aviso-paso"[^]*?id="sim-toast"[^]*?<\/div>\s*<\/div>/.test(fuenteSimulador),
  'el cartel del paso y el aviso de choques se apilan en un mismo contenedor');
check(!fuenteSimulador.includes('href="#/estacionamiento?'),
  'los enlaces a la guía conservan el sentido de la práctica');
check(/addEventListener\('change'[^]*?#sim-selector-guia'\)\.href = enlaceGuia\(/.test(fuenteSimulador),
  'en el selector, "← Guía" sigue el ejercicio y el sentido elegidos en pantalla');
check(!fuenteTeoria.includes('<summary>Referencias visuales</summary>'),
  'la guía no repite las referencias de cada paso');
check(!fuenteTeoria.includes('Resultado real del paso en el mismo simulador'),
  'los fotogramas no repiten metatexto técnico');

// Un solo módulo con sintaxis más nueva que ES2020 deja sin cargar toda la app.
const modulos = readdirSync(join(raiz, 'js'), { recursive: true }).filter(f => f.endsWith('.js'));
for (const f of modulos) {
  const fuente = readFileSync(join(raiz, 'js', f), 'utf8');
  check(!/(\?\?|\|\||&&)=/.test(fuente), `js/${f}: sin asignación lógica (ES2021)`);
}

// Los dos bloques del tema oscuro (el que sigue al sistema y el del botón)
// son iguales a propósito (styles.css, arriba de todo): no se unifican,
// porque el primer pintado no puede depender de JS. Tienen que declarar lo
// mismo con los mismos valores.
console.log('— Los dos bloques del tema oscuro —');
{
  const css = readFileSync(join(raiz, 'css/styles.css'), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  const declaraciones = cuerpo => new Map(cuerpo.split(';').map(d => d.trim()).filter(Boolean)
    .map(d => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim().replace(/\s+/g, ' ')]));
  const delSistema = declaraciones((css.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-tema="claro"\]\) \{([^}]*)\}/) || [])[1] || '');
  const delBoton = declaraciones((css.match(/(?:^|\n):root\[data-tema="oscuro"\] \{([^}]*)\}/) || [])[1] || '');
  const variables = m => [...m.keys()].filter(k => k.startsWith('--'));
  check(variables(delSistema).length >= 20 && variables(delBoton).length >= 20, 'se encontraron los dos bloques oscuros con sus variables');
  const soloSistema = [...delSistema.keys()].filter(k => !delBoton.has(k));
  const soloBoton = [...delBoton.keys()].filter(k => !delSistema.has(k));
  check(!soloSistema.length && !soloBoton.length, `los dos bloques oscuros definen las mismas variables${soloSistema.length ? ` — solo en el del sistema: ${soloSistema.join(', ')}` : ''}${soloBoton.length ? ` — solo en el del botón: ${soloBoton.join(', ')}` : ''}`);
  const distintos = [...delSistema.keys()].filter(k => delBoton.has(k) && delBoton.get(k) !== delSistema.get(k));
  check(!distintos.length, `los dos bloques oscuros dan los mismos valores${distintos.length ? ` — difieren: ${distintos.join(', ')}` : ''}`);
  const light = declaraciones((css.match(/(?:^|\n):root \{([^}]*)\}/) || [])[1] || '');
  const sinClaro = variables(delSistema).filter(k => !light.has(k));
  check(!sinClaro.length, `toda variable del tema oscuro existe también en el claro${sinClaro.length ? ` — faltan: ${sinClaro.join(', ')}` : ''}`);
}

// Cada módulo tiene que compilar como módulo ES: una declaración repetida
// (p. ej. dos ramas que agregan la misma función) deja sin cargar toda la app
// y ninguna otra prueba importa app.js.
console.log('— Sintaxis de los módulos —');
for (const f of modulos) {
  const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(join(raiz, 'js', f)), encoding: 'utf8' });
  check(r.status === 0, `js/${f}: compila como módulo ES${r.status === 0 ? '' : ` — ${(r.stderr.match(/SyntaxError[^\n]*/) || [r.stderr.trim()])[0]}`}`);
}

const fallosEstacionamiento = (await import('./test-estacionamiento.mjs')).probar();
fallos += fallosEstacionamiento;

const fallosDecisiones = (await import('./test-decisiones.mjs')).probar();
fallos += fallosDecisiones;

fallos += await (await import('./test-offline.mjs')).probar();

fallos += (await import('./test-medicion.mjs')).probar();

fallos += await (await import('./test-publicacion.mjs')).probar();

if (fallos) {
  console.error(`\n${fallos} fallo(s).`);
  process.exit(1);
}
console.log('\nTodo OK ✔');
