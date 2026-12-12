// Arranque, rutas, pantallas y bucle del juego.

import { NIVELES, nivelDeRuta, nivelPorClave, rutaDe } from './niveles.js';
import { crearPartida, objetivoCumplido } from './partida.js';
import { MANEJO, holgura, rectAuto } from './fisica.js';
import { crearPintor } from './dibujo.js';
import { crearEntrada } from './entrada.js';
import { crearSonido } from './sonido.js';
import { AJUSTES_INICIALES, cargarAjustes, guardarAjustes, cargarMejores, registrarResultado } from './almacen.js';
import { cuadroEn, hayDemostracion, prepararDemostracion, pasoDeGuia } from './demostracion.js';
import { entornoDelNavegador, iniciarMedicion } from '../../js/medicion.js';
// Del sitio «Sacá el registro»: los íconos de línea y el modo claro / oscuro.
import { icono } from '../../js/iconos.js';
import { iniciarTema } from '../../js/tema.js';

const $ = s => document.querySelector(s);
const VISTA = $('meta[name="viewport"]').content;
const NOMBRE_JUEGO = '¿Cómo salís de esta?';   // el juego (y la serie de reels)
const MARCA = 'Sacá el registro';              // el sitio: sacaelregistro.com.ar
const MOSTRAR_FPS = new URLSearchParams(location.search).has('fps');

const manejo = { ...MANEJO };
let ajustes = cargarAjustes();
let pintor, entrada, sonido;
let nivel = null;
let partida = null;
let ctrl = { deltaObjetivo: 0, velObjetivo: 0, velVolante: 1 };
let acumulador = 0;
let ultimoT = 0;
let sentidoGuia = 1;
let inicioNivel = 0;
let avisoVisible = false;
let avisoHasta = 0;
let ultimoHud = 0;
let fps = { cuadros: 0, desde: 0, valor: 0 };
let repeticion = null;   // { poses, desde, fin }
let horizontal = false;  // diseño acostado (celular girado o forzado)
let girado = false;      // horizontal forzado con el celular parado (giro por CSS)
let demo = null;         // «Ver cómo se hace» en curso: { datos, t, pausado, terminado, paso }
let guia = null;         // práctica con el recorrido marcado: { datos, paso }
let franja = null;       // con qué se eligió el lado de la franja del paso: { poses, medida }
let intentoGuiado = false; // el intento en curso tuvo la guía: no cuenta como récord
const demostraciones = new Map();   // se calculan una vez por nivel
let medicion;            // eventos anónimos de uso (../../js/medicion.js, la de todo el sitio)
let origenNivel = 'link';  // cómo se llega al próximo nivel que se abre: link | menu | siguiente | navegacion
let estadisticas = null;   // del nivel abierto, para la medición: { intentos, toques }
let puntoPanel = null;     // lo que el panel no tiene que tapar: dónde tocó o dónde quedó el auto
let panelDesde = -Infinity;   // cuándo se empieza a ver el panel
let mensajeMenu = '';      // para la próxima vez que se muestre el menú
let abrioAjustes = null;   // el botón que abrió Ajustes: al cerrar, el foco vuelve a él

// Botón del medio de «Ver cómo se hace»: pausa, seguir o ver de nuevo.
const ICONOS = { pausa: icono('pausa'), seguir: icono('reproducir'), otraVez: icono('reiniciar') };

function aplicarManejo() {
  manejo.vMaxAdelante = ajustes.vMaxKmh / 3.6;
  manejo.vMaxAtras = manejo.vMaxAdelante * (MANEJO.vMaxAtras / MANEJO.vMaxAdelante);
}

function vibrar(patron) {
  try { if (navigator.vibrate) navigator.vibrate(patron); } catch (e) { /* no soportado */ }
}

function anunciar(texto) {
  const v = $('#vivo');
  v.textContent = '';
  setTimeout(() => { v.textContent = texto; }, 30);
}

/* ------------------------------ medidas ------------------------------ */

// Orientación: si el navegador está acostado, diseño horizontal. Si está
// parado pero el jugador eligió «Horizontal», se gira todo por CSS (sirve con
// la rotación bloqueada y en navegadores internos que no giran).
function medir() {
  const ancho = window.innerWidth, alto = window.innerHeight;
  const raiz = document.documentElement.style;
  raiz.setProperty('--alto', `${alto}px`);
  raiz.setProperty('--ancho', `${ancho}px`);
  const acostado = ancho > alto;
  girado = ajustes.pantalla === 'horizontal' && !acostado;
  horizontal = acostado || girado;
  document.body.classList.toggle('horizontal', horizontal);
  document.body.classList.toggle('girado', girado);
  // Compacto: el celular acostado (poco alto) o el horizontal forzado. El menú
  // va sin el encabezado del sitio y entra entero, sin desplazar.
  document.body.classList.toggle('compacto', girado || (acostado && alto <= 500));
  entrada.fijarGiro(girado);
  actualizarBotonesGirar(acostado);
  const escena = $('#escena');
  if (!escena || $('#app').hidden) return;
  pintor.ajustar(escena.clientWidth, escena.clientHeight, horizontal);
  ubicarPanel();
  // Si giró (o se forzó el horizontal) con la franja abierta, vuelve a elegir el lado: en pausa o en
  // «La idea» no pasa por mostrarPaso().
  if ((demo || guia) && franja && franja.medida !== medidaFranja()) ubicarFranja(franja.poses);
}

// Con el navegador ya acostado no hay nada que forzar: el botón se esconde.
function actualizarBotonesGirar(acostado) {
  const texto = girado ? 'Volver a vertical' : 'Jugar en horizontal';
  const b = $('#b-girar');
  b.hidden = acostado && !girado;
  b.setAttribute('aria-label', texto);
  b.title = texto;
  b.classList.toggle('activo', girado);
  const m = $('#b-girar-menu');
  m.hidden = acostado && !girado;
  m.querySelector('.texto-girar').textContent = texto;
}

function alternarHorizontal() {
  ajustes.pantalla = ajustes.pantalla === 'horizontal' ? 'auto' : 'horizontal';
  guardarAjustes(ajustes);
  medir();
  if (!$('#hoja-ajustes').hidden) {
    $(`#hoja-ajustes input[name="pantalla"][value="${ajustes.pantalla}"]`).checked = true;
  }
}

// Con dos dedos se agrandan el menú y Ajustes, como el resto del sitio. Manejando no: el
// nivel quedaría con los botones afuera, y ni el lienzo ni los controles dejan achicarlo.
// El maximum-scale devuelve a su tamaño lo que ya estaba agrandado.
function permitirAgrandar(si) {
  $('meta[name="viewport"]').content = si ? VISTA : `${VISTA}, maximum-scale=1, user-scalable=no`;
}

/* ------------------------------- rutas ------------------------------- */

