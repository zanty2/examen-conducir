// Medición anónima de todo el sitio (etapa 5 de la integración; decisión del dueño
// del 10-12-2026: PostHog, anónimo, con aviso y con apagado). Lo de js/medicion.js
// que comparten el teórico y el juego, el aviso con su casilla en el pie y dónde
// se miden el teórico y el simulador. Lo propio del juego está en juego/test/.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearMedicion, leerActiva, esDelSitio, iniciarMedicion, medir, rutaDelFragmento, DESTINO } from '../js/medicion.js';
import { llegaAlUmbral } from '../js/quiz.js';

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
    almacen: op.almacen || memoria(), enviar, ahora, fijas: op.fijas, referente: op.referente,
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
  // PostHog arma sus páginas con $pathname, que sin la ruta del fragmento sería «/» en todo el teórico.
  const rutas = [['', ''], ['#/', ''], ['#/preguntas', '#/preguntas'], ['#/catalogo?q=mi%20nombre', '#/catalogo'], ['#/examen/', '#/examen'],
    ['#/cochera/como', '#/cochera/como'], ['#traspaso=eyJhIjoxfQ', ''], ['#contenido', ''], ['#/ñandú', '']];
  const malRuta = rutas.filter(([h, r]) => rutaDelFragmento(h) !== r);
  check(!malRuta.length, 'js/medicion.js', 'la ruta del fragmento va sin parámetros y sin lo que no es una ruta (el traspaso)',
    malRuta.map(([h]) => `${h} → ${rutaDelFragmento(h)}`).join(' '));
  const paginas = ['#/examen', '#/catalogo?q=mi%20nombre', '#/', '', '#traspaso=eyJhIjoxfQ']
    .map(hash => { crear({ ubicacion: lugar('sacaelregistro.com.ar', hash) }).visita(); return ultimo().properties; });
  check(paginas.map(p => p.$pathname).join(' ') === '/#/examen /#/catalogo / / /' && paginas[0].$current_url === 'https://sacaelregistro.com.ar/#/examen'
    && paginas[4].$current_url === 'https://sacaelregistro.com.ar/',
  'js/medicion.js', 'cada pantalla del teórico es una página en PostHog: la ruta va en $pathname (la portada, «/»)', paginas.map(p => p.$pathname).join(' '));
  // Con router, la página es la pantalla que dibuja: una ruta que no existe es la portada. Si el router
  // no da una ruta (o todavía no arrancó), la del fragmento.
  const conPantalla = (hash, pantalla) => {
    crearMedicion({ almacen: memoria(), enviar, ahora, ubicacion: lugar('sacaelregistro.com.ar', hash), pantalla }).visita();
    return ultimo().properties.$pathname;
  };
  const segunRouter = [conPantalla('#/examen/', () => '/'), conPantalla('#/nada', () => '/'), conPantalla('#/3', () => '/cochera/como'),
    conPantalla('#/', () => '/catalogo?q=mi nombre'), conPantalla('#/examen', () => null),
    conPantalla('#/examen', () => { throw new ReferenceError('antes de arrancar'); })];
  check(segunRouter.join(' ') === '/ / /#/cochera/como /#/catalogo /#/examen /#/examen', 'js/medicion.js',
    'la página es la pantalla que dibuja el router (una ruta que no existe, la portada); sin router, la del fragmento', segunRouter.join(' '));
  crear({ fijas: { seccion: 'juego' }, ubicacion: { ...lugar('sacaelregistro.com.ar', '#/cochera/como'), pathname: '/juego/' } }).visita();
  check(ultimo().properties.$pathname === '/juego/#/cochera/como', 'js/medicion.js', 'en el juego, la página lleva el nivel', ultimo().properties.$pathname);
  const anteriores = ['https://sacaelregistro.com.ar/?r=reel03&fbclid=PAZXabc', 'https://otro.ejemplo/leer?usuario=ana#x', 'https://l.instagram.com/', '']
    .map(referente => { crear({ referente }).visita(); return ultimo().properties; });
  check(anteriores.map(p => p.$referrer).join(' ') === 'https://sacaelregistro.com.ar/ https://otro.ejemplo/leer https://l.instagram.com/ $direct'
    && anteriores.map(p => p.$referring_domain).join(' ') === 'sacaelregistro.com.ar otro.ejemplo l.instagram.com $direct',
  'js/medicion.js', 'dice de qué página vino la visita, sin los parámetros de esa dirección', anteriores.map(p => p.$referrer).join(' '));
  check(v.properties.$lib === 'sacaelregistro' && v.properties.$process_person_profile === false,
    'js/medicion.js', 'una sola librería para todo el sitio y eventos anónimos');
  const juego = crear({ fijas: { seccion: 'juego' } });
  juego.evento('nivel_abierto', { nivel: 'cochera' });
  const deJuego = ultimo().properties;
  juego.evento('otro', { seccion: 'portada' });
  check(deJuego.seccion === 'juego' && deJuego.nivel === 'cochera' && ultimo().properties.seccion === 'portada',
    'js/medicion.js', 'las propiedades fijas de la página (seccion: juego) van en cada evento y un evento las puede pisar');

  // Una visita, dos páginas: los links entre el juego y el teórico no llevan la consulta.
  const visita = memoria();
  crear({ almacen: visita, fijas: { seccion: 'juego' }, ubicacion: lugar('sacaelregistro.com.ar', '#/cochera', '?r=reel04&utm_source=instagram') }).visita();
  const sesionDelReel = ultimo().properties.$session_id;
  const otraSeccion = crear({ almacen: visita });
  otraSeccion.visita({ ruta: '/preguntas' });
  otraSeccion.evento('practica_iniciada');
  const enOtraSeccion = enviados.slice(-2).map(e => e.properties);
  check(enOtraSeccion.every(p => p.ref === 'reel04' && p.utm_source === 'instagram' && p.$session_id === sesionDelReel),
    'js/medicion.js', 'al pasar a la otra sección, la visita conserva el reel de origen', enOtraSeccion.map(p => `${p.ref} ${p.utm_source}`).join(', '));
  crear({ almacen: visita, ubicacion: lugar('sacaelregistro.com.ar', '#/', '?r=reel05') }).visita();
  otraSeccion.evento('practica_terminada');
  check(ultimo().properties.ref === 'reel05' && !('utm_source' in ultimo().properties),
    'js/medicion.js', 'si llega por otro link vale el último, sin mezclarlo con el anterior', `${ultimo().properties.ref} ${ultimo().properties.utm_source}`);
  t += 31 * 60 * 1000;
  crear({ almacen: visita }).visita();
  check(!('ref' in ultimo().properties) && ultimo().properties.$session_id !== sesionDelReel,
    'js/medicion.js', 'la visita siguiente, sin link, no hereda el reel');
  for (const host of ['sacaelregistro.com.ar', '192.168.1.132']) {
    const comprobacion = memoria();
    crear({ almacen: comprobacion, ubicacion: lugar(host, '#/', '?medicion=prueba') }).visita();
    const antes = enviados.length;
    const enElJuego = crear({ almacen: comprobacion, fijas: { seccion: 'juego' }, ubicacion: lugar(host) });
    enElJuego.visita();
    check(enviados.length === antes + 1 && ultimo().properties.prueba === true && enElJuego.enviando,
      'js/medicion.js', `una visita con ?medicion=prueba sigue marcada en la otra sección (${host})`);
  }
  const conOrigen = memoria();
  const llegada = crear({ almacen: conOrigen, ubicacion: lugar('sacaelregistro.com.ar', '#/', '?r=reel07&medicion=prueba') });
  llegada.visita();
  llegada.fijarActiva(false);
  check([...conOrigen.m.keys()].join() === 'medir', 'js/medicion.js', 'apagarla borra también el reel de origen y la marca de prueba', [...conOrigen.m.keys()].join());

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
  // Tampoco si la página que quedó abierta no intentó mandar nada mientras estuvo apagada.
  const idB = ultimo().distinct_id;
  const sesionB = ultimo().properties.$session_id;
  b.fijarActiva(false);
  b.fijarActiva(true);
  b.evento('nivel_abierto');
  const deB = ultimo();
  a.visita();
  check(ultimo().distinct_id === deB.distinct_id && ultimo().properties.$session_id === deB.properties.$session_id
    && deB.distinct_id !== idB && deB.properties.$session_id !== sesionB,
  'js/medicion.js', 'la página que quedó abierta sigue con el identificador y la sesión nuevos, no con los borrados');
  // Una sola sesión para todo el sitio: el rato en una pestaña cuenta para la otra.
  for (let i = 0; i < 8; i++) { t += 5 * 60 * 1000; b.evento('nivel_abierto'); }
  a.visita();
  check(ultimo().properties.$session_id === deB.properties.$session_id, 'js/medicion.js', '40 minutos en una pestaña no parten la visita en la otra');
  // Sin poder guardar (todo bloqueado, o una sesión vieja que no se puede pisar): una por página, no una por evento.
  const soloLectura = { ...memoria({ sesion: { id: 'vieja', ultimo: t - 3600 * 1000 } }), escribir: () => {} };
  for (const [caso, almacen] of [['bloqueado', bloqueado()], ['de solo lectura', soloLectura]]) {
    const pagina = crear({ almacen });
    const tres = [pagina.visita(), pagina.evento('a'), pagina.evento('b')];
    check(new Set(tres.map(e => `${e.distinct_id} ${e.properties.$session_id}`)).size === 1,
      'js/medicion.js', `con el almacenamiento ${caso}, la página usa un solo identificador y una sola sesión`);
  }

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

