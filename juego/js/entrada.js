// Controles: mitad izquierda dirección, mitad derecha pedal, cada uno con dos
// esquemas intercambiables para compararlos, más teclado.
//
// Dirección «volante»: se arrastra el dedo a los costados y el volante gira en
//   proporción (relativo: se puede soltar y volver a agarrar). Queda donde se lo
//   deja, como un auto quieto o a paso de hombre.
// Dirección «flechas»: mantener la flecha de un lado gira el volante a ritmo
//   de mano; al soltar queda donde está.
// Pedal «deslizar»: se arrastra hacia arriba (adelante) o hacia abajo (atrás);
//   cuanto más lejos, más rápido. Al soltar, frena.
// Pedal «botones»: mantener adelante o atrás; al soltar, frena.
// «Recto» endereza el volante a ritmo de mano en los dos esquemas.

import { icono } from '../../js/iconos.js';

const PX_PEDAL_MUERTO = 8;
const PX_PEDAL_TOPE = 78;

// El volante, de línea como los íconos del sitio (js/iconos.js); la marca de
// arriba (en el color de acento, .volante-marca) dice cuánto está girado.
const VOLANTE_SVG = `
<svg class="volante-svg" viewBox="-50 -50 100 100" fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" aria-hidden="true">
  <circle r="44"/>
  <circle r="10"/>
  <path d="M-41 6 L-10 3.5 M41 6 L10 3.5 M0 10 L0 41"/>
  <path class="volante-marca" d="M-9 -44 L9 -44" stroke-width="11"/>
</svg>`;

function html(direccion, pedal) {
  const dir = direccion === 'volante'
    ? `<div class="mando-zona zona-volante" data-zona="volante" aria-label="Volante: arrastrá a los costados" role="slider" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0">
         <div class="volante">${VOLANTE_SVG}</div>
         <div class="volante-pista" aria-hidden="true"><span class="pista-centro"></span><span class="pista-aguja"></span></div>
       </div>`
    : `<div class="mando-zona zona-flechas">
         <button type="button" class="boton-mando" data-boton="izq" aria-label="Girar a la izquierda">${icono('girar-izquierda')}</button>
         <div class="volante volante-chico">${VOLANTE_SVG}</div>
         <button type="button" class="boton-mando" data-boton="der" aria-label="Girar a la derecha">${icono('girar-derecha')}</button>
       </div>`;
  const ped = pedal === 'deslizar'
    ? `<div class="mando-zona zona-pedal" data-zona="pedal" aria-label="Pedal: arrastrá arriba para avanzar y abajo para retroceder" role="slider" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0">
         <div class="pedal-riel">
           <span class="pedal-rotulo arriba" aria-hidden="true">${icono('avanzar')}</span>
           <span class="pedal-perilla"></span>
           <span class="pedal-rotulo abajo" aria-hidden="true">${icono('retroceder')}</span>
         </div>
       </div>`
    : `<div class="mando-zona zona-botones-pedal">
         <button type="button" class="boton-mando boton-pedal" data-boton="adelante" aria-label="Adelante">${icono('avanzar')}</button>
         <button type="button" class="boton-mando boton-pedal" data-boton="atras" aria-label="Atrás">${icono('retroceder')}</button>
       </div>`;
  return `
    <div class="mando mando-direccion" data-esquema="${direccion}">
      ${dir}
      <button type="button" class="boton-recto" data-boton="recto">Recto</button>
    </div>
    <div class="mando mando-pedal" data-esquema="${pedal}">${ped}</div>`;
}

