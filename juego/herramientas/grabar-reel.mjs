// Graba clips verticales de los niveles para armar reels (1080 × 1920, 60 cuadros por
// segundo), sin grabar la pantalla: cada cuadro se calcula con el motor del juego y se
// pinta con su mismo dibujo, así que no se pierde ninguno y sale siempre igual.
//
//   node juego/herramientas/grabar-reel.mjs <nivel> [opciones]     (--ayuda las explica)
//
// grabar-reel-escenas.js dice qué se ve en cada cuadro, grabar-reel.html lo pinta en un
// Chromium sin ventana (playwright-core) y ffmpeg arma el video. El navegador solo
// puede pedirle archivos a esta compu: nada sale a internet ni cuenta en la medición.

import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NIVELES, nivelPorClave } from '../js/niveles.js';
import { CPS, DIBUJO, ESCENAS, RETOCADAS, cuadrosCortados, guionDe } from './grabar-reel-escenas.js';

const JUEGO = fileURLToPath(new URL('..', import.meta.url));
const SALIDA = fileURLToPath(new URL('../../../reels', import.meta.url));   // fuera del repositorio
const PLAYWRIGHT = [
  process.env.PLAYWRIGHT_CORE,
  '/Users/santiago/Desktop/Videos/Adrian/SKILL PEDRO/animaciones-adrian/tools/node_modules/playwright-core',
];
const PUERTOS = [8891, 8892, 8893, 8894, 8895, 8896, 8897, 8898, 8899];

const ANCHO = 1080, ALTO = 1920;
// Lugar del encuadre del nivel (3:4), centrado. Quedan lisos el 20 % de arriba y el 20 %
// de abajo: la escena cae fuera de lo que Instagram tapa siempre (≈ 14 % arriba y 20 %
// abajo). Con un texto largo tapa hasta el 35 % de abajo: para eso están --zoom y --subir.
// A los costados el dibujo sigue hasta el borde.
const CAJA = { ancho: 864, alto: 1152 };
const AIRE_ZONA = 0.06;   // m: la zona se dibuja apenas más chica, para que no pise lo que la rodea
// El del lienzo del juego (P.fondo en js/dibujo.js).
const FONDO = (readFileSync(join(JUEGO, 'js/dibujo.js'), 'utf8').match(/fondo: '(#[0-9a-f]{6})'/i) || [])[1] || '#1d2126';

