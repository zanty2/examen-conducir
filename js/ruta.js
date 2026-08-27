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
