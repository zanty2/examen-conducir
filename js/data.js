// Carga y cacheo de los datos (contenido separado de la lógica).

let cache = null;

export async function cargarDatos() {
  if (cache) return cache;
  const [pregRes, senRes] = await Promise.all([
    fetch('data/preguntas.json', { cache: 'no-cache' }),
    fetch('data/senales.json', { cache: 'no-cache' }),
  ]);
  if (!pregRes.ok) throw new Error(`No se pudo cargar preguntas.json (HTTP ${pregRes.status})`);
  if (!senRes.ok) throw new Error(`No se pudo cargar senales.json (HTTP ${senRes.status})`);
  const [preguntas, senales] = await Promise.all([pregRes.json(), senRes.json()]);
  cache = { preguntas, senales };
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

function normalizarBusqueda(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Búsqueda del catálogo. El nombre con que la app muestra la señal se busca
// pero no se muestra ("lomo de burro" encuentra "Perfil irregular").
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
