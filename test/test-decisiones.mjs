// Red de seguridad: decisiones del dueño y huella del contenido.
//
// Lo corre `node test/test.mjs` (que también frena el deploy de Vercel), y se
// puede correr solo con `node test/test-decisiones.mjs`.
//
// Protege, leyendo los archivos del repo sin dependencias:
//   1. Decisiones del dueño que se pueden comprobar sin navegador (portada,
//      catálogo, pantalla completa del simulador, flechas con nombre accesible,
//      fuentes solo en el pie).
//   2. La HUELLA del contenido (test/huella-contenido.json): para cada pregunta
//      utilizable, el texto de su opción correcta; para cada una de las señales
//      visibles, su nombre. Cambiar una respuesta o un nombre SOLO se hace con
//      aprobación del dueño; después se regenera a propósito con
//        node test/test-decisiones.mjs --regenerar-huella
//      y se commitea el JSON junto con el cambio de datos.
//   3. Que existan los archivos que usa index.html (y los módulos que importa)
//      y las imágenes de las señales visibles.
//   4. El conteo de preguntas utilizables (133). El de señales visibles (137)
//      ya lo verifica test.mjs en "Distractores de señales", y que existan las
//      imágenes de las 321 señales en "Integridad de señales": acá no se repite.

import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, relative } from 'node:path';
import { preguntasParaPractica, senalesTodas } from '../js/data.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUTA_HUELLA = join(raiz, 'test/huella-contenido.json');
const COMANDO_REGENERAR = 'node test/test-decisiones.mjs --regenerar-huella';

// Igual que el DOCX oficial: el dueño decidió (26-09-2026) no marcar como
// duplicadas las preguntas que el documento repite.
const PREGUNTAS_UTILIZABLES = 133;

let fallos = 0;
let fallosHuella = 0;
function check(cond, archivo, regla, detalle = '') {
  if (cond) return;
  console.error(`  ✘ [${archivo}] ${regla}${detalle ? ` — ${detalle}` : ''}`);
  fallos++;
}

const leer = ruta => readFileSync(join(raiz, ruta), 'utf8');
const datos = () => ({
  preguntas: JSON.parse(leer('data/preguntas.json')),
  senales: JSON.parse(leer('data/senales.json')),
});

// ------------------------------------------------------------------ huella

export function calcularHuella(d = datos()) {
  const preguntas = {};
  for (const q of preguntasParaPractica(d)) {
    // Misma respuesta que marca la interfaz (itemDePregunta): la confirmada o, si no hay, la sugerida.
    preguntas[q.id] = q.opciones[q.correcta !== null ? q.correcta : q.correctaSugerida];
  }
  const senales = {};
  for (const s of senalesTodas(d)) senales[s.id] = s.nombre;
  return {
    _aviso: 'Huella del contenido visible. No editar a mano: cambiar una respuesta o un nombre requiere '
      + `aprobación del dueño; después se regenera con \`${COMANDO_REGENERAR}\`.`,
    preguntas,
    senales,
  };
}

function compararMapa(tipo, guardado, actual, qué) {
  const archivo = tipo === 'preguntas' ? 'data/preguntas.json' : 'data/senales.json';
  const antes = fallos;
  for (const [id, valor] of Object.entries(guardado)) {
    if (!(id in actual)) check(false, archivo, `huella: ${id} ya no está entre las ${tipo} visibles`, `antes: ${JSON.stringify(valor)}`);
    else check(actual[id] === valor, archivo, `huella: cambió ${qué} de ${id}`,
      `antes: ${JSON.stringify(valor)} · ahora: ${JSON.stringify(actual[id])}`);
  }
  for (const id of Object.keys(actual)) {
    if (!(id in guardado)) check(false, archivo, `huella: ${id} es nueva entre las ${tipo} visibles`, `ahora: ${JSON.stringify(actual[id])}`);
  }
  fallosHuella += fallos - antes;
}

