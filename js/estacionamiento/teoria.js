// Sección teórica de estacionamiento: texto desde data/estacionamiento.json
// e ilustraciones SVG en vista aérea generadas acá (heredan las variables
// CSS, así que acompañan el modo claro/oscuro).

import { el, escapar } from '../dom.js';

let datosCache = null;

async function cargarTeoria() {
  if (datosCache) return datosCache;
  const res = await fetch('data/estacionamiento.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`No se pudo cargar estacionamiento.json (HTTP ${res.status})`);
  datosCache = await res.json();
  return datosCache;
}

/* ------------------------- mini biblioteca SVG ------------------------- */
// Escala: 10 unidades = 1 metro. Auto: 44 × 18.

function svgAuto(x, y, ang, clase, ruedas = 0) {
  const rueda = (rx, ry, giro) =>
    `<rect x="${rx - 3.2}" y="${ry - 1.4}" width="6.4" height="2.8" rx="0.8" class="tsvg-rueda"
       ${giro ? `transform="rotate(${giro} ${rx} ${ry})"` : ''}/>`;
  return `<g transform="translate(${x} ${y}) rotate(${ang})" class="${clase}">
    ${rueda(13, -8, ruedas)}${rueda(13, 8, ruedas)}${rueda(-13, -8, 0)}${rueda(-13, 8, 0)}
    <rect x="-22" y="-9" width="44" height="18" rx="3.6" class="tsvg-cuerpo"/>
    <rect x="2" y="-6.6" width="7" height="13.2" rx="1.6" class="tsvg-vidrio"/>
    <rect x="-15" y="-6" width="4.4" height="12" rx="1.4" class="tsvg-vidrio"/>
    <path d="M 17.5 -4 L 21.4 0 L 17.5 4 Z" class="tsvg-vidrio"/>
  </g>`;
}

function svgFlecha(d, clase = 'tsvg-flecha') {
  return `<path d="${d}" class="${clase}" marker-end="url(#tsvg-punta)"/>`;
}

function svgCota(x1, y1, x2, y2, texto) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="tsvg-cota"/>
    <text x="${mx}" y="${my - 3}" class="tsvg-texto" text-anchor="middle">${texto}</text>`;
}

function svgMarca(x, y1, y2) {
  return `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" class="tsvg-marca"/>`;
}

function svgObjetivo(x, y, ancho, alto, ang = 0) {
  return `<rect x="${x - ancho / 2}" y="${y - alto / 2}" width="${ancho}" height="${alto}" rx="2"
    class="tsvg-objetivo" ${ang ? `transform="rotate(${ang} ${x} ${y})"` : ''}/>`;
}

function panel(numero, titulo, ancho, alto, contenido) {
  return `<figure class="teo-panel">
    <svg viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Paso ${numero}: ${escapar(titulo)}">
      <defs>
        <marker id="tsvg-punta" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 Z" class="tsvg-punta"/>
        </marker>
      </defs>
      <rect x="0" y="0" width="${ancho}" height="${alto}" class="tsvg-calzada"/>
      ${contenido}
    </svg>
    <figcaption><span class="teo-num">${numero}</span> ${escapar(titulo)}</figcaption>
  </figure>`;
}

/* ------------------- escenas por tipo (vista aérea) ------------------- */