const AYUDA = `Clips verticales de los niveles para armar reels: 1080 × 1920, ${CPS} cuadros por segundo,
sin HUD, sin controles, sin textos y sin sonido.

  node juego/herramientas/grabar-reel.mjs <nivel> [opciones]        (desde web/)

Nivel: ${NIVELES.map(n => `${n.id} (${n.numero})`).join(', ')} o «todos».

Qué se graba:
  --escena=solucion    una de estas:
${Object.entries(ESCENAS).map(([id, texto]) => `      ${id.padEnd(21)}${texto}`).join('\n')}
      todas                las cuatro, cada una en su archivo
  --segundos=4         cuánto dura «situacion»
  --quieta             «situacion» sin el latido de la meta: una foto fija
  --entero             «toque» desde el principio del nivel, y no desde la última maniobra
  --original           la solución tal cual la muestra el juego, sin los retoques para video (terminar
                       derecho, irse por la calle). Son los de RETOCADAS, en grabar-reel-escenas.js
  --paso-a-paso        en «solucion-con-marcas», solo la marca del paso en curso y la del siguiente
  --sin-zona           sin la zona punteada que marca adónde hay que llegar

Ritmo (si no se toca, es el de «Ver cómo se hace»):
  --crucero=4          a cuántos km/h va el auto, de 1 a 10. Acorta los tramos largos, y arranca y
                       frena igual que en el juego
  --pausa=1            segundos que espera en cada cambio de sentido, de 0 a 5
  --velocidad=1        acelera todo el clip, pausas incluidas: 2 es el doble. Pasando 1.3 las frenadas
                       se ven de cámara rápida: conviene empezar por --crucero y --pausa

Imagen:
  --zoom=1             tamaño de la escena, de 0.7 a 1.7. Con 1 quedan lisos el 20 % de arriba y el
                       20 % de abajo; con 1.25 el nivel ocupa todo el ancho y queda liso el 12 %. Con
                       más, los costados del nivel quedan afuera
  --subir=0            sube la escena esa cantidad de píxeles (con un número negativo, la baja)
  --fondo=${FONDO}      color liso de arriba y de abajo

Archivos:
  --prores             además del MP4, un MOV ProRes 422 HQ para editar (de 13 a 20 MB por segundo)
  --png                en vez del video, los cuadros sueltos en PNG (para esto no hace falta ffmpeg)
  --salida=carpeta     dónde se guardan (si no, en ${SALIDA})
  --detalle            si algo falla, el error técnico completo
  --ayuda              esta explicación

Instagram tapa más o menos el 14 % de arriba y del 20 al 35 % de abajo. Para que no tape nada del nivel:
  --zoom=0.75 --subir=144    la escena va del 20 al 65 % del alto, con un renglón libre arriba
  --zoom=0.85 --subir=201    más grande, del 14 al 65 %, sin lugar para un título

Las escenas de un nivel tienen el mismo encuadre y empiezan con el auto en el mismo lugar, así que se
puede cortar de una a otra sin salto («toque», solo con --entero). Las opciones que cambian el clip van en
el nombre («cochera - solucion x2»): una variante no reemplaza al clip normal. El mismo clip grabado de
nuevo sí se reemplaza.

Ejemplos:
  node juego/herramientas/grabar-reel.mjs cuadra
  node juego/herramientas/grabar-reel.mjs encerrado --escena=todas --prores
  node juego/herramientas/grabar-reel.mjs 1 --escena=toque --zoom=0.75 --subir=144
  node juego/herramientas/grabar-reel.mjs cochera --crucero=8 --pausa=0.3 --velocidad=1.2   (27 s en vez de 45)`;

/* ------------------------------- opciones ------------------------------- */

// Un error que se explica solo: se muestra el texto, sin el detalle técnico.
class Aviso extends Error {}
const DISCO_LLENO = 'Se llenó el disco: este clip no se guardó.';

