// Traspaso del progreso desde el dominio viejo (examen-conducir.vercel.app).
//
// El progreso del teórico vive en el localStorage de cada dominio y otro dominio no
// lo puede leer. La página que quedó en el dominio viejo (dominio-viejo/index.html)
// lo junta y redirige acá con todo en el fragmento:
//
//   https://sacaelregistro.com.ar/?r=examen-conducir#traspaso=<base64url de JSON>
//
// El fragmento no llega a ningún servidor. Este módulo lo lee antes que nadie
// (app.js lo importa primero, antes que progreso.js, que migra claves al cargarse),
// guarda solo las claves que acá todavía no existen (nunca pisa progreso de este
// dominio) y deja en la dirección la ruta original, así ni el router ni la
// medición ven el traspaso.

export const VERSION_TRASPASO = 1;
const MARCA = '#traspaso=';
const TOPE_VALOR = 2 * 1024 * 1024;   // localStorage da ~5 MB por dominio

// Lo único que se acepta: el progreso del teórico (también las claves del prototipo,
// que progreso.js migra) y el tema elegido.
export function claveTraspasable(clave) {
  return clave === 'tema' || /^examen-conducir:[\w-]+$/.test(clave) || /^boceto-ux:[\w-]+$/.test(clave);
}

// Ruta del sitio a la que se vuelve después del traspaso (#/…), o ''.
export function rutaValida(ruta) {
  return typeof ruta === 'string' && /^#\/[^#\s]*$/.test(ruta) && ruta.length <= 300 ? ruta : '';
}

// { v, ruta, datos } desde el fragmento, o null si no hay traspaso o no se entiende.
export function leerTraspaso(hash) {
  const h = String(hash || '');
  if (!h.startsWith(MARCA)) return null;
  try {
    const b64 = h.slice(MARCA.length).replace(/-/g, '+').replace(/_/g, '/');
    const binario = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const texto = new TextDecoder().decode(Uint8Array.from(binario, c => c.charCodeAt(0)));
    const paquete = JSON.parse(texto);
    if (!paquete || paquete.v !== VERSION_TRASPASO || typeof paquete.datos !== 'object' || paquete.datos === null) return null;
    return { v: paquete.v, ruta: rutaValida(paquete.ruta), datos: paquete.datos };
  } catch {
    return null;
  }
}

// La práctica a medias se recibe una sola vez: al terminarla o descartarla acá se borra su
// clave, y la copia del dominio viejo, que ya no cambia, la traería de vuelta en cada entrada.
const SESION_RECIBIDA = 'sacaelregistro:sesion-recibida';

// Guarda lo que falta. Devuelve las claves que se guardaron.
export function aplicarTraspaso(datos, almacen) {
  const guardadas = [];
  let yaRecibida = false;
  try { yaRecibida = almacen.getItem(SESION_RECIBIDA) !== null; } catch { /* bloqueado: tampoco se va a guardar */ }
  for (const [clave, valor] of Object.entries(datos || {})) {
    if (!claveTraspasable(clave) || typeof valor !== 'string' || valor.length > TOPE_VALOR) continue;
    const esSesion = clave.endsWith(':sesion-activa');
    if (esSesion && yaRecibida) continue;
    try {
      if (almacen.getItem(clave) !== null) continue;   // lo de este dominio manda
      almacen.setItem(clave, valor);
      guardadas.push(clave);
      if (esSesion) almacen.setItem(SESION_RECIBIDA, '1');
    } catch { /* almacenamiento lleno o bloqueado: se sigue con lo demás */ }
  }
  return guardadas;
}

// Con el almacenamiento bloqueado (Safari sin cookies, por ejemplo) hasta leer
// `localStorage` tira un error.
function almacenDelNavegador() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

// En el navegador: si la dirección trae un traspaso, se guarda y se limpia la
// dirección (queda la ruta original). Devuelve las claves guardadas, o null si
// no había traspaso.
export function recibirTraspaso({ ubicacion = location, almacen, historial = history } = {}) {
  if (!String(ubicacion.hash || '').startsWith(MARCA)) return null;
  const paquete = leerTraspaso(ubicacion.hash);
  const destino = almacen === undefined ? almacenDelNavegador() : almacen;
  const guardadas = paquete && destino ? aplicarTraspaso(paquete.datos, destino) : [];
  try {
    historial.replaceState(historial.state, '', `${ubicacion.pathname}${ubicacion.search}${paquete ? paquete.ruta : ''}`);
  } catch { /* sin history: queda el fragmento, que el router trata como la portada */ }
  return guardadas;
}

// Corre al importarse: app.js lo importa antes que cualquier módulo que lea el
// progreso o la dirección. Un error acá nunca frena la app.
if (typeof window !== 'undefined') {
  try { recibirTraspaso(); } catch { /* sin traspaso: el sitio arranca igual */ }
}
