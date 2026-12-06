// Simulador de estacionamiento por niveles (#/simulador). La lista de niveles
// es una pantalla más de la web; cada nivel se juega en una capa que ocupa toda
// la pantalla (#/simulador?nivel=cuadra), con «Ver cómo se hace» como ayuda
// (&como=1 la abre directo). Viene del juego «¿Cómo salís de esta?», sin la
// medición: este sitio no manda datos a nadie.

import { el, escapar } from '../dom.js';
import { icono } from '../iconos.js';
import { NIVELES, nivelPorClave } from './niveles.js';
import { crearPartida, objetivoCumplido } from './partida.js';
import { MANEJO, holgura } from './fisica.js';
import { crearPintor } from './dibujo.js';
import { crearEntrada } from './entrada.js';
import { crearSonido } from './sonido.js';
import { AJUSTES_INICIALES, cargarAjustes, guardarAjustes, cargarMejores, registrarResultado } from './almacen.js';
import { hayDemostracion, prepararDemostracion, pasoDeGuia } from './demostracion.js';

// Maniobras de la guía teórica y su nivel (enlaces de la teoría y links viejos).
export const NIVEL_DE_MANIOBRA = { oblicuo: 'diagonal', perpendicular: 'bateria', paralelo: 'cuadra' };

export function rutaNivel(nivel, { como = false } = {}) {
  return `#/simulador?nivel=${nivel.id}${como ? '&como=1' : ''}`;
}

// Nivel pedido por la ruta: `nivel=cuadra` (o el número), o el `ejercicio=` de
// los enlaces del simulador anterior. null = lista de niveles.
export function nivelPedido(params) {
  const p = params || new URLSearchParams();
  const n = nivelPorClave(p.get('nivel'));
  if (n) return n;
  const viejo = NIVEL_DE_MANIOBRA[p.get('ejercicio')];
  return viejo && p.get('iniciar') === '1' ? nivelPorClave(viejo) : null;
}

