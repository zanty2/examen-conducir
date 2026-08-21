// Pruebas de integridad de datos y lógica de quiz (node web/test/test.mjs)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { itemDePregunta, itemDeSenal, crearSesion, responder, resultado, armarExamenCompleto } from '../js/quiz.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const preguntas = JSON.parse(readFileSync(join(raiz, 'data/preguntas.json'), 'utf8'));
const senales = JSON.parse(readFileSync(join(raiz, 'data/senales.json'), 'utf8'));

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
}

const fallosEstacionamiento = (await import('./test-estacionamiento.mjs')).probar();
fallos += fallosEstacionamiento;

if (fallos) {
  console.error(`\n${fallos} fallo(s).`);
  process.exit(1);
}
console.log('\nTodo OK ✔');
