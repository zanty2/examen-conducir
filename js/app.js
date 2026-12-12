// SPA mínima por hash. Vistas: inicio, práctica de preguntas, práctica de
// señales, examen completo y catálogo. La lógica de quiz vive en quiz.js y
// el contenido en data/*.json.
// Primero de todo: el progreso que llega del dominio viejo se guarda antes de que
// progreso.js lo lea y la dirección queda limpia antes de que la lean el router y
// la medición (ver js/traspaso.js).
import './traspaso.js';
import { el, escapar } from './dom.js';
import { iniciarTema } from './tema.js';
import { cargarDatos, preguntasParaPractica, senalesTodas, categoriasSenales, barajar, buscarSenales, rutaImagenWebp, rutasParaPrecargar } from './data.js';
import { crearSesion, responder, resultado, letra, irA, alternarMarcada, resumenSesion, explicacionDe, presentarOpcion, nuevaTanda, poolDeSenales, armadoDe, rearmarItems, opcionesRepaso, desgloseResultado, relanzarFallado, rebarajarItem, versionDatos, actualizarSesion, actualizarEnSuLugar, proximoSinResponder, marcarTiempo, textoDuracion, nombreDeSenal, accionDeTecla, esMayusculas, llegaAlUmbral } from './quiz.js';
import { claveDeItem, contarParaRepasar, contarPorEstado, eleccion, leerHistorial, registrarRespuestas } from './repaso.js';
import { armarRuta, esLinkDelJuego, leerRuta, seccionDeQuiz } from './ruta.js';
import { borrarSesion, cargarParking, cargarResumen, guardarResultadoQuiz, guardarSesion, guardarUltimoResultado, mejoresParking, partesProgreso, pedirPersistencia, resultadoParaMostrar, sesionParaContinuar, sesionSinTerminar, tendenciaExamenes } from './progreso.js';
import { limpiarTeoria, vistaEstacionamiento } from './estacionamiento/teoria.js';
import { icono } from './iconos.js';
import { limpiarSimulador, vistaSimulador } from './estacionamiento/simulador.js';
import { entornoDelNavegador, iniciarMedicion } from './medicion.js';

const app = document.getElementById('app');
let datos = null;
// Medición anónima de uso de todo el sitio (js/medicion.js); se apaga con la casilla del pie.
// La página de cada evento es la última pantalla medida (medirVista).
const medicion = iniciarMedicion({ ubicacion: location, referente: document.referrer, entorno: entornoDelNavegador, pantalla: () => rutaMedida });

// ---------- utilidades ----------

// Cuándo se dibujó la pantalla actual: el segundo toque de un doble toque cae en lo que quedó
// debajo del dedo (el pie, «Entregar examen»).
let dibujadoEn = -Infinity;

// `titulo` reemplaza al de la pestaña (en el quiz, el enunciado sería largo).
function render(nodo, titulo = null) {
  app.replaceChildren(nodo);
  dibujadoEn = performance.now();
  const foco = nodo.querySelector('h1');
  if (foco) {
    document.title = titulo || nodo.dataset?.tituloPestana || `${foco.textContent.trim()} — Sacá el registro`;
    foco.setAttribute('tabindex', '-1');
    foco.focus({ preventScroll: true });
  }
  // Salto instantáneo: con el scroll suave del html, la vista nueva quedaba
  // a mitad de camino, con la señal debajo del encabezado.
  const raiz = document.documentElement;
  raiz.style.scrollBehavior = 'auto';
  window.scrollTo(0, 0);
  raiz.style.scrollBehavior = '';
}

