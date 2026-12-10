// Medición anónima de todo el sitio (etapa 5 de la integración; decisión del dueño
// del 10-12-2026: PostHog, anónimo, con aviso y con apagado). Lo de js/medicion.js
// que comparten el teórico y el juego, el aviso con su casilla en el pie y dónde
// se miden el teórico y el simulador. Lo propio del juego está en juego/test/.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearMedicion, leerActiva, esDelSitio, iniciarMedicion, medir, DESTINO } from '../js/medicion.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = f => readFileSync(join(raiz, f), 'utf8');

let fallos = 0;
function check(cond, archivo, msg, detalle = '') {
  if (!cond) {
    console.error(`  ✘ ${archivo}: ${msg}${detalle ? ` — ${detalle}` : ''}`);
    fallos++;
  }
}

// localStorage de mentira (con el prefijo ya quitado, como lo ve el módulo).
function memoria(inicial = {}) {
  const m = new Map(Object.entries(inicial));
  return {
    m,
    leer: k => (m.has(k) ? JSON.parse(JSON.stringify(m.get(k))) : null),
    escribir: (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); },
    borrar: k => { m.delete(k); },
  };
}
// Con el almacenamiento bloqueado (modo privado de algunos navegadores).
const bloqueado = () => ({ leer: () => null, escribir: () => {}, borrar: () => {} });

