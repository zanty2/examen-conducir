// Modo claro / oscuro.
// Sin elección guardada se sigue el tema del sistema; el botón fija uno y lo
// recuerda. El atributo data-tema del <html> es lo que el CSS consulta.

const CLAVE = 'tema';
const consulta = window.matchMedia('(prefers-color-scheme: dark)');

function guardado() {
  try {
    const t = localStorage.getItem(CLAVE);
    return t === 'claro' || t === 'oscuro' ? t : null;
  } catch {
    return null; // navegación privada
  }
}

function vigente() {
  return guardado() ?? (consulta.matches ? 'oscuro' : 'claro');
}

// El botón se llama siempre "Modo oscuro" y aria-pressed dice si está
// activo: un nombre que cambiara junto con el estado se leería al revés.
// La barra del navegador (y la de la app instalada) toma el color del
// encabezado del tema vigente: los <meta theme-color> de index.html solo
// siguen al sistema, no al tema elegido con el botón.
function aplicar(tema) {
  const raiz = document.documentElement;
  raiz.dataset.tema = tema;
  document.getElementById('btn-tema')?.setAttribute('aria-pressed', String(tema === 'oscuro'));
  const color = getComputedStyle(raiz).getPropertyValue('--superficie').trim();
  if (color) for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', color);
}

export function iniciarTema() {
  aplicar(vigente());
  document.getElementById('btn-tema')?.addEventListener('click', () => {
    // Desde lo que se ve, no desde lo guardado: puede haber cambiado en otra página o estar bloqueado.
    const nuevo = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch { /* si no se puede guardar, al menos cambia en esta visita */ }
    aplicar(nuevo);
  });
  // Elegido en el juego o en otra pestaña: se aplica al volver (Atrás devuelve la página
  // tal como quedó) o en el momento.
  const releer = () => { if (guardado()) aplicar(guardado()); };
  window.addEventListener('pageshow', releer);
  window.addEventListener('storage', e => { if (e.key === CLAVE) releer(); });
  // si nunca eligió, acompaña los cambios del sistema (p. ej. al anochecer)
  consulta.addEventListener('change', () => {
    if (!guardado()) aplicar(vigente());
  });
}
