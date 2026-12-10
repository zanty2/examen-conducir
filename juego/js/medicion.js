// Medición anónima de uso con PostHog, sin su librería (pesa más que el juego).
//
// Para qué: saber cuánta gente llega (y desde qué reel), qué niveles juega y si
// vuelve. Cada evento lleva un identificador al azar guardado en este navegador
// (así se ve si la persona vuelve otro día) y uno de sesión. No se manda nada
// personal y en PostHog se descarta la IP. El jugador lo apaga en Ajustes.
//
// No sale nada a la red si falta la clave del proyecto, si el jugador la apagó
// o si el juego corre en la compu o en la red de la casa. Con `?medicion=prueba`
// se manda igual desde la red de la casa, con los eventos marcados como prueba.

export const DESTINO = {
  clave: 'phc_rJrX5rJUBLiDmA8yukdDrMdJjmsDTc6qLfdfidoi7D92',   // «Project token» de PostHog: pública por diseño (solo escribe)
  host: 'https://us.i.posthog.com',   // región US; para EU: https://eu.i.posthog.com
};

const PREFIJO = 'estacionar:';
const SESION_MAX_MS = 30 * 60 * 1000;   // 30 minutos sin eventos: sesión nueva
const REGISTRO_MAX = 60;
const VERSION = '2026-12-01';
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

function enviarPorRed(url, cuerpo) {
  if (typeof fetch !== 'function') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, credentials: 'omit' })
    .catch(() => { /* sin red o bloqueado: se pierde ese evento, el juego sigue */ });
}

export function crearMedicion({
  destino = DESTINO,
  activa = () => true,          // el ajuste del jugador
  ubicacion,                    // location (o un objeto con origin, pathname, hash, hostname, search)
  referente = '',
  entorno = () => ({}),         // { ua, pantallaAncho, pantallaAlto, ventanaAncho, ventanaAlto }
  almacen = almacenLocal(),
  enviar = enviarPorRed,
  ahora = () => Date.now(),
  aleatorio = bytesAleatorios,
} = {}) {
  const prueba = new URLSearchParams(ubicacion.search || '').get('medicion') === 'prueba';
  const local = esLocal(ubicacion.hostname);
  const origen = leerOrigen(ubicacion.search);
  const registro = [];
  let id = null;
  let sesion = null;

  const conDestino = () => !!destino.clave && (!local || prueba);

  function identificador() {
    if (!id) {
      const guardado = almacen.leer('id');
      id = typeof guardado === 'string' && guardado ? guardado : uuidv7(ahora(), aleatorio);
      almacen.escribir('id', id);
    }
    return id;
  }

  function idSesion() {
    const t = ahora();
    let s = sesion || almacen.leer('sesion');
    if (!s || typeof s.id !== 'string' || !(t - s.ultimo < SESION_MAX_MS)) s = { id: uuidv7(t, aleatorio) };
    s.ultimo = t;
    sesion = s;
    almacen.escribir('sesion', s);
    return s.id;
  }

  function propiedadesBase() {
    const e = entorno() || {};
    const d = describirEntorno(e.ua);
    const p = {
      $lib: 'sacaelregistro-juego',
      $lib_version: VERSION,
      $current_url: `${ubicacion.origin || ''}${ubicacion.pathname || ''}${ubicacion.hash || ''}`,
      $host: ubicacion.hostname || '',
      $pathname: ubicacion.pathname || '',
      $os: d.os,
      $browser: d.navegador,
      $device_type: d.dispositivo,
      instagram: d.instagram,
      ...origen,
    };
    if (e.pantallaAncho) { p.$screen_width = e.pantallaAncho; p.$screen_height = e.pantallaAlto; }
    if (e.ventanaAncho) { p.$viewport_width = e.ventanaAncho; p.$viewport_height = e.ventanaAlto; }
    if (prueba) p.prueba = true;
    return p;
  }

  function evento(nombre, props = {}) {
    if (!activa()) return null;
    const cuerpo = {
      api_key: destino.clave,
      event: nombre,
      distinct_id: identificador(),
      properties: { ...propiedadesBase(), ...props, $session_id: idSesion(), $process_person_profile: false },
      timestamp: new Date(ahora()).toISOString(),
    };
    registro.push({ evento: nombre, ...cuerpo.properties });
    if (registro.length > REGISTRO_MAX) registro.shift();
    if (conDestino()) {
      try { enviar(`${destino.host.replace(/\/+$/, '')}/i/v0/e/`, JSON.stringify(cuerpo)); } catch (e) { /* nunca frena el juego */ }
    }
    return cuerpo;
  }

  return {
    evento,
    // Una por carga de la página: alimenta llegadas, orígenes y regreso.
    visita(props = {}) {
      return evento('$pageview', { $referrer: referente || '$direct', $referring_domain: dominioDe(referente) || '$direct', ...props });
    },
    // El jugador la apagó: se olvida el identificador y la sesión.
    apagar() {
      id = null;
      sesion = null;
      almacen.borrar('id');
      almacen.borrar('sesion');
    },
    registro,
    get enviando() { return conDestino() && !!activa(); },
  };
}
