// Tema guardado antes de pintar, para que no aparezca un destello claro al abrir
// la página de noche. Lo cargan index.html y juego/index.html en el <head>: es un
// script clásico y bloqueante en un archivo propio porque la CSP del sitio
// publicado no deja scripts escritos dentro del HTML. Misma clave «tema» que
// js/tema.js.
try {
  var t = localStorage.getItem('tema');
  if (t === 'claro' || t === 'oscuro') document.documentElement.dataset.tema = t;
} catch (e) { /* navegación privada: queda el tema del sistema */ }