function probarModulo() {
  console.log('— Medición: módulo compartido —');
  const enviados = [];
  const enviar = (url, cuerpo) => { enviados.push(JSON.parse(cuerpo)); };
  const ultimo = () => enviados[enviados.length - 1];
  let t = Date.UTC(2026, 11, 10, 15, 0, 0);
  const ahora = () => { t += 1000; return t; };
  const lugar = (hostname, hash = '#/', search = '') => ({ origin: `https://${hostname}`, pathname: '/', hash, hostname, search });
  const crear = (op = {}) => crearMedicion({
    almacen: op.almacen || memoria(), enviar, ahora, fijas: op.fijas,
    ubicacion: op.ubicacion || lugar('sacaelregistro.com.ar'),
  });

  // Dónde se manda: solo desde el sitio publicado.
  check(esDelSitio('sacaelregistro.com.ar') && esDelSitio('www.sacaelregistro.com.ar') && esDelSitio('examen-conducir.vercel.app'),
    'js/medicion.js', 'el sitio publicado (con www) y la dirección de producción de Vercel cuentan como publicados');
  check(['examen-conducir-git-integracion-zanty2.vercel.app', 'examen-conducir-abc123-zanty2.vercel.app', 'sacaelregistro.sacaelregistro.workers.dev',
    'otrosacaelregistro.com.ar', 'sacaelregistro.com.ar.ejemplo.com'].every(h => !esDelSitio(h)),
  'js/medicion.js', 'las vistas previas y otras direcciones no cuentan como el sitio publicado');
  check(/^https:\/\/(us|eu)\.i\.posthog\.com$/.test(DESTINO.host) && /^phc_\w{20,}$/.test(DESTINO.clave) && DESTINO.dominios.includes('sacaelregistro.com.ar'),
    'js/medicion.js', 'destino de PostHog con su clave pública y el dominio del sitio');

  const n0 = enviados.length;
  crear({ ubicacion: lugar('examen-conducir-git-integracion-zanty2.vercel.app') }).visita();
  crear({ ubicacion: lugar('127.0.0.1') }).visita();
  crear({ ubicacion: lugar('localhost') }).visita();
  check(enviados.length === n0, 'js/medicion.js', 'desde una vista previa o desde la compu no sale nada a la red', `${enviados.length - n0} enviados`);
  crear({ ubicacion: lugar('examen-conducir-git-integracion-zanty2.vercel.app', '#/', '?medicion=prueba') }).visita();
  check(enviados.length === n0 + 1 && ultimo().properties.prueba === true, 'js/medicion.js', 'con ?medicion=prueba sale desde una vista previa, marcado como prueba');

  // Qué se manda.
  const sitio = crear({ ubicacion: lugar('sacaelregistro.com.ar', '#/catalogo?q=mi%20nombre&cat=Reglamentarias', '?r=reel05') });
  sitio.visita({ ruta: '/catalogo', seccion: 'catalogo' });
  const v = ultimo();
  check(v.event === '$pageview' && v.properties.ruta === '/catalogo' && v.properties.seccion === 'catalogo' && v.properties.ref === 'reel05',
    'js/medicion.js', 'cada pantalla va como $pageview con su ruta, su sección y el reel de origen', JSON.stringify(v.properties));
  check(v.properties.$current_url === 'https://sacaelregistro.com.ar/#/catalogo' && !JSON.stringify(v).includes('nombre'),
    'js/medicion.js', 'no manda lo que se escribe en la ruta (la búsqueda del catálogo)', v.properties.$current_url);
  check(v.properties.$lib === 'sacaelregistro' && v.properties.$process_person_profile === false,
    'js/medicion.js', 'una sola librería para todo el sitio y eventos anónimos');
  const juego = crear({ fijas: { seccion: 'juego' } });
  juego.evento('nivel_abierto', { nivel: 'cochera' });
  const deJuego = ultimo().properties;
  juego.evento('otro', { seccion: 'portada' });
  check(deJuego.seccion === 'juego' && deJuego.nivel === 'cochera' && ultimo().properties.seccion === 'portada',
    'js/medicion.js', 'las propiedades fijas de la página (seccion: juego) van en cada evento y un evento las puede pisar');

  // Una sola elección apaga la medición de todo el sitio.
  const compartido = memoria();
  const teorico = crear({ almacen: compartido });
  teorico.visita();
  const idViejo = ultimo().distinct_id;
  teorico.fijarActiva(false);
  const enJuego = crear({ almacen: compartido, fijas: { seccion: 'juego' } });
  const n1 = enviados.length;
  const nada = [teorico.visita(), teorico.evento('practica_iniciada'), enJuego.visita()];
  check(compartido.m.get('medir') === false && !compartido.m.has('id') && !compartido.m.has('sesion'),
    'js/medicion.js', 'apagarla guarda la elección y borra el identificador y la sesión');
  check(nada.every(x => x === null) && enviados.length === n1 && !teorico.activa && !enJuego.activa && !enJuego.enviando,
    'js/medicion.js', 'apagada en el teórico, el juego tampoco mide (y al revés: es la misma elección)');
  enJuego.fijarActiva(true);
  teorico.visita();
  check(enviados.length === n1 + 1 && ultimo().distinct_id !== idViejo && teorico.activa,
    'js/medicion.js', 'prendida de nuevo, mide con otro identificador');

  // Desde otra pestaña: la página que quedó abierta no reusa el identificador olvidado.
  const pestanas = memoria();
  const a = crear({ almacen: pestanas });
  a.visita();
  const idA = ultimo().distinct_id;
  const b = crear({ almacen: pestanas });
  b.fijarActiva(false);
  const n2 = enviados.length;
  check(a.evento('practica_iniciada') === null && enviados.length === n2, 'js/medicion.js', 'apagada en otra pestaña, la que quedó abierta deja de medir');
  b.fijarActiva(true);
  a.visita();
  check(enviados.length === n2 + 1 && ultimo().distinct_id !== idA, 'js/medicion.js', 'y si la prenden de nuevo, no vuelve el identificador viejo');

  // La que apagó alguien en el juego publicado antes de la integración (ajustes.medir).
  const viejo = memoria({ ajustes: { guias: true, sonido: true, medir: false } });
  check(leerActiva(viejo) === false && viejo.m.get('medir') === false,
    'js/medicion.js', 'respeta la medición apagada en los ajustes del juego publicado y la pasa a su propia clave');
  viejo.escribir('ajustes', { guias: true, sonido: true });   // el juego ya no guarda «medir» en sus ajustes
  const n3 = enviados.length;
  const tras = crear({ almacen: viejo });
  tras.visita();
  check(leerActiva(viejo) === false && !tras.activa && enviados.length === n3,
    'js/medicion.js', 'sigue apagada aunque el juego vuelva a guardar sus ajustes');
  check(leerActiva(memoria()) === true && leerActiva(memoria({ ajustes: { medir: true } })) === true,
    'js/medicion.js', 'sin elección guardada, mide (con aviso y con la casilla para apagarla)');

  // Sin almacenamiento, la casilla igual la apaga en esa página.
  const privada = crear({ almacen: bloqueado() });
  privada.fijarActiva(false);
  const n4 = enviados.length;
  privada.visita();
  check(!privada.activa && enviados.length === n4, 'js/medicion.js', 'con el almacenamiento bloqueado, apagarla vale para la página abierta');

  // Una medición por página: los módulos mandan con medir().
  check(medir('simulador_terminado') === null, 'js/medicion.js', 'medir() sin arrancar la medición no hace nada (pruebas en Node)');
  const pagina = iniciarMedicion({ almacen: memoria(), enviar, ahora, ubicacion: lugar('127.0.0.1') });
  medir('simulador_terminado', { nota: 90 });
  check(pagina.registro.length === 1 && pagina.registro[0].evento === 'simulador_terminado' && pagina.registro[0].nota === 90,
    'js/medicion.js', 'medir() manda por la medición que arrancó la página');

  // Techo ES2020 estricto, como en los módulos del juego (que también lo cargan).
  const fuente = leer('js/medicion.js');
  const prohibido = /\?\?=|\|\|=|&&=|\.at\(|structuredClone|Object\.hasOwn|\.replaceAll\(|\.findLast\(/;
  check(!prohibido.test(fuente), 'js/medicion.js', 'sin sintaxis ni métodos posteriores a ES2020', (fuente.match(prohibido) || [''])[0]);
}

// Solo js/medicion.js habla con otro servidor.
function probarRed() {
  console.log('— Medición: lo único que sale del sitio —');
  const modulos = [];
  const recorrer = dir => {
    for (const f of readdirSync(join(raiz, dir), { withFileTypes: true })) {
      const ruta = `${dir}/${f.name}`;
      if (f.isDirectory()) recorrer(ruta);
      else if (f.name.endsWith('.js')) modulos.push(ruta);
    }
  };
  recorrer('js');
  recorrer('juego/js');
  for (const f of modulos.filter(f => f !== 'js/medicion.js')) {
    const fuente = leer(f).replace(/^\s*\/\/.*$/gm, '');
    check(!/['"`]https?:\/\//.test(fuente), f, 'no tiene direcciones de otros servidores (solo js/medicion.js)');
    check(!/sendBeacon|XMLHttpRequest|WebSocket|EventSource/.test(fuente), f, 'no usa otra vía para mandar datos');
  }
  check(!existsSync(join(raiz, 'juego/js/medicion.js')), 'juego/js', 'el juego usa la medición del sitio, no una copia propia');
  check(/fetch\(url, \{ method: 'POST'.*credentials: 'omit' \}\)/.test(leer('js/medicion.js')), 'js/medicion.js', 'manda sin cookies (credentials: omit)');
}

// El aviso: la casilla del pie (y los ajustes del juego) con la misma elección.
function probarAviso() {
  console.log('— Medición: aviso y apagado —');
  const html = leer('index.html');
  const pie = (html.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
  const aviso = (pie.match(/<p class="pie-medicion" data-medicion hidden>[\s\S]*?<\/p>/) || [''])[0];
  check(/<label><input type="checkbox"> Medición anónima de uso, sin datos personales<\/label>/.test(aviso),
    'index.html', 'el pie avisa que se mide de forma anónima con la casilla para apagarla');
  const info = (pie.match(/<details class="pie-info">[\s\S]*?<\/details>/) || [''])[0];
  check(/Medición anónima:[^<]*número al azar guardado en este navegador[^<]*nada personal/.test(info),
    'index.html', '«Información» explica qué se mide y con qué (un número al azar en el navegador)');
  check(aviso && !info.includes('data-medicion'), 'index.html',
    'la casilla queda a la vista en el pie, fuera de «Información» (decisión del dueño del 10-12)');
  const app = leer('js/app.js');
  const funcion = app.slice(app.indexOf('function iniciarAvisoMedicion('), app.indexOf('\niniciarTema();'));
  check(/casilla\.checked = medicion\.activa/.test(funcion) && /fijarActiva\(casilla\.checked\)/.test(funcion) && /aviso\.hidden = false/.test(funcion)
    && /\niniciarAvisoMedicion\(\);/.test(app),
  'js/app.js', 'la casilla del pie muestra y cambia la elección de todo el sitio (oculta hasta que la app arranca)');
  const css = leer('css/styles.css');
  check(/\.pie-medicion label \{[^}]*display: inline-flex/.test(css), 'css/styles.css', 'la casilla del pie va junto a su texto');
  const principal = leer('juego/js/principal.js');
  check(/from '\.\.\/\.\.\/js\/medicion\.js'/.test(principal) && /#aj-medir'\)\.checked = medicion\.activa/.test(principal)
    && /medicion\.fijarActiva\(conMedicion\)/.test(principal) && /fijas: \{ seccion: 'juego' \}/.test(principal),
  'juego/js/principal.js', 'los ajustes del juego cambian la misma elección y sus eventos dicen seccion: juego');
  check(!/medir:/.test(leer('juego/js/almacen.js')), 'juego/js/almacen.js', 'los ajustes del juego ya no guardan su propia medición');
}

// Dónde se mide el teórico.
function probarEventos() {
  console.log('— Medición: eventos del teórico —');
  const app = leer('js/app.js');
  const cuerpo = nombre => {
    const i = app.indexOf(`function ${nombre}(`);
    return i < 0 ? '' : app.slice(i, app.indexOf('\n}\n', i));
  };
  check(/iniciarMedicion\(\{ ubicacion: location, referente: document\.referrer, entorno: entornoDelNavegador \}\)/.test(app),
    'js/app.js', 'la app arranca la medición de la página');
  const navegar = cuerpo('navegar');
  check((navegar.match(/medirVista\(/g) || []).length === 2 && navegar.indexOf('medirVista(') > navegar.indexOf('location.replace('),
    'js/app.js', 'cada pantalla cuenta una visita (no los links viejos del juego, que redirigen)');
  check(/medicion\.evento\('practica_iniciada'/.test(cuerpo('iniciarQuiz')), 'js/app.js', 'se cuenta cada práctica o examen que empieza');
  check(/medicion\.evento\('practica_terminada'/.test(cuerpo('entregar')), 'js/app.js', 'y cada uno que se termina, con su porcentaje');
  check(/medicion\.evento\('senales_guardadas'/.test(cuerpo('iniciarGuardarSenales')), 'js/app.js', 'se cuenta quién guarda las señales sin conexión');
  check(/addEventListener\('appinstalled', \(\) => medicion\.evento\('app_instalada'\)\)/.test(app), 'js/app.js', 'se cuenta la instalación de la app');
  const simulador = leer('js/estacionamiento/simulador.js');
  const evaluar = simulador.slice(simulador.indexOf('function abrirEvaluacion('), simulador.indexOf('panelResultado.innerHTML', simulador.indexOf('function abrirEvaluacion(')));
  check(/import \{ medir \} from '\.\.\/medicion\.js';/.test(simulador) && /if \(final\) \{[\s\S]*medir\('simulador_terminado', \{\s*seccion: 'estacionamiento',/.test(evaluar),
    'js/estacionamiento/simulador.js', 'se cuenta cada maniobra terminada en el simulador (una vez por intento)');
  // Nada de la persona: ni respuestas, ni textos, ni lo que escribió.
  const eventos = [...app.matchAll(/medicion\.evento\('(\w+)', \{([\s\S]*?)\}\);/g), ...simulador.matchAll(/medir\('(\w+)', \{([\s\S]*?)\}\);/g)];
  check(eventos.length >= 4 && eventos.every(m => !/enunciado|respuesta:|opciones|texto|titulo|nombre/.test(m[2])),
    'js/app.js', 'los eventos no llevan preguntas, respuestas ni textos', eventos.map(m => m[1]).join(', '));
}

export function probar() {
  fallos = 0;
  probarModulo();
  probarRed();
  probarAviso();
  probarEventos();
  return fallos;
}

// Ejecución directa: `node test/test-medicion.mjs`.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const n = probar();
  if (n) { console.error(`\n${n} fallo(s).`); process.exit(1); }
  console.log('\nMedición OK ✔');
}
