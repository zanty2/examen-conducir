// SPA mínima por hash. Vistas: inicio, práctica de preguntas, práctica de
// señales, examen completo y catálogo. La lógica de quiz vive en quiz.js y
// el contenido en data/*.json.
import { el, escapar } from './dom.js';
import { iniciarTema } from './tema.js';
import { cargarDatos, preguntasParaExamen, preguntasParaPractica, senalesTodas, categoriasSenales, muestra, barajar } from './data.js';
import { itemDePregunta, itemDeSenal, crearSesion, responder, resultado, letra, armarExamenCompleto } from './quiz.js';
import { vistaEstacionamiento } from './estacionamiento/teoria.js';
import { vistaSimulador } from './estacionamiento/simulador.js';

const app = document.getElementById('app');
let datos = null;

// ---------- utilidades ----------

function render(nodo) {
  app.replaceChildren(nodo);
  const foco = nodo.querySelector('h1');
  if (foco) { foco.setAttribute('tabindex', '-1'); foco.focus({ preventScroll: false }); }
  window.scrollTo({ top: 0 });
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
  return el(`<div class="estado-error" role="alert">
    <p><strong>No se pudo cargar el contenido.</strong></p>
    <p>${escapar(err.message)}</p>
    <p>Si abriste el archivo directamente (file://), serví la carpeta con un servidor local, por ejemplo:<br><code>python3 -m http.server</code></p>
    <p><button class="btn" onclick="location.reload()">Reintentar</button></p>
  </div>`);
}

// ---------- vistas ----------

function vistaInicio() {
  const nP = preguntasParaPractica(datos).length;
  const nS = senalesTodas(datos).length;
  return el(`<section>
    <h1>¿Qué querés practicar hoy?</h1>
    <p class="subtitulo">Banco de ${nP} preguntas y ${nS} señales de tránsito para practicar.</p>
    <div class="grid-modos">
      <a class="tarjeta-modo" href="#/preguntas">
        <span class="icono" aria-hidden="true">📝</span>
        <h2>Práctica de preguntas</h2>
        <p>Multiple choice con corrección inmediata.</p>
      </a>
      <a class="tarjeta-modo" href="#/senales">
        <span class="icono" aria-hidden="true">🚸</span>
        <h2>Práctica de señales</h2>
        <p>Identificá señales a color o en blanco y negro (solo por su forma).</p>
      </a>
      <a class="tarjeta-modo" href="#/examen">
        <span class="icono" aria-hidden="true">🎓</span>
        <h2>Examen completo</h2>
        <p>Como el examen real: 50 preguntas + 20 señales, corrección al final.</p>
      </a>
      <a class="tarjeta-modo" href="#/catalogo">
        <span class="icono" aria-hidden="true">📖</span>
        <h2>Catálogo de señales</h2>
        <p>Todas las señales por categoría, con modo blanco y negro.</p>
      </a>
      <a class="tarjeta-modo" href="#/estacionamiento">
        <span class="icono" aria-hidden="true">🅿️</span>
        <h2>Estacionamiento</h2>
        <p>Teoría ilustrada y simulador de las tres maniobras: paralelo, 45° y 90°.</p>
      </a>
    </div>
  </section>`);
}

function vistaConfigPreguntas() {
  const total = preguntasParaPractica(datos).length;
  const v = el(`<section>
    <h1>Práctica de preguntas</h1>
    <p class="subtitulo">Corrección inmediata después de cada respuesta.</p>
    <form class="panel" id="cfg">
      <div class="opciones-config">
        <fieldset>
          <legend>Cantidad de preguntas</legend>
          <label><input type="radio" name="n" value="10" checked> 10 preguntas</label>
          <label><input type="radio" name="n" value="25"> 25 preguntas</label>
          <label><input type="radio" name="n" value="50"> 50 preguntas</label>
          <label><input type="radio" name="n" value="${total}"> Todas (${total})</label>
        </fieldset>
      </div>
      <div class="acciones">
        <button class="btn" type="submit">Empezar</button>
        <a class="btn secundario" href="#/">Volver</a>
      </div>
    </form>
  </section>`);
  v.querySelector('#cfg').addEventListener('submit', e => {
    e.preventDefault();
    const n = Number(new FormData(e.target).get('n'));
    const items = muestra(preguntasParaPractica(datos), n).map(itemDePregunta);
    iniciarQuiz(items, { feedback: true, titulo: 'Práctica de preguntas', volver: '#/preguntas' });
  });
  return v;
}

