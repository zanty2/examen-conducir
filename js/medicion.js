// Medición anónima de uso de todo el sitio (el teórico y el juego) con PostHog,
// sin su librería (pesa más que el juego).
//
// Para qué: saber cuánta gente llega (y desde qué reel), qué secciones y niveles
// usa y si vuelve. Cada evento lleva un identificador al azar guardado en este
// navegador (así se ve si la persona vuelve otro día) y uno de sesión, que lleva
// anotado el reel de origen. No se manda nada personal y en PostHog se descarta la
// IP. Se apaga con una sola elección para todo el sitio: la casilla del pie o la de
// los ajustes del juego.
//
// No sale nada a la red si falta la clave del proyecto, si se apagó, fuera del
// sitio publicado (`DESTINO.dominios`: vistas previas, otras direcciones) o en la
// compu, la red de la casa o Tailscale. Con `?medicion=prueba` se manda igual, con
// los eventos de toda esa visita marcados como prueba.

export const DESTINO = {
  clave: 'phc_rJrX5rJUBLiDmA8yukdDrMdJjmsDTc6qLfdfidoi7D92',   // «Project token» de PostHog: pública por diseño (solo escribe)
  host: 'https://us.i.posthog.com',   // región US; para EU: https://eu.i.posthog.com
  // Donde está publicado el sitio (también sus subdominios, como www). Si se sirve en
  // otra dirección, sumarla acá: en las demás solo se mide con ?medicion=prueba.
  dominios: ['sacaelregistro.com.ar', 'examen-conducir.vercel.app'],
};

// Las claves conservan el prefijo del juego publicado antes de la integración:
// así no se pierden el regreso de quien ya jugó ni la medición que alguien apagó.
const PREFIJO = 'estacionar:';
const SESION_MAX_MS = 30 * 60 * 1000;   // 30 minutos sin eventos: sesión nueva
const REGISTRO_MAX = 200;   // lo que lista window.__medicion.eventos: entra un examen entero (70 preguntas)
const VERSION = '2026-12-11';
const CAMPOS_UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

// En la compu, la red de la casa o Tailscale no se mide (son pruebas).
export function esLocal(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h === '::1' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (!m) return false;
  const a = Number(m[1]), b = Number(m[2]);
  return a === 0 || a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
    || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254);
}

// ¿Es la dirección del sitio publicado (o un subdominio suyo)? Una vista previa
// de Vercel (examen-conducir-git-…vercel.app) no lo es.
export function esDelSitio(host, dominios = DESTINO.dominios) {
  const h = String(host || '').toLowerCase();
  return dominios.some(d => h === d || h.endsWith(`.${d}`));
}

// Sistema, navegador y tipo de dispositivo, con los nombres que usa PostHog.
// No se manda el user agent entero.
export function describirEntorno(ua) {
  const s = String(ua || '');
  const instagram = /Instagram/i.test(s);
  const facebook = /FBAN|FBAV|FB_IAB/i.test(s);
  const os = /Android/i.test(s) ? 'Android' : /iPhone|iPad|iPod/i.test(s) ? 'iOS'
    : /Windows/i.test(s) ? 'Windows' : /Macintosh|Mac OS X/i.test(s) ? 'Mac OS X' : /Linux/i.test(s) ? 'Linux' : 'Otro';
  const navegador = instagram ? 'Instagram' : facebook ? 'Facebook Mobile' : /SamsungBrowser/i.test(s) ? 'Samsung Internet'
    : /EdgA?\/|EdgiOS/i.test(s) ? 'Microsoft Edge' : /Firefox|FxiOS/i.test(s) ? 'Firefox'
    : /CriOS|Chrome/i.test(s) ? 'Chrome' : /Safari/i.test(s) ? 'Safari' : 'Otro';
  const dispositivo = /iPad|Tablet/i.test(s) ? 'Tablet' : /Mobi|Android|iPhone|iPod/i.test(s) ? 'Mobile' : 'Desktop';
  return { os, navegador, dispositivo, instagram };
}

