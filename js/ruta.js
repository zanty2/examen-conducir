// Parser pequeño y puro para las rutas por hash. Mantener los parámetros
// separados evita que un deep-link se confunda con una pantalla inexistente.
export function leerRuta(hash = '') {
  const crudo = String(hash).replace(/^#/, '') || '/';
  const corte = crudo.indexOf('?');
  const ruta = (corte >= 0 ? crudo.slice(0, corte) : crudo) || '/';
  const query = corte >= 0 ? crudo.slice(corte + 1) : '';
  return { ruta: ruta.startsWith('/') ? ruta : `/${ruta}`, params: new URLSearchParams(query) };
}

export function armarRuta(ruta, params = {}) {
  const query = params instanceof URLSearchParams ? params : new URLSearchParams(params);
  const sufijo = query.toString();
  return `#${ruta}${sufijo ? `?${sufijo}` : ''}`;
}

// Sección del nav que corresponde a un quiz en curso o a su resultado: la
// de la pantalla a la que vuelve "Salir" (el catálogo, las señales, etc.).
export function seccionDeQuiz(opts) {
  return leerRuta(opts?.volver || '#/').ruta;
}

// Links viejos del juego, de cuando vivía en la raíz de sacaelregistro.com.ar:
// #/cuadra, #/encerrado, #/cochera o #/1…#/3 (con /como o sin), y ?n=… en la
// portada (por si un acortador perdía el fragmento). Solo los tres niveles que
// había entonces: los que vinieron después nunca tuvieron links en la raíz.
const NIVELES_DEL_JUEGO = ['1', '2', '3', 'cuadra', 'encerrado', 'cochera'];
export function esLinkDelJuego(ruta, search = '') {
  const m = String(ruta || '').match(/^\/([^/]+)(\/como)?\/?$/);
  if (m) return NIVELES_DEL_JUEGO.includes(m[1].toLowerCase());
  if (ruta && ruta !== '/') return false;
  const n = new URLSearchParams(search || '').get('n');
  return n !== null && NIVELES_DEL_JUEGO.includes(n.trim().toLowerCase());
}
