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

function aplicar(tema) {
  document.documentElement.dataset.tema = tema;
  const btn = document.getElementById('btn-tema');
  if (btn) {
    const oscuro = tema === 'oscuro';
    btn.setAttribute('aria-pressed', String(oscuro));
    btn.title = oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  }
}

export function iniciarTema() {
  aplicar(vigente());
  document.getElementById('btn-tema')?.addEventListener('click', () => {
    const nuevo = vigente() === 'oscuro' ? 'claro' : 'oscuro';
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch { /* si no se puede guardar, al menos cambia en esta visita */ }
    aplicar(nuevo);
  });
  // si nunca eligió, acompaña los cambios del sistema (p. ej. al anochecer)
  consulta.addEventListener('change', () => {
    if (!guardado()) aplicar(vigente());
  });
}