function marcarNav(ruta) {
  if (ruta === '/simulador') ruta = '/estacionamiento'; // misma sección del nav
  document.querySelectorAll('.site-header nav a').forEach(a => {
    const destino = a.getAttribute('href').replace('#', '');
    if (ruta.startsWith(destino) && destino !== '/') a.setAttribute('aria-current', 'page');
    else if (destino === '/' && ruta === '/') a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

function vistaError(err) {
  // Con h1, render() pone el título de la pestaña y lleva el foco: el botón que se tocó ya no está.
  const v = el(`<div class="estado-error" role="alert">
    <h1>No pudimos cargar las preguntas y las señales</h1>
    <p>Revisá tu conexión.</p>
    ${location.protocol === 'file:' ? '<p>Abriste el archivo directamente (file://): serví la carpeta con un servidor local, por ejemplo <code>python3 -m http.server</code>.</p>' : ''}
    <p><button class="btn" type="button"><span aria-hidden="true">↺</span> Reintentar</button></p>
    <details class="detalle-tecnico"><summary>Detalle técnico</summary><p>${escapar(err?.message || String(err))}</p></details>
  </div>`);
  v.querySelector('button').addEventListener('click', () => navegar());
  return v;
}

// "Salir" a secas si el último guardado funcionó; si no, lo avisa.
let guardadoOk = true;
const textoSalir = () => (guardadoOk ? 'Salir' : 'Salir (no se pudo guardar)');

// Respaldo en memoria por si el almacenamiento está bloqueado o lleno: el
// quiz (#/continuar) y el resultado (#/resultado) siguen teniendo su ruta
// durante la visita.
let sesionEnMemoria = null;
let resultadoEnMemoria = null;
let resultadoGuardadoOk = true;

function guardar(sesion, opts) {
  if (!opts.feedback) marcarTiempo(sesion); // el simulacro mide cuánto se tardó
  sesionEnMemoria = { sesion, opts };
  guardadoOk = guardarSesion(sesion, opts);
  const salir = document.getElementById('salir');
  if (salir) salir.textContent = textoSalir();
}

function descartarSesion() {
  sesionEnMemoria = null;
  borrarSesion();
}

// Con reemplazar, la pantalla nueva ocupa la entrada del historial de la
// actual: Atrás desde el resultado vuelve a la configuración, no a un quiz
// que ya terminó.
function abrirRuta(hash, reemplazar = false) {
  if (reemplazar) {
    history.replaceState(history.state, '', hash);
    navegar();
  } else if (location.hash === hash) {
    navegar();
  } else {
    location.hash = hash;
  }
}

// Texto visible de una opción: las de preguntas se muestran con mayúscula
// inicial y punto final uniformes (el dato queda como en el material).
function textoOpcion(item, i) {
  return item.tipo === 'pregunta' ? presentarOpcion(item.opciones[i]) : item.opciones[i];
}

// Las sesiones retomadas con #/continuar se dibujan sin cargar el banco:
// se carga recién cuando hace falta armar ítems nuevos. Con mostrarError
// en false, quien llama resuelve la falla sin tapar su pantalla.
async function asegurarDatos({ mostrarError = true } = {}) {
  if (datos) return true;
  const hash = location.hash;
  try {
    datos = await cargarDatos();
  } catch (err) {
    if (mostrarError && location.hash === hash) render(vistaError(err));
    return false;
  }
  return location.hash === hash; // si mientras tanto se fue a otra pantalla, no se la pisa
}

// El mismo ícono de la barra para cada tipo de sesión; un repaso de errores
// toma el de la sesión de la que salió.
const ICONO_TIPO = { preguntas: 'preguntas', senales: 'senales', examen: 'examen' };
function emojiDeSesion(opts) {
  const nombre = ICONO_TIPO[opts?.tipo === 'errores' ? opts.origen?.tipo : opts?.tipo];
  return nombre ? `${icono(nombre)} ` : '';
}

// Tarjeta para retomar la sesión (la misma que abre #/continuar): portada y
// configuraciones. La insignia aparece solo si no se pudo guardar.
function tarjetaContinuar() {
  const activa = sesionParaContinuar(sesionEnMemoria, guardadoOk);
  if (!activa) return '';
  const estado = resumenSesion(activa.sesion);
  const soloEnMemoria = activa === sesionEnMemoria && !guardadoOk; // no se pudo guardar: dura lo que la visita
  return `<aside class="continuar-card" aria-label="${soloEnMemoria ? 'Sesión sin guardar' : 'Sesión guardada'}">
      <div>${soloEnMemoria ? '<span class="badge pregunta">Sin guardar: solo durante esta visita</span>' : ''}
        <h2>${emojiDeSesion(activa.opts)}${escapar(activa.opts?.titulo || 'Práctica')}</h2>
        <p>${estado.respondidas}/${estado.total} respondidas</p>
      </div>
      <div class="acciones"><a class="btn" href="#/continuar"><span aria-hidden="true">▶︎</span> Continuar</a><button class="btn secundario" type="button" data-descartar-sesion>Descartar</button></div>
    </aside>`;
}

// Tanda nueva según el enfoque elegido ("Qué practicar"); sin historial, al azar.
function tandaNueva(armado) {
  return nuevaTanda(datos, armado, eleccion(leerHistorial(), armado.enfoque));
}

// "Qué practicar" aparece recién cuando hay algo practicado y se puede
// guardar: sin historial, "Recomendado" sería lo mismo que al azar.
function fieldsetEnfoque(historial) {
  if (!historial || !Object.keys(historial.items).length) return '';
  return `<fieldset class="chips">
          <legend>Qué practicar</legend>
          <label><input type="radio" name="enfoque" value="recomendado" checked> ${icono('estrella')} Recomendado</label>
          <label><input type="radio" name="enfoque" value="fallos"> <span data-enfoque="fallos">Falladas</span></label>
          <label><input type="radio" name="enfoque" value="nuevas"> <span data-enfoque="nuevas">Nuevas</span></label>
          <label><input type="radio" name="enfoque" value="azar"> Al azar</label>
        </fieldset>`;
}

// Cuentas del historial en la selección actual: rótulos, opciones sin
// ítems deshabilitadas y el acceso "Repasar errores (N)".
function actualizarEnfoque(form, cuenta) {
  for (const [valor, texto, n] of [['fallos', 'Falladas', cuenta.pendiente], ['nuevas', 'Nuevas', cuenta.nueva]]) {
    const input = form.querySelector(`input[name="enfoque"][value="${valor}"]`);
    if (!input) continue;
    form.querySelector(`[data-enfoque="${valor}"]`).textContent = `${texto} (${n})`;
    input.disabled = !n;
    if (!n && input.checked) form.querySelector('input[name="enfoque"][value="recomendado"]').checked = true;
  }
  const repasar = form.querySelector('#repasar-errores');
  repasar.textContent = `Repasar errores (${cuenta.pendiente})`;
  repasar.hidden = !cuenta.pendiente;
}

// "Repasar errores": todo lo fallado sin recuperar de la selección, como
// repaso (no suma sesiones); "Otra tanda" vuelve a la configuración elegida.
function repasarErrores(base, armado, avisarDespuesDe) {
  const items = nuevaTanda(datos, { ...armado, enfoque: 'fallos', n: 1000 }, eleccion(leerHistorial(), 'fallos'));
  iniciarQuiz(items, opcionesRepaso(base, armado), avisarDespuesDe);
}

// Copia de un ítem para volver a preguntarlo: con el banco, armada de nuevo;
// sin él (o si ya no está en el banco), con las opciones en otro orden.
function rearmarUno(item) {
  const nuevo = datos ? rearmarItems(datos, [item])[0] : item;
  return nuevo === item ? rebarajarItem(item) : nuevo;
}

// ---------- imágenes de las señales ----------

// WebP con el PNG de respaldo (contrato WebP): <picture> elige solo. El
// decodificado asíncrono no frena el dibujo de la vista.
function imagenSenal(ruta, { clase, alt = '', perezosa = false }) {
  const webp = rutaImagenWebp(ruta);
  return `<picture class="senal-img">${webp ? `<source type="image/webp" srcset="${escapar(webp)}">` : ''}<img class="${clase}" src="${escapar(ruta)}" alt="${escapar(alt)}" decoding="async"${perezosa ? ' loading="lazy"' : ''}></picture>`;
}

let webpSoportado = null;
function soportaWebp() {
  if (!webpSoportado) {
    webpSoportado = new Promise(resolver => {
      const prueba = new Image();
      prueba.onload = () => resolver(prueba.width > 0);
      prueba.onerror = () => resolver(false);
      prueba.src = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
    });
  }
  return webpSoportado;
}

// Precarga de todas las imágenes de la sesión (desde el ítem actual), en el
// formato que va a elegir <picture>: avanzar no espera la descarga. Se
// guardan las referencias para que el navegador no las descarte.
const precargadas = new Map();
async function precargarImagenes(items, desde = 0) {
  if (!items.some(i => i.img)) return;
  for (const url of rutasParaPrecargar(items, desde, await soportaWebp())) {
    if (precargadas.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    precargadas.set(url, img);
  }
}

// Si la imagen de una señal no carga, primero se prueba el PNG (por si falla
// solo el WebP); si tampoco, queda un aviso del mismo tamaño con Reintentar.
// Escucha en captura porque el error de una imagen no burbujea.
function vigilarImagenes(contenedor) {
  contenedor.addEventListener('error', e => {
    const img = e.target;
    const marco = img.parentElement;
    if (img.tagName !== 'IMG' || !marco?.classList.contains('senal-img')) return;
    const webp = marco.querySelector('source');
    if (webp) {
      webp.remove(); // el <img> vuelve a elegir, ahora el PNG
      return;
    }
    const opciones = { clase: img.className, alt: img.getAttribute('alt') || '', perezosa: img.loading === 'lazy' };
    const ruta = img.getAttribute('src');
    const aviso = el(`<div class="senal-img-error ${escapar(opciones.clase.replace('img-senal-', 'senal-img-error-'))}">
      <span>No se pudo cargar la imagen</span>
      <button type="button" class="btn secundario btn-chico">Reintentar</button>
    </div>`);
    const texto = aviso.querySelector('span');
    const boton = aviso.querySelector('button');
    // Se prueba antes de volver a dibujarla: si sigue sin cargar, el aviso
    // y el foco en Reintentar quedan donde estaban (aria-disabled y no
    // disabled, que en algunos navegadores le saca el foco al botón).
    let probando = false;
    boton.addEventListener('click', async () => {
      if (probando) return;
      probando = true;
      boton.setAttribute('aria-disabled', 'true');
      texto.textContent = 'Cargando la imagen…';
      const candidatas = [(await soportaWebp()) && rutaImagenWebp(ruta), ruta].filter(Boolean);
      const probar = i => {
        const prueba = new Image();
        prueba.onload = () => {
          const teniaFoco = aviso.contains(document.activeElement);
          aviso.replaceWith(el(imagenSenal(ruta, opciones)));
          if (teniaFoco) app.querySelector('h1')?.focus({ preventScroll: true });
        };
        prueba.onerror = () => {
          if (i + 1 < candidatas.length) return probar(i + 1);
          texto.textContent = 'No se pudo cargar la imagen';
          boton.removeAttribute('aria-disabled');
          probando = false;
        };
        prueba.src = candidatas[i];
      };
      probar(0);
    });
    marco.replaceWith(aviso);
  }, true);
}

// Con la página congelada (Atrás) o en otra pestaña, la sesión pudo cambiar: si ya no es la
// de la tarjeta, se vuelve a dibujar la vista en vez de borrar otra.
function conectarDescartar(v, vista) {
  const mostrada = sesionVigente();
  v.querySelector('[data-descartar-sesion]')?.addEventListener('click', () => {
    if (sesionVigente() === mostrada) descartarSesion();
    render(vista());
  });
}

// ---------- vistas ----------

// Línea de progreso de la portada: una sola y solo con datos propios; sin
// nada practicado, no se muestra. La portada no espera el banco: hasta que
// llega, no cuenta lo que queda para repasar (lo completa precargarDatos).
function lineaProgreso(resumen = cargarResumen()) {
  const progreso = partesProgreso(resumen, datos ? contarParaRepasar(leerHistorial(), datos) : 0);
  const hayUltimo = !!resultadoParaMostrar(resultadoEnMemoria, resultadoGuardadoOk);
  return progreso.length || hayUltimo
    ? `<p class="home-progreso">${progreso.length ? `<span data-progreso>${progreso.join(' · ')}${hayUltimo ? ' · ' : ''}</span>` : ''}${hayUltimo ? '<a href="#/resultado">Último resultado <span aria-hidden="true">→</span></a>' : ''}</p>`
    : '';
}

// Portada: una sola columna, sin tarjetas compitiendo. Arriba, cuatro
// señales reales como imagen (decorativas); abajo, una lista con cada sección,
// su ícono de línea y una línea concreta de qué hay adentro.
const SENALES_PORTADA = ['pare', 'curva-cerrada', 'limite-de-velocidad-maxima', 'estacionamiento'];

function filaPortada(href, nombre, titulo, detalle, extra = '') {
  return `<li><a class="home-fila" href="${href}">
        <span class="home-fila-icono">${icono(nombre)}</span>
        <span class="home-fila-texto"><strong>${titulo}</strong><span>${detalle}</span>${extra}</span>
        <span class="flecha" aria-hidden="true">→</span>
      </a></li>`;
}

function vistaInicio() {
  const resumen = cargarResumen();
  const notas = mejoresParking(cargarParking());
  const mejores = notas ? `<span class="home-meta">${icono('trofeo')} <span class="visualmente-oculto">Mejores intentos: </span>${notas}</span>` : '';
  const v = el(`<section class="home" data-titulo-pestana="Prepará tu examen de conducir">
    <div class="home-intro">
      <div class="home-senales" aria-hidden="true">${SENALES_PORTADA.map(id => imagenSenal(`img/senales/${id}.png`, { clase: 'home-senal' })).join('')}</div>
      <h1>Prepará tu examen de conducir</h1>
      <p class="home-bajada">Preguntas, señales y estacionamiento, de a poco y a tu ritmo.</p>
      ${lineaProgreso(resumen)}
    </div>
    ${tarjetaContinuar()}
    <h2 class="visualmente-oculto">Secciones</h2>
    <ul class="home-lista" role="list">
      ${filaPortada('#/preguntas', 'preguntas', 'Preguntas', 'De a diez, con la corrección al toque')}
      ${filaPortada('#/senales', 'senales', 'Señales', 'Qué indica cada una')}
      ${filaPortada('#/examen', 'examen', 'Examen', '50 preguntas y 20 señales, corregido al final')}
      ${filaPortada('#/estacionamiento', 'estacionar', 'Estacionar', 'Guía paso a paso y simulador', mejores)}
      ${filaPortada('juego/', 'juego', 'Juego', '¿Cómo salís de esta? Estacioná en situaciones reales')}
      ${filaPortada('#/catalogo', 'catalogo', 'Catálogo', 'Todas las señales, con su explicación')}
    </ul>
  </section>`);
  conectarDescartar(v, vistaInicio);
  return v;
}

function vistaConfigPreguntas() {
  const pool = preguntasParaPractica(datos);
  const total = pool.length;
  const historial = leerHistorial();
  const v = el(`<section>
    <h1>Práctica de preguntas</h1>
    <p class="nota-origen">Del material oficial de un municipio: en el tuyo pueden variar.</p>
    ${tarjetaContinuar()}
    <form class="panel" id="cfg">
      <div class="opciones-config">
        <fieldset class="chips">
          <legend>Cantidad</legend>
          <label><input type="radio" name="n" value="10" checked> 10</label>
          <label><input type="radio" name="n" value="25"> 25</label>
          <label><input type="radio" name="n" value="50"> 50</label>
          <label><input type="radio" name="n" value="${total}"> Todas</label>
        </fieldset>
        ${fieldsetEnfoque(historial)}
      </div>
      <div class="acciones">
        <button class="btn" type="submit"><span aria-hidden="true">▶︎</span> Empezar</button>
        <button class="btn secundario" type="button" id="repasar-errores" hidden></button>
      </div>
    </form>
  </section>`);
  const form = v.querySelector('#cfg');
  const opts = { feedback: true, titulo: 'Práctica de preguntas', tipo: 'preguntas', volver: '#/preguntas' };
  const armadoDelForm = () => {
    const fd = new FormData(form);
    return { tipo: 'preguntas', n: Number(fd.get('n')), enfoque: fd.get('enfoque') || 'azar' };
  };
  actualizarEnfoque(form, contarPorEstado(pool, { historial, tipo: 'pregunta' }));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const armado = armadoDelForm();
    iniciarQuiz(tandaNueva(armado), { ...opts, armado }, form.querySelector('.acciones'));
  });
  form.querySelector('#repasar-errores').addEventListener('click', () => {
    const armado = armadoDelForm();
    repasarErrores({ ...opts, armado }, armado, form.querySelector('.acciones'));
  });
  conectarDescartar(v, vistaConfigPreguntas);
  return v;
}

function vistaConfigSenales() {
  const historial = leerHistorial();
  const v = el(`<section>
    <h1>Práctica de señales</h1>
    ${tarjetaContinuar()}
    <form class="panel" id="cfg">
      <div class="opciones-config">
        <fieldset class="chips">
          <legend>Cantidad</legend>
          <label><input type="radio" name="n" value="10" checked> 10</label>
          <label><input type="radio" name="n" value="20"> 20</label>
          <label><input type="radio" name="n" value="40"> 40</label>
        </fieldset>
        ${fieldsetEnfoque(historial)}
      </div>
      <details class="mas-opciones">
        <summary><span aria-hidden="true">⋯</span> Más<span class="visualmente-oculto"> opciones</span></summary>
        <div class="opciones-config">
          <fieldset class="chips">
            <legend>Pregunta</legend>
            <label><input type="radio" name="modo" value="nombre" checked> ¿Qué indica?</label>
            <label><input type="radio" name="modo" value="categoria"> ¿De qué tipo es?</label>
          </fieldset>
          <fieldset class="chips">
            <legend>Colores</legend>
            <label><input type="radio" name="color" value="color" checked> A color</label>
            <label><input type="radio" name="color" value="bn"> Blanco y negro</label>
          </fieldset>
          <fieldset class="chips">
            <legend>Categorías</legend>
            ${categoriasSenales(datos).map(c => `<label><input type="checkbox" name="cat" value="${escapar(c)}" checked> ${escapar(c)}</label>`).join('')}
          </fieldset>
        </div>
      </details>
      <p class="aviso-sugerida" id="cfg-aviso" role="alert" hidden></p>
      <div class="acciones">
        <button class="btn" type="submit"><span aria-hidden="true">▶︎</span> Empezar</button>
        <button class="btn secundario" type="button" id="repasar-errores" hidden></button>
      </div>
    </form>
  </section>`);
  const form = v.querySelector('#cfg');
  const aviso = v.querySelector('#cfg-aviso');
  const armadoDelForm = () => {
    const fd = new FormData(form);
    return { tipo: 'senales', n: Number(fd.get('n')), modo: fd.get('modo'), bn: fd.get('color') === 'bn', categorias: fd.getAll('cat'), enfoque: fd.get('enfoque') || 'azar' };
  };
  const optsDe = armado => ({ feedback: true, titulo: 'Práctica de señales', tipo: 'senales', bn: armado.bn, volver: '#/senales', armado });
  // Las cuentas dependen del tipo de pregunta, los colores y las categorías.
  const contar = () => {
    const armado = armadoDelForm();
    actualizarEnfoque(form, contarPorEstado(poolDeSenales(datos, armado), { historial, tipo: 'senal', modo: armado.modo }));
  };
  contar();
  form.addEventListener('change', () => { aviso.hidden = true; contar(); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const armado = armadoDelForm();
    if (!armado.categorias.length) {
      aviso.textContent = 'Elegí al menos una categoría.';
      aviso.hidden = false;
      return;
    }
    iniciarQuiz(tandaNueva(armado), optsDe(armado), form.querySelector('.acciones'));
  });
  form.querySelector('#repasar-errores').addEventListener('click', () => {
    const armado = armadoDelForm();
    repasarErrores(optsDe(armado), armado, form.querySelector('.acciones'));
  });
  conectarDescartar(v, vistaConfigSenales);
  return v;
}

function vistaConfigExamen() {
  const resumen = cargarResumen();
  const tendencia = tendenciaExamenes(resumen);
  const v = el(`<section>
    <h1>Examen completo</h1>
    <p class="subtitulo">50 preguntas y 20 señales. Ves la corrección al final.</p>
    <p class="nota-origen">Del material oficial de un municipio: en el tuyo pueden variar.</p>
    ${tendencia ? `<p class="home-meta">${icono('tendencia')} <span class="visualmente-oculto">Últimos simulacros: </span>${tendencia}</p>` : ''}
    ${tarjetaContinuar()}
    <form class="panel" id="cfg">
      <details class="mas-opciones">
        <summary><span aria-hidden="true">⋯</span> Más<span class="visualmente-oculto"> opciones</span></summary>
        <div class="opciones-config">
          <fieldset class="chips">
            <legend>Orden</legend>
            <label><input type="radio" name="orden" value="final" checked> Señales al final</label>
            <label><input type="radio" name="orden" value="mezclado"> Mezcladas</label>
          </fieldset>
          <fieldset class="chips">
            <legend>Señales</legend>
            <label><input type="radio" name="color" value="color" checked> A color</label>
            <label><input type="radio" name="color" value="bn"> Blanco y negro</label>
          </fieldset>
        </div>
      </details>
      <div class="acciones">
        <button class="btn" type="submit"><span aria-hidden="true">▶︎</span> Empezar</button>
      </div>
    </form>
  </section>`);
  v.querySelector('#cfg').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const bn = fd.get('color') === 'bn';
    const armado = { tipo: 'examen', mezclado: fd.get('orden') === 'mezclado' };
    iniciarQuiz(nuevaTanda(datos, armado), { feedback: false, titulo: 'Examen completo', tipo: 'examen', bn, volver: '#/examen', armado },
      e.target.querySelector('.acciones'));
  });
  conectarDescartar(v, vistaConfigExamen);
  return v;
}

