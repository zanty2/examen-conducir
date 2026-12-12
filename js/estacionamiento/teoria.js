// Sección teórica de estacionamiento. Los textos salen de los datos y cada
// referencia visual se pinta con el mismo escenario, física y renderer Canvas
// que después usa la práctica interactiva.

import { el, escapar } from '../dom.js';
import { cargarParking, guardarPasoParking } from '../progreso.js';
import { ESCENARIOS } from './escenarios.js';
import { fotogramasGuia } from './fotogramas-guia.js';
import { crearPintor, pintarEscena } from './dibujo.js';
import { icono } from '../iconos.js';
import { leerRuta } from '../ruta.js';

let datosCache = null;
let cargaPendiente = null;
let instanciaPreviews = null;

// Una sola descarga en curso; si falla no queda guardada, así Reintentar
// vuelve a pedir el archivo sin recargar la página.
function cargarTeoria() {
  if (datosCache) return Promise.resolve(datosCache);
  if (!cargaPendiente) cargaPendiente = (async () => {
    const limite = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(15000) : undefined;
    const res = await fetch('data/estacionamiento.json', { cache: 'no-cache', signal: limite });
    if (!res.ok) throw new Error(`No se pudo cargar estacionamiento.json (HTTP ${res.status})`);
    datosCache = await res.json();
    return datosCache;
  })().finally(() => { cargaPendiente = null; });
  return cargaPendiente;
}

function destruirPreviews() {
  if (instanciaPreviews) {
    instanciaPreviews.destruir();
    instanciaPreviews = null;
  }
  document.body.classList.remove('teo-activa');
}

export function limpiarTeoria() {
  destruirPreviews();
}

export function cantidadPasosIlustrados(tipo) {
  const esc = ESCENARIOS[tipo];
  return esc ? fotogramasGuia(esc).length : 0;
}

// Si el texto visible es una abreviatura ("Marcha R"), el lector de pantalla
// recibe el texto real oculto: un aria-label sobre un span no se lee.
export function chip(texto, etiqueta = texto) {
  if (etiqueta === texto) return `<span class="teo-chip">${escapar(texto)}</span>`;
  return `<span class="teo-chip"><span aria-hidden="true">${escapar(texto)}</span><span class="visualmente-oculto">${escapar(etiqueta)}</span></span>`;
}

// El chip del volante lleva el mismo ícono del HUD en lugar de la palabra;
// "Volante:" queda para el lector de pantalla. chip() no cambia.
function chipVolante(valor) {
  return `<span class="teo-chip teo-chip-volante"><img src="img/volante-96.png" alt="" width="18" height="18"><span class="visualmente-oculto">Volante: </span>${escapar(valor)}</span>`;
}

function marchaAccesible(marcha) {
  return ({ D: 'avance', R: 'marcha atrás', 'D/R': 'avance o marcha atrás' })[marcha] || marcha;
}

function figuraSimulador(tipo, paso, indice) {
  const descripcion = `Vista del paso ${indice + 1}: ${paso.referencia}`;
  return `<figure class="teo-sim-preview" data-preview data-tipo-preview="${tipo.id}" data-paso-preview="${indice}"
                  aria-label="${escapar(descripcion)}">
    <div class="teo-sim-preview-lienzo">
      <canvas aria-hidden="true"></canvas>
    </div>
  </figure>`;
}

// El guiado arranca desde la pose con la que empieza el paso (índice 0…n-1).
function enlacePracticarPaso(tipo, sufijoSentido, indice) {
  return `#/simulador?ejercicio=${tipo}&modo=guiado${sufijoSentido}&iniciar=1&paso=${indice + 1}`;
}