// Lo que la medición toma del navegador (solo en el navegador, no en las pruebas de Node).
// `instalada`: abierta como app instalada (desde el ícono de inicio).
export function entornoDelNavegador() {
  const comoApp = typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches;
  return {
    ua: navigator.userAgent, pantallaAncho: screen.width, pantallaAlto: screen.height,
    ventanaAncho: window.innerWidth, ventanaAlto: window.innerHeight,
    instalada: comoApp || navigator.standalone === true,
  };
}

// Origen de la visita: `?r=reel03` (el link de cada reel) y los utm_* si vienen.
export function leerOrigen(search) {
  const p = new URLSearchParams(search || '');
  const limpio = v => String(v).slice(0, 60).replace(/[^\w.\-]/g, '');
  const o = {};
  const ref = p.get('r') || p.get('ref');
  if (ref && limpio(ref)) o.ref = limpio(ref);
  for (const c of CAMPOS_UTM) { const v = p.get(c); if (v && limpio(v)) o[c] = limpio(v); }
  return o;
}

// La ruta de la pantalla, que en el sitio y en el juego va en el fragmento: «#/examen»,
// «#/cochera/como». Va en `$pathname`, que sin esto sería «/» en todo el teórico: la
// pestaña «Paths» de Web Analytics y los insights agrupan por esa propiedad. «Entry paths»,
// «End paths», el rebote por página y «Page reports» no: salen de la dirección cortada en
// el «#» y siguen viendo «/» (CLAUDE.md, «Medición»). Sin los parámetros de la ruta
// (#/catalogo?q=…: pueden traer lo que la persona escribió) ni lo que no sea una ruta
// (#traspaso=…); vacía en la portada («#/» o sin fragmento).
export function rutaDelFragmento(hash) {
  const m = String(hash || '').match(/^#((?:\/[\w-]+)+)/);
  return m ? `#${m[1].slice(0, 80)}` : '';
}

function dominioDe(url) {
  try { return url ? new URL(url).hostname : ''; } catch (e) { return ''; }
}

function bytesAleatorios(n) {
  const b = new Uint8Array(n);
  try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256); }
  return b;
}

// UUID v7: los primeros 48 bits son la hora en milisegundos (PostHog lo usa
// para ordenar sesiones). `crypto.randomUUID` no existe fuera de HTTPS.
export function uuidv7(ms, aleatorio = bytesAleatorios) {
  const b = aleatorio(16);
  let t = Math.max(0, Math.floor(ms));
  for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function almacenLocal() {
  return {
    leer(k) {
      try { const t = window.localStorage.getItem(PREFIJO + k); return t ? JSON.parse(t) : null; } catch (e) { return null; }
    },
    escribir(k, v) {
      try { window.localStorage.setItem(PREFIJO + k, JSON.stringify(v)); } catch (e) { /* bloqueado: queda en memoria */ }
    },
    borrar(k) {
      try { window.localStorage.removeItem(PREFIJO + k); } catch (e) { /* bloqueado */ }
    },
  };
}

// La elección de medir o no vale para todo el sitio (clave `medir`). Si nunca se
// eligió así, se respeta la del juego publicado antes de la integración, que la
// guardaba en sus ajustes (`ajustes.medir`), y se pasa a la clave propia: el juego
// ya no la guarda ahí y se perdería la próxima vez que guarde sus ajustes.
export function leerActiva(almacen = almacenLocal()) {
  const elegida = almacen.leer('medir');
  if (typeof elegida === 'boolean') return elegida;
  const ajustes = almacen.leer('ajustes');
  if (ajustes && ajustes.medir === false) {
    almacen.escribir('medir', false);
    return false;
  }
  return true;
}

function enviarPorRed(url, cuerpo) {
  if (typeof fetch !== 'function') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  // keepalive: el pedido sale aunque la persona cierre o cambie de página enseguida.
  fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: cuerpo, credentials: 'omit' })
    .catch(() => { /* sin red o bloqueado: se pierde ese evento, el sitio sigue */ });
}