// ---------- quiz ----------

// Hay una sola ranura de sesión: si la guardada ya tiene respuestas, antes
// de pisarla se avisa en línea, debajo de `avisarDespuesDe`. El quiz se
// dibuja en #/continuar: recargar lo retoma y Atrás vuelve a la
// configuración (desde un resultado, la tanda nueva lo reemplaza).
function iniciarQuiz(items, opts, avisarDespuesDe = null) {
  if (!items.length) {
    const enfoque = opts.tipo === 'errores' ? 'fallos' : opts.armado?.enfoque;
    const volver = `<p><a class="btn" href="${escapar(opts.volver)}"><span aria-hidden="true">←</span> Volver</a></p>`;
    // Con h1, render() anuncia la pantalla nueva: el botón que tenía el foco ya no está.
    if (enfoque === 'fallos') {
      render(el(`<div class="estado-vacio"><h1><span aria-hidden="true">✓</span> Sin errores para repasar</h1>${volver}</div>`),
        'Sin errores para repasar — Sacá el registro');
      return;
    }
    const texto = enfoque === 'nuevas' ? 'Ya viste todo lo de esta selección.' : 'No hay contenido disponible para esta selección.';
    render(el(`<div class="estado-vacio"><h1>Nada para practicar</h1><p>${texto}</p>${volver}</div>`));
    return;
  }
  const pendiente = avisarDespuesDe ? sesionSinTerminar(sesionParaContinuar(sesionEnMemoria, guardadoOk)) : null;
  if (pendiente) {
    const estado = resumenSesion(pendiente.sesion);
    const aviso = el(`<div class="aviso-sugerida aviso-pendiente" role="alert">
      <p>Tenés «${escapar(pendiente.opts.titulo)}» sin terminar (${estado.respondidas}/${estado.total}).</p>
      <div class="acciones">
        <a class="btn" href="#/continuar"><span aria-hidden="true">▶︎</span> Continuar</a>
        <button class="btn secundario" type="button">Descartarlo y empezar</button>
      </div>
    </div>`);
    // Con el scroll, el botón queda donde estaba «Empezar»: un doble toque no descarta nada.
    // Si la sesión cambió (otra pestaña, Atrás), se vuelve a avisar con la de ahora.
    const avisadoEn = performance.now();
    const avisada = sesionVigente();
    aviso.querySelector('button').addEventListener('click', () => {
      if (performance.now() - avisadoEn < 1000) return;
      const sigue = sesionVigente() === avisada;
      if (sigue) descartarSesion();
      iniciarQuiz(items, opts, sigue ? null : avisarDespuesDe);
    });
    app.querySelector('.aviso-pendiente')?.remove();
    avisarDespuesDe.after(aviso);
    aviso.scrollIntoView({ block: 'nearest' }); // si no, queda tapado por la barra de abajo
    // Si después se cambia lo elegido, «Descartarlo y empezar» arrancaría la tanda de antes.
    app.addEventListener('input', () => aviso.remove(), { once: true });
    return;
  }
  const sesion = crearSesion(items);
  if (datos) sesion.version = versionDatos(datos); // sin banco (repetir sin conexión) se revisa al continuar
  guardar(sesion, opts);
  medicion.evento('practica_iniciada', { ...datosPractica(opts), items: items.length });
  if (opts.tipo === 'examen') medicion.evento('examen_empezado', { ...datosPractica(opts), items: items.length, mezclado: !!opts.armado?.mezclado });
  abrirRuta('#/continuar', ['/continuar', '/resultado'].includes(leerRuta(location.hash).ruta));
}