// `#/cochera/como` abre el nivel directo en «Ver cómo se hace» (sirve para
// mandar el link de la solución, por ejemplo desde un reel).
function enrutar() {
  const cambia = !$('#menu').hidden || !$('#app').hidden;
  const n = nivelDeRuta(location.hash, location.search);
  if (n) {
    abrirNivel(n);
    if (/\/como\/?$/.test(location.hash)) empezarDemostracion('link');
  } else {
    mostrarMenu(mensajeMenu);
    mensajeMenu = '';
  }
  // Lo que tenía el foco quedó oculto: pasa a la pantalla nueva (en la carga no se toca).
  if (cambia) $(n ? '#lienzo' : '#menu h1').focus({ preventScroll: true });
}

// La pantalla que se ve, para la medición: la que dibuja enrutar() («#/3» y «?n=3», los links
// viejos, son «/cochera»; lo que no es un nivel, el menú).
function rutaDelJuego() {
  const n = nivelDeRuta(location.hash, location.search);
  return n ? `${rutaDe(n).slice(1)}${/\/como\/?$/.test(location.hash) ? '/como' : ''}` : '/';
}

function orientacionActual() {
  return girado ? 'forzado' : horizontal ? 'horizontal' : 'vertical';
}

function mostrarMenu(mensaje = '') {
  if (repeticion) { repeticion = null; document.body.classList.remove('repitiendo'); $('#fin-repeticion').hidden = true; }
  limpiarDemostracion();
  cerrarAjustes();
  nivel = null;
  partida = null;
  entrada.soltar();
  permitirAgrandar(true);
  $('#app').hidden = true;
  document.body.classList.remove('jugando');
  $('#menu').hidden = false;
  document.title = `${NOMBRE_JUEGO} · ${MARCA}`;
  const mejores = cargarMejores();
  const lista = $('#lista-niveles');
  lista.innerHTML = '';
  for (const n of NIVELES) {
    const m = mejores[n.id];
    const li = document.createElement('li');
    // Como las filas de la portada del sitio: el número va en el recuadro del ícono.
    li.innerHTML = `
      <a class="home-fila" href="${rutaDe(n)}">
        <span class="home-fila-icono nivel-numero">${n.numero}</span>
        <span class="home-fila-texto">
          <strong>${n.nombre}</strong>
          <span>${n.situacion}</span>
          <span class="home-meta">${m ? `${icono('trofeo')} <span class="visualmente-oculto">Tu mejor: </span>${m.movimientos} mov. · ${formatoTiempo(m.tiempo)}` : `Mínimo: ${n.par} mov.`}</span>
        </span>
        <span class="flecha" aria-hidden="true">→</span>
      </a>`;
    lista.appendChild(li);
  }
  $('#menu-mensaje').textContent = mensaje;
  $('#menu-mensaje').hidden = !mensaje;
  if (mensaje) anunciar(mensaje);
}

function abrirNivel(n) {
  if (repeticion) { repeticion = null; document.body.classList.remove('repitiendo'); $('#fin-repeticion').hidden = true; }
  limpiarDemostracion();
  $('#menu').hidden = true;
  $('#app').hidden = false;
  // Jugando, el juego ocupa la pantalla entera: sin el encabezado ni la barra del sitio.
  document.body.classList.add('jugando');
  document.body.dataset.suelo = n.decorado.suelo;   // dónde van los carteles (juego.css)
  window.scrollTo(0, 0);
  cerrarAjustes();
  nivel = n;
  permitirAgrandar(false);
  partida = crearPartida(n, { manejo });
  medir();
  pintor.fijarNivel(n);
  entrada.soltar();
  entrada.sincronizar(partida.est.delta);
  sentidoGuia = 1;
  inicioNivel = performance.now();
  $('#titulo-nivel').textContent = `${n.numero} · ${n.nombre}`;
  $('#lienzo').setAttribute('aria-label', `${n.nombre}. ${n.situacion} ${n.meta}`);
  document.title = `${n.nombre} · ${NOMBRE_JUEGO}`;
  ocultarPanel();
  mostrarAviso();
  actualizarHud(true);
  estadisticas = { intentos: 1, toques: 0 };
  medicion.evento('nivel_abierto', { nivel: n.id, desde: origenNivel, orientacion: orientacionActual() });
  origenNivel = 'navegacion';
}

/* ------------------------------ carteles ------------------------------ */

function mostrarAviso() {
  const a = $('#aviso');
  a.innerHTML = `<span>${nivel.situacion}</span><span class="aviso-meta">${icono('objetivo')}<span>${nivel.meta}</span></span>`;
  a.hidden = false;
  avisoVisible = true;
  avisoHasta = 0;
}

function ocultarAviso() {
  if (!avisoVisible) return;
  avisoVisible = false;
  $('#aviso').hidden = true;
}

function nombreObstaculo(o) {
  if (o.nombre) return o.nombre;
  if (o.tipo === 'cordon') return 'el cordón';
  if (o.tipo === 'columna') return 'la columna';
  if (o.tipo === 'pared') return 'la pared';
  if (o.modelo === 'pickup' || o.modelo === 'suv') return 'la camioneta';
  if (o.modelo === 'utilitario') return 'el utilitario';
  return 'el auto';
}