function probarHuella() {
  console.log('— Huella del contenido —');
  if (!existsSync(RUTA_HUELLA)) {
    check(false, 'test/huella-contenido.json', 'falta la huella del contenido', `generala con ${COMANDO_REGENERAR}`);
    fallosHuella++;
    return;
  }
  const guardada = JSON.parse(readFileSync(RUTA_HUELLA, 'utf8'));
  const actual = calcularHuella();
  compararMapa('preguntas', guardada.preguntas || {}, actual.preguntas, 'la opción correcta');
  compararMapa('señales', guardada.senales || {}, actual.senales, 'el nombre');
  if (fallosHuella) {
    console.error(`\n  La huella del contenido no coincide (${fallosHuella} diferencia(s)).`
      + '\n  Las respuestas, las preguntas utilizables y los nombres de las señales solo cambian con'
      + '\n  aprobación explícita del dueño. Si el cambio está aprobado, regenerá la huella con'
      + `\n    ${COMANDO_REGENERAR}`
      + '\n  y commiteá test/huella-contenido.json junto con el cambio de datos. Si no lo está, revertí el cambio.\n');
  }
}

function probarConteos() {
  console.log('— Conteos del contenido —');
  const n = preguntasParaPractica(datos()).length;
  check(n === PREGUNTAS_UTILIZABLES, 'data/preguntas.json', `hay ${PREGUNTAS_UTILIZABLES} preguntas utilizables`,
    `hay ${n}; cambiar el banco requiere aprobación del dueño (y actualizar PREGUNTAS_UTILIZABLES en test/test-decisiones.mjs)`);
  // 137 señales visibles: test.mjs, "Distractores de señales".
}

// ------------------------------------------------------- archivos del sitio