export function crearMedicion({
  destino = DESTINO,
  activa = null,                // opcional (pruebas): si no, la elección guardada (leerActiva)
  ubicacion,                    // location (o un objeto con origin, pathname, hash, hostname, search)
  referente = '',
  entorno = () => ({}),         // { ua, pantallaAncho, pantallaAlto, ventanaAncho, ventanaAlto, instalada }
  fijas = {},                   // propiedades de todos los eventos de la página (p. ej. { seccion: 'juego' })
  pantalla = null,              // opcional: () => la ruta de la pantalla que dibuja el router («/examen», «/cochera/como»,
                                // «/» en la portada); si no la da (o todavía no arrancó), la del fragmento
  almacen = almacenLocal(),
  enviar = enviarPorRed,
  ahora = () => Date.now(),
  aleatorio = bytesAleatorios,
} = {}) {
  const prueba = new URLSearchParams(ubicacion.search || '').get('medicion') === 'prueba';
  const local = esLocal(ubicacion.hostname);
  const publicado = !destino.dominios || esDelSitio(ubicacion.hostname, destino.dominios);
  const origen = leerOrigen(ubicacion.search);
  const registro = [];
  // El identificador y la sesión se leen siempre de lo guardado, que otra página puede
  // renovar o borrar. Acá quedan solo si no se pudieron guardar.
  let id = null;
  let sesion = null;
  // Sin almacenamiento (modo privado de algunos navegadores) la elección vale solo en esta página.
  let elegidaEnMemoria = null;
  const estaActiva = activa || (() => (elegidaEnMemoria === null ? leerActiva(almacen) : elegidaEnMemoria));

  const conDestino = dePrueba => !!destino.clave && (dePrueba || (!local && publicado));

  function identificador() {
    const guardado = id || almacen.leer('id');
    if (typeof guardado === 'string' && guardado) return guardado;
    const nuevo = uuidv7(ahora(), aleatorio);
    almacen.escribir('id', nuevo);
    id = almacen.leer('id') === nuevo ? null : nuevo;
    return nuevo;
  }

  // La sesión en curso; vacía si no hay o venció.
  function leerSesion(t) {
    const s = sesion || almacen.leer('sesion');
    return s && typeof s.id === 'string' && t - s.ultimo < SESION_MAX_MS ? s : {};
  }

  // La renueva o abre otra. Lleva anotado el link por el que llegó la visita y si es una
  // prueba, porque los links entre el juego y el teórico no llevan la consulta: así
  // valen en las dos secciones, vencen con la sesión y se borran al apagar la medición.
  function renovarSesion() {
    const t = ahora();
    const s = leerSesion(t);
    if (!s.id) s.id = uuidv7(t, aleatorio);
    s.ultimo = t;
    if (Object.keys(origen).length) s.origen = origen;   // entero: no se mezclan dos links
    if (prueba) s.prueba = true;
    almacen.escribir('sesion', s);
    const guardada = almacen.leer('sesion');
    sesion = guardada && guardada.id === s.id && guardada.ultimo === t ? null : s;
    return s;
  }

  // La de la pantalla que se ve: una ruta que no existe es la portada (o el menú del juego) y
  // un link viejo, la pantalla a la que lleva. Sin router, la forma del fragmento.
  function rutaDePantalla() {
    try {
      const r = pantalla && pantalla();
      if (typeof r === 'string') return rutaDelFragmento(`#${r}`);
    } catch (e) { /* el router todavía no arrancó */ }
    return rutaDelFragmento(ubicacion.hash);
  }

  function propiedadesBase(s) {
    const e = entorno() || {};
    const d = describirEntorno(e.ua);
    // Sin los parámetros de la dirección ni los de la ruta: pueden traer lo que la persona escribió.
    const ruta = rutaDePantalla();
    const p = {
      $lib: 'sacaelregistro',
      $lib_version: VERSION,
      $current_url: `${ubicacion.origin || ''}${ubicacion.pathname || ''}${ruta}`,
      $host: ubicacion.hostname || '',
      $pathname: `${ubicacion.pathname || ''}${ruta}`,   // «/#/examen», «/juego/#/cochera»: la pantalla, para PostHog
      $os: d.os,
      $browser: d.navegador,
      $device_type: d.dispositivo,
      instagram: d.instagram,
      ...s.origen,
      ...fijas,
    };
    if (e.pantallaAncho) { p.$screen_width = e.pantallaAncho; p.$screen_height = e.pantallaAlto; }
    if (e.ventanaAncho) { p.$viewport_width = e.ventanaAncho; p.$viewport_height = e.ventanaAlto; }
    if (e.instalada) p.instalada = true;
    if (s.prueba) p.prueba = true;
    return p;
  }

  // Se olvidan el identificador y la sesión, con su origen (en memoria y en el navegador).
  function olvidar() {
    id = null;
    sesion = null;
    almacen.borrar('id');
    almacen.borrar('sesion');
  }

  function evento(nombre, props = {}) {
    if (!estaActiva()) {
      // Apagada, quizá desde otra pestaña: tampoco queda nada en memoria.
      id = null;
      sesion = null;
      return null;
    }
    const s = renovarSesion();
    const cuerpo = {
      api_key: destino.clave,
      event: nombre,
      distinct_id: identificador(),
      properties: { ...propiedadesBase(s), ...props, $session_id: s.id, $process_person_profile: false },
      timestamp: new Date(ahora()).toISOString(),
    };
    registro.push({ evento: nombre, ...cuerpo.properties });
    if (registro.length > REGISTRO_MAX) registro.shift();
    if (conDestino(s.prueba)) {
      try { enviar(`${destino.host.replace(/\/+$/, '')}/i/v0/e/`, JSON.stringify(cuerpo)); } catch (e) { /* nunca frena el sitio */ }
    }
    return cuerpo;
  }

  return {
    evento,
    // Una por pantalla: alimenta llegadas, orígenes, secciones y regreso. La página
    // anterior va sin sus parámetros (fbclid, lo buscado en otro sitio).
    visita(props = {}) {
      return evento('$pageview', {
        $referrer: String(referente || '').split(/[?#]/)[0] || '$direct', $referring_domain: dominioDe(referente) || '$direct', ...props,
      });
    },
    // La elección de la persona, para todo el sitio. Apagarla olvida el identificador
    // y la sesión; si la vuelve a prender, empieza con otro identificador.
    fijarActiva(valor) {
      const v = !!valor;
      almacen.escribir('medir', v);
      elegidaEnMemoria = almacen.leer('medir') === v ? null : v;
      if (!v) olvidar();
    },
    apagar: olvidar,
    registro,
    get activa() { return !!estaActiva(); },
    get enviando() { return conDestino(prueba || leerSesion(ahora()).prueba) && !!estaActiva(); },
  };
}

// Una medición por página: la arranca js/app.js (o juego/js/principal.js) y
// cualquier módulo manda sus eventos con medir(). Sin arrancar (las pruebas en
// Node) no hace nada.
let actual = null;

export function iniciarMedicion(opciones) {
  actual = crearMedicion(opciones);
  if (typeof window !== 'undefined') {
    // Solo lectura, para las pruebas en el navegador.
    window.__medicion = {
      get eventos() { return actual.registro.slice(); },
      get activa() { return actual.activa; },
      get enviando() { return actual.enviando; },
    };
  }
  return actual;
}

export function medir(nombre, props) {
  return actual ? actual.evento(nombre, props) : null;
}