// Una sesión retomada se dibuja con lo guardado y, si el banco carga, se
// compara la versión del contenido: si cambió, los ítems corregidos se
// arman de nuevo (pierden la respuesta) y los que ya no están se quitan.
async function revisarVersion(guardado) {
  if (!(await asegurarDatos({ mostrarError: false }))) return; // sin conexión sigue lo guardado
  const vigente = sesionEnMemoria;
  if (!vigente || vigente.sesion !== guardado.sesion || leerRuta(location.hash).ruta !== '/continuar') return;
  const { sesion, cambiados, quitados } = actualizarSesion(guardado.sesion, datos);
  if (sesion === guardado.sesion) return;
  const { opts } = guardado;
  if (!cambiados && !quitados) {
    actualizarEnSuLugar(guardado.sesion, sesion);
    guardar(guardado.sesion, opts);
    return;
  }
  if (!sesion.items.length) {
    descartarSesion();
    render(el(`<div class="estado-vacio"><h1>Esta sesión ya no está disponible</h1><p>El contenido se actualizó.</p><p><a class="btn" href="${escapar(opts.volver)}"><span aria-hidden="true">←</span> Volver</a></p></div>`));
    return;
  }
  guardar(sesion, opts);
  renderPregunta(sesion, opts);
  const partes = [];
  if (cambiados) partes.push(`${cambiados} sin responder`);
  if (quitados) partes.push(quitados === 1 ? '1 quitado' : `${quitados} quitados`);
  app.querySelector('.panel')?.before(el(`<p class="aviso-sugerida" role="status">Contenido actualizado: ${partes.join(', ')}.</p>`));
}

function renderPregunta(sesion, opts) {
  const item = sesion.items[sesion.actual];
  const n = sesion.actual + 1;
  const total = sesion.items.length;
  const examen = !opts.feedback;
  // El ítem que sigue: en el examen, el de al lado; en la práctica, el próximo sin responder.
  const proximo = () => (examen ? (n < total ? n : -1) : proximoSinResponder(sesion));
  const esUltima = proximo() < 0;
  if (!Array.isArray(sesion.marcadas) || sesion.marcadas.length !== total) sesion.marcadas = new Array(total).fill(false);
  const elegida = sesion.respuestas[sesion.actual];
  const estado = resumenSesion(sesion);
  const marcada = sesion.marcadas[sesion.actual];
  const tituloPestana = t => `Ítem ${n} de ${t} — ${opts.titulo}`;
  const v = el(`<section class="${opts.bn ? 'bn' : ''}">
    <div class="quiz-progreso">
      <span class="quiz-contador">${n} / ${total}</span>
      <div class="barra" role="progressbar" aria-valuenow="${n}" aria-valuemin="1" aria-valuemax="${total}" aria-valuetext="Ítem ${n} de ${total}" aria-label="Progreso"><div></div></div>
      <span class="badge ${item.tipo === 'senal' ? 'senal' : 'pregunta'}">${icono(item.tipo === 'senal' ? 'senales' : 'preguntas')}<span class="visualmente-oculto">${item.tipo === 'senal' ? 'Señal' : 'Pregunta'}</span></span>
    </div>
    <div class="panel">
      <h1 class="enunciado${esMayusculas(item.enunciado) ? ' mayus' : ''}">${escapar(item.enunciado)}</h1>
      ${item.img ? imagenSenal(item.img, { clase: 'img-senal-quiz', alt: item.alt || '' }) : ''}
      <ul class="lista-opciones" role="list">
        ${item.opciones.map((_, i) => `<li><button type="button" class="opcion ${elegida === i ? 'elegida' : ''}" data-i="${i}" aria-pressed="${elegida === i}" aria-keyshortcuts="${i + 1} ${letra(i)}"><span class="letra" aria-hidden="true">${letra(i)}</span><span class="opcion-texto">${escapar(textoOpcion(item, i))}</span></button></li>`).join('')}
      </ul>
      <div id="feedback" role="status"></div>
      ${examen ? `<div class="examen-herramientas">
        <button type="button" class="btn texto" id="marcar" aria-pressed="${!!marcada}" aria-keyshortcuts="M"><span class="glifo-marca" aria-hidden="true">${marcada ? '⚑' : '⚐'}</span> Marcar</button>
      </div>` : ''}
      <div class="acciones quiz-acciones" ${!examen && elegida === null ? 'hidden' : ''}>
        <p class="quiz-veredicto" aria-hidden="true"></p>
        ${examen ? '<button class="btn secundario btn-flecha" id="anterior" aria-label="Anterior" title="Anterior" aria-keyshortcuts="ArrowLeft"><span aria-hidden="true">←</span></button>' : ''}
        <button class="btn" id="siguiente" aria-keyshortcuts="Enter ArrowRight">${esUltima ? (examen ? 'Revisar y entregar' : 'Ver resultado') : 'Siguiente →'}</button>
      </div>
      <div class="acciones quiz-salida">
        ${examen && !esUltima ? '<button class="btn secundario" id="entregar">Revisar examen</button>' : ''}
        <a class="btn texto" href="${escapar(opts.volver)}" id="salir">${textoSalir()}</a>
      </div>
    </div>
    ${examen ? `<details class="mapa-examen" ${total <= 30 ? 'open' : ''}>
      <summary>Mapa (${estado.respondidas}/${total})</summary>
      <div class="mapa-examen-grid" role="group" aria-label="Mapa de ítems">
        ${sesion.items.map((_, i) => {
          const respondida = sesion.respuestas[i] !== null;
          const marcada = sesion.marcadas[i];
          const actual = i === sesion.actual;
          const estadoTxt = `${respondida ? 'respondido' : 'pendiente'}${marcada ? ', marcado' : ''}`;
          return `<button type="button" data-ir-item="${i}" class="${respondida ? 'respondido' : ''} ${marcada ? 'marcado' : ''}" ${actual ? 'aria-current="step"' : ''} aria-label="${i + 1}, ${estadoTxt}">${respondida ? '<span aria-hidden="true">✓</span>' : ''}<span>${i + 1}</span></button>`;
        }).join('')}
      </div>
    </details>` : ''}
  </section>`);
  // El ancho va por CSSOM: la CSP del sitio publicado no deja `style=` en el HTML.
  v.querySelector('.barra > div').style.width = `${(n / total) * 100}%`;

  const botones = [...v.querySelectorAll('.opcion')];
  const barra = v.querySelector('.quiz-acciones');
  const btnSig = v.querySelector('#siguiente');
  const fb = v.querySelector('#feedback');
  const veredicto = v.querySelector('.quiz-veredicto');
  const montadoEn = performance.now();
  let barraDesde = -Infinity;
  // Doble toque: el segundo cae en lo que quedó bajo el dedo en el ítem nuevo. Puede ser una
  // opción (una respuesta fantasma) o, en el examen, la barra de abajo, que no se mueve:
  // «Siguiente» o «←» otra vez (salteaba un ítem) o, si el ítem es corto, «Salir» (sacaba del
  // examen). Nada del ítem atiende los primeros 500 ms: el toque se frena antes de llegar.
  // Los atajos del teclado (más abajo) pasan: una tecla se aprieta a propósito, y la que se
  // queda apretada ya la descarta accionDeTecla.
  let porAtajo = false;
  v.addEventListener('click', e => {
    if (!porAtajo && performance.now() - montadoEn < 500) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // Al empezar (o retomar) un examen o una práctica de señales se precargan
  // todas sus imágenes; en los ítems siguientes ya están pedidas.
  precargarImagenes(sesion.items, sesion.actual);
  vigilarImagenes(v);

  // Además del color, cada opción corregida lleva su rótulo (sirve también
  // con colores forzados). La línea corta repite el resultado en la barra
  // del celular; el anuncio para lectores de pantalla es el de #feedback,
  // una región viva que existe vacía desde que se dibuja el ítem.
  function mostrarFeedback(indice, relanzado = false) {
    const ok = indice === item.correcta;
    botones.forEach((x, i) => { x.disabled = true; x.classList.remove('elegida'); x.setAttribute('aria-pressed', String(i === indice)); });
    botones[item.correcta].classList.add('correcta');
    botones[item.correcta].querySelector('.opcion-texto').append(el('<span class="pastilla-resultado ok">✓ Correcta</span>'));
    if (!ok && botones[indice]) {
      botones[indice].classList.add('incorrecta');
      botones[indice].querySelector('.opcion-texto').append(el('<span class="pastilla-resultado mal">✗ Tu respuesta</span>'));
    }
    veredicto.textContent = ok ? '✓ Correcta' : `✗ Incorrecta · era la ${letra(item.correcta)}`;
    veredicto.classList.add(ok ? 'ok' : 'mal');
    // La oración queda para el lector (las pastillas y la barra ya lo dicen a
    // la vista). En "tipo por forma" se ve el nombre de la señal, que no está
    // entre las opciones; si la oración ya lo nombra, no se lee dos veces.
    const nombreVisible = item.respuestaLarga ? nombreDeSenal(item) : '';
    fb.replaceChildren(el(`<div class="feedback ${ok ? 'ok' : 'mal'}">
      <p class="visualmente-oculto">${ok ? '✓ ¡Correcta!' : `✗ Incorrecta. La respuesta es: ${letra(item.correcta)} — ${escapar(item.respuestaLarga || textoOpcion(item, item.correcta))}`}</p>
      ${nombreVisible ? `<p${ok ? '' : ' aria-hidden="true"'}>${escapar(nombreVisible)}</p>` : ''}
      ${explicacionDe(item) ? `<p class="explicacion-respuesta">${escapar(explicacionDe(item))}</p>` : ''}
      ${relanzado ? '<p class="explicacion-respuesta"><span aria-hidden="true">↺</span> Vuelve al final de la tanda.</p>' : ''}
    </div>`));
  }

  if (opts.feedback && elegida !== null) mostrarFeedback(elegida);

  botones.forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    const primera = sesion.respuestas[sesion.actual] === null;   // en el examen se puede cambiar: cuenta la primera
    responder(sesion, i);
    if (primera) {
      medicion.evento('pregunta_respondida', {
        ...datosPractica(opts), item: claveDeItem(item), correcta: i === item.correcta, posicion: n, ...(item.reintento ? { reintento: true } : {}),
      });
    }
    const relanzado = relanzarFallado(sesion, opts, rearmarUno);
    guardar(sesion, opts);
    if (relanzado) {
      v.querySelector('.quiz-contador').textContent = `${n} / ${sesion.items.length}`;
      document.title = tituloPestana(sesion.items.length);
      const barraProgreso = v.querySelector('.barra');
      barraProgreso.setAttribute('aria-valuemax', String(sesion.items.length));
      barraProgreso.setAttribute('aria-valuetext', `Ítem ${n} de ${sesion.items.length}`);
      barraProgreso.firstElementChild.style.width = `${(n / sesion.items.length) * 100}%`;
      btnSig.textContent = 'Siguiente →';
    }
    if (opts.feedback) {
      registrarRespuestas([{ item, acierto: i === item.correcta }]);
      mostrarFeedback(i, relanzado);
    } else {
      botones.forEach(x => { x.classList.remove('elegida'); x.setAttribute('aria-pressed', 'false'); });
      b.classList.add('elegida');
      b.setAttribute('aria-pressed', 'true');
      const mapa = v.querySelector(`[data-ir-item="${sesion.actual}"]`);
      if (mapa) { mapa.classList.add('respondido'); mapa.innerHTML = `<span aria-hidden="true">✓</span><span>${n}</span>`; mapa.setAttribute('aria-label', `${n}, respondido${sesion.marcadas[sesion.actual] ? ', marcado' : ''}`); }
      v.querySelector('.mapa-examen summary').textContent = `Mapa (${resumenSesion(sesion).respondidas}/${total})`;
    }
    if (barra.hidden) {
      barra.hidden = false;
      barraDesde = performance.now();
      btnSig.focus({ preventScroll: true });
      // En pantallas anchas no hay barra fija: se acerca "Siguiente" sin saltos.
      if (window.matchMedia('(min-width: 701px)').matches) barra.scrollIntoView({ block: 'nearest' });
    }
  }));

  btnSig.addEventListener('click', () => {
    // La barra aparece justo debajo del dedo: el segundo toque de un doble toque en la opción
    // pasaría de ítem sin dejar ver la corrección.
    if (performance.now() - barraDesde < 500) return;
    const sigue = proximo();
    if (sigue >= 0) {
      irA(sesion, sigue);
      guardar(sesion, opts);
      renderPregunta(sesion, opts);
    } else if (examen) {
      renderRevisionEntrega(sesion, opts);
    } else {
      entregar(sesion, opts);
    }
  });

  v.querySelector('#anterior')?.addEventListener('click', () => {
    irA(sesion, sesion.actual - 1);
    guardar(sesion, opts);
    renderPregunta(sesion, opts);
  });
  if (v.querySelector('#anterior')) v.querySelector('#anterior').disabled = sesion.actual === 0;

  // Nombre estable y aria-pressed: el estado se lee como "presionado" y a la
  // vista cambian el glifo y el fondo del botón.
  v.querySelector('#marcar')?.addEventListener('click', e => {
    const marcada = alternarMarcada(sesion);
    e.currentTarget.setAttribute('aria-pressed', String(marcada));
    e.currentTarget.querySelector('.glifo-marca').textContent = marcada ? '⚑' : '⚐';
    const mapa = v.querySelector(`[data-ir-item="${sesion.actual}"]`);
    mapa?.classList.toggle('marcado', marcada);
    mapa?.setAttribute('aria-label', `${n}, ${sesion.respuestas[sesion.actual] !== null ? 'respondido' : 'pendiente'}${marcada ? ', marcado' : ''}`);
    guardar(sesion, opts);
  });
  v.querySelector('#entregar')?.addEventListener('click', () => renderRevisionEntrega(sesion, opts));
  v.querySelectorAll('[data-ir-item]').forEach(b => b.addEventListener('click', () => {
    irA(sesion, Number(b.dataset.irItem));
    guardar(sesion, opts);
    renderPregunta(sesion, opts);
  }));

  // Atajos: escuchan en la sección, así que solo actúan con el foco dentro
  // del quiz. Enter sobre un botón o un enlace es de ese control, y en el
  // mapa del examen las teclas quedan para el mapa.
  v.addEventListener('keydown', e => {
    const accion = accionDeTecla(e, { opciones: botones.length, examen });
    const foco = document.activeElement;
    if (!accion || foco?.closest('.mapa-examen')) return;
    if (e.key === 'Enter' && foco?.closest('button, a, summary')) return;
    let control = null;
    if (accion.tipo === 'opcion') control = botones[accion.i];
    else if (accion.tipo === 'siguiente') control = barra.hidden ? null : btnSig;
    else if (accion.tipo === 'anterior') control = v.querySelector('#anterior');
    else if (accion.tipo === 'marcar') control = v.querySelector('#marcar');
    if (!control || control.disabled) return;
    e.preventDefault();
    porAtajo = true;
    try { control.click(); } finally { porAtajo = false; }
  });

  render(v, tituloPestana(total));
}