// Rutas locales que usa un HTML (src/href), sin query ni ancla.
function referenciasHtml(html) {
  const refs = [];
  for (const m of html.matchAll(/\b(?:src|href)\s*=\s*"([^"]+)"/g)) {
    const url = m[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(url)) continue; // https:, data:, mailto:, #ancla
    if (/\/$/.test(url)) continue; // otra página del sitio (juego/): se prueba aparte
    refs.push(url.replace(/[?#].*$/, ''));
  }
  return refs;
}

// Módulos que importa un JS (estáticos y dinámicos con ruta literal).
function importsJs(fuente) {
  const refs = [];
  for (const m of fuente.matchAll(/(?:\bimport\s*(?:[^'"]*?\sfrom\s*)?|\bimport\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) refs.push(m[1]);
  return refs;
}

function probarArchivos() {
  console.log('— Archivos que usa el sitio —');
  const html = leer('index.html');
  const pendientes = referenciasHtml(html).map(r => ({ ruta: r, desde: 'index.html' }));
  check(pendientes.some(p => p.ruta === 'js/app.js') && pendientes.some(p => p.ruta === 'css/styles.css'),
    'index.html', 'carga js/app.js y css/styles.css', `referencias: ${pendientes.map(p => p.ruta).join(', ')}`);
  const vistos = new Set();
  while (pendientes.length) {
    const { ruta, desde } = pendientes.shift();
    const abs = resolve(raiz, ruta);
    const rel = relative(raiz, abs);
    if (vistos.has(rel)) continue;
    vistos.add(rel);
    const existe = existsSync(abs) && statSync(abs).isFile();
    check(existe, desde, `el archivo referenciado existe`, rel);
    if (existe && rel.endsWith('.js')) {
      for (const imp of importsJs(readFileSync(abs, 'utf8'))) pendientes.push({ ruta: join(dirname(rel), imp), desde: rel });
    }
  }
  // Las otras páginas del sitio que enlaza (el juego en juego/) existen.
  for (const m of html.matchAll(/<a\b[^>]*\bhref="([^"#?:]+\/)"/g)) {
    check(existsSync(join(raiz, m[1], 'index.html')), 'index.html', 'la página enlazada existe', m[1]);
  }
  // Los JSON que pide js/data.js al arrancar.
  for (const m of leer('js/data.js').matchAll(/['"](data\/[^'"]+\.json)['"]/g)) {
    check(existsSync(join(raiz, m[1])), 'js/data.js', 'el JSON que carga existe', m[1]);
  }
  // Imágenes de las señales visibles: que existan ya lo verifica test.mjs; acá, que no estén vacías.
  for (const s of senalesTodas(datos())) {
    const abs = join(raiz, s.img);
    check(existsSync(abs) && statSync(abs).size > 0, 'data/senales.json', `la imagen de ${s.id} existe y no está vacía`, s.img);
  }
}

// ---------------------------------------------------- decisiones del dueño

// Reglas CSS hoja (sin anidar): { selector, decl: Map(prop → valor), contexto }.
function reglasCss(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const reglas = [];
  const pila = [];
  let buf = '';
  for (const ch of css) {
    if (ch === '{') {
      if (pila.length) pila[pila.length - 1].hijos = true;
      pila.push({ prelude: buf.trim(), hijos: false });
      buf = '';
    } else if (ch === '}') {
      const n = pila.pop();
      if (n && !n.hijos && !n.prelude.startsWith('@')) {
        const decl = new Map();
        for (const d of buf.split(';')) {
          const i = d.indexOf(':');
          if (i > 0) decl.set(d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim());
        }
        reglas.push({ selector: n.prelude.replace(/\s+/g, ' '), decl, contexto: pila.map(p => p.prelude).join(' ') });
      }
      buf = '';
    } else {
      buf += ch;
    }
  }
  return reglas;
}

// Quita comentarios de un JS para que un "// Fuente: ..." explicativo no cuente como interfaz.
function sinComentarios(js) {
  return js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function funcion(fuente, nombre) {
  const i = fuente.indexOf(`function ${nombre}(`);
  if (i < 0) return null;
  const fin = fuente.indexOf('\nfunction ', i + 1);
  return fuente.slice(i, fin < 0 ? undefined : fin);
}

// Un <button …> que contiene `marca`, con su texto visible.
function boton(fuente, marca) {
  const m = fuente.match(new RegExp(`<button\\b[^>]*${marca}[^>]*>([\\s\\S]*?)</button>`));
  if (!m) return null;
  const etiqueta = m[0].slice(0, m[0].indexOf('>') + 1);
  const aria = etiqueta.match(/aria-label="([^"]*)"/);
  return { ariaLabel: aria ? aria[1].trim() : '', visible: m[1].replace(/<[^>]*>/g, '').trim() };
}

function probarPortada() {
  console.log('— Decisiones del dueño: portada —');
  const app = leer('js/app.js');
  const inicio = funcion(app, 'vistaInicio');
  check(inicio, 'js/app.js', 'existe vistaInicio (la portada)');
  if (!inicio) return;
  const texto = sinComentarios(inicio);
  check(!/pr[aá]ctica para el examen/i.test(texto) && !/\bCABA\b/.test(texto) && !/class="eyebrow"/.test(texto),
    'js/app.js', 'portada sin el rótulo "PRÁCTICA PARA EL EXAMEN · CABA" (commit 0922d60)',
    (texto.match(/.*(?:pr[aá]ctica para el examen|\bCABA\b|class="eyebrow").*/i) || [''])[0].trim());
  check(!/disponibles/i.test(texto) && !/preguntasParaPractica|senalesTodas|\$\{[^}]+\}\s*(?:preguntas|señales)\b/.test(texto),
    'js/app.js', 'portada sin los conteos "N preguntas y N señales disponibles" (commit 2a6caa2)',
    (texto.match(/.*(?:disponibles|preguntasParaPractica|senalesTodas).*/i) || [''])[0].trim());
  const recorrido = /\bAprender\b|\bCorregir\b|\d\s*·\s*Practicar\b|home-featured-roadmap|Recorrido de aprendizaje/;
  check(!recorrido.test(texto), 'js/app.js', 'portada sin las tarjetas Aprender/Practicar/Corregir (commit aaac444)',
    (texto.match(new RegExp(`.*(?:${recorrido.source}).*`)) || [''])[0].trim());
  check(!/home-featured-roadmap/.test(leer('css/styles.css')), 'css/styles.css',
    'no vuelve el estilo del recorrido Aprender/Practicar/Corregir (.home-featured-roadmap)');
  check(/<h1>Prepará tu examen de conducir<\/h1>/.test(texto), 'js/app.js',
    'el título de la portada es "Prepará tu examen de conducir" (decisión del dueño, 26-09-2026)',
    (texto.match(/<h1>.*?<\/h1>/) || [''])[0]);
  const html = leer('index.html').replace(/<footer[\s\S]*?<\/footer>/, '');
  check(!/pr[aá]ctica para el examen\s*·/i.test(html), 'index.html', 'el armazón no agrega el rótulo de la portada');
}

function probarCatalogo() {
  console.log('— Decisiones del dueño: catálogo y flechas —');
  const app = leer('js/app.js');
  check(/class="controles-catalogo"/.test(app), 'js/app.js', 'los filtros del catálogo siguen en .controles-catalogo (si cambia la clase, actualizar este test)');
  check(!/controles-catalogo"[^>]*style="[^"]*position\s*:\s*(?:sticky|fixed)/.test(app), 'js/app.js', 'filtros del catálogo sin position pegajosa en línea');
  const filtros = /\.controles-catalogo|#f-cat\b|#f-q\b|\.toggle-bn|\.catalogo-resumen/;
  for (const r of reglasCss(leer('css/styles.css'))) {
    if (!filtros.test(r.selector)) continue;
    const pos = (r.decl.get('position') || '').toLowerCase();
    check(!/sticky|fixed/.test(pos), 'css/styles.css', 'filtros del catálogo no pegajosos (commit aaac444)',
      `${r.contexto ? r.contexto + ' → ' : ''}${r.selector} { position: ${pos} }`);
  }
  const flechas = [
    ['js/app.js', app, 'id="pag-ant"', 'paginación: anterior'],
    ['js/app.js', app, 'id="pag-sig"', 'paginación: siguiente'],
    ['js/estacionamiento/teoria.js', leer('js/estacionamiento/teoria.js'), 'data-paso-anterior', 'stepper de la teoría: anterior'],
    ['js/estacionamiento/teoria.js', leer('js/estacionamiento/teoria.js'), 'data-paso-siguiente', 'stepper de la teoría: siguiente'],
  ];
  for (const [archivo, fuente, marca, nombre] of flechas) {
    const b = boton(fuente, marca);
    check(b, archivo, `${nombre}: existe el botón (${marca})`);
    if (!b) continue;
    check(b.ariaLabel.length > 0, archivo, `${nombre}: tiene aria-label`, `<button ${marca}> sin aria-label`);
    check(/^[←→‹›]$/.test(b.visible), archivo, `${nombre}: solo muestra la flecha`, `texto visible: ${JSON.stringify(b.visible)}`);
  }
}

function probarPantallaCompleta() {
  console.log('— Decisiones del dueño: pantalla completa del simulador —');
  const sim = leer('js/estacionamiento/simulador.js');
  const acciones = sim.match(/<div class="sim-topbar-acciones">([\s\S]*?)<\/div>/);
  check(acciones && /id="sim-sentido"/.test(acciones[1]) && /id="sim-reset"/.test(acciones[1]) && /id="sim-fs"/.test(acciones[1]),
    'js/estacionamiento/simulador.js', '⇄ (#sim-sentido), ↺ (#sim-reset) y ✕ (#sim-fs) están en .sim-topbar-acciones',
    'si cambia la estructura, actualizar este test');
  const fs = reglasCss(leer('css/styles.css')).filter(r => /sim-fs-activa/.test(r.selector));
  const display = r => (r.decl.get('display') || '').toLowerCase();
  // Regla que oculta los botones de la barra salvo algunos: .sim-topbar-acciones > :not(#a):not(#b)
  const ocultaResto = fs.find(r => /\.sim-topbar-acciones\s*>\s*(?::not\([^)]*\))+\s*$/.test(r.selector) && display(r) === 'none');
  const exceptuados = ocultaResto ? [...ocultaResto.selector.matchAll(/:not\(([^)]*)\)/g)].map(m => m[1].trim()) : [];
  // Reglas que nombran al botón (fuera de la que oculta al resto, donde aparece dentro de :not()).
  const propias = id => fs.filter(r => r !== ocultaResto && new RegExp(`${id}\\b`).test(r.selector.replace(/:not\([^)]*\)/g, '')));
  const ocultaSentido = propias('#sim-sentido').some(r => display(r) === 'none')
    || (ocultaResto && !exceptuados.includes('#sim-sentido'));
  const muestraSentido = propias('#sim-sentido').filter(r => display(r) && display(r) !== 'none');
  check(ocultaSentido && !muestraSentido.length, 'css/styles.css', 'en pantalla completa el ⇄ (#sim-sentido) está oculto',
    muestraSentido.length ? muestraSentido.map(r => `${r.selector} { display: ${display(r)} }`).join(' · ') : `excepciones: ${exceptuados.join(', ') || 'ninguna regla'}`);
  const reset = propias('#sim-reset');
  check(ocultaResto && exceptuados.includes('#sim-reset') && reset.some(r => display(r) && display(r) !== 'none')
    && !reset.some(r => display(r) === 'none'),
  'css/styles.css', 'en pantalla completa el ↺ Reiniciar (#sim-reset) se ve',
  `excepciones: ${exceptuados.join(', ') || 'ninguna'} · reglas: ${reset.map(r => `${r.selector} { display: ${display(r) || '—'} }`).join(' · ') || 'ninguna'}`);
  check(ocultaResto && exceptuados.includes('#sim-fs') && !propias('#sim-fs').some(r => display(r) === 'none'),
    'css/styles.css', 'en pantalla completa el ✕ para salir (#sim-fs) se ve', `excepciones: ${exceptuados.join(', ') || 'ninguna'}`);
  check(/screen\.orientation\.lock\(\s*['"]landscape['"]\s*\)/.test(sim), 'js/estacionamiento/simulador.js',
    'pantalla completa bloquea la orientación en horizontal');
}

function probarFuentes() {
  console.log('— Decisiones del dueño: fuentes solo en el pie —');
  // Refuerza el chequeo de test.mjs ("la corrección no cita fuentes"), que mira solo js/app.js.
  const patrones = [
    [/Fuente:/, '"Fuente:"'],
    [/\.docx\b/i, '".docx"'],
    [/Manual Te[oó]rico/i, 'el nombre del manual'],
    [/Examen de reglas de tr[aá]nsito/i, 'el nombre de la app'],
    [/\bEn la app:/, '"En la app:"'],
    [/\.fuente\b/, 'el campo .fuente de los datos'],
  ];
  for (const archivo of ['js/app.js', 'js/quiz.js']) {
    const fuente = sinComentarios(leer(archivo));
    for (const [re, qué] of patrones) {
      const m = fuente.match(new RegExp(`.*${re.source}.*`, re.flags));
      check(!m, archivo, `la interfaz no menciona ${qué} (commit bab1066: fuentes solo en el pie)`, m ? m[0].trim().slice(0, 140) : '');
    }
  }
  const html = leer('index.html');
  const pie = html.match(/<footer[\s\S]*?<\/footer>/);
  check(pie && /Fuentes/.test(pie[0]), 'index.html', 'las fuentes siguen citadas en el pie');
  const fueraDelPie = html.replace(/<footer[\s\S]*?<\/footer>/, '');
  for (const [re, qué] of patrones.slice(0, 4)) {
    check(!re.test(fueraDelPie), 'index.html', `fuera del pie no se menciona ${qué}`);
  }
}

export function probar() {
  fallos = 0;
  fallosHuella = 0;
  probarPortada();
  probarCatalogo();
  probarPantallaCompleta();
  probarFuentes();
  probarArchivos();
  probarConteos();
  probarHuella();
  return fallos;
}

// Ejecución directa: `node test/test-decisiones.mjs [--regenerar-huella]`.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--regenerar-huella')) {
    const h = calcularHuella();
    writeFileSync(RUTA_HUELLA, JSON.stringify(h, null, 2) + '\n');
    console.log(`Huella regenerada: ${Object.keys(h.preguntas).length} preguntas y ${Object.keys(h.senales).length} señales → test/huella-contenido.json`);
    console.log('Recordá: solo con aprobación del dueño, y commiteala junto con el cambio de datos.');
  } else {
    const n = probar();
    if (n) { console.error(`\n${n} fallo(s).`); process.exit(1); }
    console.log('\nDecisiones y huella OK ✔');
  }
}