function seccionTipo(tipo, sufijoSentido) {
  return `
    <div class="teo-resumen">
      <p class="teo-cuando">${escapar(tipo.cuando)}</p>
      <details><summary>Antes de empezar y seguridad</summary>
        <ul class="teo-lista">${tipo.preparacion.map(p => `<li>${escapar(p)}</li>`).join('')}</ul>
      </details>
    </div>

    <div class="teo-stepper" data-stepper="${tipo.id}">
      <div class="teo-stepper-encabezado">
        <p class="teo-paso-contador visualmente-oculto" id="teo-contador-${tipo.id}">Paso <strong data-paso-actual>1</strong> de ${tipo.pasos.length}</p>
        <p class="visualmente-oculto" aria-live="polite" data-paso-anuncio></p>
        <div class="teo-indicadores" role="group" aria-label="Elegir paso">
          ${tipo.pasos.map((p, i) => `<button type="button" data-ir-paso="${i}" aria-label="Paso ${i + 1}: ${escapar(p.titulo)}" ${i === 0 ? 'aria-current="step"' : ''}>${i + 1}</button>`).join('')}
        </div>
      </div>

      ${tipo.pasos.map((p, i) => `<article class="teo-paso" data-paso="${i}" ${i ? 'hidden' : ''}>
        <div class="teo-paso-visual">${figuraSimulador(tipo, p, i)}</div>
        <div class="teo-paso-texto">
          <h2 tabindex="-1" aria-describedby="teo-contador-${tipo.id}">${escapar(p.titulo)}</h2>
          <div class="teo-chips">${chip('Marcha ' + p.marcha, 'Marcha: ' + marchaAccesible(p.marcha))} ${chipVolante(p.volante)}</div>
          <p class="teo-instruccion">${escapar(p.texto)}</p>
          <p class="teo-referencia"><strong>Qué mirar:</strong> ${escapar(p.referencia)}</p>
        </div>
      </article>`).join('')}

      <div class="teo-stepper-acciones">
        <button type="button" class="btn secundario btn-flecha" data-paso-anterior disabled aria-label="Paso anterior" title="Paso anterior"><span aria-hidden="true">←</span></button>
        <a class="btn teo-practicar" href="#/simulador?ejercicio=${tipo.id}&modo=guiado${sufijoSentido}&iniciar=1"><span aria-hidden="true">▶︎</span> Practicar</a>
        <a class="btn secundario teo-practicar-paso" data-practicar-paso aria-describedby="teo-contador-${tipo.id}" hidden
           href="${enlacePracticarPaso(tipo.id, sufijoSentido, 0)}"><span aria-hidden="true">▶︎</span> Paso <span data-practicar-numero>1</span><span class="visualmente-oculto">: practicar solo este paso</span></a>
        <button type="button" class="btn btn-flecha" data-paso-siguiente aria-label="Paso siguiente" title="Paso siguiente"><span aria-hidden="true">→</span></button>
      </div>
    </div>

    <div class="teo-apoyos">
      <details>
        <summary>${icono('aviso')} Errores frecuentes</summary>
        <div class="teo-errores">${tipo.errores.map(e => `<div class="teo-error">
          <p class="teo-error-titulo">${escapar(e.error)}</p><p>${escapar(e.correccion)}</p>
        </div>`).join('')}</div>
      </details>
      ${tipo.variante ? `<details><summary>${escapar(tipo.variante.titulo)}</summary>
        <ol class="teo-lista">${tipo.variante.pasos.map(p => `<li>${escapar(p)}</li>`).join('')}</ol>
      </details>` : ''}
    </div>`;
}

// Al cambiar de paso, el fotograma nuevo puede quedar arriba de la vista o
// tapado por el encabezado y las pestañas pegajosas: se lo trae debajo de ellos.
// Solo tapa lo que está pegado: en pantallas bajas encabezado y pestañas se
// van con el scroll (position: static) y no cuentan. Va con scrollTo y no con
// scrollIntoView, que al margen calculado acá le sumaría el scroll-padding del
// html (el lugar que las barras fijas le reservan al foco del teclado).
function mostrarFotograma(figura) {
  if (!figura) return;
  const pegada = elem => !!elem && ['sticky', 'fixed'].includes(getComputedStyle(elem).position);
  const header = document.querySelector('.site-header');
  const tabs = figura.closest('#teo-contenido')?.querySelector('.teo-tabs');
  let tapa = 0;
  if (pegada(header)) tapa = Math.max(0, header.getBoundingClientRect().bottom);
  if (pegada(tabs)) tapa = Math.max(tapa, tabs.getBoundingClientRect().bottom);
  const nav = header?.querySelector('nav');
  const pie = nav && getComputedStyle(nav).position === 'fixed' ? nav.offsetHeight : 0;
  const r = figura.getBoundingClientRect();
  if (r.top >= tapa && r.bottom <= window.innerHeight - pie) return;
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: Math.max(0, window.scrollY + r.top - Math.round(tapa) - 8), behavior: reducido ? 'auto' : 'smooth' });
}

