// Carga y cacheo de los datos (contenido separado de la lógica).

const LIMITE_MS = 15000;
let cache = null;

function senalLimite(ms) {
  if (typeof AbortSignal.timeout === 'function') return { signal: AbortSignal.timeout(ms), soltar() {} };
  const control = new AbortController();
  const espera = setTimeout(() => control.abort(), ms);
  return { signal: control.signal, soltar: () => clearTimeout(espera) };
}

async function pedirJson(url, signal) {
  const res = await fetch(url, { cache: 'no-cache', signal });
  if (!res.ok) throw new Error(`No se pudo cargar ${url} (HTTP ${res.status})`);
  return res.json();
}

// Las explicaciones viven aparte para no tocar el banco oficial; se copian a
// cada pregunta al cargar (sin escribir el JSON).
export function sumarExplicaciones(preguntas, explicaciones) {
  const porId = (explicaciones && explicaciones.preguntas) || {};
  for (const q of preguntas.preguntas) {
    const texto = porId[q.id];
    if (typeof texto === 'string' && texto.trim()) q.explicacion = texto.trim();
  }
  return preguntas;
}

async function descargar() {
  const limite = senalLimite(LIMITE_MS);
  try {
    const [preguntas, senales, explicaciones] = await Promise.all([
      pedirJson('data/preguntas.json', limite.signal),
      pedirJson('data/senales.json', limite.signal),
      // Opcionales: si faltan, las preguntas se corrigen igual, sin explicación.
      pedirJson('data/explicaciones.json', limite.signal).catch(() => ({ preguntas: {} })),
    ]);
    sumarExplicaciones(preguntas, explicaciones);
    return { preguntas, senales };
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new Error(`La carga tardó más de ${LIMITE_MS / 1000} s y se canceló.`);
    }
    throw err;
  } finally {
    limite.soltar();
  }
}

// Una sola descarga compartida entre quienes la pidan a la vez; si falla,
// se olvida para que Reintentar vuelva a pedirla.
export function cargarDatos() {
  // Sin asignación lógica (ES2021): el sitio apunta a navegadores ES2020.
  if (!cache) {
    cache = descargar().catch(err => {
      cache = null;
      throw err;
    });
  }
  return cache;
}

// Preguntas sin duplicados y con respuesta confirmada (para examen).
export function preguntasParaExamen(data) {
  return data.preguntas.preguntas.filter(q => !q.duplicadaDe && q.correcta !== null);
}

// Para práctica: sin duplicados; incluye las de respuesta sugerida (flaggeadas).
export function preguntasParaPractica(data) {
  return data.preguntas.preguntas.filter(q => !q.duplicadaDe && (q.correcta !== null || q.correctaSugerida != null));
}

// La municipalidad entrega como material de estudio la app "Examen de reglas
// de tránsito": la web muestra solo las señales que aparecen en ella. El resto
// del manual CABA queda en senales.json (oculto) por trazabilidad.
export function esDeLaApp(s) {
  return s.verificacion === 'app-examen-de-reglas' || !!s.nombreApp;
}

export function senalesTodas(data) {
  return data.senales.senales.filter(esDeLaApp);
}

// Contrato WebP: cada imagen visible img/senales/X.png tiene al lado X.webp
// (herramientas/convertir_senales_webp.mjs). senales.json y las sesiones
// guardadas siguen con el .png, que queda de respaldo en <picture>.
export function rutaImagenWebp(ruta) {
  return /\.png$/i.test(ruta || '') ? ruta.replace(/\.png$/i, '.webp') : null;
}

// Imágenes a precargar de una sesión: desde el ítem actual, sin repetir y en
// el formato que va a elegir <picture> (WebP si el navegador lo decodifica).
export function rutasParaPrecargar(items, desde = 0, webp = false) {
  const orden = [...items.slice(desde), ...items.slice(0, desde)];
  return [...new Set(orden.map(i => i.img).filter(Boolean).map(r => (webp && rutaImagenWebp(r)) || r))];
}

function normalizarBusqueda(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Búsqueda del catálogo. El nombre con que la app muestra la señal se busca
// pero no se muestra ("lomo de burro" encuentra "Perfil irregular (Lomada)").
export function buscarSenales(senales, { categoria = '', texto = '' } = {}) {
  const q = normalizarBusqueda(texto.trim());
  return senales.filter(s => (!categoria || s.categoria === categoria)
    && (!q || normalizarBusqueda(`${s.nombre} ${s.nombreApp || ''} ${s.categoria} ${s.subcategoria || ''} ${s.descripcion || ''}`).includes(q)));
}

export function categoriasSenales(data) {
  const presentes = new Set(senalesTodas(data).map(s => s.categoria));
  return data.senales.categorias.filter(c => presentes.has(c));
}

export function barajar(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function muestra(arr, n) {
  return barajar(arr).slice(0, n);
}
