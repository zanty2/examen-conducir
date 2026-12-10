// Íconos de línea propios (SVG en línea, sin pedidos a la red): un trazo,
// un grosor y un tamaño para todo el sitio, en lugar de los emoji de color,
// que cada teléfono dibuja distinto. Siguen el vocabulario de CLAUDE.md
// (un concepto, un ícono) y son siempre decorativos: el nombre accesible lo
// da la palabra que los acompaña.

const TRAZOS = {
  // Preguntas: globo de diálogo con signo de pregunta
  preguntas: '<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z"/><path d="M10.2 8.9a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.3"/><path d="M12 13.6v.01"/>',
  // Señales: cartel redondo sobre su poste
  senales: '<circle cx="12" cy="8.5" r="5.5"/><path d="M12 14v7M9 21h6"/><path d="M9.5 8.5h5"/>',
  // Examen: tablero con una marca de correcto
  examen: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 3h6v3H9z"/><path d="m8.8 13.2 2.3 2.3 4.2-4.6"/>',
  // Catálogo: libro abierto
  catalogo: '<path d="M12 6.5c-1.8-1.4-4.6-2-8-1.6v13.5c3.4-.4 6.2.2 8 1.6 1.8-1.4 4.6-2 8-1.6V4.9c-3.4-.4-6.2.2-8 1.6z"/><path d="M12 6.5V20"/>',
  // Estacionar: la P de estacionamiento en su recuadro
  estacionar: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 16.5v-9h2.8a2.6 2.6 0 0 1 0 5.2H10"/>',
  // Juego «¿Cómo salís de esta?»: un joystick (mando) de línea
  juego: '<path d="M7.5 6.5h9a4 4 0 0 1 3.9 3.2l1 5.3a2.6 2.6 0 0 1-4.4 2.3l-1.9-2.1a1.5 1.5 0 0 0-1.1-.5h-4a1.5 1.5 0 0 0-1.1.5L7 17.3a2.6 2.6 0 0 1-4.4-2.3l1-5.3a4 4 0 0 1 3.9-3.2z"/><path d="M8 9.5v3M6.5 11h3"/><path d="M15.5 10.2v.01M17.5 12v.01"/>',
  // Mejor intento
  trofeo: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0z"/><path d="M8 6.5H5.5a2.5 2.5 0 0 0 2.6 3.4M16 6.5h2.5a2.5 2.5 0 0 1-2.6 3.4"/><path d="M12 13.5v3.5M8.5 20h7M10 17h4"/>',
  // Tiempo del simulacro
  reloj: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.3 1.6M10 3h4"/>',
  // Tendencia de los simulacros
  tendencia: '<path d="M4 18 9.5 12l3.5 3.5L20 8"/><path d="M15 8h5v5"/>',
  // Recomendado
  estrella: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
  // Pista (y la recomendación del resultado del simulador): lamparita
  pista: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2v.2h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  // Teclado (atajos del simulador)
  teclado: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M7 14h.01M17 14h.01M10 14h4"/>',
  // Errores frecuentes
  aviso: '<path d="M12 4.5 20.5 19h-17z"/><path d="M12 10v4M12 16.6v.01"/>',
};

export function icono(nombre, clase = '') {
  const trazo = TRAZOS[nombre];
  if (!trazo) return '';
  return `<svg class="ico${clase ? ` ${clase}` : ''}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${trazo}</svg>`;
}