function crearGestorPreviews(raiz) {
  const pintores = new WeakMap();
  let activo = true;

  function esVisible(preview) {
    const paso = preview.closest('[data-paso]');
    const panel = preview.closest('[role="tabpanel"]');
    return activo && preview.isConnected && !paso?.hidden && !panel?.hidden
      && preview.querySelector('canvas')?.clientWidth > 1;
  }

  function pintar(preview) {
    if (!esVisible(preview)) return;
    try {
      const esc = ESCENARIOS[preview.dataset.tipoPreview];
      const fotograma = fotogramasGuia(esc)[Number(preview.dataset.pasoPreview)];
      const canvas = preview.querySelector('canvas');
      let pintor = pintores.get(canvas);
      if (!pintor) {
        pintor = crearPintor(canvas, esc.mundo);
        pintores.set(canvas, pintor);
      } else {
        pintor.redimensionar();
      }

      // Al concluir el primer paso el auto real ya ocupa exactamente la silueta
      // fantasma; ocultarla evita un doble borde sin cambiar ninguna geometría.
      const guiaDibujo = { ...fotograma.guiaDibujo };
      delete guiaDibujo.fantasma;
      pintarEscena(pintor, esc, {
        est: fotograma.est,
        ayudas: true,
        guiaDibujo,
        marcaVisible: false,
        prediccion: false,
        sentidoPrediccion: fotograma.sentidoPrediccion,
        distancias: [],
        completada: fotograma.completada,
        // por dónde pasó el eje trasero desde el inicio hasta este paso
        trazos: [{ puntos: fotograma.recorrido, token: 'sim-guia' }],
      });
    } catch (err) {
      const lienzo = preview.querySelector('.teo-sim-preview-lienzo');
      lienzo.replaceChildren(el('<p class="teo-preview-error" role="alert">No se pudo mostrar este fotograma.</p>'));
      console.error(err);
    }
  }

  function solicitar(preview) {
    if (!preview) return;
    requestAnimationFrame(() => pintar(preview));
  }

  function pintarVisibles() {
    for (const preview of raiz.querySelectorAll('[data-preview]')) solicitar(preview);
  }

  const wrappers = [...raiz.querySelectorAll('.teo-sim-preview-lienzo')];
  let resizeObserver = null;
  const onResize = () => pintarVisibles();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(entradas => {
      for (const entrada of entradas) solicitar(entrada.target.closest('[data-preview]'));
    });
    wrappers.forEach(w => resizeObserver.observe(w));
  }
  window.addEventListener('resize', onResize);

  const onTema = () => pintarVisibles();
  const observadorTema = new MutationObserver(onTema);
  observadorTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  const mediaTema = window.matchMedia('(prefers-color-scheme: dark)');
  mediaTema.addEventListener?.('change', onTema);

  return {
    solicitar,
    pintarVisibles,
    destruir() {
      activo = false;
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onResize);
      observadorTema.disconnect();
      mediaTema.removeEventListener?.('change', onTema);
    },
  };
}