function renderRevisionEntrega(sesion, opts) {
  const estado = resumenSesion(sesion);
  const primeraPendiente = sesion.respuestas.findIndex(r => r === null);
  const primeraMarcada = (sesion.marcadas || []).findIndex(Boolean);
  const v = el(`<section>
    <h1>Revisá tu examen</h1>
    <div class="panel revision-entrega">
      <div class="revision-resumen">
        <div><strong>${estado.respondidas}</strong><span>respondidas</span></div>
        <div><strong>${estado.pendientes}</strong><span>pendientes</span></div>
        <div><strong>${estado.marcadas}</strong><span>marcadas</span></div>
      </div>
      ${estado.pendientes ? '<p class="aviso-sugerida">Las pendientes cuentan como incorrectas.</p>' : '<p class="feedback ok"><span aria-hidden="true">✓</span> Todo respondido</p>'}
      <div class="acciones">
        ${primeraPendiente >= 0 ? '<button class="btn" id="ir-pendiente">Ir a pendiente</button>' : ''}
        ${primeraMarcada >= 0 ? '<button class="btn secundario" id="ir-marcada"><span aria-hidden="true">⚑</span> Ir a marcada</button>' : ''}
        <button class="btn secundario" id="volver-item"><span aria-hidden="true">←</span> Volver</button>
        <button class="btn peligro" id="confirmar-entrega">Entregar examen</button>
      </div>
    </div>
  </section>`);
  const volverA = indice => { irA(sesion, indice); guardar(sesion, opts); renderPregunta(sesion, opts); };
  v.querySelector('#ir-pendiente')?.addEventListener('click', () => volverA(primeraPendiente));
  v.querySelector('#ir-marcada')?.addEventListener('click', () => volverA(primeraMarcada));
  v.querySelector('#volver-item').addEventListener('click', () => volverA(sesion.actual));
  v.querySelector('#confirmar-entrega').addEventListener('click', () => {
    if (performance.now() - dibujadoEn < 500) return; // doble toque en «Revisar examen»
    entregar(sesion, opts);
  });
  render(v);
}

// Cierra la sesión una sola vez: historial, mejores, último resultado y
// recién entonces #/resultado, que se puede recargar sin volver a contar.
function entregar(sesion, opts) {
  if (!opts.feedback) marcarTiempo(sesion);
  const r = resultado(sesion);
  const sinResponder = r.detalle.filter(d => d.respuesta === null).length;
  const segundos = Number.isFinite(sesion.tiempo?.ms) ? { segundos: Math.round(sesion.tiempo.ms / 1000) } : {};
  medicion.evento('practica_terminada', {
    ...datosPractica(opts), items: r.total, correctas: r.correctas, porcentaje: r.porcentaje, sin_responder: sinResponder, ...segundos,
  });
  if (opts.tipo === 'examen') {
    medicion.evento('examen_terminado', {
      ...datosPractica(opts), items: r.total, correctas: r.correctas, puntaje: r.porcentaje, aprobado: llegaAlUmbral(r, APROBADO_DESDE),
      aprobado_desde: APROBADO_DESDE, sin_responder: sinResponder, ...segundos,
    });
  }
  descartarSesion();
  // En la práctica cada respuesta ya quedó en el historial; el examen lo
  // alimenta al entregarse (sin los ítems que quedaron sin responder).
  if (!opts.feedback) registrarRespuestas(r.detalle.filter(d => d.respuesta !== null));
  // Los repasos de errores no cuentan como sesiones completadas en la portada.
  if (opts.tipo !== 'errores') guardarResultadoQuiz(opts.tipo || opts.titulo, r.porcentaje);
  resultadoEnMemoria = { sesion, opts };
  resultadoGuardadoOk = guardarUltimoResultado(sesion, opts);
  abrirRuta('#/resultado', true);
}