export function formatoTiempo(s) {
  return s < 60 ? `${s.toFixed(1).replace('.', ',')} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

let instancia = null;

export function limpiarSimulador() {
  if (instancia) { instancia.destruir(); instancia = null; }
  document.body.classList.remove('juego-activo');
}

export function vistaSimulador(params = new URLSearchParams()) {
  limpiarSimulador();
  const nivel = nivelPedido(params);
  if (!nivel) return vistaNiveles();
  const raiz = el(plantillaJuego(nivel));
  document.body.classList.add('juego-activo');
  const juego = crearJuego(raiz, nivel, { como: params.get('como') === '1' });
  instancia = juego;
  // Se arranca con la capa ya en la página: hace falta su tamaño para la escena.
  requestAnimationFrame(() => { if (instancia === juego) juego.arrancar(); });
  return raiz;
}

/* ------------------------------ lista de niveles ------------------------------ */

function vistaNiveles() {
  const mejores = cargarMejores();
  const v = el(`<section class="juego-niveles">
    <h1>Simulador</h1>
    <p class="juego-niveles-bajada">Cinco niveles, del más fácil al más difícil. Si te trabás, ${icono('pista')} te muestra cómo se hace.</p>
    <ol class="juego-lista" role="list">
      ${NIVELES.map(n => {
        const m = mejores[n.id];
        const dato = m
          ? `<span class="juego-dato">${icono('trofeo')}<span class="visualmente-oculto">Mejor intento: </span> ${m.movimientos} mov. · ${formatoTiempo(m.tiempo)}</span>`
          : `<span class="juego-dato">Se puede en ${n.par} mov.</span>`;
        return `<li><a class="juego-tarjeta${m ? ' hecho' : ''}" href="${rutaNivel(n)}">
          <span class="juego-numero" aria-hidden="true">${m ? '✓' : n.numero}</span>
          <span class="juego-tarjeta-texto">
            <strong><span class="visualmente-oculto">Nivel ${n.numero}${m ? ', superado' : ''}: </span>${escapar(n.nombre)}</strong>
            <span>${escapar(n.situacion)}</span>
            ${dato}
          </span>
          <span class="flecha" aria-hidden="true">▶︎</span>
        </a></li>`;
      }).join('')}
    </ol>
    <p class="juego-niveles-ayuda"><strong>Izquierda:</strong> volante. <strong>Derecha:</strong> pedal (arriba avanza, abajo retrocede; soltar frena).</p>
    <div class="acciones">
      <a class="btn secundario" href="#/estacionamiento"><span aria-hidden="true">←</span> Guía</a>
    </div>
  </section>`);
  return v;
}

/* ------------------------------- capa del juego ------------------------------- */

const SVG_GIRAR = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <rect x="3" y="9" width="15" height="10" rx="2"/><path d="M8 4.5h5a5 5 0 0 1 5 5"/><path d="M16 7.5l2 2 2-2"/></svg>`;

const ICONOS_DEMO = {
  pausa: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5v14M16 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
  seguir: '<span aria-hidden="true">▶︎</span>',
  otraVez: '<span aria-hidden="true">↺</span>',
};

function plantillaJuego(nivel) {
  return `<section class="juego" aria-label="Simulador: nivel ${nivel.numero}">
  <div class="j-app">
    <header class="j-hud">
      <div class="hud-izq">
        <a href="#/simulador" class="boton-hud" aria-label="Niveles" title="Niveles (Esc)"><span aria-hidden="true">←</span></a>
        <h1 class="j-titulo">${nivel.numero} · ${escapar(nivel.nombre)}</h1>
        <button type="button" class="boton-hud" data-j="deshacer" aria-label="Deshacer: volver a la última parada" title="Volver a la última parada (Z)"><span aria-hidden="true">↶</span></button>
        <button type="button" class="boton-hud" data-j="como" aria-label="Pista: ver cómo se hace" title="Ver cómo se hace (H)">${icono('pista')}</button>
      </div>
      <div class="hud-der">
        <button type="button" class="boton-hud" data-j="reiniciar" aria-label="Reiniciar" title="Reiniciar (R)"><span aria-hidden="true">↺</span></button>
        <button type="button" class="boton-hud" data-j="girar" aria-label="Jugar en horizontal" title="Jugar en horizontal">${SVG_GIRAR}</button>
        <button type="button" class="boton-hud" data-j="ajustes" aria-label="Más opciones" title="Controles y ajustes"><span aria-hidden="true">⋯</span></button>
      </div>
      <div class="demo-barra">
        <div class="demo-izq">
          <button type="button" class="boton-hud" data-demo="anterior" aria-label="Anterior" title="Paso anterior"><span aria-hidden="true">←</span></button>
          <button type="button" class="boton-hud" data-demo="pausa" aria-label="Pausa" title="Pausa"></button>
          <button type="button" class="boton-hud" data-demo="siguiente" aria-label="Paso siguiente" title="Paso siguiente"><span aria-hidden="true">→</span></button>
        </div>
        <div class="demo-der">
          <button type="button" class="j-boton j-principal boton-practicar" data-demo="practicar"><span aria-hidden="true">▶︎</span> Probalo vos</button>
        </div>
      </div>
    </header>
    <div class="demo-texto" hidden>
      <p class="demo-paso"></p>
      <p class="demo-instruccion"></p>
      <p class="demo-hasta"></p>
      <span class="demo-vivo visualmente-oculto" aria-live="polite"></span>
      <button type="button" class="demo-cerrar" aria-label="Cerrar"><span aria-hidden="true">✕</span></button>
    </div>
    <div class="j-escena">
      <canvas class="j-lienzo" role="img" aria-label="${escapar(`${nivel.nombre}. ${nivel.situacion} ${nivel.meta}`)}"></canvas>
      <div class="j-datos" aria-hidden="true"></div>
      <div class="j-aviso" hidden></div>
      <div class="j-panel" hidden role="dialog" aria-live="polite"></div>
      <div class="j-tostada" hidden role="status"></div>
    </div>
    <div class="j-controles" role="group" aria-label="Controles"></div>
  </div>

  <div class="j-hoja" hidden role="dialog" aria-modal="true" aria-label="Controles">
    <form class="j-hoja-contenido">
      <h2>Controles</h2>
      <fieldset>
        <legend>Pantalla</legend>
        <label class="opcion"><input type="radio" name="pantalla" value="auto"> <span><strong>Según el celular</strong><small> · parado o acostado</small></span></label>
        <label class="opcion"><input type="radio" name="pantalla" value="horizontal"> <span><strong>Horizontal</strong><small> · aunque no gire</small></span></label>
      </fieldset>
      <fieldset>
        <legend>Dirección</legend>
        <label class="opcion"><input type="radio" name="direccion" value="volante"> <span><strong>Volante</strong><small> · arrastrás a los costados</small></span></label>
        <label class="opcion"><input type="radio" name="direccion" value="flechas"> <span><strong>Flechas</strong><small> · mantenés ← o →</small></span></label>
      </fieldset>
      <fieldset>
        <legend>Pedal</legend>
        <label class="opcion"><input type="radio" name="pedal" value="deslizar"> <span><strong>Deslizar</strong><small> · más lejos, más rápido</small></span></label>
        <label class="opcion"><input type="radio" name="pedal" value="botones"> <span><strong>Botones</strong><small> · mantenés ▲ o ▼</small></span></label>
      </fieldset>
      <fieldset>
        <legend>Ayudas</legend>
        <label class="opcion"><input type="checkbox" name="guias"> <span>Recorrido de las ruedas</span></label>
        <label class="opcion"><input type="checkbox" name="sonido"> <span>Sensor con sonido</span></label>
      </fieldset>
      <fieldset class="j-hoja-cierre">
        <legend>Ajuste fino</legend>
        <label class="rango">Velocidad máxima <output data-valor="vmax"></output>
          <input type="range" name="vmax" min="5" max="16" step="1"></label>
        <label class="rango">Volante: arrastre hasta el tope <output data-valor="tope"></output>
          <input type="range" name="tope" min="60" max="220" step="10"></label>
        <div class="j-hoja-botones">
          <button type="button" class="j-boton j-secundario" data-hoja="restablecer">Restablecer</button>
          <button type="button" class="j-boton j-principal" data-hoja="listo">Listo</button>
        </div>
      </fieldset>
    </form>
  </div>
  <div class="j-vivo visualmente-oculto" aria-live="polite"></div>
</section>`;
}

let sonidoCompartido = null;   // un solo AudioContext para toda la visita

function crearJuego(raiz, nivel, { como = false } = {}) {
  const $ = s => raiz.querySelector(s);
  const manejo = { ...MANEJO };
  let ajustes = cargarAjustes();
  let pintor = null, entrada = null;
  const sonido = sonidoCompartido || (sonidoCompartido = crearSonido());
  let partida = null;
  let ctrl = { deltaObjetivo: 0, velObjetivo: 0, velVolante: 1 };
  let acumulador = 0;
  let ultimoT = 0;
  let sentidoGuia = 1;
  let inicioNivel = 0;
  let avisoVisible = false;
  let avisoHasta = 0;
  let ultimoHud = 0;
  let horizontal = false;   // diseño acostado (celular girado o forzado)
  let girado = false;       // horizontal forzado con el celular parado (giro por CSS)
  let demo = null;          // «Ver cómo se hace» en curso
  let guia = null;          // práctica con el recorrido marcado
  let intentoGuiado = false; // el intento tuvo la guía: no cuenta como récord
  let demostracion = null;  // se calcula una vez
  let cuadro = 0;
  let vivo = true;
  const quitar = [];        // listeners globales para sacar al destruir

  function escuchar(blanco, tipo, fn, opciones) {
    blanco.addEventListener(tipo, fn, opciones);
    quitar.push(() => blanco.removeEventListener(tipo, fn, opciones));
  }

  function aplicarManejo() {
    manejo.vMaxAdelante = ajustes.vMaxKmh / 3.6;
    manejo.vMaxAtras = manejo.vMaxAdelante * (MANEJO.vMaxAtras / MANEJO.vMaxAdelante);
  }

  function vibrar(patron) {
    try { if (navigator.vibrate) navigator.vibrate(patron); } catch (e) { /* no soportado */ }
  }

  function anunciar(texto) {
    const v = $('.j-vivo');
    v.textContent = '';
    setTimeout(() => { v.textContent = texto; }, 30);
  }

  /* ------------------------------ medidas ------------------------------ */

  function medir() {
    if (!vivo) return;
    const ancho = window.innerWidth, alto = window.innerHeight;
    raiz.style.setProperty('--alto', `${alto}px`);
    raiz.style.setProperty('--ancho', `${ancho}px`);
    const acostado = ancho > alto;
    girado = ajustes.pantalla === 'horizontal' && !acostado;
    horizontal = acostado || girado;
    raiz.classList.toggle('horizontal', horizontal);
    raiz.classList.toggle('girado', girado);
    entrada.fijarGiro(girado);
    const texto = girado ? 'Volver a vertical' : 'Jugar en horizontal';
    const b = $('[data-j="girar"]');
    b.hidden = acostado && !girado;
    b.setAttribute('aria-label', texto);
    b.title = texto;
    b.classList.toggle('activo', girado);
    const escena = $('.j-escena');
    pintor.ajustar(escena.clientWidth, escena.clientHeight, horizontal);
  }

  function alternarHorizontal() {
    ajustes.pantalla = ajustes.pantalla === 'horizontal' ? 'auto' : 'horizontal';
    guardarAjustes(ajustes);
    medir();
    if (!$('.j-hoja').hidden) $(`.j-hoja input[name="pantalla"][value="${ajustes.pantalla}"]`).checked = true;
  }

  /* ------------------------------ carteles ------------------------------ */

  function mostrarAviso() {
    const a = $('.j-aviso');
    a.innerHTML = `<span>${escapar(nivel.situacion)}</span><span class="aviso-meta">${escapar(nivel.meta)}</span>`;
    a.hidden = false;
    avisoVisible = true;
    avisoHasta = 0;
  }

  function ocultarAviso() {
    if (!avisoVisible) return;
    avisoVisible = false;
    $('.j-aviso').hidden = true;
  }

  function nombreObstaculo(o) {
    if (o.tipo === 'cordon') return 'el cordón';
    if (o.tipo === 'columna') return 'la columna';
    if (o.tipo === 'pared') return 'la pared';
    if (o.modelo === 'pickup' || o.modelo === 'suv') return 'la camioneta';
    if (o.modelo === 'utilitario') return 'el utilitario';
    return 'el auto';
  }

  // El panel va en la mitad de la escena opuesta a `punto` (lo que hay que ver).
  function mostrarPanel(html, clase, punto = null) {
    const p = $('.j-panel');
    let lado = '';
    if (punto) {
      const q = pintor.aPantalla(punto.x, punto.y);
      const escena = $('.j-escena');
      if (horizontal) { if (q.x > escena.clientWidth * 0.5) lado = ' panel-izquierda'; }
      else if (q.y > escena.clientHeight * 0.5) lado = ' panel-arriba';
    }
    p.className = `j-panel ${clase}${lado}`;
    p.innerHTML = html;
    p.hidden = false;
    const primero = p.querySelector('.j-principal') || p.querySelector('button, a');
    if (primero) setTimeout(() => primero.focus({ preventScroll: true }), 50);
  }

  function ocultarPanel() { $('.j-panel').hidden = true; }

  function alTocar() {
    entrada.soltar();
    ocultarAviso();
    sonido.toque();
    vibrar(70);
    const nombre = nombreObstaculo(partida.contacto.obstaculo);
    mostrarPanel(`
      <p class="panel-titulo">¡Tocaste ${nombre}!</p>
      <div class="panel-botones panel-botones-fila">
        <button type="button" class="j-boton j-principal" data-accion="reiniciar"><span aria-hidden="true">↺</span> De nuevo</button>
        <button type="button" class="j-boton j-secundario" data-accion="deshacer" aria-label="Deshacer: volver a la última parada"><span aria-hidden="true">↶</span> Última parada</button>
        ${hayDemostracion(nivel) ? `<button type="button" class="j-boton j-secundario boton-ancho" data-accion="como">${icono('pista')} Ver cómo se hace</button>` : ''}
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
    const i = NIVELES.indexOf(nivel);
    const siguiente = NIVELES[i + 1];
    const botonSiguiente = siguiente
      ? `<a class="j-boton j-principal" href="${rutaNivel(siguiente)}" data-accion="siguiente">Siguiente nivel <span aria-hidden="true">→</span></a>`
      : '<a class="j-boton j-principal" href="#/simulador" data-accion="siguiente"><span aria-hidden="true">←</span> Niveles</a>';
    let datos, botones;
    if (intentoGuiado) {
      // Con la guía no hay récord: lo que falta es hacerlo sin ayuda.
      datos = '<p class="panel-dato">Lo hiciste con la guía. ¿Te sale sin ayuda?</p>';
      botones = `
        <button type="button" class="j-boton j-principal" data-accion="sinGuia"><span aria-hidden="true">▶︎</span> Ahora sin la guía</button>
        <button type="button" class="j-boton j-secundario" data-accion="reiniciar"><span aria-hidden="true">↺</span> Otra vez</button>
        ${botonSiguiente.replace('j-principal', 'j-secundario')}`;
    } else {
      const previo = cargarMejores()[nivel.id];
      const record = registrarResultado(nivel.id, r);
      const mejor = record
        ? (previo ? `<p class="panel-dato">${icono('trofeo')} Nuevo récord</p>` : '')
        : `<p class="panel-dato">${icono('trofeo')}<span class="visualmente-oculto">Mejor intento:</span> ${previo.movimientos} mov. · ${formatoTiempo(previo.tiempo)}</p>`;
      const verComo = hayDemostracion(nivel) ? ' <button type="button" class="enlace" data-accion="como">Ver cómo</button>' : '';
      const reto = r.movimientos > nivel.par
        ? `<p class="panel-dato">Se puede en <strong>${nivel.par}</strong>. ¿Te animás?${verComo}</p>`
        : '<p class="panel-dato">¡En el mínimo de movimientos!</p>';
      datos = reto + mejor;
      botones = `${botonSiguiente}
        <button type="button" class="j-boton j-secundario" data-accion="reiniciar"><span aria-hidden="true">↺</span> Otra vez</button>`;
    }
    mostrarPanel(`
      <p class="panel-titulo">${titulo}</p>
      <p class="panel-stats"><strong>${r.movimientos}</strong> mov. · ${formatoTiempo(r.tiempo)}${r.deshechos ? ` · ${r.deshechos} <span aria-hidden="true">↶</span><span class="visualmente-oculto">deshechos</span>` : ''}</p>
      ${cerca}${datos}
      <div class="panel-botones">${botones}</div>`, 'panel-gano', { x: partida.est.x, y: partida.est.y });
    anunciar(`${titulo} ${r.movimientos} movimientos${intentoGuiado ? ', con la guía' : ''}.`);
  }

  /* ------------------------------ acciones ------------------------------ */

  function accion(nombre) {
    if (nombre === 'menu') { location.hash = '#/simulador'; return; }
    if (!partida) return;
    if (nombre === 'reiniciar') {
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
      const s = NIVELES[NIVELES.indexOf(nivel) + 1];
      location.hash = s ? rutaNivel(s) : '#/simulador';
    } else if (nombre === 'como') {
      empezarDemostracion();
    } else if (nombre === 'sinGuia') {
      terminarGuia();
      accion('reiniciar');
    }
  }

  /* ------------------------- ver cómo se hace y guía ------------------------- */

  function empezarDemostracion() {
    if (!hayDemostracion(nivel)) return;
    if (!demostracion) demostracion = prepararDemostracion(nivel);
    if (!demostracion || !demostracion.gana) return;
    entrada.soltar();
    ocultarPanel();
    ocultarAviso();
    cerrarAjustes();
    guia = null;
    demo = { datos: demostracion, t: 0, pausado: false, terminado: false, paso: -1, parte: -1 };
    raiz.classList.remove('guiando');
    raiz.classList.add('demostrando');
    $('.demo-texto').hidden = false;
    $('.demo-cerrar').setAttribute('aria-label', 'Cerrar «Ver cómo se hace»');
    actualizarBarraDemo();
    medir();
  }

  function terminarDemostracion(practicar) {
    if (!demo) return;
    const datos = demo.datos;
    demo = null;
    raiz.classList.remove('demostrando');
    if (/[?&]como=1/.test(location.hash)) history.replaceState(null, '', rutaNivel(nivel));
    accion('reiniciar');
    if (practicar) {
      guia = { datos, paso: -1 };
      intentoGuiado = true;
      raiz.classList.add('guiando');
      $('.demo-cerrar').setAttribute('aria-label', 'Cerrar: sacar la guía');
    } else {
      $('.demo-texto').hidden = true;
    }
    medir();
  }

  function terminarGuia() {
    guia = null;
    raiz.classList.remove('guiando');
    $('.demo-texto').hidden = true;
    medir();
  }

  function mostrarPaso(datos, k, parte = -1) {
    const paso = datos.pasos[k];
    $('.demo-paso').textContent = `Paso ${k + 1} de ${datos.pasos.length}`;
    const ins = $('.demo-instruccion');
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
    $('.demo-hasta').textContent = paso.hasta;
    $('.demo-vivo').textContent = paso.texto;
  }

  function mostrarFinDemo() {
    $('.demo-paso').textContent = 'Así se hace';
    $('.demo-instruccion').textContent = 'Ahora probalo vos: el recorrido queda marcado en el piso.';
    $('.demo-hasta').textContent = '';
    $('.demo-vivo').textContent = 'Así se hace. Tocá «Probalo vos» para intentarlo con el recorrido marcado.';
  }

  function actualizarBarraDemo() {
    const b = $('[data-demo="pausa"]');
    const estado = demo.terminado ? 'otraVez' : demo.pausado ? 'seguir' : 'pausa';
    if (b.dataset.icono !== estado) {
      b.dataset.icono = estado;
      b.innerHTML = ICONOS_DEMO[estado];
      const texto = estado === 'otraVez' ? 'Ver de nuevo' : estado === 'seguir' ? 'Seguir' : 'Pausa';
      b.setAttribute('aria-label', texto);
      b.title = texto;
    }
    $('[data-demo="practicar"]').classList.toggle('destacado', demo.terminado);
  }

  function cuadroDemo() {
    return Math.min(demo.datos.cuadros.length - 1, Math.floor(demo.t / demo.datos.dt));
  }

  function alternarPausaDemo() {
    if (demo.terminado) Object.assign(demo, { t: 0, terminado: false, pausado: false, paso: -1 });
    else demo.pausado = !demo.pausado;
    actualizarBarraDemo();
  }

  // ← vuelve al principio del paso (o al anterior si recién empezaba); → va al siguiente.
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

  /* ------------------------------- ajustes ------------------------------- */

  function abrirAjustes() {
    const h = $('.j-hoja');
    h.querySelector(`input[name="pantalla"][value="${ajustes.pantalla}"]`).checked = true;
    h.querySelector(`input[name="direccion"][value="${ajustes.direccion}"]`).checked = true;
    h.querySelector(`input[name="pedal"][value="${ajustes.pedal}"]`).checked = true;
    h.querySelector('input[name="guias"]').checked = ajustes.guias;
    h.querySelector('input[name="sonido"]').checked = ajustes.sonido;
    h.querySelector('input[name="vmax"]').value = ajustes.vMaxKmh;
    h.querySelector('input[name="tope"]').value = ajustes.pxTope;
    pintarValoresAjustes();
    h.hidden = false;
    entrada.soltar();
    h.querySelector('input[name="pantalla"]:checked').focus({ preventScroll: true });
  }

  function cerrarAjustes() {
    const h = $('.j-hoja');
    if (h.hidden) return;
    h.hidden = true;
    const b = $('[data-j="ajustes"]');
    if (b) b.focus({ preventScroll: true });
  }

  function pintarValoresAjustes() {
    $('[data-valor="vmax"]').textContent = `${ajustes.vMaxKmh} km/h`;
    $('[data-valor="tope"]').textContent = `${ajustes.pxTope} px`;
  }

  function aplicarEsquema() {
    entrada.fijarEsquema(ajustes.direccion, ajustes.pedal);
    if (partida) entrada.sincronizar(partida.est.delta);
    raiz.dataset.direccion = ajustes.direccion;
    raiz.dataset.pedal = ajustes.pedal;
  }

  function leerAjustes() {
    const h = $('.j-hoja');
    const antes = { ...ajustes };
    ajustes.pantalla = h.querySelector('input[name="pantalla"]:checked').value;
    ajustes.direccion = h.querySelector('input[name="direccion"]:checked').value;
    ajustes.pedal = h.querySelector('input[name="pedal"]:checked').value;
    ajustes.guias = h.querySelector('input[name="guias"]').checked;
    ajustes.sonido = h.querySelector('input[name="sonido"]').checked;
    ajustes.vMaxKmh = Number(h.querySelector('input[name="vmax"]').value);
    ajustes.pxTope = Number(h.querySelector('input[name="tope"]').value);
    guardarAjustes(ajustes);
    aplicarManejo();
    sonido.fijarActivo(ajustes.sonido);
    if (antes.direccion !== ajustes.direccion || antes.pedal !== ajustes.pedal) aplicarEsquema();
    if (antes.pantalla !== ajustes.pantalla) medir();
    pintarValoresAjustes();
  }

  function restablecerAjustes() {
    ajustes = { ...AJUSTES_INICIALES };
    guardarAjustes(ajustes);
    aplicarManejo();
    sonido.fijarActivo(ajustes.sonido);
    aplicarEsquema();
    medir();
    abrirAjustes();
  }

  /* --------------------------------- HUD --------------------------------- */

  function actualizarHud(forzar = false) {
    const ahora = performance.now();
    if (!forzar && ahora - ultimoHud < 120) return;
    ultimoHud = ahora;
    let texto = `⏱ ${formatoTiempo(partida.tiempo)} · ${partida.movimientos} mov.`;
    if (horizontal) texto = `Nivel ${nivel.numero} · ${texto}`;
    const d = $('.j-datos');
    if (d.textContent !== texto) d.textContent = texto;
  }

  /* --------------------------------- bucle --------------------------------- */

  function bucle(t) {
    if (!vivo) return;
    cuadro = requestAnimationFrame(bucle);
    const dt = Math.min(0.1, Math.max(0, (t - ultimoT) / 1000));
    ultimoT = t;
    if (demo) { pintarDemostracion(dt); return; }

    acumulador += dt;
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
    sonido.sensor(h.d, Math.abs(v) > 0.02);
    const frenando = Math.abs(v) > 0.02 && (ctrl.velObjetivo === 0 || Math.sign(ctrl.velObjetivo) !== Math.sign(v) || Math.abs(ctrl.velObjetivo) < Math.abs(v) - 0.05);
    const reducido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const destello = reducido ? 0 : Math.max(0, 1 - (t - inicioNivel) / 2600) * (0.5 + 0.5 * Math.sin((t - inicioNivel) / 160));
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
        $('.demo-paso').textContent = '¡Bien!';
        $('.demo-instruccion').textContent = 'Llegaste siguiendo la guía.';
        $('.demo-hasta').textContent = '';
      }
    } else if (k !== guia.paso) {
      guia.paso = k;
      mostrarPaso(guia.datos, k);
    }
    return { pasos: guia.datos.pasos, actual: k };
  }

  /* -------------------------------- arranque -------------------------------- */

  function arrancar() {
    if (!vivo || !raiz.isConnected) return;
    aplicarManejo();
    pintor = crearPintor($('.j-lienzo'));
    sonido.fijarActivo(ajustes.sonido);
    entrada = crearEntrada($('.j-controles'), {
      obtenerManejo: () => manejo,
      obtenerAjustes: () => ajustes,
      alAccion: nombre => {
        if (!$('.j-hoja').hidden) { if (nombre === 'menu') cerrarAjustes(); return; }
        if (demo) { if (nombre === 'menu') terminarDemostracion(false); return; }
        if (nombre === 'siguiente' && intentoGuiado && partida && partida.estado === 'ganado') nombre = 'sinGuia';
        accion(nombre);
      },
      alTocar: () => { sonido.desbloquear(); ocultarAviso(); },
    });
    aplicarEsquema();

    raiz.addEventListener('click', e => {
      const j = e.target.closest('[data-j]');
      if (j) {
        const q = j.dataset.j;
        if (q === 'ajustes') abrirAjustes();
        else if (q === 'girar') alternarHorizontal();
        else accion(q);
        return;
      }
      const d = e.target.closest('[data-demo]');
      if (d && demo) {
        const q = d.dataset.demo;
        if (q === 'pausa') alternarPausaDemo();
        else if (q === 'anterior') saltarPasoDemo(-1);
        else if (q === 'siguiente') saltarPasoDemo(1);
        else if (q === 'practicar') terminarDemostracion(true);
        return;
      }
      if (e.target.closest('.demo-cerrar')) { if (demo) terminarDemostracion(false); else terminarGuia(); return; }
      const a = e.target.closest('.j-panel [data-accion]');
      if (a) {
        if (a.tagName === 'A') return;   // los enlaces navegan solos
        accion(a.dataset.accion);
        return;
      }
      if (demo && e.target.closest('.j-escena')) alternarPausaDemo();
      const hoja = $('.j-hoja');
      if (e.target === hoja) cerrarAjustes();
      const hb = e.target.closest('[data-hoja]');
      if (hb) { if (hb.dataset.hoja === 'listo') cerrarAjustes(); else restablecerAjustes(); }
    });
    $('.j-aviso').addEventListener('pointerdown', ocultarAviso);
    const hoja = $('.j-hoja');
    hoja.addEventListener('input', leerAjustes);
    hoja.addEventListener('change', leerAjustes);
    hoja.querySelector('form').addEventListener('submit', e => e.preventDefault());
    raiz.addEventListener('contextmenu', e => e.preventDefault());

    escuchar(document, 'pointerdown', () => sonido.desbloquear(), { capture: true });
    escuchar(document, 'keydown', () => sonido.desbloquear(), { capture: true });
    escuchar(document, 'visibilitychange', () => { if (document.hidden) entrada.soltar(); });
    escuchar(window, 'blur', () => entrada.soltar());
    escuchar(window, 'resize', medir);
    if (window.visualViewport) escuchar(window.visualViewport, 'resize', medir);
    if (screen.orientation && screen.orientation.addEventListener) escuchar(screen.orientation, 'change', medir);

    partida = crearPartida(nivel, { manejo });
    medir();
    pintor.fijarNivel(nivel);
    entrada.sincronizar(partida.est.delta);
    inicioNivel = performance.now();
    mostrarAviso();
    actualizarHud(true);
    if (como) empezarDemostracion();
    cuadro = requestAnimationFrame(t => { ultimoT = t; cuadro = requestAnimationFrame(bucle); });
    // Para las pruebas en el navegador (solo lectura del estado).
    window.__juego = {
      get partida() { return partida; },
      get nivel() { return nivel; },
      get ajustes() { return { ...ajustes }; },
      get orientacion() { return { horizontal, girado }; },
      get demo() { return demo && { t: demo.t, duracion: demo.datos.duracion, paso: demo.paso, pasos: demo.datos.pasos.length, terminado: demo.terminado, pausado: demo.pausado }; },
      get guia() { return guia && { paso: guia.paso, pasos: guia.datos.pasos.length }; },
    };
  }

  function destruir() {
    vivo = false;
    cancelAnimationFrame(cuadro);
    for (const f of quitar) f();
    if (entrada) { entrada.soltar(); entrada.destruir(); }
    sonido.sensor(Infinity, false);
    if (window.__juego && window.__juego.nivel === nivel) delete window.__juego;
  }

  return { arrancar, destruir };
}