function formatoTiempo(s) {
  return s < 60 ? `${s.toFixed(1).replace('.', ',')} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function mostrarPanel(html, clase, punto) {
  const p = $('#panel');
  p.className = `panel ${clase}`;
  p.innerHTML = html;
  p.hidden = false;
  p.scrollTop = 0;   // el navegador recuerda cuánto se había desplazado el panel anterior
  puntoPanel = punto;
  // El de victoria llega con demora (`panel-demora`, en juego.css): el Espacio es del freno hasta 0,8 s
  // después de que se lo ve, no de que se abrió, o activaría un botón que todavía no se ve.
  panelDesde = performance.now() + (parseFloat(getComputedStyle(p).animationDelay) || 0) * 1000;
  // Ya llegado, deja de ser `panel-demora`: si no, al girar el celular la píldora del tiempo esperaría otra
  // vez los 0,9 s para irse de abajo de la franja (juego.css), con el panel ya a la vista.
  p.onanimationend = e => { if (e.target === p) p.classList.remove('panel-demora'); };
  ubicarPanel();
  const primero = p.querySelector('.panel-botones button');
  setTimeout(() => primero.focus({ preventScroll: true }), 50);
}

// El panel va en la parte de la escena opuesta a lo que hay que ver: arriba o abajo y, acostado, el de
// victoria (alto y angosto) a la izquierda o a la derecha. Ese mide dos tercios de la escena: si el auto
// quedó al medio (el portón, el lugar justo), lo tapa de los dos lados. Por eso prueba el costado opuesto,
// el otro y una franja arriba o abajo, como la del choque, y se queda con la primera que menos tapa el
// auto y, a la par, el lugar. Oculto no se mide: al volver a mostrarlo se ubica de nuevo.
function ubicarPanel() {
  const p = $('#panel'), escena = $('#escena');
  if (!puntoPanel || p.hidden) return;
  const q = pintor.aPantalla(puntoPanel.x, puntoPanel.y);
  const izquierda = q.x > escena.clientWidth * 0.5, arriba = q.y > escena.clientHeight * 0.5;
  const poner = ([enFranja, izq, arr]) => {
    p.classList.toggle('panel-franja', enFranja);
    p.classList.toggle('panel-izquierda', izq);
    p.classList.toggle('panel-arriba', arr);
  };
  if (!horizontal || !p.classList.contains('panel-gano')) { poner([false, false, arriba]); return; }
  const auto = rectAuto(partida.est), lugar = { ...nivel.objetivo.zona, ang: 0 };
  let mejor = null;
  for (const donde of [[false, izquierda, false], [false, !izquierda, false], [true, false, arriba], [true, false, !arriba]]) {
    poner(donde);
    const c = cajaEnEscena(p), tapa = parteBajo(c, auto) + parteBajo(c, lugar) / 100;
    if (!mejor || tapa < mejor.tapa) mejor = { tapa, donde };
    if (!tapa) break;
  }
  poner(mejor.donde);
}

// Lo que ocupa `el` en la escena, en px y con su `transform`: al costado, el panel va centrado con translateY.
function cajaEnEscena(el) {
  const e = $('#escena'), afuera = el.offsetParent !== e, m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
  return { x: el.offsetLeft + m.e - (afuera ? e.offsetLeft : 0), y: el.offsetTop + m.f - (afuera ? e.offsetTop : 0), ancho: el.offsetWidth, alto: el.offsetHeight };
}

// Del rectángulo `r` del mundo, la parte que queda debajo de `caja` (de 0 a 1, con 72 puntos).
function parteBajo(caja, r) {
  let n = 0;
  for (let i = 0; i < 72; i++) {
    const u = ((i % 12 + 0.5) / 12 - 0.5) * r.largo, v = (((i / 12 | 0) + 0.5) / 6 - 0.5) * r.ancho;
    const q = pintor.aPantalla(r.cx + u * Math.cos(r.ang) - v * Math.sin(r.ang), r.cy + u * Math.sin(r.ang) + v * Math.cos(r.ang));
    if (q.x > caja.x && q.x < caja.x + caja.ancho && q.y > caja.y && q.y < caja.y + caja.alto) n++;
  }
  return n / 72;
}

function ocultarPanel() {
  const p = $('#panel');
  if (p.contains(document.activeElement)) $('#lienzo').focus({ preventScroll: true });   // si no, el foco se pierde
  p.hidden = true;
}

function alTocar() {
  entrada.soltar();
  ocultarAviso();
  sonido.toque();
  vibrar(70);
  if (estadisticas) estadisticas.toques++;
  const nombre = nombreObstaculo(partida.contacto.obstaculo);
  mostrarPanel(`
    <p class="panel-titulo">¡Tocaste ${nombre}!</p>
    <div class="panel-botones panel-botones-fila">
      <button type="button" class="btn" data-accion="reiniciar">${icono('reiniciar')} De nuevo</button>
      <button type="button" class="btn secundario" data-accion="deshacer" aria-label="Volver a la última parada">${icono('deshacer')} Última parada</button>
      ${hayDemostracion(nivel) ? `<button type="button" class="btn secundario boton-ancho" data-accion="como">${icono('pista')} Ver cómo se hace</button>` : ''}
    </div>`, 'panel-toque', partida.contacto.punto);
  anunciar(`Tocaste ${nombre}.`);
}

function alGanar() {
  entrada.soltar();
  ocultarAviso();
  sonido.gano();
  vibrar([25, 50, 25]);
  const r = partida.resultado;
  const titulo = nivel.objetivo.tipo === 'salir' ? '¡Saliste!' : '¡Estacionado!';
  const cerca = r.holguraMin < 0.3 && isFinite(r.holguraMin)
    ? `<p class="panel-dato">Pasaste a <strong>${Math.max(0, Math.round(r.holguraMin * 100))} cm</strong> de tocar.</p>` : '';
  const deshacer = r.deshechos
    ? ` · ${icono('deshacer')} ${r.deshechos}<span class="visualmente-oculto"> ${r.deshechos === 1 ? 'vuelta' : 'vueltas'} a la última parada</span>` : '';
  const ultimo = nivel.numero === NIVELES.length;
  let datos, botones;
  let record = false;
  if (intentoGuiado) {
    // Con la guía no hay récord ni reto: lo que falta es hacerlo sin ayuda.
    datos = '<p class="panel-dato">Lo hiciste con la guía. ¿Te sale sin ayuda?</p>';
    botones = `
      <button type="button" class="btn" data-accion="sinGuia"><span aria-hidden="true">▶︎</span> Ahora sin la guía</button>
      <button type="button" class="btn secundario" data-accion="reiniciar">${icono('reiniciar')} Otra vez</button>
      <button type="button" class="btn secundario" data-accion="repeticion">${icono('repeticion')} Repetición</button>
      <button type="button" class="btn secundario boton-ancho" data-accion="siguiente">${ultimo ? `${icono('niveles')} Niveles` : 'Siguiente nivel <span class="flecha-sig" aria-hidden="true">→</span>'}</button>`;
  } else {
    const previo = cargarMejores()[nivel.id];
    record = registrarResultado(nivel.id, r);
    const mejor = record
      ? (previo ? `<p class="panel-dato panel-record">${icono('trofeo')} Nuevo récord</p>` : '')
      : `<p class="panel-dato">Tu mejor: ${previo.movimientos} mov. · ${formatoTiempo(previo.tiempo)}</p>`;
    const verComo = hayDemostracion(nivel) ? ' <button type="button" class="enlace" data-accion="como">Ver cómo</button>' : '';
    const reto = r.movimientos > nivel.par
      ? `<p class="panel-dato">Se puede en <strong>${nivel.par}</strong>. ¿Te animás?${verComo}</p>`
      : `<p class="panel-dato">Lo hiciste en el mínimo que encontramos.</p>`;
    datos = reto + mejor;
    botones = `
      <button type="button" class="btn" data-accion="siguiente">${ultimo ? '<span aria-hidden="true">←</span> Volver a los niveles' : 'Siguiente nivel <span class="flecha-sig" aria-hidden="true">→</span>'}</button>
      <button type="button" class="btn secundario" data-accion="reiniciar">${icono('reiniciar')} Otra vez</button>
      <button type="button" class="btn secundario" data-accion="repeticion">${icono('repeticion')} Repetición</button>
      <button type="button" class="btn secundario boton-ancho" data-accion="compartir">${icono('compartir')} Compartir</button>`;
  }
  mostrarPanel(`
    <p class="panel-titulo">${titulo}</p>
    <p class="panel-stats"><strong>${r.movimientos}</strong> mov. · ${formatoTiempo(r.tiempo)}${deshacer}</p>
    ${cerca}${datos}
    <div class="panel-botones">${botones}
    </div>`, 'panel-gano panel-demora', { x: partida.est.x, y: partida.est.y });
  anunciar(`${titulo} ${r.movimientos} movimientos${intentoGuiado ? ', con la guía' : ''}.`);
  medicion.evento('nivel_ganado', {
    nivel: nivel.id, movimientos: r.movimientos, par: nivel.par,
    segundos: Math.round(r.tiempo), deshechos: r.deshechos || 0, con_guia: intentoGuiado, record,
    intentos: estadisticas ? estadisticas.intentos : 1, toques: estadisticas ? estadisticas.toques : 0,
    orientacion: orientacionActual(),
  });
}

/* ------------------------------ acciones ------------------------------ */

function accion(nombre) {
  if (nombre === 'menu') { if (nivel) location.hash = '#/'; return; }
  if (!partida) return;
  if (nombre === 'reiniciar') {
    if (estadisticas && (partida.movimientos > 0 || partida.estado !== 'jugando')) estadisticas.intentos++;
    partida.reiniciar();
    intentoGuiado = !!guia;
    entrada.soltar();
    entrada.sincronizar(partida.est.delta);
    sentidoGuia = 1;
    ocultarPanel();
    acumulador = 0;
    actualizarHud(true);
  } else if (nombre === 'deshacer') {
    if (partida.deshacer()) {
      entrada.soltar();
      entrada.sincronizar(partida.est.delta);
      ocultarPanel();
      actualizarHud(true);
    }
  } else if (nombre === 'siguiente') {
    if (partida.estado !== 'ganado') return;
    const i = NIVELES.indexOf(nivel);
    if (i + 1 < NIVELES.length) { origenNivel = 'siguiente'; location.hash = rutaDe(NIVELES[i + 1]); }
    else {
      // Los reels llevan directo a un nivel: ganar el último no es haberlos terminado.
      const mejores = cargarMejores();
      if (NIVELES.every(n => mejores[n.id])) mensajeMenu = '¡Terminaste todos los niveles!';
      location.hash = '#/';
    }
  } else if (nombre === 'compartir') {
    compartir();
  } else if (nombre === 'repeticion') {
    empezarRepeticion();
  } else if (nombre === 'como') {
    empezarDemostracion(partida.estado === 'tocado' ? 'toque' : partida.estado === 'ganado' ? 'victoria' : 'boton');
  } else if (nombre === 'sinGuia') {
    terminarGuia();
    accion('reiniciar');
  }
}

/* ------------------------- ver cómo se hace y guía ------------------------- */

// La maniobra guardada del nivel, manejada por el motor del juego y mostrada
// con el volante y el pedal moviéndose, el recorrido en el piso y un texto por
// movimiento. «Probalo vos» reinicia el nivel con el recorrido marcado.
function empezarDemostracion(desde = 'boton') {
  if (!nivel || repeticion || !hayDemostracion(nivel)) return;
  let datos = demostraciones.get(nivel.id);
  if (!datos) { datos = prepararDemostracion(nivel); demostraciones.set(nivel.id, datos); }
  if (!datos || !datos.gana) return;
  entrada.soltar();
  ocultarPanel();
  ocultarAviso();
  cerrarAjustes();
  guia = null;
  franja = null;
  demo = { datos, t: 0, pausado: false, terminado: false, paso: -1, parte: -1 };
  document.body.classList.remove('guiando');
  document.body.classList.add('demostrando');
  $('#demo-texto').hidden = false;
  $('#demo-cerrar').setAttribute('aria-label', 'Cerrar «Ver cómo se hace»');
  actualizarBarraDemo();
  medir();
  // El botón que la abrió quedó oculto. Abierta con el link no había foco, y en la carga no se toca.
  if (document.activeElement !== document.body) $('#lienzo').focus({ preventScroll: true });
  medicion.evento('demostracion_abierta', { nivel: nivel.id, desde, orientacion: orientacionActual() });
}

function terminarDemostracion(practicar) {
  if (!demo) return;
  const datos = demo.datos;
  const vio = Math.round(100 * Math.min(1, demo.t / datos.duracion));
  demo = null;
  document.body.classList.remove('demostrando');
  if (/\/como\/?$/.test(location.hash)) history.replaceState(null, '', rutaDe(nivel));
  accion('reiniciar');
  if (practicar) {
    guia = { datos, paso: -1 };
    intentoGuiado = true;
    document.body.classList.add('guiando');
    $('#demo-cerrar').setAttribute('aria-label', 'Sacar la guía');
    medicion.evento('guia_iniciada', { nivel: nivel.id, vio_demostracion: vio });
  } else {
    $('#demo-texto').hidden = true;
  }
  medir();
  $('#lienzo').focus({ preventScroll: true });   // el botón que la cerró quedó oculto
}

function terminarGuia() {
  guia = null;
  document.body.classList.remove('guiando');
  $('#demo-texto').hidden = true;
  medir();
  $('#lienzo').focus({ preventScroll: true });
}

function limpiarDemostracion() {
  demo = null;
  guia = null;
  franja = null;
  intentoGuiado = false;
  document.body.classList.remove('demostrando', 'guiando');
  $('#demo-texto').hidden = true;
}

// Texto del paso: «PASO 2 DE 6», qué hacer (con la parte en curso resaltada) y hasta dónde.
function mostrarPaso(datos, k, parte = -1) {
  const paso = datos.pasos[k];
  if (parte <= 0) $('#demo-texto').scrollTop = 0;   // paso nuevo (parte 0; en la guía, −1): la franja que no entra vuelve al título
  $('#demo-paso').textContent = `Paso ${k + 1} de ${datos.pasos.length}`;
  const ins = $('#demo-instruccion');
  ins.textContent = '';
  const sentido = document.createElement('strong');
  sentido.textContent = `${paso.sentido} · `;
  ins.appendChild(sentido);
  paso.partes.forEach((texto, i) => {
    if (i) ins.appendChild(document.createTextNode(' → '));
    const s = document.createElement('span');
    s.className = i === parte ? 'demo-parte activa' : 'demo-parte';
    s.textContent = texto;
    ins.appendChild(s);
  });
  $('#demo-hasta').textContent = paso.hasta;
  ubicarFranja(datos.cuadros.slice(paso.desde, paso.parada + 1));
  $('#demo-vivo').textContent = paso.texto;
  medir();   // según el texto, la franja cambia de alto y con ella la escena
}

// La orientación y la escena con que se eligió el lado de la franja: si cambian, medir() la reubica.
function medidaFranja() {
  const e = $('#escena');
  return `${horizontal} ${e.clientWidth} ${e.clientHeight}`;
}

// Acostado, la franja va sobre la escena: arriba, salvo que abajo tape menos del auto en este
// paso y del lugar adonde va. Se mide con lo que ocupa de verdad, que cambia con el texto, la
// letra y el nivel (en la cochera va siempre abajo y más angosta: juego.css).
function ubicarFranja(poses) {
  const f = $('#demo-texto');
  franja = { poses, medida: medidaFranja() };
  if (!horizontal) { f.classList.remove('demo-abajo'); return; }
  const tapa = abajo => {
    f.classList.toggle('demo-abajo', abajo);
    const c = cajaEnEscena(f);
    return Math.max(parteBajo(c, { ...nivel.objetivo.zona, ang: 0 }), ...poses.map(p => parteBajo(c, rectAuto(p))));
  };
  const arriba = tapa(false);
  f.classList.toggle('demo-abajo', tapa(true) < arriba);
}

function mostrarFinDemo() {
  $('#demo-paso').textContent = 'La idea';
  $('#demo-instruccion').textContent = nivel.idea;
  $('#demo-hasta').textContent = '';
  $('#demo-vivo').textContent = `La idea: ${nivel.idea} Tocá «Probalo vos» para intentarlo con el recorrido marcado.`;
  medir();
}

function actualizarBarraDemo() {
  const b = $('#demo-barra [data-demo="pausa"]');
  const estado = demo.terminado ? 'otraVez' : demo.pausado ? 'seguir' : 'pausa';
  if (b.dataset.icono !== estado) {
    b.dataset.icono = estado;
    b.innerHTML = ICONOS[estado];
    const texto = estado === 'otraVez' ? 'Ver de nuevo' : estado === 'seguir' ? 'Seguir' : 'Pausa';
    b.setAttribute('aria-label', texto);
    b.title = texto;
  }
  $('#demo-barra [data-demo="practicar"]').classList.toggle('destacado', demo.terminado);
}

function cuadroDemo() {
  return cuadroEn(demo.datos, demo.t);
}

function alternarPausaDemo() {
  if (demo.terminado) Object.assign(demo, { t: 0, terminado: false, pausado: false, paso: -1 });
  else demo.pausado = !demo.pausado;
  actualizarBarraDemo();
}

// «Paso anterior» vuelve al principio del paso (o al anterior si recién empezaba); «Paso siguiente» va al siguiente.
function saltarPasoDemo(sentido) {
  const datos = demo.datos;
  const n = datos.pasos.length;
  const k = demo.terminado ? n : datos.cuadros[cuadroDemo()].mov;
  if (sentido < 0) {
    const inicio = k < n ? datos.pasos[k].desde * datos.dt : datos.duracion;
    const destino = Math.max(0, Math.min(n - 1, demo.t - inicio > 1 ? k : k - 1));
    demo.t = datos.pasos[destino].desde * datos.dt;
  } else {
    demo.t = k + 1 < n ? datos.pasos[k + 1].desde * datos.dt : datos.duracion;
  }
  demo.terminado = demo.t >= datos.duracion;
  demo.paso = -1;
  actualizarBarraDemo();
}

function pintarDemostracion(dt) {
  const d = demo;
  const datos = d.datos;
  if (!d.pausado && !d.terminado) {
    d.t = Math.min(datos.duracion, d.t + dt);
    if (d.t >= datos.duracion) { d.terminado = true; d.paso = -1; actualizarBarraDemo(); }
  }
  const i = cuadroDemo();
  const c = datos.cuadros[i];
  const ant = datos.cuadros[Math.max(0, i - 1)];
  if (d.terminado) {
    if (d.paso !== -2) { d.paso = -2; mostrarFinDemo(); }
  } else {
    const parte = datos.pasos[c.mov].parteDeTramo[c.tramo];
    if (c.mov !== d.paso || parte !== d.parte) { d.paso = c.mov; d.parte = parte; mostrarPaso(datos, c.mov, parte); }
  }
  const h = holgura(c, partida.mundo);
  sonido.sensor(h.d, Math.abs(c.v) > 0.02 && !d.pausado);
  pintor.pintar({
    partida: { est: c, estado: 'jugando', contacto: null, cumple: objetivoCumplido(c, nivel), quieto: datos.cuadroGanado >= 0 && i >= datos.cuadroGanado ? 0.5 : 0 },
    guias: false, sentidoGuia: c.v < 0 ? -1 : 1, holgura: h, destello: 0,
    freno: Math.abs(c.v) < Math.abs(ant.v) - 1e-6, reversa: c.v < -0.02 || c.pedal < 0,
    ruta: { pasos: datos.pasos, actual: d.terminado ? datos.pasos.length - 1 : c.mov },
  });
  entrada.actualizarVisual(c, { pedal: c.pedal, giro: Math.sign(c.delta - ant.delta) });
}

/* ------------------------------ repetición ------------------------------ */

// Repite el intento ganado (sin lo deshecho) en pantalla completa, sin HUD ni
// controles, a velocidad real: para grabar la pantalla y armar un reel.
function empezarRepeticion() {
  if (!partida || partida.estado !== 'ganado') return;
  entrada.soltar();
  repeticion = { poses: partida.recorrido.slice(), desde: 0, fin: 0 };
  document.body.classList.add('repitiendo');
  ocultarPanel();
  $('#fin-repeticion').hidden = true;
  medir();
}

function terminarRepeticion() {
  if (!repeticion) return;
  repeticion = null;
  document.body.classList.remove('repitiendo');
  $('#fin-repeticion').hidden = true;
  medir();
  alGanarDeNuevo();
}

function alGanarDeNuevo() {
  // Vuelve a mostrar el panel de victoria sin registrar otra vez el resultado.
  const panel = $('#panel');
  panel.classList.remove('panel-demora');
  panel.hidden = false;
  ubicarPanel();   // oculto no se ubica, y durante la repetición el celular pudo girar
  panel.querySelector('[data-accion="repeticion"]').focus({ preventScroll: true });
}

function pintarRepeticion(t) {
  const r = repeticion;
  if (!r.desde) r.desde = t + 400;          // medio segundo quieto antes de arrancar
  const i = Math.max(0, Math.min(r.poses.length - 1, Math.floor((t - r.desde) / 1000 / manejo.dt)));
  const est = r.poses[i];
  const vista = {
    est,
    estado: 'jugando',
    contacto: null,
    cumple: objetivoCumplido(est, nivel),
    quieto: i === r.poses.length - 1 ? 0.5 : 0,
  };
  const anterior = r.poses[Math.max(0, i - 1)];
  pintor.pintar({
    partida: vista, guias: false, sentidoGuia: est.v < 0 ? -1 : 1,
    holgura: holgura(est, partida.mundo), destello: 0,
    freno: Math.abs(est.v) < Math.abs(anterior.v) - 1e-6, reversa: est.v < -0.02,
  });
  if (i === r.poses.length - 1) {
    if (!r.fin) r.fin = t;
    else if (t - r.fin > 1500) $('#fin-repeticion').hidden = false;
  }
}

let ultimoCompartir = -Infinity;   // cuándo se atendió el último «Compartir»
async function compartir() {
  // El segundo de un doble toque no copia ni cuenta otro «compartido»: el botón sigue ahí y la guarda de los
  // toques seguidos lo deja pasar. Esperar a que termine el primero no alcanza: copiar tarda menos que el dedo.
  if (performance.now() - ultimoCompartir < 1000) return;
  ultimoCompartir = performance.now();
  const r = partida.resultado;
  const url = new URL(`${nivel.id}/?r=compartido`, location.href.split('#')[0]).href;   // ver entrarPorPaginaDeNivel()
  const texto = r
    ? `Resolví «${nivel.nombre}» en ${r.movimientos} movimientos. ¿Vos en cuántos?`
    : `¿Cómo salís de esta? «${nivel.nombre}»`;
  const medirCompartido = via => medicion.evento('compartido', { nivel: nivel.id, ganado: !!r, via });
  try {
    if (navigator.share) { await navigator.share({ title: NOMBRE_JUEGO, text: texto, url }); medirCompartido('nativo'); return; }
    await navigator.clipboard.writeText(`${texto} ${url}`);
    aviso('Link copiado');
    medirCompartido('portapapeles');
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    aviso(url);
  }
}

function aviso(texto) {
  const t = $('#tostada'), p = $('#panel');
  t.textContent = texto;
  // Acostado, la franja de victoria de abajo (ubicarPanel()) ocupa el lugar del aviso, que le cortaba el rótulo
  // a dos botones: ahí sale justo arriba de la franja.
  const franjaAbajo = horizontal && !p.hidden && p.classList.contains('panel-franja') && !p.classList.contains('panel-arriba');
  t.style.bottom = franjaAbajo ? `${$('#escena').clientHeight - p.offsetTop + 6}px` : '';
  t.hidden = false;
  clearTimeout(aviso.temporizador);
  aviso.temporizador = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ------------------------------- ajustes ------------------------------- */

function abrirAjustes(e) {
  const h = $('#hoja-ajustes');
  if (e) abrioAjustes = e.currentTarget;   // «Restablecer» la vuelve a abrir sin un botón
  h.querySelector(`input[name="pantalla"][value="${ajustes.pantalla}"]`).checked = true;
  h.querySelector(`input[name="direccion"][value="${ajustes.direccion}"]`).checked = true;
  h.querySelector(`input[name="pedal"][value="${ajustes.pedal}"]`).checked = true;
  h.querySelector('#aj-guias').checked = ajustes.guias;
  h.querySelector('#aj-sonido').checked = ajustes.sonido;
  h.querySelector('#aj-medir').checked = medicion.activa;
  h.querySelector('#aj-vmax').value = ajustes.vMaxKmh;
  h.querySelector('#aj-tope').value = ajustes.pxTope;
  pintarValoresAjustes();
  h.hidden = false;
  permitirAgrandar(true);   // antes de tocar la hoja: si se fuerza el diseño con el zoom bloqueado, Chrome lo deja bloqueado
  h.querySelector('.hoja-contenido').scrollTop = 0;   // el navegador recuerda hasta dónde se había bajado
  fondoInerte(true);
  entrada.soltar();
  h.querySelector('input[name="pantalla"]:checked').focus({ preventScroll: true });
}

function cerrarAjustes() {
  const h = $('#hoja-ajustes');
  if (h.hidden) return;
  h.hidden = true;
  fondoInerte(false);
  permitirAgrandar(!nivel);
  abrioAjustes.focus({ preventScroll: true });
}

// Con Ajustes abierto, el foco no sale a lo que la hoja tapa.
function fondoInerte(si) {
  for (const s of ['.skip-link', '.site-header', '#app', '#menu']) $(s).inert = si;
}

function pintarValoresAjustes() {
  $('#aj-vmax-valor').textContent = `${ajustes.vMaxKmh} km/h`;
  $('#aj-tope-valor').textContent = `${ajustes.pxTope} px`;
}

function leerAjustes(e) {
  const h = $('#hoja-ajustes');
  const antes = { ...ajustes };
  ajustes.pantalla = h.querySelector('input[name="pantalla"]:checked').value;
  ajustes.direccion = h.querySelector('input[name="direccion"]:checked').value;
  ajustes.pedal = h.querySelector('input[name="pedal"]:checked').value;
  ajustes.guias = h.querySelector('#aj-guias').checked;
  ajustes.sonido = h.querySelector('#aj-sonido').checked;
  ajustes.vMaxKmh = Number(h.querySelector('#aj-vmax').value);
  ajustes.pxTope = Number(h.querySelector('#aj-tope').value);
  guardarAjustes(ajustes);
  // La medición, solo con su casilla: puede haber cambiado en otra pestaña con la hoja abierta.
  const conMedicion = h.querySelector('#aj-medir').checked;
  if (e.target.id === 'aj-medir' && conMedicion !== medicion.activa) medicion.fijarActiva(conMedicion);
  aplicarManejo();
  sonido.fijarActivo(ajustes.sonido);
  if (antes.direccion !== ajustes.direccion || antes.pedal !== ajustes.pedal) {
    entrada.fijarEsquema(ajustes.direccion, ajustes.pedal);
    if (partida) entrada.sincronizar(partida.est.delta);
    document.body.dataset.direccion = ajustes.direccion;
    document.body.dataset.pedal = ajustes.pedal;
  }
  if (antes.pantalla !== ajustes.pantalla) medir();
  pintarValoresAjustes();
}

function restablecerAjustes() {
  // «Restablecer» es para los controles: la medición no se toca (es una elección de todo el sitio).
  ajustes = { ...AJUSTES_INICIALES };
  guardarAjustes(ajustes);
  aplicarManejo();
  sonido.fijarActivo(ajustes.sonido);
  entrada.fijarEsquema(ajustes.direccion, ajustes.pedal);
  if (partida) entrada.sincronizar(partida.est.delta);
  document.body.dataset.direccion = ajustes.direccion;
  document.body.dataset.pedal = ajustes.pedal;
  medir();
  abrirAjustes();
}

/* --------------------------------- HUD --------------------------------- */

function actualizarHud(forzar = false) {
  const ahora = performance.now();
  if (!forzar && ahora - ultimoHud < 120) return;
  ultimoHud = ahora;
  let texto = `${formatoTiempo(partida.tiempo)} · ${partida.movimientos} mov.`;
  if (MOSTRAR_FPS) texto += ` · ${fps.valor} fps`;
  const prefijo = horizontal ? `Nivel ${nivel.numero} ·` : '';
  const n = $('#datos-nivel'), d = $('#datos-texto');
  if (n.textContent !== prefijo) n.textContent = prefijo;
  if (d.textContent !== texto) d.textContent = texto;
}

/* --------------------------------- bucle --------------------------------- */

function bucle(t) {
  requestAnimationFrame(bucle);
  if (!partida) { ultimoT = t; return; }
  if (repeticion) { ultimoT = t; pintarRepeticion(t); return; }
  const dt = Math.min(0.1, Math.max(0, (t - ultimoT) / 1000));
  ultimoT = t;
  if (demo) { pintarDemostracion(dt); return; }
  if (MOSTRAR_FPS) {
    fps.cuadros++;
    if (t - fps.desde > 1000) { fps.valor = Math.round(fps.cuadros * 1000 / (t - fps.desde)); fps.cuadros = 0; fps.desde = t; }
  }

  const enPausa = !$('#hoja-ajustes').hidden;   // con Ajustes abierto el intento espera
  if (!enPausa) acumulador += dt;
  const pasoFijo = manejo.dt;
  let pasos = 0;
  while (acumulador >= pasoFijo && pasos < 24) {
    acumulador -= pasoFijo;
    pasos++;
    if (partida.estado !== 'jugando') continue;
    ctrl = entrada.control(partida.est);
    const antes = partida.estado;
    partida.avanzar(ctrl, pasoFijo);
    if (antes === 'jugando' && partida.estado === 'tocado') alTocar();
    else if (antes === 'jugando' && partida.estado === 'ganado') alGanar();
  }
  if (pasos >= 24) acumulador = 0;

  const v = partida.est.v;
  if (ctrl.velObjetivo > 0.01) sentidoGuia = 1;
  else if (ctrl.velObjetivo < -0.01) sentidoGuia = -1;
  else if (Math.abs(v) > 0.02) sentidoGuia = v > 0 ? 1 : -1;

  if (avisoVisible && partida.enMarcha) {
    if (!avisoHasta) avisoHasta = t + 900;
    else if (t > avisoHasta) ocultarAviso();
  }

  const h = partida.medirHolgura();
  sonido.sensor(h.d, !enPausa && Math.abs(v) > 0.02);
  const frenando = Math.abs(v) > 0.02 && (ctrl.velObjetivo === 0 || Math.sign(ctrl.velObjetivo) !== Math.sign(v) || Math.abs(ctrl.velObjetivo) < Math.abs(v) - 0.05);
  const destello = Math.max(0, 1 - (t - inicioNivel) / 2600) * (0.5 + 0.5 * Math.sin((t - inicioNivel) / 160));
  pintor.pintar({
    partida, guias: ajustes.guias, sentidoGuia, holgura: h, destello,
    freno: frenando, reversa: v < -0.02 || (ctrl.velObjetivo < 0 && Math.abs(v) < 0.02),
    ruta: guia ? rutaDeGuia() : null,
  });
  entrada.actualizarVisual(partida.est);
  actualizarHud();
}

// Práctica con guía: el paso que toca según los movimientos hechos y dónde está el auto.
function rutaDeGuia() {
  const k = pasoDeGuia(guia.datos, partida);
  if (partida.estado === 'ganado') {
    if (guia.paso !== -2) {
      guia.paso = -2;
      $('#demo-paso').textContent = '¡Bien!';
      $('#demo-instruccion').textContent = 'Llegaste siguiendo la guía.';
      $('#demo-hasta').textContent = '';
      medir();
    }
  } else if (k !== guia.paso) {
    guia.paso = k;
    mostrarPaso(guia.datos, k);
  }
  return { pasos: guia.datos.pasos, actual: k };
}

/* -------------------------------- arranque -------------------------------- */

// Los links compartidos llevan a /juego/<nivel>/, que tiene la vista previa de ese nivel
// (../../herramientas/paginas-niveles.mjs). Ya adentro, la dirección es la de siempre.
function entrarPorPaginaDeNivel() {
  const [, juego, id] = location.pathname.match(/^(.*\/)([^/]+)\/$/) || [];
  if (nivelPorClave(id)) history.replaceState(null, '', `${juego}${location.search}${location.hash || `#/${id}`}`);
}

// La página de la que llegó la visita. Un link viejo de la raíz (/?r=reel03#/cochera, #/3, ?n=3) pasa
// por la portada, que redirige acá y deja en la pestaña la anterior de verdad (navegar() en js/app.js):
// sin eso, la medición diría que vino del propio sitio y no de Instagram (o directo). Vale una sola vez
// y solo si se llegó desde el sitio: después, «Juego» desde el teórico vuelve a ser del sitio.
function referenteDeLlegada() {
  let dejado = null;
  try {
    dejado = sessionStorage.getItem('estacionar:referente');
    sessionStorage.removeItem('estacionar:referente');
  } catch (e) { /* sin almacenamiento */ }
  return dejado !== null && document.referrer.startsWith(`${location.origin}/`) ? dejado : document.referrer;
}

function arrancar() {
  entrarPorPaginaDeNivel();
  iniciarTema();
  // Los íconos de línea del sitio (js/iconos.js) en los botones del HTML.
  for (const e of document.querySelectorAll('[data-icono]')) e.insertAdjacentHTML('afterbegin', icono(e.dataset.icono));
  const salto = document.querySelector('[data-skip]');
  if (salto) salto.addEventListener('click', e => { e.preventDefault(); $(nivel ? '#lienzo' : '#menu').focus({ preventScroll: true }); });
  aplicarManejo();
  // La medición de todo el sitio: una sola elección la apaga (acá en Ajustes o en el pie del sitio).
  medicion = iniciarMedicion({ ubicacion: location, referente: referenteDeLlegada(), entorno: entornoDelNavegador, fijas: { seccion: 'juego' }, pantalla: rutaDelJuego });
  pintor = crearPintor($('#lienzo'));
  sonido = crearSonido();
  sonido.fijarActivo(ajustes.sonido);
  entrada = crearEntrada($('#controles'), {
    obtenerManejo: () => manejo,
    obtenerAjustes: () => ajustes,
    alAccion: nombre => {
      if (!$('#hoja-ajustes').hidden) { if (nombre === 'menu') cerrarAjustes(); return; }
      if (repeticion) { if (nombre === 'menu') terminarRepeticion(); return; }
      if (demo) { if (nombre === 'menu') terminarDemostracion(false); return; }
      // Enter hace lo del botón principal: después de ganar con la guía, probar sin ella.
      if (nombre === 'siguiente' && intentoGuiado && partida && partida.estado === 'ganado') nombre = 'sinGuia';
      accion(nombre);
    },
    alTocar: () => { sonido.desbloquear(); ocultarAviso(); },
    manejando: () => !!partida && partida.estado === 'jugando' && !demo && !repeticion && $('#hoja-ajustes').hidden,
    recienTermino: () => performance.now() - panelDesde < 800,
  });
  entrada.fijarEsquema(ajustes.direccion, ajustes.pedal);
  document.body.dataset.direccion = ajustes.direccion;
  document.body.dataset.pedal = ajustes.pedal;

  $('#b-menu').addEventListener('click', () => { location.hash = '#/'; });
  $('#lista-niveles').addEventListener('click', e => { if (e.target.closest('a')) origenNivel = 'menu'; });
  $('#b-reiniciar').addEventListener('click', () => accion('reiniciar'));
  $('#b-deshacer').addEventListener('click', () => accion('deshacer'));
  $('#b-ajustes').addEventListener('click', abrirAjustes);
  $('#b-ajustes-menu').addEventListener('click', abrirAjustes);
  $('#b-girar').addEventListener('click', alternarHorizontal);
  $('#b-girar-menu').addEventListener('click', alternarHorizontal);
  $('#b-como').addEventListener('click', () => accion('como'));
  $('#demo-barra').addEventListener('click', e => {
    const b = e.target.closest('[data-demo]');
    if (!b || !demo) return;
    const q = b.dataset.demo;
    if (q === 'pausa') alternarPausaDemo();
    else if (q === 'anterior') saltarPasoDemo(-1);
    else if (q === 'siguiente') saltarPasoDemo(1);
    else if (q === 'practicar') terminarDemostracion(true);
  });
  $('#demo-cerrar').addEventListener('click', () => { if (demo) terminarDemostracion(false); else terminarGuia(); });
  // En el lienzo y no en #escena: los paneles están adentro y su click subiría hasta acá.
  $('#lienzo').addEventListener('click', () => {
    if (demo) alternarPausaDemo();
    else if (repeticion) $('#fin-repeticion').hidden = false;   // para salir sin esperar el final
  });
  $('#panel').addEventListener('click', e => {
    const b = e.target.closest('[data-accion]');
    if (b) accion(b.dataset.accion);
  });
  $('#aviso').addEventListener('pointerdown', ocultarAviso);
  $('#fin-repeticion').addEventListener('click', e => {
    const b = e.target.closest('[data-repeticion]');
    if (!b) return;
    if (b.dataset.repeticion === 'otra') { repeticion.desde = 0; repeticion.fin = 0; $('#fin-repeticion').hidden = true; $('#lienzo').focus({ preventScroll: true }); }
    else terminarRepeticion();
  });
  const hoja = $('#hoja-ajustes');
  hoja.addEventListener('input', leerAjustes);
  hoja.addEventListener('change', leerAjustes);
  // Enter en un campo no envía el formulario (sin `onsubmit` en el HTML: la CSP lo bloquea).
  hoja.querySelector('form').addEventListener('submit', e => e.preventDefault());
  $('#aj-listo').addEventListener('click', cerrarAjustes);
  $('#aj-restablecer').addEventListener('click', restablecerAjustes);
  hoja.addEventListener('click', e => { if (e.target === hoja) cerrarAjustes(); });

  // El segundo de un doble toque no cuenta si donde estaba el botón apareció otra cosa.
  let anterior = null;
  document.addEventListener('click', e => {
    if (!e.detail) return;   // del teclado
    const seguido = anterior && e.timeStamp - anterior.hora < 500 && Math.hypot(e.clientX - anterior.x, e.clientY - anterior.y) < 40;
    if (seguido && !anterior.que.contains(document.elementFromPoint(anterior.x, anterior.y))) { e.preventDefault(); e.stopPropagation(); }
    else anterior = { que: e.target.closest('a, button, label, #lienzo') || e.target, hora: e.timeStamp, x: e.clientX, y: e.clientY };
  }, { capture: true });

  // Con otro dedo en el nivel (un pulgar en el volante o en el pedal), el navegador no le da
  // `click` al que toca un botón. Se lo da el juego si fue un toque corto y quieto.
  const apoyados = new Map();   // dedo → dónde, cuándo y qué tocó, si fue en el nivel y si coincidió con otro de ahí
  $('#pantalla').addEventListener('touchstart', e => {
    const nuevos = new Set([...e.changedTouches].map(t => t.identifier));
    const antes = [...e.touches].filter(t => !nuevos.has(t.identifier)).map(t => apoyados.get(t.identifier)).filter(Boolean);
    for (const t of e.changedTouches) {
      const dedo = { x: t.clientX, y: t.clientY, hora: e.timeStamp, que: t.target.closest('a, button, .ajuste') || t.target, enNivel: $('#app').contains(t.target), conOtro: false };
      // Al que ya estaba el navegador tampoco le da el click: se lo da el juego, salvo que los dos toquen lo mismo.
      for (const otro of antes) {
        if (otro.enNivel) dedo.conOtro = true;
        if (dedo.enNivel && dedo.que !== otro.que) otro.conOtro = true;
      }
      antes.push(dedo);
      apoyados.set(t.identifier, dedo);
    }
  }, { passive: true });
  $('#pantalla').addEventListener('touchend', e => {
    for (const t of e.changedTouches) {
      // Los mandos (data-boton) ya respondieron al apoyar; tocar afuera de Ajustes la cierra.
      const b = t.target === hoja ? hoja : t.target.closest('a, button:not([data-boton]), .ajuste, #lienzo'), inicio = apoyados.get(t.identifier);
      apoyados.delete(t.identifier);   // dos dedos que se levantan juntos pueden venir en dos avisos, los dos con la lista entera
      if (!b || !inicio || !inicio.conOtro) continue;
      if (e.timeStamp - inicio.hora > 700 || Math.hypot(t.clientX - inicio.x, t.clientY - inicio.y) > 15) continue;
      if (e.cancelable) e.preventDefault();   // si este navegador sí le daba el click, que no sean dos
      b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: t.clientX, clientY: t.clientY }));
    }
  });

  document.addEventListener('pointerdown', () => sonido.desbloquear(), { capture: true });
  document.addEventListener('keydown', () => sonido.desbloquear(), { capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) entrada.soltar(); });
  window.addEventListener('blur', () => entrada.soltar());
  window.addEventListener('hashchange', enrutar);
  window.addEventListener('resize', medir);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', medir);
  // Evita el menú contextual y la selección al mantener apretado en el juego.
  $('#app').addEventListener('contextmenu', e => e.preventDefault());
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', medir);

  medir();
  const inicial = nivelDeRuta(location.hash, location.search);
  medicion.visita({ nivel_inicial: inicial ? inicial.id : 'menu', como: /\/como\/?$/.test(location.hash), orientacion: orientacionActual() });
  $('#carga').remove();   // entero: si tardó más de 12 s, adentro está el aviso de js/aviso-carga.js
  enrutar();
  requestAnimationFrame(t => { ultimoT = t; requestAnimationFrame(bucle); });
  // Para las pruebas automáticas en el navegador (solo lectura del estado).
  window.__juego = {
    get partida() { return partida; },
    get nivel() { return nivel; },
    get ajustes() { return { ...ajustes }; },
    get control() { return { ...ctrl }; },
    get orientacion() { return { horizontal, girado }; },
    get demo() {
      return demo && { t: demo.t, duracion: demo.datos.duracion, paso: demo.paso, pasos: demo.datos.pasos.length, terminado: demo.terminado, pausado: demo.pausado };
    },
    get guia() { return guia && { paso: guia.paso, pasos: guia.datos.pasos.length }; },
    get eventos() { return medicion.registro.slice(); },
    get midiendo() { return medicion.enviando; },
    get medicionActiva() { return medicion.activa; },
  };
}

arrancar();