export function vistaEstacionamiento(params = new URLSearchParams()) {
  destruirPreviews();
  document.body.classList.add('teo-activa');
  // quien viene practicando hacia la izquierda vuelve a la práctica igual
  const sufijoSentido = params.get('sentido') === 'izq' ? '&sentido=izq' : '';
  const v = el(`<section class="teo-pagina">
    <h1>Estacionar</h1>
    <div id="teo-contenido">
      <div class="estado-carga" role="status"><div class="spinner" aria-hidden="true"></div><p>Cargando…</p></div>
    </div>
  </section>`);

  const carga = v.querySelector('#teo-contenido .estado-carga');

  function mostrarContenido(datos) {
    // Si ya se pidió otra sección y su hashchange todavía no llegó, la guía no la pisa con
    // su dirección (actualizarUrl usa replaceState): la sección nueva se abre enseguida.
    if (!v.isConnected || leerRuta(location.hash).ruta !== '/estacionamiento') return;
    const cont = v.querySelector('#teo-contenido');
    const guardado = cargarParking();
    const tipoPedido = datos.tipos.some(t => t.id === params.get('tipo')) ? params.get('tipo') : null;
    const tipoInicial = tipoPedido || 'paralelo';
    cont.innerHTML = `
      <div class="teo-tabs" role="tablist" aria-label="Tipo de estacionamiento">
        ${datos.tipos.map(t => `
          <button type="button" role="tab" id="teo-tab-${t.id}" aria-controls="teo-panel-${t.id}"
                  aria-selected="${t.id === tipoInicial}" ${t.id === tipoInicial ? '' : 'tabindex="-1"'}>${escapar(t.titulo)}</button>`).join('')}
      </div>
      <div class="teo-preview-leyenda teo-leyenda-global" role="group" aria-label="Leyenda de las imágenes">
        <span><i class="propio" aria-hidden="true"></i>Tu auto</span>
        <span><i class="ajeno" aria-hidden="true"></i>Otros autos</span>
        <span><i class="objetivo" aria-hidden="true"></i>Espacio</span>
        <span><i class="marca" aria-hidden="true"></i>Línea amarilla</span>
        <span><i class="recorrido" aria-hidden="true"></i>Recorrido del eje trasero</span>
      </div>
      ${datos.tipos.map(t => `
        <div class="panel teo-cuerpo" id="teo-panel-${t.id}" role="tabpanel"
             aria-labelledby="teo-tab-${t.id}" ${t.id === tipoInicial ? '' : 'hidden'}>
          ${seccionTipo(t, sufijoSentido)}
        </div>`).join('')}`;

    let gestor = null;
    const tabs = [...cont.querySelectorAll('[role="tab"]')];
    function pasoActivo(panel) {
      return Number(panel.querySelector('.teo-paso:not([hidden])')?.dataset.paso || 0);
    }
    function actualizarUrl(tipo, paso) {
      history.replaceState(null, '', `#/estacionamiento?tipo=${tipo}&paso=${paso + 1}${sufijoSentido}`);
    }
    function activarTab(tab, enfocar = false) {
      for (const t of tabs) {
        const activa = t === tab;
        t.setAttribute('aria-selected', String(activa));
        t.tabIndex = activa ? 0 : -1;
        cont.querySelector('#' + t.getAttribute('aria-controls')).hidden = !activa;
      }
      const panel = cont.querySelector('#' + tab.getAttribute('aria-controls'));
      actualizarUrl(tab.id.replace('teo-tab-', ''), pasoActivo(panel));
      gestor?.solicitar(panel.querySelector('.teo-paso:not([hidden]) [data-preview]'));
      if (enfocar) tab.focus();
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => activarTab(tab));
      tab.addEventListener('keydown', e => {
        let destino = null;
        if (e.key === 'ArrowRight') destino = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') destino = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') destino = tabs[0];
        if (e.key === 'End') destino = tabs[tabs.length - 1];
        if (destino) { e.preventDefault(); activarTab(destino, true); }
      });
    });

    for (const stepper of cont.querySelectorAll('[data-stepper]')) {
      const tipo = stepper.dataset.stepper;
      const pasos = [...stepper.querySelectorAll('[data-paso]')];
      const indicadores = [...stepper.querySelectorAll('[data-ir-paso]')];
      const anterior = stepper.querySelector('[data-paso-anterior]');
      const siguiente = stepper.querySelector('[data-paso-siguiente]');
      const contador = stepper.querySelector('[data-paso-actual]');
      const anuncio = stepper.querySelector('[data-paso-anuncio]');
      const practicarPaso = stepper.querySelector('[data-practicar-paso]');
      const numeroPractica = practicarPaso.querySelector('[data-practicar-numero]');

      // Un solo anuncio por cambio: con las flechas el foco va al título del
      // paso (que lleva "Paso N de M" como descripción); con los números el
      // foco se queda en el botón y lo dice la región viva.
      function activarPaso(indice, enfocar = false, mostrar = false, anunciar = false) {
        indice = Math.max(0, Math.min(pasos.length - 1, indice));
        pasos.forEach((p, i) => { p.hidden = i !== indice; });
        indicadores.forEach((b, i) => i === indice ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
        contador.textContent = String(indice + 1);
        anterior.disabled = indice === 0;
        siguiente.disabled = indice === pasos.length - 1;
        guardarPasoParking(tipo, indice);
        practicarPaso.setAttribute('href', enlacePracticarPaso(tipo, sufijoSentido, indice));
        numeroPractica.textContent = String(indice + 1);
        // en el paso 1 lleva al mismo lugar que "Practicar"; en el último del
        // oblicuo y del perpendicular el auto ya arranca estacionado
        practicarPaso.hidden = indice === 0 || (tipo !== 'paralelo' && indice === pasos.length - 1);
        const tab = cont.querySelector(`#teo-tab-${tipo}`);
        if (tab?.getAttribute('aria-selected') === 'true') actualizarUrl(tipo, indice);
        gestor?.solicitar(pasos[indice].querySelector('[data-preview]'));
        if (mostrar) mostrarFotograma(pasos[indice].querySelector('[data-preview]'));
        if (enfocar) {
          anuncio.textContent = '';
          pasos[indice].querySelector('h2')?.focus({ preventScroll: true });
        } else if (anunciar) {
          anuncio.textContent = `Paso ${indice + 1} de ${pasos.length}: ${pasos[indice].querySelector('h2')?.textContent || ''}`;
        }
      }
      indicadores.forEach((b, i) => b.addEventListener('click', () => activarPaso(i, false, true, true)));
      anterior.addEventListener('click', () => activarPaso(pasoActivo(stepper) - 1, true, true));
      siguiente.addEventListener('click', () => activarPaso(pasoActivo(stepper) + 1, true, true));

      // Solo un entero, como en pasoPedido() del simulador: con paso=2.5 no quedaba ningún
      // paso a la vista y se guardaba 1.5.
      const n = Number(params.get('paso'));
      const pedido = tipo === tipoInicial && Number.isInteger(n) && n > 0 ? n - 1 : null;
      const inicial = pedido ?? Number(guardado.pasos?.[tipo] || 0);
      activarPaso(inicial);
    }

    gestor = crearGestorPreviews(cont);
    instanciaPreviews = gestor;
    gestor.pintarVisibles();
  }

  function mostrarError(err, reintento) {
    if (!v.isConnected) return;
    const aviso = el(`<div class="estado-error" role="alert">
      <p><strong>No pudimos cargar la guía.</strong> Revisá tu conexión.</p>
      <p><button type="button" class="btn"><span aria-hidden="true">↺</span> Reintentar</button></p>
      <details><summary>Detalle técnico</summary><p>${escapar(err?.message || String(err))}</p></details>
    </div>`);
    const boton = aviso.querySelector('button');
    boton.addEventListener('click', () => cargar(true));
    v.querySelector('#teo-contenido').replaceChildren(aviso);
    // quien tocó Reintentar sigue sobre el botón si vuelve a fallar
    if (reintento) boton.focus();
  }

  function cargar(reintento = false) {
    if (reintento) v.querySelector('#teo-contenido').replaceChildren(carga);
    cargarTeoria().then(datos => {
      mostrarContenido(datos);
      // el botón Reintentar desapareció: el foco pasa a la pestaña activa
      // salvo que la persona ya lo haya llevado a otro lado
      const sinFoco = !document.activeElement || document.activeElement === document.body;
      if (reintento && sinFoco) v.querySelector('#teo-contenido [role="tab"][aria-selected="true"]')?.focus();
    }).catch(err => mostrarError(err, reintento));
  }
  cargar();

  return v;
}