function renderResultado(sesion, opts) {
  const r = resultado(sesion);
  const desglose = desgloseResultado(r);
  // Un repaso de errores recuerda la sesión de la que salió, para ofrecer
  // otra tanda de ese mismo tipo.
  const base = opts.origen ?? opts;
  const primeros = r.detalle.map(d => d.item); // sin los que volvieron al final
  const armadoNuevo = armadoDe(base, primeros);
  const conIndice = r.detalle.map((d, i) => ({ ...d, n: i + 1 }));
  const errores = conIndice.filter(d => !d.acierto);
  const aciertos = conIndice.filter(d => d.acierto);
  // ✓ y ✗ marcan cada línea además del color.
  const correcta = '<span aria-hidden="true">✓</span> <span class="visualmente-oculto">Correcta: </span>';
  const tarjeta = d => `
        <div class="item-revision ${d.acierto ? 'ok' : 'mal'}">
          <p><strong>${d.n}.</strong> ${escapar(d.item.enunciado)} ${d.acierto ? '<span aria-hidden="true">✓</span><span class="visualmente-oculto">Correcta</span>' : '<span aria-hidden="true">✗</span><span class="visualmente-oculto">Incorrecta</span>'}</p>
          ${d.item.img ? imagenSenal(d.item.img, { clase: 'img-senal-revision', alt: nombreDeSenal(d.item) || d.item.alt || '', perezosa: true }) : ''}
          ${d.respuesta === null ? '<p class="resp-mal">Sin responder</p>'
            : d.acierto ? `<p class="resp-ok">${correcta}${letra(d.respuesta)} — ${escapar(textoOpcion(d.item, d.respuesta))}</p>`
            : `<p><span class="resp-mal-glifo" aria-hidden="true">✗</span> <span class="visualmente-oculto">Tu respuesta: </span><span class="resp-mal">${letra(d.respuesta)} — ${escapar(textoOpcion(d.item, d.respuesta))}</span></p>`}
          ${!d.acierto ? `<p class="resp-ok">${correcta}${letra(d.item.correcta)} — ${escapar(d.item.respuestaLarga || textoOpcion(d.item, d.item.correcta))}</p>` : ''}
          ${explicacionDe(d.item) ? `<p class="nota-fuente">${escapar(explicacionDe(d.item))}</p>` : ''}
        </div>`;
  const { preguntas: dP, senales: dS, categorias } = desglose;
  const v = el(`<section class="${opts.bn ? 'bn' : ''}">
    <div class="panel">
      <div class="resultado-encabezado">
        <h1>Resultado — ${escapar(opts.titulo)}</h1>
        <p class="resultado-nota">${r.porcentaje}%</p>
        <p>${r.correctas} de ${r.total} correctas</p>
        ${!opts.feedback && textoDuracion(sesion.tiempo?.ms) ? `<p class="resultado-tiempo">${icono('reloj')} <span class="visualmente-oculto">Tiempo: </span>${textoDuracion(sesion.tiempo.ms)}</p>` : ''}
        ${r.recuperadas.total ? `<p class="resultado-recuperadas">Recuperaste ${r.recuperadas.ok} de ${r.recuperadas.total}</p>` : ''}
        ${dP.total && dS.total ? `<p class="resultado-desglose">${icono('preguntas')} <span class="visualmente-oculto">Preguntas </span>${dP.ok}/${dP.total} · ${icono('senales')} <span class="visualmente-oculto">Señales </span>${dS.ok}/${dS.total}</p>` : ''}
        ${categorias.length > 1 ? `<p class="resultado-categorias"><span class="visualmente-oculto">Señales por categoría: </span>${categorias.map(c => `${escapar(c.categoria)} ${c.ok}/${c.total}`).join(' · ')}</p>` : ''}
      </div>
      <div class="acciones acciones-centradas">
        ${armadoNuevo ? `<button class="btn" id="nueva">${base.tipo === 'examen' ? 'Nuevo examen' : 'Otra tanda'}</button>` : ''}
        ${opts.tipo !== 'examen' ? '<button class="btn secundario" id="repetir"><span aria-hidden="true">↺</span> Repetir</button>' : ''}
        ${errores.length ? '<button class="btn secundario" id="errores">Repasar errores</button>' : ''}
        <a class="btn secundario" href="#/">Inicio</a>
      </div>
      <p class="aviso-sugerida" id="aviso-carga" role="alert" hidden></p>
    </div>
    <h2>Revisión</h2>
    ${errores.length ? `<div class="resumen-revision">${errores.map(tarjeta).join('')}</div>` : '<p class="feedback ok">Sin errores.</p>'}
    ${aciertos.length ? `<details class="revision-aciertos" ${errores.length ? '' : 'open'}>
      <summary><span aria-hidden="true">✓</span>&nbsp;Correctas (${aciertos.length})</summary>
      <div class="resumen-revision">${aciertos.map(tarjeta).join('')}</div>
    </details>` : ''}
  </section>`);
  vigilarImagenes(v);
  // La sesión ya se borró: si el banco no carga, el resultado queda en
  // pantalla. Repetir y repasar siguen con los ítems guardados. Si mientras
  // tanto hay otra sesión a medias, se avisa antes de pisarla.
  const avisoCarga = v.querySelector('#aviso-carga');
  const acciones = v.querySelector('.acciones');
  let esperando = false;
  const conBanco = async () => {
    if (esperando) return 'fuera'; // otro toque mientras carga: empezaría dos prácticas
    esperando = true;
    avisoCarga.textContent = 'Cargando…';
    avisoCarga.hidden = !!datos;
    const hash = location.hash;
    const listo = await asegurarDatos({ mostrarError: false });
    esperando = false;
    avisoCarga.hidden = true;
    if (listo) return 'ok';
    return location.hash === hash ? 'sin-banco' : 'fuera';
  };
  v.querySelector('#nueva')?.addEventListener('click', async () => {
    const estado = await conBanco();
    if (estado === 'ok') iniciarQuiz(tandaNueva(armadoNuevo), { ...base, armado: armadoNuevo }, acciones);
    else if (estado === 'sin-banco') {
      avisoCarga.textContent = 'No pudimos cargar preguntas nuevas. Revisá tu conexión y volvé a intentarlo.';
      avisoCarga.hidden = false;
    }
  });
  v.querySelector('#repetir')?.addEventListener('click', async () => {
    if (await conBanco() !== 'fuera') iniciarQuiz(barajar(rearmarItems(datos, primeros)), opts, acciones);
  });
  v.querySelector('#errores')?.addEventListener('click', async () => {
    if (await conBanco() === 'fuera') return;
    const errados = r.detalle.filter(d => !d.acierto).map(d => d.item);
    iniciarQuiz(barajar(rearmarItems(datos, errados)), opcionesRepaso(base, armadoNuevo), acciones);
  });
  render(v);
}

// ---------- catálogo ----------