// El envío de verdad (las demás pruebas pasan el suyo).
function probarEnvio() {
  console.log('— Medición: el envío —');
  const original = globalThis.fetch;
  const pedidos = [];
  globalThis.fetch = (url, opciones) => { pedidos.push(opciones); return Promise.resolve({ ok: true }); };
  try {
    crearMedicion({ almacen: memoria(), ubicacion: { origin: 'https://sacaelregistro.com.ar', pathname: '/', hash: '#/', hostname: 'sacaelregistro.com.ar', search: '' } }).visita();
  } finally { globalThis.fetch = original; }
  check(pedidos.length === 1 && pedidos[0].method === 'POST' && pedidos[0].credentials === 'omit' && pedidos[0].keepalive === true,
    'js/medicion.js', 'cada evento es un POST sin cookies que sale aunque la persona se vaya enseguida (keepalive)', JSON.stringify(pedidos.map(o => ({ ...o, body: '…' }))));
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
  check(/iniciarMedicion\(\{ ubicacion: location, referente: document\.referrer, entorno: entornoDelNavegador, pantalla: \(\) => rutaMedida \}\)/.test(app),
    'js/app.js', 'la app arranca la medición de la página, con la pantalla que mide el router');
  const juego = leer('juego/js/principal.js');
  check(/pantalla: rutaDelJuego \}\)/.test(juego) && /function rutaDelJuego\(\) \{\s*const n = nivelDeRuta\(location\.hash, location\.search\);/.test(juego),
    'juego/js/principal.js', 'el juego mide la pantalla que dibuja su router (los links viejos, como su nivel)');
  const navegar = cuerpo('navegar');
  check((navegar.match(/medirVista\(/g) || []).length === 2 && navegar.indexOf('medirVista(') > navegar.indexOf('location.replace('),
    'js/app.js', 'cada pantalla cuenta una visita (no los links viejos del juego, que redirigen)');
  check(/medicion\.evento\('practica_iniciada'/.test(cuerpo('iniciarQuiz')), 'js/app.js', 'se cuenta cada práctica o examen que empieza');
  check(/medicion\.evento\('practica_terminada'/.test(cuerpo('entregar')), 'js/app.js', 'y cada uno que se termina, con su porcentaje');
  check(/const primera = sesion\.respuestas\[sesion\.actual\] === null;[^\n]*\n\s*responder\(sesion, i\);\n\s*if \(primera\) \{\s*medicion\.evento\('pregunta_respondida', \{[^}]*item: claveDeItem\(item\), correcta: i === item\.correcta/.test(cuerpo('renderPregunta')),
    'js/app.js', 'cada pregunta respondida, una sola vez (en el examen, la primera opción elegida), con su ítem y si fue correcta');
  check(/if \(opts\.tipo === 'examen'\) medicion\.evento\('examen_empezado'/.test(cuerpo('iniciarQuiz')), 'js/app.js', 'el examen completo que empieza');
  check(/if \(opts\.tipo === 'examen'\) \{\s*medicion\.evento\('examen_terminado', \{[^}]*puntaje: r\.porcentaje, aprobado: llegaAlUmbral\(r, APROBADO_DESDE\),\s*aprobado_desde: APROBADO_DESDE,/.test(cuerpo('entregar')),
    'js/app.js', 'y el que se entrega, con puntaje, aprobado y el umbral que se usó');
  const umbral = [[53, 70, true], [52, 70, false], [30, 40, true], [299, 400, false], [0, 0, false]];
  const malUmbral = umbral.filter(([correctas, total, si]) => llegaAlUmbral({ correctas, total }, 75) !== si);
  check(!malUmbral.length, 'js/quiz.js', 'aprobado con la cuenta exacta: 53 de 70 sí, 52 de 70 no, 30 de 40 justo, 299 de 400 no (74,75 %, que se mostraría 75), sin ítems no',
    malUmbral.map(([c, t]) => `${c}/${t}`).join(' '));
  check(/medicion\.evento\('senales_guardadas'/.test(cuerpo('iniciarGuardarSenales')), 'js/app.js', 'se cuenta quién guarda las señales sin conexión');
  check(/addEventListener\('appinstalled', \(\) => medicion\.evento\('app_instalada'\)\)/.test(app), 'js/app.js', 'se cuenta la instalación de la app');
  const simulador = leer('js/estacionamiento/simulador.js');
  const evaluar = simulador.slice(simulador.indexOf('function abrirEvaluacion('), simulador.indexOf('panelResultado.innerHTML', simulador.indexOf('function abrirEvaluacion(')));
  check(/import \{ medir \} from '\.\.\/medicion\.js';/.test(simulador) && /if \(final\) \{[\s\S]*medir\('simulador_terminado', \{\s*seccion: 'estacionamiento',/.test(evaluar),
    'js/estacionamiento/simulador.js', 'se cuenta cada maniobra terminada en el simulador (una vez por intento)');
  // Nada de la persona: ni respuestas, ni textos, ni lo que escribió.
  const eventos = [...app.matchAll(/medicion\.evento\('(\w+)', \{([\s\S]*?)\}\);/g), ...simulador.matchAll(/medir\('(\w+)', \{([\s\S]*?)\}\);/g)];
  check(eventos.length >= 4 && eventos.every(m => !/enunciado|respuesta:|opciones|texto|titulo|nombre|opcion\b|elegid|eleccion|letra\(/.test(m[2])),
    'js/app.js', 'los eventos no llevan preguntas, respuestas ni textos', eventos.map(m => m[1]).join(', '));
}

export function probar() {
  fallos = 0;
  probarModulo();
  probarEnvio();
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