function panelesParalelo() {
  const W = 150, H = 92;
  const vereda = `<rect x="0" y="70" width="${W}" height="22" class="tsvg-vereda"/>
    <line x1="0" y1="70" x2="${W}" y2="70" class="tsvg-cordon"/>`;
  const fila = (conMarca) => `
    ${vereda}
    ${svgObjetivo(68, 61, 56, 20)}
    ${svgAuto(28, 61, 0, 'tsvg-ajeno')}
    ${svgAuto(108, 61, 0, 'tsvg-ajeno')}
    ${conMarca ? svgMarca(86, 18, 70) : ''}`;

  return [
    panel(1, 'Frená en paralelo al auto de adelante', W, H, `
      ${fila(false)}
      ${svgAuto(106, 39, 0, 'tsvg-propio')}
      ${svgCota(106, 48, 106, 52, '~0,7 m')}
      ${svgFlecha('M 40 39 L 74 39')}
      <text x="106" y="26" class="tsvg-texto" text-anchor="middle">colas alineadas</text>`),
    panel(2, 'Reversa recta hasta la referencia y volante a fondo al cordón', W, H, `
      ${fila(true)}
      <path d="M 106 39 L 86 39 Q 70 39 62 52" class="tsvg-trayecto"/>
      ${svgAuto(60, 52, -38, 'tsvg-propio', 30)}
      ${svgFlecha('M 50 62 L 41 69', 'tsvg-flecha')}
      <text x="86" y="14" class="tsvg-texto" text-anchor="middle">tu eje trasero en la cola del gris</text>`),
    panel(3, 'Enderezá, pasá la cola del de adelante y contravolante', W, H, `
      ${fila(false)}
      <path d="M 74 46 Q 62 52 57 58" class="tsvg-trayecto"/>
      ${svgAuto(57, 58, -17, 'tsvg-propio', -30)}
      ${svgFlecha('M 44 63 L 37 65')}
      <text x="75" y="20" class="tsvg-texto" text-anchor="middle">tu trompa ya pasó la cola del gris</text>`),
    panel(4, 'Centrate en el espacio, paralelo al cordón', W, H, `
      ${fila(false)}
      ${svgAuto(68, 61, 0, 'tsvg-propio')}
      ${svgCota(50, 78, 86, 78, 'espacio parejo')}
      <text x="68" y="26" class="tsvg-texto" text-anchor="middle">ruedas derechas, auto alineado ✓</text>`),
  ];
}

function panelesOblicuo() {
  const W = 150, H = 100;
  const bahias = (conMarca) => {
    let lineas = '';
    for (let i = 0; i < 4; i++) {
      const bx = 34 + i * 34;
      lineas += `<line x1="${bx}" y1="56" x2="${bx + 33}" y2="89" class="tsvg-linea"/>`;
    }
    return `
      <rect x="0" y="88" width="${W}" height="12" class="tsvg-vereda"/>
      <line x1="0" y1="88" x2="${W}" y2="88" class="tsvg-cordon"/>
      ${lineas}
      ${svgAuto(60 + 16, 56 + 17, 45, 'tsvg-ajeno')}
      ${svgAuto(128 + 16 - 34, 56 + 17, 45, 'tsvg-ajeno')}
      ${svgObjetivo(102 + 15, 72, 50, 25, 45)}
      ${conMarca ? svgMarca(78, 22, 56) : ''}`;
  };
  return [
    panel(1, 'Aproximate a un metro de la fila', W, H, `
      ${bahias(true)}
      ${svgAuto(30, 34, 0, 'tsvg-propio')}
      ${svgFlecha('M 56 34 L 74 34')}
      <text x="78" y="16" class="tsvg-texto" text-anchor="middle">girá cuando tu eje trasero llegue acá</text>`),
    panel(2, 'Volante a fondo hacia la bahía, sin detenerte', W, H, `
      ${bahias(true)}
      <path d="M 60 34 Q 84 36 96 48" class="tsvg-trayecto"/>
      ${svgAuto(94, 48, 38, 'tsvg-propio', 25)}
      ${svgFlecha('M 108 60 L 114 66')}`),
    panel(3, 'Tomá la diagonal y apuntá al medio', W, H, `
      ${bahias(false)}
      ${svgAuto(104, 58, 45, 'tsvg-propio')}
      ${svgFlecha('M 116 70 L 124 78')}
      <text x="70" y="16" class="tsvg-texto" text-anchor="middle">líneas parejas a los costados</text>`),
    panel(4, 'Entrá derecho y frená antes del fondo', W, H, `
      ${bahias(false)}
      ${svgAuto(117, 72, 45, 'tsvg-propio')}
      <text x="60" y="16" class="tsvg-texto" text-anchor="middle">auto completo dentro de la bahía ✓</text>`),
  ];
}