function vistaConfigSenales() {
  const total = senalesTodas(datos).length;
  const v = el(`<section>
    <h1>Práctica de señales</h1>
    <p class="subtitulo">Elegí cómo practicar. El modo blanco y negro sirve para reconocer el tipo de señal solo por su forma.</p>
    <form class="panel" id="cfg">
      <div class="opciones-config">
        <fieldset>
          <legend>Cantidad</legend>
          <label><input type="radio" name="n" value="10" checked> 10 señales</label>
          <label><input type="radio" name="n" value="20"> 20 señales</label>
          <label><input type="radio" name="n" value="40"> 40 señales</label>
        </fieldset>
        <fieldset>
          <legend>Tipo de pregunta</legend>
          <label><input type="radio" name="modo" value="nombre" checked> ¿Qué indica la señal?</label>
          <label><input type="radio" name="modo" value="categoria"> ¿Qué tipo de señal es? (por forma)</label>
        </fieldset>
        <fieldset>
          <legend>Colores</legend>
          <label><input type="radio" name="color" value="color" checked> A color</label>
          <label><input type="radio" name="color" value="bn"> Blanco y negro</label>
        </fieldset>
        <fieldset>
          <legend>Categorías (${total} señales)</legend>
          ${categoriasSenales(datos).map(c => `<label><input type="checkbox" name="cat" value="${escapar(c)}" checked> ${escapar(c)}</label>`).join('')}
        </fieldset>
      </div>
      <div class="acciones">
        <button class="btn" type="submit">Empezar</button>
        <a class="btn secundario" href="#/">Volver</a>
      </div>
    </form>
  </section>`);
  v.querySelector('#cfg').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const n = Number(fd.get('n'));
    const modo = fd.get('modo');
    const bn = fd.get('color') === 'bn';
    const cats = fd.getAll('cat');
    const todas = senalesTodas(datos);
    const pool = todas.filter(s => cats.includes(s.categoria));
    if (!pool.length) {
      alert('Elegí al menos una categoría.');
      return;
    }
    const items = muestra(pool, Math.min(n, pool.length)).map(s => itemDeSenal(s, todas, modo));
    iniciarQuiz(items, { feedback: true, titulo: 'Práctica de señales', bn, volver: '#/senales' });
  });
  return v;
}

function vistaConfigExamen() {
  const v = el(`<section>
    <h1>Examen completo</h1>
    <p class="subtitulo">70 ítems sin corrección hasta el final, como el examen real: 50 preguntas y 20 señales.</p>
    <form class="panel" id="cfg">
      <div class="opciones-config">
        <fieldset>
          <legend>Orden</legend>
          <label><input type="radio" name="orden" value="final" checked> Como el examen real: 50 preguntas y las 20 señales al final</label>
          <label><input type="radio" name="orden" value="mezclado"> Señales entreveradas entre las preguntas</label>
        </fieldset>
        <fieldset>
          <legend>Señales</legend>
          <label><input type="radio" name="color" value="color" checked> A color</label>
          <label><input type="radio" name="color" value="bn"> Blanco y negro</label>
        </fieldset>
      </div>
      <div class="acciones">
        <button class="btn" type="submit">Empezar examen</button>
        <a class="btn secundario" href="#/">Volver</a>
      </div>
    </form>
  </section>`);
  v.querySelector('#cfg').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const bn = fd.get('color') === 'bn';
    const banco = preguntasParaExamen(datos);
    const todas = senalesTodas(datos);
    const items = armarExamenCompleto(banco, todas, todas, {
      mezclado: fd.get('orden') === 'mezclado',
    });
    iniciarQuiz(items, { feedback: false, titulo: 'Examen completo', bn, volver: '#/examen' });
  });
  return v;
}

// ---------- quiz ----------

function iniciarQuiz(items, opts) {
  if (!items.length) {
    render(el(`<div class="estado-vacio"><p>No hay contenido disponible para esta selección.</p><p><a class="btn" href="${opts.volver}">Volver</a></p></div>`));
    return;
  }
  const sesion = crearSesion(items);
  renderPregunta(sesion, opts);
}

