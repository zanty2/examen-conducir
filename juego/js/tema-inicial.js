// Tema guardado antes de pintar, para que no aparezca un destello claro al
// abrir el juego de noche. Es lo mismo que el script del <head> de ../index.html
// (misma clave «tema» que ../js/tema.js), pero en un archivo: la CSP del juego
// no deja scripts escritos dentro del HTML. Script clásico y bloqueante.
try {
  var t = localStorage.getItem('tema');
  if (t === 'claro' || t === 'oscuro') document.documentElement.dataset.tema = t;
} catch (e) { /* navegación privada: queda el tema del sistema */ }