function panelesPerpendicular() {
  const W = 150, H = 100;
  const bahias = (conMarca) => {
    let lineas = '';
    for (let i = 0; i < 5; i++) {
      const bx = 22 + i * 26;
      lineas += `<line x1="${bx}" y1="58" x2="${bx}" y2="96" class="tsvg-linea"/>`;
    }
    return `
      <rect x="0" y="95" width="${W}" height="5" class="tsvg-vereda"/>
      <line x1="0" y1="95" x2="${W}" y2="95" class="tsvg-cordon"/>
      ${lineas}
      ${svgAuto(35, 78, 90, 'tsvg-ajeno')}
      ${svgAuto(113, 78, 90, 'tsvg-ajeno')}
      ${svgObjetivo(87, 77, 24, 36)}
      ${conMarca ? svgMarca(50, 20, 58) : ''}`;
  };
  return [
    panel(1, 'Aproximate abierto: un metro y medio de la fila', W, H, `
      ${bahias(true)}
      ${svgAuto(26, 34, 0, 'tsvg-propio')}
      ${svgCota(26, 44, 26, 56, '~1,5 m')}
      ${svgFlecha('M 52 34 L 66 34')}
      <text x="50" y="14" class="tsvg-texto" text-anchor="middle">girá cuando tu eje trasero llegue acá</text>`),
    panel(2, 'Volante a fondo: el auto hace un cuarto de círculo', W, H, `
      ${bahias(true)}
      <path d="M 36 34 Q 68 36 80 54" class="tsvg-trayecto"/>
      ${svgAuto(78, 52, 52, 'tsvg-propio', 30)}
      ${svgFlecha('M 88 66 L 91 72')}`),
    panel(3, 'Enderezá y apuntá al centro del espacio', W, H, `
      ${bahias(false)}
      ${svgAuto(87, 62, 90, 'tsvg-propio')}
      ${svgFlecha('M 87 76 L 87 84')}
      <text x="55" y="16" class="tsvg-texto" text-anchor="middle">líneas parejas en los dos espejos</text>`),
    panel(4, 'Entrá hasta el fondo y frená', W, H, `
      ${bahias(false)}
      ${svgAuto(87, 77, 90, 'tsvg-propio')}
      <text x="50" y="16" class="tsvg-texto" text-anchor="middle">derecho, centrado y detenido ✓</text>`),
  ];
}

const PANELES = {
  paralelo: panelesParalelo,
  oblicuo: panelesOblicuo,
  perpendicular: panelesPerpendicular,
};

/* ------------------------------ la vista ------------------------------ */

function chip(texto) {
  return `<span class="teo-chip">${escapar(texto)}</span>`;
}