function leerOpciones(args) {
  const op = { niveles: [], escenas: ['solucion'], segundos: 4, velocidad: 1, zoom: 1, subir: 0, fondo: FONDO, salida: SALIDA };
  const numero = (nombre, valor, min, max) => {
    const n = Number(valor.replace(',', '.'));
    if (!valor || !(n >= min && n <= max)) throw new Aviso(`--${nombre} tiene que ser un número entre ${min} y ${max}.`);
    return n;
  };
  const leer = {
    escena: v => {
      if (v !== 'todas' && !ESCENAS[v]) throw new Aviso(`No existe la escena «${v}». Hay: ${Object.keys(ESCENAS).join(', ')} y todas.`);
      op.escenas = v === 'todas' ? Object.keys(ESCENAS) : [v];
    },
    segundos: v => { op.segundos = numero('segundos', v, 0.1, 120); },
    crucero: v => { op.crucero = numero('crucero', v, 1, 10); },
    pausa: v => { op.pausa = numero('pausa', v, 0, 5); },
    velocidad: v => { op.velocidad = numero('velocidad', v, 0.1, 10); },
    zoom: v => { op.zoom = numero('zoom', v, 0.7, 1.7); },
    subir: v => { op.subir = Math.round(numero('subir', v, -ALTO, ALTO)); },
    fondo: v => {
      if (!/^#?[0-9a-f]{6}$/i.test(v)) throw new Aviso('--fondo tiene que ser un color como #1d2126.');
      op.fondo = `#${v.replace('#', '').toLowerCase()}`;
    },
    salida: v => {
      if (!v) throw new Aviso('--salida necesita una carpeta.');
      op.salida = resolve(v.replace(/^~(?=\/|$)/, homedir()));   // la terminal no cambia el ~ pegado a un =
    },
  };
  const interruptores = {
    quieta: 'quieta', entero: 'entero', original: 'original', 'paso-a-paso': 'pasoAPaso', 'sin-zona': 'sinZona',
    prores: 'prores', png: 'png', detalle: 'detalle',
  };
  for (const a of args) {
    const [, nombre, valor] = a.match(/^--([a-z-]+)(?:=(.*))?$/s) || [];
    if (!a.startsWith('-')) {
      const nivel = nivelPorClave(a);
      if (a !== 'todos' && !nivel) throw new Aviso(`No existe el nivel «${a}». Hay: ${NIVELES.map(n => n.id).join(', ')} y todos.`);
      op.niveles.push(...(nivel ? [nivel] : NIVELES));
    } else if (leer[nombre]) {
      if (valor === undefined) throw new Aviso(`--${nombre} va con su valor pegado: --${nombre}=…`);
      leer[nombre](valor);
    } else if (interruptores[nombre] && valor === undefined) {
      op[interruptores[nombre]] = true;
    } else throw new Aviso(`No conozco la opción ${a}. Con --ayuda están todas.`);
  }
  if (!op.niveles.length) throw new Aviso('Falta el nivel. Por ejemplo: node juego/herramientas/grabar-reel.mjs cuadra (con --ayuda está todo explicado).');
  if (op.png && op.prores) throw new Aviso('--png guarda los cuadros sueltos en vez del video, así que no va con --prores: elegí uno.');
  return op;
}

/* ------------------------------ composición ------------------------------ */

// Lo que se ve del nivel (su encuadre de alto y, a lo ancho, hasta llenar el cuadro) y en qué
// franja va, con los cambios de dibujo de DIBUJO. El guion no usa este nivel sino el del
// juego: acá no cambia quién gana ni qué se toca.
function componer(nivel, { zoom, subir }) {
  const e = nivel.encuadre;
  const escala = zoom * Math.min(CAJA.ancho / (e.x2 - e.x1), CAJA.alto / (e.y2 - e.y1));   // px por metro
  const altoEscena = 2 * Math.round(Math.min(ALTO, (e.y2 - e.y1) * escala) / 2);
  const libre = (ALTO - altoEscena) / 2;
  if (Math.abs(subir) > libre) throw new Aviso(`Con --zoom=${zoom}, la escena se puede subir o bajar hasta ${libre} píxeles: con más, se sale del cuadro.`);
  const cx = (e.x1 + e.x2) / 2, cy = (e.y1 + e.y2) / 2;
  const dx = ANCHO / escala / 2, dy = altoEscena / escala / 2;
  const { zona = nivel.objetivo.zona, colores = {}, flechas = nivel.decorado.flechas } = DIBUJO[nivel.id] || {};
  return {
    arriba: libre - subir,
    altoEscena,
    nivel: {
      ...nivel,
      encuadre: { x1: cx - dx, x2: cx + dx, y1: cy - dy, y2: cy + dy },
      obstaculos: nivel.obstaculos.map(o => ({ ...o, color: colores[o.modelo] || o.color })),
      objetivo: { ...nivel.objetivo, zona: { ...zona, largo: zona.largo - 2 * AIRE_ZONA, ancho: zona.ancho - 2 * AIRE_ZONA } },
      decorado: { ...nivel.decorado, flechas },
    },
  };
}

/* -------------------------- adónde van los cuadros -------------------------- */

// El video: los cuadros entran crudos por la tubería y ffmpeg los comprime. Se escribe
// con otro nombre y se renombra al final: un corte no deja un archivo a medias, y dos
// grabaciones a la vez no se pisan.
function abrirVideo(base, { prores }) {
  const rutas = [`${base}.mp4`, ...(prores ? [`${base}.mov`] : [])];
  const parcial = ruta => ruta.replace(/(\.\w+)$/, `.parcial-${process.pid}$1`);
  const borrarParciales = () => rutas.forEach(r => rmSync(parcial(r), { force: true }));
  // Colores en BT.709, convertidos y anotados así: sin esto, los editores los corren.
  const salida = formato => ['-an', '-vf', `scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_inp+full_chroma_int,format=${formato},`
    + 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv'];
  const args = ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${ANCHO}x${ALTO}`, '-framerate', String(CPS), '-i', 'pipe:0',
    ...salida('yuv420p'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-level', '4.2', '-g', String(CPS), '-movflags', '+faststart', parcial(rutas[0])];
  if (prores) args.push(...salida('yuv422p10le'), '-c:v', 'prores_ks', '-profile:v', 'hq', '-vendor', 'apl0', parcial(rutas[1]));
  const ffmpeg = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let quejas = '';
  ffmpeg.stderr.on('data', d => { quejas += d; });
  ffmpeg.stdin.on('error', () => {});   // si ffmpeg se corta, el motivo lo cuenta `fin`
  const fin = new Promise((bien, mal) => {
    ffmpeg.on('error', mal);
    ffmpeg.on('close', (codigo, señal) => {
      if (codigo === 0) bien();
      else if (/No space left/.test(quejas)) mal(new Aviso(DISCO_LLENO));
      else mal(new Aviso(`ffmpeg se cortó antes de terminar (${señal || `código ${codigo}`}) y este clip no se guardó.\n${quejas}`.trim()));
    });
  });
  fin.catch(() => {});
  return {
    async escribir(cuadro, veces) {
      for (let i = 0; i < veces; i++) if (!ffmpeg.stdin.write(cuadro)) await Promise.race([once(ffmpeg.stdin, 'drain').catch(() => fin), fin]);
    },
    async cerrar() {
      ffmpeg.stdin.end();
      await fin;
      for (const r of rutas) renameSync(parcial(r), r);
      return rutas.map(r => ({ ruta: r, bytes: statSync(r).size }));
    },
    async cancelar() {
      ffmpeg.kill('SIGKILL');
      await fin.catch(() => {});
      borrarParciales();
    },
  };
}

// Los cuadros sueltos, numerados: After Effects y Premiere los importan como secuencia.
// También van primero a una carpeta provisoria: la tanda anterior se reemplaza al final.
function abrirCuadros(carpeta) {
  const parcial = `${carpeta}.parcial-${process.pid}`;
  mkdirSync(parcial, { recursive: true });
  let n = 0, bytes = 0;
  return {
    async escribir(cuadro, veces) {
      for (let i = 0; i < veces; i++) writeFileSync(join(parcial, `cuadro_${String(++n).padStart(5, '0')}.png`), cuadro);
      bytes += cuadro.length * veces;
    },
    async cerrar() {
      mkdirSync(carpeta, { recursive: true });
      for (const f of readdirSync(carpeta)) if (/^cuadro_\d{5}\.png$/.test(f)) rmSync(join(carpeta, f));
      for (const f of readdirSync(parcial)) renameSync(join(parcial, f), join(carpeta, f));
      rmSync(parcial, { recursive: true });
      return [{ ruta: carpeta, bytes }];
    },
    async cancelar() { rmSync(parcial, { recursive: true, force: true }); },
  };
}

/* -------------------------- servidor y navegador -------------------------- */

// Le da al navegador la página y los módulos del juego (nada más) y recibe los cuadros.
async function levantarServidor(alRecibir) {
  const servidor = createServer(async (req, res) => {
    try {
      const { pathname, searchParams } = new URL(req.url, 'http://x');
      if (req.method === 'POST' && pathname === '/cuadro') {
        const trozos = [];
        for await (const t of req) trozos.push(t);
        await alRecibir(Buffer.concat(trozos), Number(searchParams.get('veces')));
        res.end();
        return;
      }
      const archivo = /^\/(herramientas\/grabar-reel\.html|js\/[\w-]+\.js)$/.test(pathname) && join(JUEGO, pathname);
      if (!archivo || !existsSync(archivo)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': `${archivo.endsWith('.js') ? 'text/javascript' : 'text/html'}; charset=utf-8`, 'cache-control': 'no-store' });
      res.end(readFileSync(archivo));
    } catch (e) {
      res.writeHead(500).end(e.message);
    }
  });
  servidor.keepAliveTimeout = 0;   // entre un clip y otro, ffmpeg puede tardar más de los 5 s que espera Node
  for (const puerto of PUERTOS) {
    // Si alguien contesta, el puerto es de otro (aunque el sistema deje compartirlo).
    const prueba = connect(puerto, '127.0.0.1');
    const ocupado = await once(prueba, 'connect').then(() => true, () => false);
    prueba.destroy();
    if (ocupado) continue;
    servidor.listen(puerto, '127.0.0.1');
    const listo = await once(servidor, 'listening').then(() => true, () => false);
    if (listo) return { servidor, origen: `http://127.0.0.1:${puerto}` };
  }
  throw new Aviso(`Los puertos ${PUERTOS[0]} a ${PUERTOS[PUERTOS.length - 1]} están ocupados: cerrá algún servidor y probá de nuevo.`);
}

async function abrirChromium() {
  const ruta = PLAYWRIGHT.find(r => r && existsSync(r));
  if (!ruta) throw new Aviso('Falta playwright-core: indicá dónde está con la variable PLAYWRIGHT_CORE.');
  try {
    return await createRequire(import.meta.url)(ruta).chromium.launch({
      handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
      args: ['--disable-gpu', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
    });
  } catch (e) {
    if (!/Executable doesn't exist/.test(e.message)) throw e;
    throw new Aviso(`Falta el Chromium que usa playwright-core. Se instala con:\n  node "${join(ruta, 'cli.js')}" install chromium-headless-shell`);
  }
}

/* --------------------------------- grabar --------------------------------- */

const coma = (n, decimales = 1) => n.toFixed(decimales).replace('.', ',');
const peso = bytes => (bytes < 1e6 ? `${Math.ceil(bytes / 1e3)} KB` : `${coma(bytes / 1e6)} MB`);

// Las opciones que cambian el clip van en el nombre: una variante no pisa al clip normal,
// que quizás ya está puesto en un proyecto.
function nombreDelClip(nivel, escena, op) {
  const quieto = escena === 'situacion', toque = escena === 'toque';
  return [
    `${nivel.id} - ${escena}`,
    quieto && op.segundos !== 4 && `${op.segundos} s`,
    quieto && op.quieta && 'quieta',
    toque && op.entero && 'entero',
    !quieto && !toque && op.original && RETOCADAS[nivel.id] && 'original',
    escena === 'solucion-con-marcas' && op.pasoAPaso && 'paso a paso',
    !quieto && op.crucero && `crucero ${op.crucero}`,
    !quieto && op.pausa !== undefined && `pausa ${op.pausa}`,
    !quieto && op.velocidad !== 1 && `x${op.velocidad}`,
    op.zoom !== 1 && `zoom ${op.zoom}`,
    op.subir && `subir ${op.subir}`,
    op.fondo !== FONDO && `fondo ${op.fondo.slice(1)}`,
    op.sinZona && 'sin zona',
  ].filter(Boolean).join(' ');
}

// Los momentos del clip que sirven para cortar y para ponerle sonido.
function contarMomentos(nivel, { cambios, toca, justo, gana }) {
  const en = s => `${coma(s, 2)} s`;
  return [
    cambios.length && `cambia de sentido a los ${cambios.map(en).join(', ')}`,
    toca !== null && `toca a los ${en(toca)}`,
    justo && justo.d < 1 && `lo más justo, ${coma(justo.d * 100)} cm (${justo.contra}) a los ${en(justo.en)}`,
    gana !== null && `${nivel.objetivo.tipo === 'salir' ? 'sale al carril' : 'queda estacionado'} a los ${en(gana)}`,
  ].filter(Boolean).join(' · ');
}

async function grabar(op) {
  if (!op.png && spawnSync('ffmpeg', ['-version']).status !== 0) {
    throw new Aviso('No encontré ffmpeg, que es el que arma el video. Se instala con: brew install ffmpeg\n'
      + 'Mientras tanto, agregando --png se guardan los cuadros sueltos en PNG: After Effects y Premiere los importan como secuencia.');
  }
  const vistas = new Map(op.niveles.map(nivel => [nivel, componer(nivel, op)]));   // un nivel repetido va una vez
  try {
    mkdirSync(op.salida, { recursive: true });
    accessSync(op.salida, constants.W_OK);
  } catch {
    throw new Aviso(`No puedo guardar en «${op.salida}»: fijate si el disco está conectado, si es una carpeta y si tenés permiso.`);
  }

  let navegador = null, servidor = null, destino = null, cancelado = false, falla = null;
  // Ctrl+C: se cierra el navegador, lo que se estaba grabando falla y el `finally` limpia.
  const cancelar = () => { cancelado = true; if (navegador) navegador.close().catch(() => {}); };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, cancelar);
  let recibidos = 0, total = 0, grabados = 0;
  try {
    const local = await levantarServidor(async (cuadro, veces) => {
      try {
        await destino.escribir(cuadro, veces);
      } catch (e) {
        falla = e.code === 'ENOSPC' ? new Aviso(DISCO_LLENO) : e;   // a la página le llega solo el texto
        throw falla;
      }
      recibidos += veces;
      if (process.stdout.isTTY) process.stdout.write(`\r  ${Math.floor(100 * recibidos / total)} %`);
    });
    servidor = local.servidor;
    navegador = await abrirChromium();
    // El pintor del juego dibuja a 2 píxeles reales por píxel de página.
    const pagina = await navegador.newPage({ viewport: { width: ANCHO / 2, height: ALTO / 2 }, deviceScaleFactor: 2 });
    await pagina.goto(`${local.origen}/herramientas/grabar-reel.html`);
    await pagina.waitForFunction(() => window.grabar, null, { timeout: 15000 });

    for (const [nivel, { nivel: visto, arriba, altoEscena }] of vistas) {
      for (const escena of op.escenas) {
        if (cancelado) throw new Error('cancelado');
        console.log(`${nivel.id} - ${escena}`);
        const guion = guionDe(nivel, escena, { ...op, crucero: op.crucero && op.crucero / 3.6 });   // el motor usa m/s
        if (guion.aviso) { console.log(`  Salteada: ${guion.aviso}.`); continue; }
        const cortados = cuadrosCortados(nivel, guion.cuadros, visto.encuadre);
        if (cortados) console.log(`  Ojo: con este zoom, en ${cortados} de ${guion.total} cuadros el auto sale cortado por el borde.`);
        if (guion.nota) console.log(`  ${guion.nota} · ${contarMomentos(nivel, guion.momentos)}`);
        recibidos = 0;
        total = guion.total;
        const base = join(op.salida, nombreDelClip(nivel, escena, op));
        destino = op.png ? abrirCuadros(base) : abrirVideo(base, op);
        await pagina.evaluate(pedido => window.grabar(pedido), {
          nivel: visto, ancho: ANCHO, alto: ALTO, arriba, altoEscena, fondo: op.fondo, cuadros: guion.cuadros,
          pasos: guion.pasos, pasoAPaso: op.pasoAPaso, sinZona: op.sinZona, png: op.png,
        });
        const archivos = await destino.cerrar();
        destino = null;
        grabados++;
        if (process.stdout.isTTY) process.stdout.write('\r');
        for (const { ruta, bytes } of archivos) console.log(`  ${ruta}\n  ${coma(total / CPS)} s · ${total} cuadros · ${peso(bytes)}`);
      }
    }
  } catch (e) {
    if (cancelado) throw new Aviso('\nCancelado: lo que estaba a medio grabar se borró.');
    if (navegador && !navegador.isConnected()) throw new Aviso('El navegador se cerró antes de terminar y este clip no se guardó.');
    throw falla || e;
  } finally {
    if (destino) await destino.cancelar();
    if (navegador) await navegador.close().catch(() => {});
    if (servidor) { servidor.closeAllConnections(); servidor.close(); }
  }
  return grabados;
}

const args = process.argv.slice(2);
if (args.includes('--ayuda')) console.log(AYUDA);
else {
  try {
    if (!await grabar(leerOpciones(args))) process.exitCode = 1;
  } catch (e) {
    const detalle = args.includes('--detalle');
    if (detalle) console.error(e);
    else console.error(e instanceof Aviso ? e.message : `No pude terminar: ${String(e.message).split('\n')[0]}\nCon --detalle se ve el error técnico completo.`);
    process.exitCode = 1;
  }
}
