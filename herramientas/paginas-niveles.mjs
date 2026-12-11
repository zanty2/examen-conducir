// Una página por nivel del juego: /juego/<id>/ (por ejemplo, /juego/cochera/).
//
// WhatsApp, Instagram y los buscadores no ven lo que va después del #: con #/cochera,
// todos los links mostraban la misma imagen. Esta es la página del juego
// (../juego/index.html) con el título, la descripción y la imagen de ese nivel. Al
// abrirla, js/principal.js entra al nivel y deja la dirección de siempre (/juego/#/cochera).
//
// No hay copias en el repositorio: preparar-publicacion.mjs las escribe en publicar/ y
// servir.mjs las arma en el momento, siempre desde la misma página y la misma lista de
// niveles. No van en el sitemap: para un buscador son la misma página del juego.

import { NIVELES } from '../juego/js/niveles.js';

const SITIO = 'https://sacaelregistro.com.ar';

const enHtml = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Generada por juego/herramientas/generar-imagenes.mjs.
export const imagenDeNivel = nivel => `juego/img/niveles/${nivel.id}.png`;

// Dirección escrita en /juego/ pasada a una que sirve una carpeta más abajo.
function desdeLaRaiz(direccion) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(direccion)) return direccion;   // https:, /algo
  if (direccion.startsWith('#')) return direccion;   // al arrancar, la dirección ya es la de /juego/
  return new URL(direccion, `${SITIO}/juego/`).href.slice(SITIO.length);
}

export function paginaDeNivel(html, nivel) {
  let p = html.replace(/(\s(?:href|src)=")([^"]*)"/g, (_, antes, direccion) => `${antes}${desdeLaRaiz(direccion)}"`);
  // Exige encontrar un solo lugar: si la página del juego cambia de forma, falla al armar
  // la publicación y no sale una página con los datos de otra.
  const cambiar = (patron, nuevo) => {
    const n = p.split(patron).length - 1;
    if (n !== 1) throw new Error(`juego/index.html: se esperaba un solo ${patron} y hay ${n}`);
    p = p.replace(patron, () => nuevo);
  };
  const meta = (nombre, valor) => cambiar(new RegExp(`(?<=<meta (?:name|property)="${nombre}" content=")[^"]*(?=">)`), enHtml(valor));
  const url = `${SITIO}/juego/${nivel.id}/`;
  const titulo = `${nivel.nombre} · ¿Cómo salís de esta?`;
  const descripcion = `${nivel.situacion} Se puede en ${nivel.par} movimientos. Se juega en el celular, sin instalar nada.`;
  cambiar(/(?<=<title>)[^<]*(?=<\/title>)/, enHtml(titulo));
  cambiar(/(?<=<link rel="canonical" href=")[^"]*(?=">)/, url);
  meta('description', descripcion);
  meta('og:url', url);
  meta('og:title', titulo);
  meta('og:description', descripcion);
  meta('og:image', `${SITIO}/${imagenDeNivel(nivel)}`);
  meta('og:image:alt', `${nivel.nombre}: la situación del nivel, vista desde arriba.`);
  return p;
}

// La página de /juego/<id>/, o null si esa dirección no es de un nivel.
export function paginaDeRuta(ruta, html) {
  const [, id] = ruta.match(/^\/juego\/([^/]+)\/$/) || [];
  const nivel = NIVELES.find(n => n.id === id);
  return nivel ? paginaDeNivel(html, nivel) : null;
}