function seccionTipo(tipo) {
  return `
    <p class="teo-cuando">${escapar(tipo.cuando)}</p>

    <h3>Preparación</h3>
    <ul class="teo-lista">${tipo.preparacion.map(p => `<li>${escapar(p)}</li>`).join('')}</ul>

    <h3>La maniobra, vista desde arriba</h3>
    <div class="teo-paneles">${PANELES[tipo.id]().join('')}</div>
    <p class="teo-leyenda">
      <span class="teo-leyenda-item teo-leyenda-propio">tu auto</span>
      <span class="teo-leyenda-item teo-leyenda-ajeno">otros autos</span>
      <span class="teo-leyenda-item teo-leyenda-objetivo">espacio</span>
      <span class="teo-leyenda-item teo-leyenda-marca">referencia de giro</span>
      <span class="teo-leyenda-item teo-leyenda-trayecto">trayectoria</span>
    </p>

    <h3>Paso a paso</h3>
    <ol class="teo-pasos">
      ${tipo.pasos.map(p => `<li>
        <strong>${escapar(p.titulo)}.</strong>
        ${chip('Marcha ' + p.marcha)} ${chip('Volante: ' + p.volante)}
        <p>${escapar(p.texto)}</p>
      </li>`).join('')}
    </ol>

    <h3>Referencias visuales</h3>
    <ul class="teo-lista">${tipo.referencias.map(r => `<li>${escapar(r)}</li>`).join('')}</ul>

    <h3>Errores frecuentes</h3>
    <div class="teo-errores">
      ${tipo.errores.map(e => `<div class="teo-error">
        <p class="teo-error-titulo">✘ ${escapar(e.error)}</p>
        <p>${escapar(e.correccion)}</p>
      </div>`).join('')}
    </div>

    <h3>Seguridad</h3>
    <ul class="teo-lista">${tipo.seguridad.map(s => `<li>${escapar(s)}</li>`).join('')}</ul>

    <div class="acciones">
      <button type="button" class="btn" data-practicar="${tipo.id}">Practicar en el simulador</button>
    </div>`;
}

export function vistaEstacionamiento() {
  const v = el(`<section>
    <h1>Estacionamiento</h1>
    <p class="subtitulo">Las tres maniobras del examen práctico: teoría ilustrada y un simulador para practicarlas.</p>
    <div id="teo-contenido">
      <div class="estado-carga" role="status"><div class="spinner" aria-hidden="true"></div><p>Cargando contenido…</p></div>
    </div>
  </section>`);

  cargarTeoria().then(datos => {
    const cont = v.querySelector('#teo-contenido');
    cont.innerHTML = `
      <div class="acciones teo-cta">
        <a class="btn" href="#/simulador">Ir directo al simulador</a>
      </div>
      <div class="teo-tabs" role="tablist" aria-label="Tipo de estacionamiento">
        ${datos.tipos.map((t, i) => `
          <button type="button" role="tab" id="teo-tab-${t.id}" aria-controls="teo-panel-${t.id}"
                  aria-selected="${i === 0}" ${i === 0 ? '' : 'tabindex="-1"'}>${escapar(t.titulo)}</button>`).join('')}
      </div>
      ${datos.tipos.map((t, i) => `
        <div class="panel teo-cuerpo" id="teo-panel-${t.id}" role="tabpanel"
             aria-labelledby="teo-tab-${t.id}" ${i === 0 ? '' : 'hidden'}>
          ${seccionTipo(t)}
        </div>`).join('')}
      <p class="teo-aviso">${escapar(datos.aviso)}</p>`;

    // pestañas accesibles (click + flechas)
    const tabs = [...cont.querySelectorAll('[role="tab"]')];
    function activar(tab) {
      for (const t of tabs) {
        const activa = t === tab;
        t.setAttribute('aria-selected', String(activa));
        t.tabIndex = activa ? 0 : -1;
        cont.querySelector('#' + t.getAttribute('aria-controls')).hidden = !activa;
      }
      tab.focus();
    }
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => activar(tab));
      tab.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') activar(tabs[(i + 1) % tabs.length]);
        if (e.key === 'ArrowLeft') activar(tabs[(i - 1 + tabs.length) % tabs.length]);
      });
    });

    // “Practicar en el simulador” preselecciona el ejercicio
    cont.addEventListener('click', e => {
      const btn = e.target.closest('[data-practicar]');
      if (!btn) return;
      try { sessionStorage.setItem('sim-ejercicio', btn.dataset.practicar); } catch { /* sin storage */ }
      location.hash = '#/simulador';
    });
  }).catch(err => {
    v.querySelector('#teo-contenido').replaceChildren(el(`<div class="estado-error" role="alert">
      <p><strong>No se pudo cargar el contenido.</strong></p>
      <p>${escapar(err.message)}</p>
    </div>`));
  });

  return v;
}