// `manejando` dice si hay un intento en juego: si no, las teclas son del navegador.
// `recienTermino`, si acaba de terminar: el que iba a frenar llega tarde con el Espacio.
export function crearEntrada(contenedor, { obtenerManejo, obtenerAjustes, alAccion, alTocar, manejando = () => true, recienTermino = () => false }) {
  const teclas = { izq: false, der: false, adelante: false, atras: false, freno: false, lento: false };
  const botones = { izq: false, der: false, adelante: false, atras: false };
  let frenoSostenido = false;   // el Espacio que se apretó para frenar es del freno hasta que se suelta
  let objetivoVolante = 0;
  let centrando = false;
  let arrastreVolante = null;   // { id, x0, base }
  let arrastrePedal = null;     // { id, y0, dy }
  let ultimoCtrl = { deltaObjetivo: 0, velObjetivo: 0, velVolante: 1 };
  let esquema = { direccion: 'volante', pedal: 'deslizar' };
  let refs = {};
  // Con la pantalla girada por CSS (horizontal forzado), el puntero llega en
  // coordenadas del celular parado: se pasan a las de la pantalla que se ve.
  let girado = false;
  const local = e => (girado ? { x: e.clientY, y: -e.clientX } : { x: e.clientX, y: e.clientY });

  function construir() {
    contenedor.innerHTML = html(esquema.direccion, esquema.pedal);
    refs = {
      volantes: [...contenedor.querySelectorAll('.volante')],
      aguja: contenedor.querySelector('.pista-aguja'),
      zonaVolante: contenedor.querySelector('[data-zona="volante"]'),
      zonaPedal: contenedor.querySelector('[data-zona="pedal"]'),
      perilla: contenedor.querySelector('.pedal-perilla'),
      riel: contenedor.querySelector('.pedal-riel'),
    };
    for (const b of contenedor.querySelectorAll('[data-boton]')) conectarBoton(b);
    if (refs.zonaVolante) conectarVolante(refs.zonaVolante);
    if (refs.zonaPedal) conectarPedal(refs.zonaPedal);
  }

  function conectarBoton(b) {
    const nombre = b.dataset.boton;
    let id = null;
    const soltar = e => {
      if (e && id !== null && e.pointerId !== id) return;
      id = null;
      b.classList.remove('apretado');
      if (nombre in botones) botones[nombre] = false;
    };
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      alTocar && alTocar();
      id = e.pointerId;
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      b.classList.add('apretado');
      if (nombre === 'recto') { centrando = true; return; }
      botones[nombre] = true;
      if (nombre === 'izq' || nombre === 'der') centrando = false;
    });
    b.addEventListener('pointerup', soltar);
    b.addEventListener('pointercancel', soltar);
    b.addEventListener('lostpointercapture', soltar);
    // Enter y los lectores de pantalla mandan un click suelto, sin apoyar nada.
    if (nombre === 'recto') b.addEventListener('click', e => { if (!e.detail && manejando()) centrando = true; });
    b.addEventListener('contextmenu', e => e.preventDefault());
  }

  function conectarVolante(zona) {
    let dedo = null;   // el que tiene el volante, hasta que se levanta
    const agarrar = e => {
      dedo = e.pointerId;
      arrastreVolante = { id: e.pointerId, x0: local(e).x, base: objetivoVolante };
      zona.classList.add('activo');
    };
    zona.addEventListener('pointerdown', e => {
      if (arrastreVolante) return;
      e.preventDefault();
      alTocar && alTocar();
      try { zona.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      centrando = false;
      agarrar(e);
    });
    zona.addEventListener('pointermove', e => {
      // Reiniciar o deshacer sueltan los mandos: el dedo que siguió apoyado los vuelve a agarrar.
      if (!arrastreVolante && e.pointerId === dedo && manejando()) agarrar(e);
      if (!arrastreVolante || e.pointerId !== arrastreVolante.id) return;
      const m = obtenerManejo();
      const px = obtenerAjustes().pxTope;
      const x = local(e).x;
      const valor = arrastreVolante.base + ((x - arrastreVolante.x0) / px) * m.deltaMax;
      objetivoVolante = Math.max(-m.deltaMax, Math.min(m.deltaMax, valor));
      // si se pasó del tope, el punto de referencia acompaña: volver no tiene «zona muerta»
      if (valor !== objetivoVolante) {
        arrastreVolante.base = objetivoVolante;
        arrastreVolante.x0 = x;
      }
    });
    const fin = e => {
      if (e.pointerId === dedo) dedo = null;
      if (!arrastreVolante || e.pointerId !== arrastreVolante.id) return;
      arrastreVolante = null;
      zona.classList.remove('activo');
    };
    zona.addEventListener('pointerup', fin);
    zona.addEventListener('pointercancel', fin);
    zona.addEventListener('lostpointercapture', fin);
  }

  function conectarPedal(zona) {
    let dedo = null;
    const agarrar = e => {
      dedo = e.pointerId;
      arrastrePedal = { id: e.pointerId, y0: local(e).y, dy: 0 };
      zona.classList.add('activo');
    };
    zona.addEventListener('pointerdown', e => {
      if (arrastrePedal) return;
      e.preventDefault();
      alTocar && alTocar();
      try { zona.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      agarrar(e);
    });
    zona.addEventListener('pointermove', e => {
      if (!arrastrePedal && e.pointerId === dedo && manejando()) agarrar(e);
      if (!arrastrePedal || e.pointerId !== arrastrePedal.id) return;
      arrastrePedal.dy = arrastrePedal.y0 - local(e).y;
    });
    const fin = e => {
      if (e.pointerId === dedo) dedo = null;
      if (!arrastrePedal || e.pointerId !== arrastrePedal.id) return;
      arrastrePedal = null;
      zona.classList.remove('activo');
    };
    zona.addEventListener('pointerup', fin);
    zona.addEventListener('pointercancel', fin);
    zona.addEventListener('lostpointercapture', fin);
  }

  function velocidadPedal(dy, m) {
    const a = Math.abs(dy);
    if (a < PX_PEDAL_MUERTO) return 0;
    const t = Math.min(1, (a - PX_PEDAL_MUERTO) / (PX_PEDAL_TOPE - PX_PEDAL_MUERTO));
    const k = Math.pow(t, 1.6);   // más recorrido para las velocidades bajas
    return dy > 0 ? k * m.vMaxAdelante : -k * m.vMaxAtras;
  }

  // La inversa: cuánto habría que arrastrar para ir a esa fracción de la máxima.
  function arrastreDeVelocidad(k) {
    if (Math.abs(k) < 0.005) return 0;
    const t = Math.pow(Math.min(1, Math.abs(k)), 1 / 1.6);
    return Math.sign(k) * (PX_PEDAL_MUERTO + t * (PX_PEDAL_TOPE - PX_PEDAL_MUERTO));
  }

  const TECLAS = {
    ArrowLeft: 'izq', KeyA: 'izq', ArrowRight: 'der', KeyD: 'der',
    ArrowUp: 'adelante', KeyW: 'adelante', ArrowDown: 'atras', KeyS: 'atras',
    Space: 'freno', ShiftLeft: 'lento', ShiftRight: 'lento',
  };
  const ACCIONES = { KeyR: 'reiniciar', KeyZ: 'deshacer', Backspace: 'deshacer', Enter: 'siguiente', Escape: 'menu', KeyH: 'como' };

  function alBajarTecla(e) {
    // En la Mac no llega el aviso de una tecla que se suelta con Cmd apretada: al bajar Cmd se sueltan todas.
    if (e.key === 'Meta') { for (const k of Object.keys(teclas)) teclas[k] = false; return; }
    // Con Ctrl, Cmd o Alt la combinación es del navegador (menos Ctrl+Z y Cmd+Z, que deshacen).
    if (e.altKey || ((e.ctrlKey || e.metaKey) && e.code !== 'KeyZ')) return;
    const foco = e.target && e.target.closest ? e.target : null;
    if (foco && /INPUT|SELECT|TEXTAREA/.test(foco.tagName) && e.code !== 'Escape') return;
    const t = TECLAS[e.code];
    if (t) {
      // Sin un intento en juego, las flechas desplazan y el Espacio activa el botón enfocado. Si
      // se venía frenando con el Espacio, o se lo aprieta apenas terminó, no: activaría solo el
      // botón del panel que se acaba de abrir.
      const maneja = manejando();
      if (t === 'freno' && !e.repeat) frenoSostenido = maneja || recienTermino();
      if (!maneja && !(t === 'freno' && frenoSostenido)) return;
      e.preventDefault();
      if (!maneja) return;
      alTocar && alTocar();
      teclas[t] = true;
      if (t === 'izq' || t === 'der') centrando = false;
      return;
    }
    if (e.code === 'KeyC' || e.code === 'KeyE') { if (manejando()) centrando = true; return; }
    if (!e.repeat && ACCIONES[e.code]) {
      if (e.code === 'Enter' && foco && foco.closest('a, button')) return;
      e.preventDefault();
      alAccion && alAccion(ACCIONES[e.code]);
    }
  }
  function alSubirTecla(e) {
    const t = TECLAS[e.code];
    if (t) teclas[t] = false;
    if (t === 'freno' && frenoSostenido) { frenoSostenido = false; e.preventDefault(); }   // Firefox activa el botón al soltar
  }
  window.addEventListener('keydown', alBajarTecla);
  window.addEventListener('keyup', alSubirTecla);

  const api = {
    get esquema() { return { ...esquema }; },

    fijarGiro(valor) {
      if (girado !== !!valor) api.soltar();
      girado = !!valor;
    },

    fijarEsquema(direccion, pedal) {
      api.soltar();
      esquema = { direccion, pedal };
      construir();
    },

    // Control para el paso de física, a partir del estado actual del auto.
    control(est) {
      const m = obtenerManejo();
      const dirDigital = (teclas.izq || botones.izq ? -1 : 0) + (teclas.der || botones.der ? 1 : 0);
      let deltaObjetivo, velVolante;
      if (dirDigital !== 0) {
        centrando = false;
        deltaObjetivo = dirDigital * m.deltaMax;
        velVolante = m.velVolante * (teclas.lento ? 0.5 : 1);
        objetivoVolante = est.delta;
      } else if (arrastreVolante) {
        deltaObjetivo = objetivoVolante;
        velVolante = m.velVolanteArrastre;
      } else if (centrando) {
        deltaObjetivo = 0;
        velVolante = m.velVolante;
        if (Math.abs(est.delta) < 1e-4) centrando = false;
        objetivoVolante = est.delta;
      } else if (esquema.direccion === 'volante') {
        deltaObjetivo = objetivoVolante;
        velVolante = m.velVolanteArrastre;
      } else {
        deltaObjetivo = est.delta;
        velVolante = m.velVolante;
        objetivoVolante = est.delta;
      }

      let velObjetivo = 0;
      const pedalTecla = (teclas.adelante ? 1 : 0) - (teclas.atras ? 1 : 0);
      if (teclas.freno) velObjetivo = 0;
      else if (pedalTecla !== 0) velObjetivo = (pedalTecla > 0 ? m.vMaxAdelante : -m.vMaxAtras) * (teclas.lento ? 0.3 : 1);
      else if (botones.adelante !== botones.atras) velObjetivo = botones.adelante ? m.vMaxAdelante : -m.vMaxAtras;
      else if (arrastrePedal) velObjetivo = velocidadPedal(arrastrePedal.dy, m);

      ultimoCtrl = { deltaObjetivo, velVolante, velObjetivo };
      return ultimoCtrl;
    },

    // Después de reiniciar o deshacer, el volante toma la posición restaurada.
    sincronizar(delta) {
      objetivoVolante = delta;
      centrando = false;
      if (arrastreVolante) { arrastreVolante.base = delta; }
    },

    soltar() {
      for (const k of Object.keys(teclas)) teclas[k] = false;
      for (const k of Object.keys(botones)) botones[k] = false;
      arrastreVolante = null;
      arrastrePedal = null;
      centrando = false;
      for (const el of contenedor.querySelectorAll('.apretado, .activo')) el.classList.remove('apretado', 'activo');
    },

    hayPedal() {
      return ultimoCtrl.velObjetivo !== 0;
    },

    // Refleja en los mandos la posición real del volante y del pedal. En la
    // demostración, `forzado` = { pedal: velocidad / máxima con signo, giro: -1|0|1 }
    // mueve el pedal y aprieta los botones como lo haría el jugador.
    actualizarVisual(est, forzado = null) {
      const m = obtenerManejo();
      const frac = est.delta / m.deltaMax;
      const giro = `rotate(${(frac * 540).toFixed(1)}deg)`;
      for (const v of refs.volantes) v.style.transform = giro;
      if (refs.aguja) refs.aguja.style.left = `${(50 + frac * 50).toFixed(2)}%`;
      if (refs.zonaVolante) refs.zonaVolante.setAttribute('aria-valuenow', String(Math.round(frac * 100)));
      if (forzado) {
        for (const b of contenedor.querySelectorAll('[data-boton]')) {
          const n = b.dataset.boton;
          const on = n === 'adelante' ? forzado.pedal > 0.01 : n === 'atras' ? forzado.pedal < -0.01
            : n === 'der' ? forzado.giro > 0 : n === 'izq' ? forzado.giro < 0 : false;
          b.classList.toggle('apretado', on);
        }
      }
      if (refs.perilla) {
        const dy = forzado ? arrastreDeVelocidad(forzado.pedal)
          : arrastrePedal ? Math.max(-PX_PEDAL_TOPE, Math.min(PX_PEDAL_TOPE, arrastrePedal.dy)) : 0;
        const alto = refs.riel ? refs.riel.clientHeight : 160;
        const lim = Math.max(10, alto / 2 - 26);
        refs.perilla.style.transform = `translate(-50%, calc(-50% + ${(-dy / PX_PEDAL_TOPE * lim).toFixed(1)}px))`;
        refs.perilla.classList.toggle('adelante', dy >= PX_PEDAL_MUERTO);
        refs.perilla.classList.toggle('atras', dy <= -PX_PEDAL_MUERTO);
        if (refs.zonaPedal) refs.zonaPedal.setAttribute('aria-valuenow', String(Math.round(dy / PX_PEDAL_TOPE * 100)));
      }
    },

    destruir() {
      window.removeEventListener('keydown', alBajarTecla);
      window.removeEventListener('keyup', alSubirTecla);
      contenedor.innerHTML = '';
    },
  };
  construir();
  return api;
}
