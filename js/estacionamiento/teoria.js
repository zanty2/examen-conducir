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
  // en el auto propio las cuatro ruedas van encima del cuerpo, asomando y con
  // un borde claro suave (las delanteras giran); en los ajenos, debajo y al ras
  const propio = clase.includes('propio');
  const todas = propio
    ? rueda(13, -9, ruedas) + rueda(13, 9, ruedas) + rueda(-13, -9, 0) + rueda(-13, 9, 0)
    : rueda(13, -8, 0) + rueda(13, 8, 0) + rueda(-13, -8, 0) + rueda(-13, 8, 0);
  return `<g transform="translate(${x} ${y}) rotate(${ang})" class="${clase}">
    ${propio ? '' : todas}
    <rect x="-22" y="-9" width="44" height="18" rx="3.6" class="tsvg-cuerpo"/>
    <rect x="2" y="-6.6" width="7" height="13.2" rx="1.6" class="tsvg-vidrio"/>
    <rect x="-15" y="-6" width="4.4" height="12" rx="1.4" class="tsvg-vidrio"/>
    <path d="M 17.5 -4 L 21.4 0 L 17.5 4 Z" class="tsvg-vidrio"/>
    ${propio ? todas : ''}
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
  // Hueco entre los grises: 62 u (6,2 m ≈ auto y medio), como en el simulador.
  const W = 170, H = 92;
  const vereda = `<rect x="0" y="70" width="${W}" height="22" class="tsvg-vereda"/>
    <line x1="0" y1="70" x2="${W}" y2="70" class="tsvg-cordon"/>`;
  const fila = (conMarca) => `
    ${vereda}
    ${svgObjetivo(79, 61, 56, 20)}
    ${svgAuto(26, 61, 0, 'tsvg-ajeno')}
    ${svgAuto(132, 61, 0, 'tsvg-ajeno')}
    ${conMarca ? svgMarca(110, 18, 70) : ''}`;

  return [
    panel(1, 'Frená en paralelo al auto de adelante', W, H, `
      ${fila(false)}
      ${svgAuto(132, 39, 0, 'tsvg-propio')}
      ${svgCota(132, 48, 132, 52, '~0,7 m')}
      ${svgFlecha('M 68 39 L 100 39')}
      <text x="132" y="26" class="tsvg-texto" text-anchor="middle">colas alineadas</text>`),
    panel(2, 'Reversa recta hasta la referencia y volante a fondo al cordón', W, H, `
      ${fila(true)}
      <path d="M 132 39 L 112 39 Q 94 39 84 49" class="tsvg-trayecto"/>
      ${svgAuto(76, 49, -38, 'tsvg-propio', 30)}
      ${svgFlecha('M 62 60 L 53 67', 'tsvg-flecha')}
      <text x="110" y="14" class="tsvg-texto" text-anchor="middle">tu eje trasero en la cola del gris</text>`),
    panel(3, 'Enderezá, pasá la cola del de adelante y contravolante', W, H, `
      ${fila(false)}
      <path d="M 98 45 Q 85 50 78 54" class="tsvg-trayecto"/>
      ${svgAuto(74, 55, -17, 'tsvg-propio', -30)}
      ${svgFlecha('M 60 60 L 52 63')}
      <text x="100" y="20" class="tsvg-texto" text-anchor="middle">tu trompa ya pasó la cola del gris</text>`),
    panel(4, 'Centrate en el espacio, paralelo al cordón', W, H, `
      ${fila(false)}
      ${svgAuto(79, 61, 0, 'tsvg-propio')}
      ${svgCota(52, 78, 106, 78, 'espacio parejo')}
      <text x="79" y="26" class="tsvg-texto" text-anchor="middle">ruedas derechas, auto alineado ✓</text>`),
  ];
}

function panelesOblicuo() {
  // Bahías a 45° en contra del sentido de circulación (se entra de cola):
  // líneas cada 34 u en horizontal, profundidad 44 u hacia abajo-izquierda.
  // Grises en las bahías 1 y 3, objetivo en la del medio.
  const W = 190, H = 100;
  const bahias = (conMarca) => {
    let lineas = '';
    for (let i = 0; i < 4; i++) {
      const bx = 50 + i * 34;
      lineas += `<line x1="${bx}" y1="47" x2="${bx - 44}" y2="91" class="tsvg-linea"/>`;
    }
    return `
      <rect x="0" y="91" width="${W}" height="9" class="tsvg-vereda"/>
      <line x1="0" y1="91" x2="${W}" y2="91" class="tsvg-cordon"/>
      ${lineas}
      ${svgAuto(46.5, 67.5, -45, 'tsvg-ajeno')}
      ${svgAuto(114.5, 67.5, -45, 'tsvg-ajeno')}
      ${svgObjetivo(83, 65, 44, 20, -45)}
      ${conMarca ? svgMarca(136, 18, 47) : ''}`;
  };
  return [
    panel(1, 'Pasá de largo la bahía, con las ruedas derechas', W, H, `
      ${bahias(true)}
      ${svgAuto(150, 27, 0, 'tsvg-propio')}
      ${svgCota(150, 37, 150, 47, '~1 m')}
      ${svgFlecha('M 96 27 L 124 27')}
      <text x="86" y="14" class="tsvg-texto" text-anchor="middle">frená con tu eje trasero en la línea amarilla</text>`),
    panel(2, 'Volante a fondo y marcha atrás: la cola entra en diagonal', W, H, `
      ${bahias(true)}
      <path d="M 136 27 Q 128 34 110 38" class="tsvg-trayecto"/>
      ${svgAuto(119.6, 28, -45, 'tsvg-propio', 30)}
      ${svgFlecha('M 104 44 L 96 52')}`),
    panel(3, 'Enderezá cuando quedes paralelo a las líneas', W, H, `
      ${bahias(false)}
      ${svgAuto(101.8, 46, -45, 'tsvg-propio')}
      ${svgFlecha('M 88 60 L 80 68')}
      <text x="120" y="16" class="tsvg-texto" text-anchor="middle">líneas parejas a los costados</text>`),
    panel(4, 'Retrocedé hasta el fondo y frená', W, H, `
      ${bahias(false)}
      ${svgAuto(83, 65, -45, 'tsvg-propio')}
      <text x="120" y="16" class="tsvg-texto" text-anchor="middle">trompa hacia el carril, listo para salir ✓</text>`),
  ];
}

function panelesPerpendicular() {
  // Método marcha atrás (como lo enseñan las autoescuelas): se pasa de largo
  // el espacio y la cola entra en un cuarto de círculo en reversa.
  const W = 170, H = 100;
  const bahias = (conMarca) => {
    let lineas = '';
    for (let i = 0; i < 6; i++) {
      const bx = 22 + i * 26;
      lineas += `<line x1="${bx}" y1="50" x2="${bx}" y2="95" class="tsvg-linea"/>`;
    }
    return `
      <rect x="0" y="95" width="${W}" height="5" class="tsvg-vereda"/>
      <line x1="0" y1="95" x2="${W}" y2="95" class="tsvg-cordon"/>
      ${lineas}
      ${svgAuto(35, 73, -90, 'tsvg-ajeno')}
      ${svgAuto(61, 73, -90, 'tsvg-ajeno')}
      ${svgAuto(113, 73, -90, 'tsvg-ajeno')}
      ${svgObjetivo(87, 73, 24, 36)}
      ${conMarca ? svgMarca(124, 20, 50) : ''}`;
  };
  return [
    panel(1, 'Pasá de largo el espacio, con las ruedas derechas', W, H, `
      ${bahias(true)}
      ${svgAuto(138, 34, 0, 'tsvg-propio')}
      ${svgCota(138, 44, 138, 50, '~1,5 m')}
      ${svgFlecha('M 76 34 L 106 34')}
      <text x="95" y="14" class="tsvg-texto" text-anchor="middle">frená con tu eje trasero en la línea amarilla</text>`),
    panel(2, 'Volante a fondo y marcha atrás: la cola entra sola', W, H, `
      ${bahias(true)}
      <path d="M 136 32 L 124 33 Q 120 58 98 57" class="tsvg-trayecto"/>
      ${svgAuto(112, 31, -40, 'tsvg-propio', 30)}
      ${svgFlecha('M 91 49 L 84 56')}`),
    panel(3, 'Enderezá cuando quedes derecho entre las líneas', W, H, `
      ${bahias(false)}
      ${svgAuto(87, 62, -90, 'tsvg-propio')}
      ${svgFlecha('M 87 79 L 87 87')}
      <text x="55" y="16" class="tsvg-texto" text-anchor="middle">líneas parejas en los dos espejos</text>`),
    panel(4, 'Retrocedé hasta el fondo y frená', W, H, `
      ${bahias(false)}
      ${svgAuto(87, 71, -90, 'tsvg-propio')}
      <text x="55" y="16" class="tsvg-texto" text-anchor="middle">trompa hacia el pasillo, listo para salir ✓</text>`),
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

    ${tipo.variante ? `
    <h3>${escapar(tipo.variante.titulo)}</h3>
    <ol class="teo-pasos">
      ${tipo.variante.pasos.map(p => `<li><p>${escapar(p)}</p></li>`).join('')}
    </ol>` : ''}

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