function renderPregunta(sesion, opts) {
  const item = sesion.items[sesion.actual];
  const n = sesion.actual + 1;
  const total = sesion.items.length;
  const esUltima = n === total;
  const v = el(`<section class="${opts.bn ? 'bn' : ''}">
    <div class="quiz-progreso">
      <span>Ítem ${n} de ${total}</span>
      <div class="barra" role="progressbar" aria-valuenow="${n}" aria-valuemin="1" aria-valuemax="${total}" aria-label="Progreso"><div style="width:${(n / total) * 100}%"></div></div>
      <span class="badge ${item.tipo === 'senal' ? 'senal' : 'pregunta'}">${item.tipo === 'senal' ? 'Señal' : 'Pregunta'}</span>
    </div>
    <div class="panel">
      <h1 class="enunciado">${escapar(item.enunciado)}</h1>
      ${item.img ? `<img class="img-senal-quiz" src="${escapar(item.img)}" alt="${escapar(item.alt || '')}">` : ''}
      <ul class="lista-opciones" role="list">
        ${item.opciones.map((op, i) => `<li><button type="button" class="opcion" data-i="${i}"><span class="letra" aria-hidden="true">${letra(i)}</span><span>${escapar(op)}</span></button></li>`).join('')}
      </ul>
      <div id="feedback"></div>
      <div class="acciones">
        <button class="btn" id="siguiente" hidden>${esUltima ? 'Ver resultado' : 'Siguiente'}</button>
        <a class="btn secundario" href="${opts.volver}" id="salir">Salir</a>
      </div>
    </div>
  </section>`);

  const botones = [...v.querySelectorAll('.opcion')];
  const btnSig = v.querySelector('#siguiente');
  const fb = v.querySelector('#feedback');
  const montadoEn = performance.now();

  botones.forEach(b => b.addEventListener('click', () => {
    // Evita respuestas fantasma: el click que montó la vista puede volver a
    // dispararse sobre la opción que quedó en la misma posición.
    if (performance.now() - montadoEn < 300) return;
    const i = Number(b.dataset.i);
    responder(sesion, i);
    if (opts.feedback) {
      // práctica: se corrige al instante y la respuesta queda fija
      botones.forEach(x => { x.disabled = true; });
      const ok = i === item.correcta;
      botones[item.correcta].classList.add('correcta');
      if (!ok) b.classList.add('incorrecta');
      fb.append(el(`<div class="feedback ${ok ? 'ok' : 'mal'}" role="status">
        <p>${ok ? '✔ ¡Correcta!' : `✘ Incorrecta. La respuesta es: ${letra(item.correcta)} — ${escapar(item.respuestaLarga || item.opciones[item.correcta])}`}</p>
      </div>`));
    } else {
      // examen: se puede cambiar de opción hasta pasar al siguiente ítem
      botones.forEach(x => x.classList.remove('elegida'));
      b.classList.add('elegida');
    }
    if (btnSig.hidden) {
      btnSig.hidden = false;
      btnSig.focus();
    }
  }));

  btnSig.addEventListener('click', () => {
    if (sesion.actual + 1 < sesion.items.length) {
      sesion.actual++;
      renderPregunta(sesion, opts);
    } else {
      renderResultado(sesion, opts);
    }
  });

  v.querySelector('#salir').addEventListener('click', e => {
    if (!confirm('¿Salir? Se perderá el progreso de esta sesión.')) e.preventDefault();
  });

  render(v);
}