// Filtros y página viven en el hash (con replaceState, que no dispara el
// router): "Practicar" y su "Salir" vuelven a la misma
// búsqueda. El link del nav abre el catálogo sin filtros.
function vistaCatalogo(params = new URLSearchParams()) {
  const senales = senalesTodas(datos);
  const cats = categoriasSenales(datos);
  const POR_PAGINA = 24;
  let pagina = Math.max(1, Number.parseInt(params.get('pag'), 10) || 1);
  let filtradas = senales;
  let esperaContador = null;
  const v = el(`<section>
    <h1>Catálogo de señales</h1>
    <div class="controles-catalogo">
      <label class="visualmente-oculto" for="f-cat">Filtrar por categoría</label>
      <select id="f-cat" aria-label="Filtrar por categoría">
        <option value="">Todas las categorías</option>
        ${cats.map(c => `<option>${escapar(c)}</option>`).join('')}
      </select>
      <input type="search" id="f-q" placeholder="Buscar señal…" aria-label="Buscar señal por nombre">
      <label class="toggle-bn"><input type="checkbox" id="f-bn"> Blanco y negro</label>
    </div>
    <div class="catalogo-resumen"><p class="contador-resultados" id="contador" role="status" tabindex="-1"></p><button class="btn secundario btn-chico" type="button" id="practicar-filtro" aria-label="Practicar estas señales">${icono('senales')} Practicar</button></div>
    <div class="grid-senales" id="grilla"></div>
    <nav class="paginacion" aria-label="Páginas del catálogo">
      <button class="btn secundario btn-flecha" id="pag-ant" aria-label="Página anterior" title="Página anterior"><span aria-hidden="true">←</span></button>
      <span id="pag-estado"></span>
      <button class="btn secundario btn-flecha" id="pag-sig" aria-label="Página siguiente" title="Página siguiente"><span aria-hidden="true">→</span></button>
    </nav>
  </section>`);

  const grilla = v.querySelector('#grilla');
  vigilarImagenes(grilla);
  const contador = v.querySelector('#contador');
  const fCat = v.querySelector('#f-cat');
  const fQ = v.querySelector('#f-q');
  const fBn = v.querySelector('#f-bn');
  const pagAnt = v.querySelector('#pag-ant');
  const pagSig = v.querySelector('#pag-sig');
  const pagEstado = v.querySelector('#pag-estado');

  fCat.value = cats.includes(params.get('cat')) ? params.get('cat') : '';
  fQ.value = params.get('q') || '';
  fBn.checked = params.get('bn') === '1';
  v.classList.toggle('bn', fBn.checked);

  function rutaActual() {
    const estado = {};
    if (fCat.value) estado.cat = fCat.value;
    if (fQ.value.trim()) estado.q = fQ.value.trim();
    if (fBn.checked) estado.bn = '1';
    if (pagina > 1) estado.pag = String(pagina);
    return armarRuta('/catalogo', estado);
  }

  function guardarEnHash() {
    if (leerRuta(location.hash).ruta === '/catalogo') history.replaceState(history.state, '', rutaActual());
  }

  // El contador es la región viva: mientras se escribe, espera 350 ms para
  // no anunciar cada tecla.
  function anunciar(texto, inmediato) {
    clearTimeout(esperaContador);
    if (inmediato) contador.textContent = texto;
    else esperaContador = setTimeout(() => { contador.textContent = texto; }, 350);
  }

  function pintar(inmediato = true) {
    const texto = fQ.value.trim();
    filtradas = buscarSenales(senales, { categoria: fCat.value, texto });
    const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
    pagina = Math.max(1, Math.min(paginas, pagina));
    const inicio = (pagina - 1) * POR_PAGINA;
    const visibles = filtradas.slice(inicio, inicio + POR_PAGINA);
    guardarEnHash();
    anunciar(visibles.length
      ? `${inicio + 1}–${inicio + visibles.length} de ${filtradas.length}`
      : texto ? `No hay señales que coincidan con «${texto}»${fCat.value ? ` en ${fCat.value}` : ''}.` : 'No hay señales con ese filtro.', inmediato);
    pagEstado.innerHTML = `<span class="visualmente-oculto">Página </span>${pagina} / ${paginas}`;
    pagAnt.disabled = pagina === 1;
    pagSig.disabled = pagina === paginas || !filtradas.length;
    v.querySelector('.paginacion').hidden = !filtradas.length;
    v.querySelector('#practicar-filtro').disabled = !filtradas.length;
    if (!filtradas.length) {
      const vacio = el('<div class="estado-vacio"><button class="btn secundario" type="button">Limpiar filtros</button></div>');
      vacio.querySelector('button').addEventListener('click', () => {
        fCat.value = '';
        fQ.value = '';
        pagina = 1;
        pintar();
        fQ.focus();
      });
      grilla.replaceChildren(vacio);
      return;
    }
    grilla.replaceChildren(...visibles.map(s => el(`
      <figure class="tarjeta-senal">
        ${imagenSenal(s.img, { clase: 'img-senal-cat', perezosa: true })}
        <figcaption>${s.descripcion
          ? `<details class="senal-detalle"><summary><span class="senal-nombre">${escapar(s.nombre)}</span><span class="visualmente-oculto">, ver explicación</span></summary><span class="desc">${escapar(s.descripcion)}</span></details>`
          : `<span class="senal-nombre">${escapar(s.nombre)}</span>`}
          ${fCat.value ? '' : `<span class="cat">${escapar(s.categoria)}</span>`}
        </figcaption>
      </figure>`)));
  }

  fBn.addEventListener('change', () => { v.classList.toggle('bn', fBn.checked); guardarEnHash(); });
  fCat.addEventListener('change', () => { pagina = 1; pintar(false); });
  fQ.addEventListener('input', () => { pagina = 1; pintar(false); });
  pagAnt.addEventListener('click', () => { pagina--; pintar(); contador.focus(); });
  pagSig.addEventListener('click', () => { pagina++; pintar(); contador.focus(); });
  v.querySelector('#practicar-filtro').addEventListener('click', () => {
    const armado = { tipo: 'senales', n: 20, modo: 'nombre', ids: filtradas.map(s => s.id) };
    iniciarQuiz(nuevaTanda(datos, armado), { feedback: true, titulo: 'Señales del catálogo', tipo: 'senales', bn: fBn.checked, volver: rutaActual(), armado },
      v.querySelector('.catalogo-resumen'));
  });
  pintar();
  return v;
}

// ---------- router ----------

const rutas = {
  '/': vistaInicio,
  '/preguntas': vistaConfigPreguntas,
  '/senales': vistaConfigSenales,
  '/examen': vistaConfigExamen,
  '/catalogo': vistaCatalogo,
  '/estacionamiento': vistaEstacionamiento,
  '/simulador': vistaSimulador,
};

// ---------- medición anónima ----------

// Sección de la barra a la que pertenece una ruta (la portada aparte). El juego
// manda la suya («juego»): así se ve en PostHog qué se usa del sitio.
function seccionMedida(ruta) {
  if (ruta === '/simulador') return 'estacionamiento';
  return ruta !== '/' && rutas[ruta] ? ruta.slice(1) : 'portada';
}

// Una visita por pantalla ($pageview). La misma ruta seguida (un link a la sección
// en la que ya se está) no se vuelve a contar; los pasos de la teoría y los intentos
// del simulador no cambian de ruta.
let rutaMedida = null;
function medirVista(ruta, seccion) {
  if (ruta === rutaMedida) return;
  rutaMedida = ruta;
  medicion.visita({ ruta, seccion });
}

// «Aprobado» del examen completo, solo para la medición: la pantalla muestra el porcentaje
// y aclara que el criterio depende del municipio. Provisorio, hasta que el dueño diga el de
// su municipio: 75 %, el de la Provincia de Buenos Aires (30 de 40). Cada examen_terminado
// lo lleva en `aprobado_desde`, para poder recalcularlo con `correctas` e `items`.
const APROBADO_DESDE = 75;

// Qué práctica o examen es, sin nada de la persona.
function datosPractica(opts) {
  const armado = opts.armado || {};
  return {
    tipo: opts.tipo, seccion: seccionMedida(seccionDeQuiz(opts)), correccion: !!opts.feedback,
    enfoque: opts.tipo === 'errores' ? 'fallos' : armado.enfoque, modo: armado.modo, bn: !!opts.bn,
  };
}

// Cada navegación tiene su turno: si el hash cambia (o se vuelve a navegar)
// mientras se espera la carga, la navegación vieja no dibuja nada.
let turnoNavegacion = 0;

