// Si a los 12 s la aplicación no arrancó (un módulo que no cargó o un navegador
// sin soporte), el spinner de index.html se reemplaza por un aviso con Reintentar.
// También en el juego (juego/index.html), que al arrancar saca #carga entero.
// Script clásico, aparte de los módulos: tiene que correr aunque ellos fallen, y
// en un archivo propio porque la CSP del sitio no deja scripts dentro del HTML.
setTimeout(function () {
  var carga = document.querySelector('#app .estado-carga, #carga .estado-carga');
  if (window.__appLista || !carga) return;
  var aviso = document.createElement('div');
  aviso.className = 'estado-error';
  aviso.setAttribute('role', 'alert');
  aviso.innerHTML = '<p><strong>La página no terminó de cargar.</strong> Revisá tu conexión.</p>'
    + '<p><button class="btn" type="button"><span aria-hidden="true">↺</span> Reintentar</button></p>';
  aviso.querySelector('button').addEventListener('click', function () { location.reload(); });
  carga.parentNode.replaceChild(aviso, carga);
}, 12000);