function renderResultado(sesion, opts) {
  const r = resultado(sesion);
  const clase = r.porcentaje >= 80 ? 'ok' : r.porcentaje >= 60 ? 'regular' : 'mal';
  const v = el(`<section class="${opts.bn ? 'bn' : ''}">
    <div class="panel">
      <div class="resultado-encabezado">
        <h1>Resultado — ${escapar(opts.titulo)}</h1>
        <p class="resultado-nota ${clase}">${r.porcentaje}%</p>
        <p>${r.correctas} de ${r.total} correctas</p>
        <p class="nota-fuente">El criterio de aprobación depende de tu municipio; consultalo antes de rendir.</p>
      </div>
      <div class="acciones" style="justify-content:center">
        <button class="btn" id="denuevo">Practicar de nuevo</button>
        ${r.detalle.some(d => !d.acierto) ? '<button class="btn secundario" id="errores">Repasar solo mis errores</button>' : ''}
        <a class="btn secundario" href="#/">Inicio</a>
      </div>
    </div>
    <h2>Revisión</h2>
    <div class="resumen-revision">
      ${r.detalle.map((d, i) => `
        <div class="item-revision ${d.acierto ? 'ok' : 'mal'}">
          <p><strong>${i + 1}.</strong> ${escapar(d.item.enunciado)} ${d.acierto ? '✔' : '✘'}</p>
          ${d.item.img ? `<img src="${escapar(d.item.img)}" alt="${escapar(d.item.alt || '')}">` : ''}
          ${d.respuesta === null ? '<p class="resp-mal">Sin responder</p>'
            : d.acierto ? `<p class="resp-ok">${letra(d.respuesta)} — ${escapar(d.item.opciones[d.respuesta])}</p>`
            : `<p><span class="resp-mal">${letra(d.respuesta)} — ${escapar(d.item.opciones[d.respuesta])}</span></p>`}
          ${!d.acierto ? `<p class="resp-ok">Correcta: ${letra(d.item.correcta)} — ${escapar(d.item.respuestaLarga || d.item.opciones[d.item.correcta])}</p>` : ''}
        </div>`).join('')}
    </div>
  </section>`);
  v.querySelector('#denuevo').addEventListener('click', () => {
    const barajados = barajar(sesion.items);
    iniciarQuiz(barajados, opts);
  });
  const btnErr = v.querySelector('#errores');
  if (btnErr) btnErr.addEventListener('click', () => {
    const errados = r.detalle.filter(d => !d.acierto).map(d => d.item);
    iniciarQuiz(barajar(errados), { ...opts, feedback: true, titulo: opts.titulo + ' — repaso de errores' });
  });
  render(v);
}

// ---------- catálogo ----------

function vistaCatalogo() {
  const senales = senalesTodas(datos);
  const cats = categoriasSenales(datos);
  const v = el(`<section>
    <h1>Catálogo de señales</h1>
    <p class="subtitulo">Buscá y filtrá todas las señales por categoría.</p>
    <div class="controles-catalogo">
      <label class="visually-hidden" for="f-cat">Filtrar por categoría</label>
      <select id="f-cat" aria-label="Filtrar por categoría">
        <option value="">Todas las categorías</option>
        ${cats.map(c => `<option>${escapar(c)}</option>`).join('')}
      </select>
      <input type="search" id="f-q" placeholder="Buscar señal…" aria-label="Buscar señal por nombre">
      <label class="toggle-bn"><input type="checkbox" id="f-bn"> Blanco y negro</label>
    </div>
    <p class="contador-resultados" id="contador" role="status"></p>
    <div class="grid-senales" id="grilla"></div>
  </section>`);

  const grilla = v.querySelector('#grilla');
  const contador = v.querySelector('#contador');
  const fCat = v.querySelector('#f-cat');
  const fQ = v.querySelector('#f-q');
  const fBn = v.querySelector('#f-bn');

  function normalizar(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function pintar() {
    const cat = fCat.value;
    const q = normalizar(fQ.value.trim());
    const visibles = senales.filter(s =>
      (!cat || s.categoria === cat) && (!q || normalizar(s.nombre).includes(q)));
    contador.textContent = visibles.length
      ? `${visibles.length} señal${visibles.length !== 1 ? 'es' : ''}`
      : '';
    if (!visibles.length) {
      grilla.replaceChildren(el('<div class="estado-vacio"><p>No se encontraron señales con ese filtro.</p></div>'));
      return;
    }
    grilla.replaceChildren(...visibles.map(s => el(`
      <figure class="tarjeta-senal">
        <img class="img-senal-cat" src="${escapar(s.img)}" alt="Señal: ${escapar(s.nombre)}" loading="lazy">
        <figcaption>${escapar(s.nombre)}
          <span class="cat">${escapar(s.categoria)}</span>
          ${s.descripcion ? `<span class="desc">${escapar(s.descripcion)}</span>` : ''}
        </figcaption>
      </figure>`)));
  }

  fBn.addEventListener('change', () => v.classList.toggle('bn', fBn.checked));
  fCat.addEventListener('change', pintar);
  fQ.addEventListener('input', pintar);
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

async function navegar() {
  const ruta = location.hash.replace('#', '') || '/';
  marcarNav(ruta);
  if (!datos) {
    try {
      datos = await cargarDatos();
    } catch (err) {
      render(vistaError(err));
      return;
    }
  }
  const vista = rutas[ruta] || vistaInicio;
  render(vista());
}

window.addEventListener('hashchange', navegar);

// Un link al hash actual no dispara hashchange, así que el navegador no
// re-renderiza: sin esto, "Salir" (o el nav) no sacan al usuario del quiz,
// porque el quiz se muestra sobre la misma ruta desde la que se inició.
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

iniciarTema();
navegar();