async function navegar() {
  const turno = ++turnoNavegacion;
  const { ruta, params } = leerRuta(location.hash);
  // El juego vivía en la raíz: los links viejos de sus niveles (#/cochera, #/cochera/como,
  // #/3 y ?n=3, la forma por si un acortador perdía el fragmento) siguen andando y
  // conservan el ?r= del reel. Con la redirección, para el juego la página anterior pasa a ser
  // esta, que no midió nada: le deja, sin parámetros, la página de la que llegó la visita
  // (Instagram, otro sitio o ninguna), o la medición la contaría como llegada desde el propio
  // sitio (referenteDeLlegada en juego/js/principal.js).
  if (esLinkDelJuego(ruta, location.search)) {
    try { sessionStorage.setItem('estacionar:referente', document.referrer.split(/[?#]/)[0]); } catch { /* sin almacenamiento: el juego ve esta */ }
    location.replace(`juego/${location.search}${location.hash}`);
    return;
  }
  marcarNav(ruta);
  if (ruta !== '/simulador') limpiarSimulador();
  if (ruta !== '/estacionamiento') limpiarTeoria();

  // El quiz en curso y el último resultado se dibujan sin esperar el banco.
  // Los dos: lo guardado (quizá desde otra pestaña), salvo que el último
  // guardado de esta haya fallado; entonces, su copia en memoria.
  if (ruta === '/continuar' || ruta === '/resultado') {
    const guardado = ruta === '/continuar' ? sesionParaContinuar(sesionEnMemoria, guardadoOk) : resultadoParaMostrar(resultadoEnMemoria, resultadoGuardadoOk);
    if (!guardado) {
      abrirRuta('#/', true);
      return;
    }
    marcarNav(seccionDeQuiz(guardado.opts));
    medirVista(ruta, seccionMedida(seccionDeQuiz(guardado.opts)));
    if (ruta === '/continuar') {
      if (!guardado.opts.feedback) marcarTiempo(guardado.sesion, Date.now(), { reanudar: true }); // la pausa no cuenta
      sesionEnMemoria = guardado;
      renderPregunta(guardado.sesion, guardado.opts);
      revisarVersion(guardado);
    } else {
      renderResultado(guardado.sesion, guardado.opts);
    }
    return;
  }

  // La portada y el estacionamiento no usan el banco: se dibujan sin esperarlo.
  const vista = rutas[ruta] || vistaInicio;
  medirVista(rutas[ruta] ? ruta : '/', seccionMedida(ruta));
  const necesitaDatos = ![vistaInicio, vistaEstacionamiento, vistaSimulador].includes(vista);
  if (necesitaDatos && !datos) {
    // Lo mismo que muestra index.html al abrir: si no, seguiría a la vista la pantalla anterior.
    render(el('<div class="estado-carga" role="status"><div class="spinner" aria-hidden="true"></div><p>Cargando…</p></div>'));
    try {
      datos = await cargarDatos();
    } catch (err) {
      if (turno === turnoNavegacion) render(vistaError(err));
      return;
    }
    if (turno !== turnoNavegacion) return;
  }
  render(vista(params));
  if (vista === vistaInicio && !datos) precargarDatos(turno);
}

// Desde la portada, el banco se baja en segundo plano: la práctica que se
// elija abre sin esperar y la línea de progreso suma lo que queda para
// repasar. Si falla, la portada sigue igual y la próxima pantalla reintenta.
function precargarDatos(turno) {
  cargarDatos().then(d => {
    datos = d;
    const intro = turno === turnoNavegacion && app.querySelector('.home-intro');
    if (!intro) return;
    const html = lineaProgreso();
    const vieja = intro.querySelector('.home-progreso');
    const nueva = html ? el(html) : null;
    if (!nueva || (vieja && vieja.textContent === nueva.textContent)) return;
    if (!vieja) {
      intro.querySelector('h1').after(nueva);
      return;
    }
    // Solo cambia el tramo de datos ([data-progreso]): el enlace "Último
    // resultado" sigue siendo el mismo nodo y no pierde el foco.
    const tramo = nueva.querySelector('[data-progreso]');
    const previo = vieja.querySelector('[data-progreso]');
    if (!tramo) return;
    if (previo) previo.replaceWith(tramo);
    else vieja.prepend(tramo);
  }).catch(() => { /* sin conexión: la portada no lo necesita */ });
}

window.addEventListener('hashchange', navegar);

// Al volver a ver esta página, la sesión pudo haber seguido en otra: otra pestaña, o la que se
// abrió desde el juego (Atrás devuelve esta tal como quedó). Si cambió, se dibuja la guardada,
// antes de que un toque la pise. No se usa el evento storage: dos pestañas con versiones
// distintas del banco se contestarían sin parar (revisarVersion guarda).
const sinTiempo = g => (g ? JSON.stringify({ ...g.sesion, tiempo: 0 }) : '');
const sesionVigente = () => sinTiempo(sesionParaContinuar(sesionEnMemoria, guardadoOk));
function releerSesion() {
  if (document.hidden || leerRuta(location.hash).ruta !== '/continuar') return;
  if (sesionVigente() !== sinTiempo(sesionEnMemoria)) navegar();
}
window.addEventListener('pageshow', releerSesion);
window.addEventListener('focus', releerSesion);
document.addEventListener('visibilitychange', releerSesion);

// Un link al hash actual no dispara hashchange, así que el navegador no
// re-renderiza: sin esto, el nav no saca de la revisión del examen (que se
// dibuja sobre #/continuar) ni vuelve a dibujar la pantalla actual.
document.addEventListener('click', e => {
  if (e.defaultPrevented) return; // p. ej. el confirm de "Salir" canceló
  const enlace = e.target.closest('a[href^="#/"]');
  if (!enlace) return;
  const destino = enlace.getAttribute('href').replace('#', '') || '/';
  const actual = location.hash.replace('#', '') || '/';
  if (destino === actual) {
    e.preventDefault();
    navegar();
  }
});

// El skip-link no modifica el hash: así no entra en conflicto con el router.
document.querySelector('[data-skip]')?.addEventListener('click', e => {
  e.preventDefault();
  const contenido = document.getElementById('contenido');
  contenido?.focus({ preventScroll: true });
  contenido?.scrollIntoView({ block: 'start' });
});

// ---------- sin conexión ----------

// sw.js guarda la app para abrirla sin conexión. Solo en https o en
// localhost (con file:// no hay service worker); sin soporte, nada cambia.
function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (location.protocol !== 'https:' && !(location.protocol === 'http:' && local)) return;
  const registrar = () => navigator.serviceWorker.register('sw.js').catch(() => { /* con conexión funciona igual */ });
  if (document.readyState === 'complete') registrar();
  else window.addEventListener('load', registrar, { once: true });
}

// Opción del pie: guardar de una vez las señales visibles (las 137 de la app,
// no las 321 de la carpeta) para estudiarlas sin conexión. Se piden a través
// del service worker, que las guarda (caché primero para img/). Se guarda lo
// que pinta la interfaz: X.webp junto a cada X.png o, si el navegador no
// muestra WebP, X.png (soportaWebp, la misma prueba que usa la precarga). Tamaño aproximado del total, según el formato
// (test-offline lo compara con los archivos).
const MB_SENALES = { webp: 0.6, png: 1.9 };
const SIMULTANEAS = 4;

function textoMB(mb) {
  return `${mb.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0MB`;
}

// { ruta, bytes } de la imagen, o null si no llegó. Si todavía no está el
// .webp, el .png.
async function bajarSenal(s, formato) {
  const rutas = formato === 'webp' ? [s.img.replace(/\.png$/, '.webp'), s.img] : [s.img];
  for (const ruta of rutas) {
    try {
      const res = await fetch(ruta);
      if (res.ok) return { ruta, bytes: (await res.blob()).size };
    } catch { /* sin conexión: se prueba la siguiente o se cuenta como faltante */ }
  }
  return null;
}

// Las bajadas que de verdad quedaron en la caché: con el almacenamiento lleno
// (o en navegación privada) fetch responde bien, pero el service worker no
// logra guardar la copia. Lo que falta se mira una vez más al rato, por si el
// service worker todavía la estaba guardando.
async function contarGuardadas(bajadas) {
  const faltantes = async lista => {
    const hallada = await Promise.all(lista.map(b => caches.match(b.ruta, { ignoreSearch: true }).catch(() => null)));
    return lista.filter((b, i) => !hallada[i]);
  };
  let faltan = await faltantes(bajadas);
  if (faltan.length) {
    await new Promise(resolver => setTimeout(resolver, 1000));
    faltan = await faltantes(faltan);
  }
  const guardadas = bajadas.filter(b => !faltan.includes(b));
  return { cantidad: guardadas.length, bytes: guardadas.reduce((n, b) => n + b.bytes, 0) };
}

async function iniciarGuardarSenales() {
  const caja = document.querySelector('[data-guardar-senales]');
  if (!caja || !('serviceWorker' in navigator) || !('caches' in window)) return;
  const boton = caja.querySelector('button');
  const barra = caja.querySelector('progress');
  const estado = caja.querySelector('[role="status"]');
  const formato = await soportaWebp() ? 'webp' : 'png';
  boton.textContent = `Guardar señales sin conexión (≈\u00a0${textoMB(MB_SENALES[formato])})`;
  // Solo cuando el service worker controla la página: si no, no quedarían guardadas.
  const mostrar = () => { caja.hidden = !navigator.serviceWorker.controller; };
  mostrar();
  navigator.serviceWorker.addEventListener('controllerchange', mostrar);

  boton.addEventListener('click', async () => {
    boton.disabled = true;
    estado.textContent = 'Preparando…';
    try {
      if (!datos) datos = await cargarDatos();
    } catch {
      estado.textContent = 'No se pudo: revisá tu conexión y probá de nuevo.';
      boton.disabled = false;
      return;
    }
    pedirPersistencia();
    const senales = senalesTodas(datos);
    let siguiente = 0;
    const bajadas = [];
    barra.max = senales.length;
    barra.value = 0;
    barra.hidden = false;
    estado.textContent = `Guardando ${senales.length} señales…`;
    const trabajar = async () => {
      while (siguiente < senales.length) {
        const bajada = await bajarSenal(senales[siguiente++], formato);
        if (bajada) bajadas.push(bajada);
        barra.value++;
      }
    };
    await Promise.all(Array.from({ length: SIMULTANEAS }, trabajar));
    const guardadas = await contarGuardadas(bajadas);
    medicion.evento('senales_guardadas', { guardadas: guardadas.cantidad, total: senales.length, formato });
    barra.hidden = true;
    boton.disabled = false;
    const peso = textoMB(Math.max(0.1, guardadas.bytes / 1048576));
    estado.textContent = guardadas.cantidad === senales.length
      ? `Listo: ${guardadas.cantidad} señales guardadas (${peso}).`
      : bajadas.length === senales.length
        ? `Se guardaron ${guardadas.cantidad} de ${senales.length}: falta espacio o es navegación privada.`
        : `Se guardaron ${guardadas.cantidad} de ${senales.length}. Revisá tu conexión y tocá de nuevo para completar.`;
  });
}

// Aviso discreto mientras no hay conexión, entre el encabezado y el
// contenido. Con conexión queda vacío (y sin ocupar lugar), así el cambio se
// anuncia al aparecer.
function iniciarAvisoConexion() {
  const aviso = document.createElement('p');
  aviso.className = 'aviso-conexion';
  aviso.setAttribute('role', 'status');
  document.getElementById('contenido')?.before(aviso);
  const actualizar = () => {
    aviso.textContent = navigator.onLine === false ? 'Sin conexión' : '';
  };
  window.addEventListener('online', actualizar);
  window.addEventListener('offline', actualizar);
  actualizar();
}

// Pie: el aviso de la medición anónima es la casilla para apagarla. La elección vale
// para todo el sitio (el juego la muestra en sus ajustes): al volver con «atrás» se
// relee, por si cambió en el juego, y si cambia en otra pestaña se ve en el momento,
// como el tema. Pintarla no guarda nada (no dispara `change`), así que dos pestañas
// no se contestan: por eso acá sirve el evento storage y en la sesión del quiz no.
function iniciarAvisoMedicion() {
  const aviso = document.querySelector('[data-medicion]');
  if (!aviso) return;
  const casilla = aviso.querySelector('input');
  const mostrar = () => { casilla.checked = medicion.activa; };
  mostrar();
  casilla.addEventListener('change', () => medicion.fijarActiva(casilla.checked));
  // Al cambiar de pantalla el pie sube: el segundo toque de un doble toque no cambia la casilla,
  // no abre «ⓘ Información» ni arranca «Guardar señales sin conexión». Va en captura y frena
  // el clic antes de llegar: preventDefault solo no detiene el oyente del botón.
  aviso.closest('.site-footer').addEventListener('click', e => {
    if (performance.now() - dibujadoEn < 500) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  window.addEventListener('pageshow', mostrar);
  window.addEventListener('storage', e => { if (e.key === 'estacionar:medir') mostrar(); });
  aviso.hidden = false;
}

iniciarTema();
window.__appLista = true; // lo mira el aviso de carga de index.html
navegar();
registrarServiceWorker();
iniciarGuardarSenales();
iniciarAvisoConexion();
iniciarAvisoMedicion();
window.addEventListener('appinstalled', () => medicion.evento('app_instalada'));
