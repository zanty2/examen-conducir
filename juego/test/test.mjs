// Suite del juego: node test/test.mjs  →  «Todo OK»
// Sin dependencias. Cubre física, colisiones exactas, condición de victoria,
// niveles, rutas, la repetición de una solución por nivel, teclado y reglas del código.

import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { AUTO, MANEJO, crearEstado, paso, avanzar, crearMundo, formaAuto, rectAuto, radioGiroMinimo, angulosRuedas } from '../js/fisica.js';
import { prepararForma, separacion, rectEjes, dentroDe, difAngulo } from '../js/geometria.js';
import { NIVELES, nivelDeRuta, nivelPorClave, rutaDe } from '../js/niveles.js';
import { crearPartida, objetivoCumplido, QUIETO_PARA_GANAR } from '../js/partida.js';
import { repetir } from './repeticion.mjs';
import { calcularCamara, camaraAPantalla, camaraAMundo } from '../js/dibujo.js';
import { SOLUCIONES } from '../js/soluciones.js';
import { cuadroEn, prepararDemostracion, describirMovimiento, pasoDeGuia } from '../js/demostracion.js';
import { crearEntrada } from '../js/entrada.js';
import { crearMedicion, esLocal, leerOrigen, describirEntorno, DESTINO } from '../../js/medicion.js';
import { archivoEncabezados } from '../../herramientas/encabezados.mjs';
import { PUBLICO } from '../../herramientas/preparar-publicacion.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
let fallas = 0, pruebas = 0;
function ok(cond, nombre, detalle = '') {
  pruebas++;
  if (!cond) { fallas++; console.log(`✗ ${nombre}${detalle ? ` — ${detalle}` : ''}`); }
}
function cerca(a, b, tol) { return Math.abs(a - b) <= tol; }
const dt = MANEJO.dt;

/* -------------------------------- física -------------------------------- */

{
  // Radio de giro: con el volante a fondo, el eje trasero recorre una circunferencia de radio L / tan(δ).
  const R = radioGiroMinimo();
  ok(cerca(R, 3.72, 0.01), 'radio de giro del eje trasero ≈ 3,72 m', R.toFixed(3));
  const est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  for (let i = 0; i < 200; i++) paso(est, { deltaObjetivo: MANEJO.deltaMax, velObjetivo: 0 }, dt);
  ok(cerca(est.delta, MANEJO.deltaMax, 1e-12) && est.x === 0 && est.y === 0 && est.rumbo === 0,
    'girar el volante con el auto quieto no lo mueve ni lo rota');
  // Centro del giro: a la derecha del eje trasero (volante a la derecha), a distancia R.
  const c = { x: 0, y: R };
  let maxDesvio = 0, maxDeriva = 0;
  let prev = { ...est };
  for (let i = 0; i < 120 * 12; i++) {
    paso(est, { deltaObjetivo: MANEJO.deltaMax, velObjetivo: 1.0 }, dt);
    maxDesvio = Math.max(maxDesvio, Math.abs(Math.hypot(est.x - c.x, est.y - c.y) - R));
    const dx = est.x - prev.x, dy = est.y - prev.y;
    if (Math.hypot(dx, dy) > 1e-6) {
      // el eje trasero no derrapa: se mueve en la dirección del auto
      const dirMov = Math.atan2(dy, dx);
      const medio = prev.rumbo + difAngulo(est.rumbo, prev.rumbo) / 2;
      maxDeriva = Math.max(maxDeriva, Math.abs(difAngulo(dirMov, medio)));
    }
    prev = { ...est };
  }
  ok(maxDesvio < 1e-6, 'el eje trasero sigue el círculo de radio R', `desvío ${maxDesvio}`);
  ok(maxDeriva < 1e-6, 'sin deriva lateral del eje trasero', `deriva ${maxDeriva}`);
  // Diámetro de giro entre cordones (rueda delantera de afuera) realista para un sedán compacto.
  const diametro = 2 * Math.hypot(R + AUTO.trocha / 2, AUTO.distEjes);
  ok(diametro > 9.8 && diametro < 11.2, 'diámetro de giro entre cordones entre 9,8 y 11,2 m', diametro.toFixed(2));
  // Ackermann: la rueda de adentro dobla más.
  const a = angulosRuedas(MANEJO.deltaMax);
  ok(a.der > MANEJO.deltaMax && a.izq < MANEJO.deltaMax && a.izq > 0, 'Ackermann: la rueda interior dobla más que la exterior');
}

{
  // Velocidades máximas, frenado y cambio de sentido.
  const est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  for (let i = 0; i < 600; i++) paso(est, { velObjetivo: 99 }, dt);
  ok(cerca(est.v, MANEJO.vMaxAdelante, 1e-12), 'adelante se limita a vMaxAdelante');
  const x0 = est.x;
  let pasos = 0;
  while (est.v > 0 && pasos++ < 1000) paso(est, { velObjetivo: 0 }, dt);
  const frenada = est.x - x0;
  const teorica = MANEJO.vMaxAdelante ** 2 / (2 * MANEJO.frenado);
  ok(est.v === 0 && cerca(frenada, teorica, 0.03), 'al soltar frena con la desaceleración configurada', `${frenada.toFixed(3)} vs ${teorica.toFixed(3)}`);
  for (let i = 0; i < 600; i++) paso(est, { velObjetivo: -99 }, dt);
  ok(cerca(est.v, -MANEJO.vMaxAtras, 1e-12), 'atrás se limita a vMaxAtras');
  paso(est, { velObjetivo: MANEJO.vMaxAdelante }, dt);
  ok(est.v < 0 && est.v > -MANEJO.vMaxAtras, 'pedir el sentido contrario primero frena');
}

/* ------------------------------ colisiones ------------------------------ */

function contraPared(rumbo, velocidad, extra = {}) {
  // Auto mirando a la derecha hacia una pared en x = 10.
  const pared = rectEjes(10, -5, 11, 5, { tipo: 'pared' });
  const mundo = crearMundo([pared]);
  const est = crearEstado({ x: 2, y: 0, rumbo });
  let golpe = null, n = 0;
  while (!golpe && n++ < 20000) golpe = avanzar(est, { deltaObjetivo: extra.delta || 0, velVolante: 50, velObjetivo: velocidad }, dt, mundo);
  const sep = separacion(formaAuto(est), prepararForma(pared));
  return { golpe, sep, est };
}

{
  const { golpe, sep, est } = contraPared(0, MANEJO.vMaxAdelante);
  ok(golpe && !golpe.esLimite, 'choque de frente contra una pared detectado');
  ok(sep.d >= 0 && sep.d < 0.001, 'el auto queda a menos de 1 mm de la pared, sin atravesarla', `${(sep.d * 1000).toFixed(3)} mm`);
  ok(est.v === 0, 'al tocar, el auto queda quieto');
  const trompa = est.x + AUTO.largo - AUTO.voladizoTras;
  ok(cerca(trompa, 10, 0.001), 'la trompa queda en la cara de la pared (±1 mm)', trompa.toFixed(4));
}

{
  // Esquina redondeada que toca al girar.
  const { golpe, sep } = contraPared(0.3, 1.5, { delta: -0.4 });
  ok(golpe && sep.d >= 0 && sep.d < 0.001, 'contacto girando: separación final entre 0 y 1 mm', golpe ? `${(sep.d * 1000).toFixed(3)} mm` : 'sin golpe');
}

{
  // Un poste de 2 cm a máxima velocidad no se atraviesa.
  const poste = rectEjes(9, -0.01, 9.02, 0.01, { tipo: 'columna' });
  const mundo = crearMundo([poste]);
  const est = crearEstado({ x: 2, y: 0, rumbo: 0 });
  est.v = MANEJO.vMaxAdelante;
  let golpe = null, n = 0;
  while (!golpe && n++ < 5000) golpe = avanzar(est, { velObjetivo: 99 }, dt, mundo);
  ok(!!golpe && est.x + 3.45 <= 9.0005, 'un poste de 2 cm no se atraviesa ni a máxima velocidad');
}

{
  // Exactitud de las esquinas redondeadas: dos formas en diagonal.
  const A = prepararForma({ cx: 0, cy: 0, largo: 2, ancho: 2, ang: 0, radio: 0.3 });
  const B = prepararForma({ cx: 3, cy: 3, largo: 2, ancho: 2, ang: 0, radio: 0.2 });
  const esperado = Math.hypot(2 - 0.7 - 0, 0) * Math.SQRT2 - 0.5; // núcleos de 1,4 y 1,6: esquinas (0,7;0,7) y (2,2;2,2)
  const s = separacion(A, B);
  ok(cerca(s.d, Math.hypot(1.5, 1.5) - 0.5, 1e-9), 'separación exacta entre esquinas redondeadas', `${s.d} vs ${esperado}`);
}

{
  // Los límites del área jugable frenan sin terminar el intento.
  const n = nivelPorClave('cuadra');
  const p = crearPartida(n);
  let pasos = 0;
  while (pasos++ < 120 * 12 && !p.limite) p.avanzar({ deltaObjetivo: 0, velObjetivo: -1.5 }, dt);
  ok(p.limite && p.estado === 'jugando' && p.est.v === 0, 'el borde del área jugable frena sin contar como choque');
}

/* ------------------------------- victoria ------------------------------- */

function poseEn(nivel, cx, cy, rumbo) {
  // Pose del eje trasero para que el centro de la carrocería quede en (cx, cy).
  const d = AUTO.largo / 2 - AUTO.voladizoTras;
  return { x: cx - Math.cos(rumbo) * d, y: cy - Math.sin(rumbo) * d, rumbo };
}

function ponerEn(p, pose) {
  p.est = crearEstado(pose);
  p.paradas = [{ est: { ...p.est }, movimientos: 0, signo: 0 }];
}

{
  const n = nivelPorClave('cuadra');
  const z = n.objetivo.zona;
  const cx = z.cx + z.largo / 2 - AUTO.ancho / 2 - 0.10; // a 10 cm del cordón
  const p = crearPartida(n);
  ponerEn(p, poseEn(n, cx, z.cy, n.objetivo.rumbo));
  ok(objetivoCumplido(p.est, n).ok, 'cuadra: auto bien estacionado cumple el objetivo');
  let pasos = 0;
  while (p.estado === 'jugando' && pasos < 1000) { p.avanzar({ velObjetivo: 0 }, dt); pasos++; }
  ok(p.estado === 'ganado' && cerca(pasos * dt, QUIETO_PARA_GANAR, 2 * dt), 'cuadra: gana después de quedarse quieto 0,5 s', `${(pasos * dt).toFixed(3)} s`);

  // 1 cm afuera de la zona (lado de la calle): no gana.
  const lejos = z.cx - z.largo / 2 + AUTO.ancho / 2 - 0.01;
  const p2 = crearPartida(n);
  ponerEn(p2, poseEn(n, lejos, z.cy, n.objetivo.rumbo));
  for (let i = 0; i < 240; i++) p2.avanzar({ velObjetivo: 0 }, dt);
  ok(p2.estado === 'jugando' && !p2.cumple.dentro, 'cuadra: a 1 cm de más del cordón no cuenta');

  // Torcido apenas más que la tolerancia: ya no entra derecho en el lugar.
  const p3 = crearPartida(n);
  ponerEn(p3, poseEn(n, z.cx, z.cy, n.objetivo.rumbo + n.objetivo.tolAngulo + 0.01));
  for (let i = 0; i < 240; i++) p3.avanzar({ velObjetivo: 0 }, dt);
  ok(p3.estado === 'jugando' && !p3.cumple.ok, 'cuadra: torcido más que la tolerancia no cuenta');

  // Al revés (contramano) no cuenta en la calle.
  ok(!objetivoCumplido(crearEstado(poseEn(n, cx, z.cy, n.objetivo.rumbo + Math.PI)), n).ok, 'cuadra: estacionado de contramano no cuenta');
}

{
  const n = nivelPorClave('encerrado');
  const p = crearPartida(n);
  ponerEn(p, poseEn(n, 5.0, 8.0, n.objetivo.rumbo));
  p.avanzar({ velObjetivo: 0 }, dt);
  ok(p.estado === 'ganado', 'encerrado: con el auto entero en el carril gana enseguida');
  const p2 = crearPartida(n);
  ponerEn(p2, poseEn(n, 5.0, 8.0, n.objetivo.rumbo + 20 * Math.PI / 180));
  p2.avanzar({ velObjetivo: 0 }, dt);
  ok(p2.estado === 'jugando', 'encerrado: cruzado 20° todavía no salió');
}

{
  const n = nivelPorClave('cochera');
  const z = n.objetivo.zona;
  for (const rumbo of [0, Math.PI]) {
    ok(objetivoCumplido(crearEstado(poseEn(n, z.cx, z.cy, rumbo)), n).ok, `cochera: centrado en la cochera ${rumbo ? 'de cola' : 'de trompa'} cumple`);
  }
  const torcido = objetivoCumplido(crearEstado(poseEn(n, z.cx, z.cy, n.objetivo.tolAngulo + 0.01)), n);
  ok(torcido.dentro && !torcido.alineado && !torcido.ok, 'cochera: adentro pero torcido más que la tolerancia no cuenta');
  const justo = objetivoCumplido(crearEstado(poseEn(n, z.cx, z.cy, n.objetivo.tolAngulo - 0.001)), n);
  ok(justo.ok, 'cochera: torcido apenas menos que la tolerancia cuenta');
}

{
  // Los niveles de salir: cuenta el auto entero en el carril y mirando para donde se sale.
  for (const [id, x, y] of [['vuelta', 4.9, 11.2], ['doble-fila', 1.75, 4]]) {
    const n = nivelPorClave(id);
    const en = rumbo => objetivoCumplido(crearEstado(poseEn(n, x, y, rumbo)), n);
    ok(en(n.objetivo.rumbo).ok, `${id}: entero en el carril y para el lado de la flecha cumple`);
    ok(en(n.objetivo.rumbo + Math.PI).dentro && !en(n.objetivo.rumbo + Math.PI).ok, `${id}: en el carril, pero para el otro lado, no cuenta`);
    ok(!objetivoCumplido(crearEstado(n.inicio), n).ok, `${id}: al arrancar todavía no salió`);
  }
  const p = nivelPorClave('porton'), z = p.objetivo.zona;
  ok([0, Math.PI].every(r => objetivoCumplido(crearEstado(poseEn(p, z.cx, z.cy, r)), p).ok), 'porton: adentro del garaje cumple de trompa o de cola');
  // Lo que dice el cartel es lo que mide el hueco.
  const j = nivelPorClave('justo');
  ok(cerca(j.objetivo.zona.ancho - AUTO.largo, 0.80, 1e-9) && j.situacion.includes('80 cm'), 'justo: el hueco mide 80 cm más que el auto, como dice el cartel',
    (j.objetivo.zona.ancho - AUTO.largo).toFixed(2));
  // Frente a cada garaje no hay nadie estacionado: es lo que deja pegar la vuelta.
  const v = nivelPorClave('vuelta');
  ok(v.decorado.entradas.every(g => v.obstaculos.every(o => o.tipo !== 'auto' || Math.abs(o.cx - g.x) > 1.5
    || o.cy + o.largo / 2 <= g.y1 + 1e-9 || o.cy - o.largo / 2 >= g.y2 - 1e-9)), 'vuelta: las entradas de garaje quedan libres');
}

{
  // Tocar termina el intento; deshacer vuelve a la última parada.
  const n = nivelPorClave('encerrado');
  const p = crearPartida(n);
  for (let i = 0; i < 60; i++) p.avanzar({ deltaObjetivo: 0, velObjetivo: -0.5 }, dt);
  while (p.est.v !== 0) p.avanzar({ deltaObjetivo: 0, velObjetivo: 0 }, dt);
  const parada = { ...p.est }, libre = p.holguraMin;
  let n2 = 0;
  while (p.estado === 'jugando' && n2++ < 2000) p.avanzar({ deltaObjetivo: 0, velObjetivo: -1 }, dt);
  ok(p.estado === 'tocado' && p.contacto && p.contacto.obstaculo.modelo === 'suv', 'encerrado: retroceder derecho toca la camioneta de atrás');
  const quieto = { ...p.est };
  p.avanzar({ velObjetivo: 1 }, dt);
  ok(p.est.x === quieto.x && p.est.y === quieto.y, 'después de tocar, el auto no se mueve más');
  ok(p.deshacer() && p.estado === 'jugando' && cerca(p.est.y, parada.y, 1e-9) && p.deshechos === 1, 'deshacer vuelve a la última parada y sigue el intento');
  ok(p.holguraMin === libre && libre > 0.05, 'un toque deshecho no queda en «Pasaste a N cm de tocar»', `${p.holguraMin} en lugar de ${libre}`);
  ok(p.deshacer() && cerca(p.est.y, n.inicio.y, 1e-9), 'deshacer otra vez vuelve al inicio');
  ok(!p.deshacer(), 'en el inicio no hay más para deshacer');
}

{
  // Movimientos: frenar y seguir en el mismo sentido no suma; cambiar de sentido sí.
  const n = nivelPorClave('cochera');
  const p = crearPartida(n);
  const tramo = (v, pasos) => { for (let i = 0; i < pasos; i++) p.avanzar({ deltaObjetivo: 0, velObjetivo: v }, dt); };
  tramo(1, 40); tramo(0, 60); tramo(1, 40); tramo(0, 60);
  ok(p.movimientos === 1, 'frenar y seguir para adelante es un solo movimiento', String(p.movimientos));
  tramo(-1, 40); tramo(0, 60);
  ok(p.movimientos === 2, 'cambiar de sentido suma un movimiento', String(p.movimientos));
  p.reiniciar();
  ok(p.movimientos === 0 && p.tiempo === 0 && p.estado === 'jugando', 'reiniciar deja todo en cero');
  tramo(0.018, 600); tramo(0, 10);
  ok(p.movimientos === 1 && p.tiempo > 4, 'a menos de 2 cm/s también cuentan el movimiento y el tiempo', `${p.movimientos} mov. · ${p.tiempo.toFixed(1)} s`);
  tramo(1, 40); tramo(0, 60); tramo(-0.05, 15); tramo(0, 10);
  ok(p.movimientos === 1 && p.paradas.length === 3, 'un roce del pedal que no llega a mover el auto 1 cm no suma nada', `${p.movimientos} mov.`);
  ok(p.deshacer() && p.paradas.length === 2, 'después de un roce, deshacer va a la parada de antes y no al mismo lugar');
}

{
  // La repetición arranca con el auto, no cuando se abrió el nivel.
  const p = crearPartida(nivelPorClave('cuadra'));
  const pasos = (s, ctrl) => { for (let i = 0; i < Math.round(s / dt); i++) p.avanzar(ctrl, dt); };
  pasos(8, { deltaObjetivo: 0, velObjetivo: 0 });
  ok(p.recorrido.length === 1, 'mirar el nivel 8 s antes de arrancar no suma a la repetición', `${p.recorrido.length} poses`);
  pasos(5, { deltaObjetivo: 0.3, velObjetivo: 0 });
  pasos(1, { deltaObjetivo: 0.3, velObjetivo: 1 });
  const anda = p.recorrido.findIndex(q => q.v !== 0);
  ok(anda > 1 && anda * dt < 0.5, 'antes del primer movimiento solo queda el giro del volante', `${(anda * dt).toFixed(2)} s`);
  const antes = p.recorrido.length;
  pasos(2, { deltaObjetivo: 0.3, velObjetivo: 0 });
  ok(p.recorrido.length - antes === Math.round(2 / dt), 'una pausa en medio de la maniobra sí queda, a velocidad real');
  p.deshacer();
  pasos(8, { deltaObjetivo: 0, velObjetivo: 0 });
  ok(p.recorrido.length === 1, 'de vuelta en la salida con «Última parada», esperar tampoco suma', `${p.recorrido.length} poses`);
}

/* -------------------------------- niveles -------------------------------- */

for (const n of NIVELES) {
  const p = crearPartida(n);
  const h = p.medirHolgura();
  ok(h.d > 0.05, `nivel ${n.numero}: el auto arranca sin tocar nada`, h.d.toFixed(3));
  const e = n.encuadre;
  const r = rectAuto(p.est);
  ok(r.cx > e.x1 + 1 && r.cx < e.x2 - 1 && r.cy > e.y1 + 2 && r.cy < e.y2 - 2, `nivel ${n.numero}: arranca dentro del encuadre`);
  ok(Math.abs((e.x2 - e.x1) / (e.y2 - e.y1) - 0.75) < 0.02, `nivel ${n.numero}: encuadre vertical 3:4`);
  const z = n.objetivo.zona;
  if (n.objetivo.tipo === 'estacionar') {
    ok(z.cx > e.x1 && z.cx < e.x2 && z.cy > e.y1 && z.cy < e.y2, `nivel ${n.numero}: la zona objetivo está en el encuadre`);
  }
  // Autos estacionados que no se pisan entre sí.
  const autos = n.obstaculos.filter(o => o.tipo === 'auto' || o.tipo === 'columna');
  let peor = Infinity;
  for (let i = 0; i < autos.length; i++) for (let j = i + 1; j < autos.length; j++) {
    peor = Math.min(peor, separacion(prepararForma(autos[i]), prepararForma(autos[j])).d);
  }
  ok(peor >= 0.02, `nivel ${n.numero}: autos y columnas no se superponen`, peor.toFixed(3));
  ok(typeof n.par === 'number' && n.par >= 1, `nivel ${n.numero}: tiene un mínimo de movimientos (par)`);
  ok([n.nombre, n.situacion, n.meta, n.idea].every(x => typeof x === 'string' && x.trim().length > 5) && n.nombre.length <= 26 && n.idea.length <= 200,
    `nivel ${n.numero}: tiene nombre, situación, meta e idea, y entran en la pantalla`, `${n.nombre.length} y ${n.idea.length} letras`);
}

{
  const id = (...ruta) => { const n = nivelDeRuta(...ruta); return n && n.id; };
  ok(NIVELES.every((n, i) => n.numero === i + 1), 'los niveles van numerados en el orden de la lista');
  ok(id('#/encerrado') === 'encerrado' && id('#cochera') === 'cochera', 'rutas con el nombre del nivel');
  ok(id('#/ENCERRADO') === 'encerrado', 'ruta sin distinguir mayúsculas');
  // Los links por número son de cuando había tres niveles: siguen yendo a esos tres.
  ok(['cuadra', 'encerrado', 'cochera'].every((x, i) => id(`#/${i + 1}`) === x && id('', `?n=${i + 1}`) === x) && id('#/4') === null,
    'los links viejos por número (#/3, ?n=3) llevan al mismo nivel que siempre');
  ok(nivelDeRuta('#/') === null && nivelDeRuta('#/nada') === null && nivelDeRuta('') === null, 'rutas sin nivel van al menú');
  ok(nivelDeRuta('#/', '?n=2') === null, '«#/» es el menú aunque la dirección traiga ?n= (ahí va «Niveles»)');
  ok(id('#/cochera', '?n=2') === 'cochera', 'el nivel del fragmento manda sobre ?n=');
  ok(NIVELES.every(n => nivelDeRuta(rutaDe(n)) === n), 'rutaDe y nivelDeRuta son inversas');
  ok(new Set(NIVELES.map(n => n.id)).size === NIVELES.length, 'ids únicos');
}

/* ------------------------------ cámara ------------------------------ */

{
  // Vertical: el encuadre entra entero y centrado. Horizontal: girado 90°.
  for (const n of NIVELES) {
    const e = n.encuadre;
    for (const [ancho, alto, girar] of [[360, 500, false], [468, 360, true], [1000, 600, true]]) {
      const cam = calcularCamara(e, ancho, alto, girar);
      const esquinas = [[e.x1, e.y1], [e.x2, e.y1], [e.x1, e.y2], [e.x2, e.y2]].map(([x, y]) => camaraAPantalla(cam, x, y));
      const dentro = esquinas.every(q => q.x >= -1e-6 && q.x <= ancho + 1e-6 && q.y >= -1e-6 && q.y <= alto + 1e-6);
      const xs = esquinas.map(q => q.x), ys = esquinas.map(q => q.y);
      const llena = Math.abs(Math.max(...xs) - Math.min(...xs) - ancho) < 1e-6 || Math.abs(Math.max(...ys) - Math.min(...ys) - alto) < 1e-6;
      const c = camaraAPantalla(cam, (e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2);
      ok(dentro && llena && cerca(c.x, ancho / 2, 1e-6) && cerca(c.y, alto / 2, 1e-6),
        `nivel ${n.numero}: el encuadre entra entero y centrado en ${ancho}×${alto}${girar ? ' girado' : ''}`);
      const ida = camaraAMundo(cam, ...Object.values(camaraAPantalla(cam, 3.3, 7.1)));
      ok(cerca(ida.x, 3.3, 1e-9) && cerca(ida.y, 7.1, 1e-9), `nivel ${n.numero}: pantalla ↔ mundo es reversible${girar ? ' (girado)' : ''}`);
    }
  }
  // «Te taparon» se sale por arriba a la izquierda, donde va el tiempo: la flecha empieza más abajo.
  const { encuadre, objetivo } = nivelPorClave('doble-fila');
  const punta = camaraAPantalla(calcularCamara(encuadre, 360, 410), objetivo.zona.cx, encuadre.y1 + objetivo.flecha - 1.1);
  ok(punta.y >= 37, 'parado a 360 px, el tiempo no tapa la flecha de salida', `${punta.y.toFixed(0)} px`);
  const cam = calcularCamara(NIVELES[0].encuadre, 468, 360, true);
  const a = camaraAPantalla(cam, 5, 10), arriba = camaraAPantalla(cam, 5, 9), derecha = camaraAPantalla(cam, 6, 10);
  ok(arriba.x > a.x && cerca(arriba.y, a.y, 1e-9), 'horizontal: lo que en el nivel va hacia arriba, en pantalla va hacia la derecha');
  ok(derecha.y > a.y && cerca(derecha.x, a.x, 1e-9), 'horizontal: la vereda de la derecha queda abajo');
}

/* ------------------------- soluciones de cada nivel ------------------------- */

{
  const soluciones = SOLUCIONES;
  for (const n of NIVELES) {
    const sol = soluciones[n.id];
    ok(!!sol, `nivel ${n.numero}: hay una solución guardada (correr herramientas/resolver.mjs)`);
    if (!sol) continue;
    ok(sol.movimientos === n.par, `nivel ${n.numero}: el par coincide con la solución`, `${n.par} vs ${sol.movimientos}`);
    ok(sol.margen === (n.aire || 0.03), `nivel ${n.numero}: la solución se buscó con el aire que pide el nivel`, `${sol.margen} m`);
    for (const crucero of [0.6, 1.4]) {
      const p = repetir(n, sol.tramos, { crucero });
      ok(p.estado === 'ganado', `nivel ${n.numero}: la solución gana con el motor del juego (crucero ${crucero} m/s)`,
        `${p.estado}${p.contacto ? ` contra ${p.contacto.obstaculo.tipo}` : ''}`);
      ok(p.movimientos === sol.movimientos, `nivel ${n.numero}: la repetición cuenta ${sol.movimientos} movimientos (crucero ${crucero})`, String(p.movimientos));
    }
  }
}

/* ----------------------------- ver cómo se hace ----------------------------- */

// Hace la maniobra entera con un tropiezo y devuelve cada vez que la guía no mostró el
// paso que se estaba haciendo (o el siguiente, al frenar en una marca).
function guiaConTropiezo(n, d, tropiezo) {
  const p = crearPartida(n), mal = [];
  const ver = k => { const g = pasoDeGuia(d, p); if (g !== k) mal.push(`paso ${g + 1} en lugar del ${k + 1}`); };
  // Gira con el auto quieto, recorre s metros y frena. Devuelve lo que recorrió.
  const mover = (dir, delta, s, k) => {
    const avanzar = v => p.avanzar({ deltaObjetivo: delta, velVolante: MANEJO.velVolante, velObjetivo: v }, dt);
    while (p.estado === 'jugando' && Math.abs(p.est.delta - delta) > 1e-9) avanzar(0);
    let r = 0;
    do {
      const v = Math.abs(p.est.v);
      avanzar(s - r <= (v * v) / (2 * MANEJO.frenado) + v * dt ? 0 : dir * 0.6);
      r += Math.abs(p.est.v) * dt;
      if (p.est.v !== 0) ver(k);
    } while (p.est.v !== 0);
    return r;
  };
  let falta = tropiezo === 'arrancar en falso' ? mover(-d.pasos[0].dir, 0, 0.05, 0) : 0;
  d.pasos.forEach((paso, k) => {
    paso.tramos.forEach((t, j) => {
      ver(k);
      falta += t.s;
      if (j === 0 && tropiezo === 'frenar a mitad de un paso') falta -= mover(t.dir, t.delta, t.s * 0.8, k);
      for (const hecho of j === 0 && tropiezo === 'ir y volver unos centímetros' ? [0.4, 0.6, 0.8] : []) {
        falta -= mover(t.dir, t.delta, falta - t.s * (1 - hecho), k);
        ver(k);
        falta += mover(-t.dir, t.delta, Math.min(0.05, t.s * 0.2), k);
        ver(k);
      }
      ver(k);
      falta -= mover(t.dir, t.delta, falta, k);
    });
  });
  if (p.estado === 'tocado') mal.push('tocó algo antes de terminar');
  return mal;
}

// Hace los primeros pasos pasándose de cada marca lo que diga `demas` (m) y el siguiente hasta que
// quedan 3 cm libres. Devuelve qué paso muestra la guía ahí quieto y al arrancar para el otro lado.
function guiaSinLugar(n, demas) {
  const d = prepararDemostracion(n), p = crearPartida(n), vistos = new Set();
  for (let k = 0; k <= demas.length; k++) {
    const { dir, tramos } = d.pasos[k], delta = tramos[tramos.length - 1].delta;
    const avanzar = v => p.avanzar({ deltaObjetivo: delta, velObjetivo: v }, dt);
    while (Math.abs(p.est.delta - delta) > 1e-9) avanzar(0);
    let falta = tramos.reduce((suma, t) => suma + t.s, demas[k]);
    while (p.estado === 'jugando' && (k < demas.length ? falta > 0 : p.medirHolgura().d > 0.03)) {
      avanzar(dir * 0.1);
      falta -= Math.abs(p.est.v) * dt;
    }
    while (p.est.v !== 0) avanzar(0);
    if (k === demas.length) for (let i = 0; i < 60; i++) { vistos.add(pasoDeGuia(d, p) + 1); avanzar(-dir * 0.1); }
  }
  return [...vistos].join(' y ');
}

{
  for (const n of NIVELES) {
    const d = prepararDemostracion(n);
    ok(!!d && d.gana, `nivel ${n.numero}: «Ver cómo se hace» gana con el motor del juego`);
    if (!d) continue;
    ok(d.pasos.length === n.par && d.movimientos === n.par, `nivel ${n.numero}: la demostración tiene un paso por movimiento (${n.par})`,
      `${d.pasos.length} pasos, ${d.movimientos} mov.`);
    ok(d.duracion > 5 && d.duracion < 70, `nivel ${n.numero}: la demostración dura algo razonable`, `${d.duracion.toFixed(1)} s`);
    ok(d.pasos.every((p, i) => p.desde <= p.parada && (i === 0 || d.pasos[i - 1].parada < p.desde)),
      `nivel ${n.numero}: los pasos van en orden y cada uno termina en una parada`);
    ok(d.pasos.every(p => cuadroEn(d, p.desde * d.dt) === p.desde),
      `nivel ${n.numero}: «Paso siguiente» y «Paso anterior» caen en el primer cuadro de cada paso (sin redondeo en contra)`,
      d.pasos.map(p => `${p.desde}→${cuadroEn(d, p.desde * d.dt)}`).join(' '));
    ok(d.pasos.every((p, i) => /^(Adelante|Atrás): volante /.test(p.texto)
      && (i < d.pasos.length - 1 ? p.hasta === `hasta la marca ${i + 1}` : /^hasta (quedar|salir)/.test(p.hasta))),
      `nivel ${n.numero}: cada paso dice sentido, volante y hasta dónde`, d.pasos.map(p => p.texto).join(' | '));
    ok(d.pasos.every(p => Math.abs(d.cuadros[p.parada].v) < 1e-9), `nivel ${n.numero}: en cada marca el auto está quieto`);
    let continuo = true;
    for (const p of d.pasos) {
      for (let k = 2; k < p.ruta.length; k += 2) {
        if (Math.hypot(p.ruta[k] - p.ruta[k - 2], p.ruta[k + 1] - p.ruta[k - 1]) > 0.2) continuo = false;
      }
    }
    ok(continuo, `nivel ${n.numero}: el recorrido dibujado es continuo`);
    // Práctica con guía: el paso que muestra sigue a los movimientos y a la marca.
    const p = crearPartida(n);
    ok(pasoDeGuia(d, p) === 0, `nivel ${n.numero}: la guía arranca en el paso 1`);
    if (d.pasos.length > 1) {
      const c = d.cuadros[d.pasos[0].parada];
      Object.assign(p.est, { x: c.x, y: c.y, rumbo: c.rumbo, v: 0 });
      p.movimientos = 1;
      ok(pasoDeGuia(d, p) === 1, `nivel ${n.numero}: quieto en la marca 1, la guía ya muestra el paso 2`);
      p.est.y += 1.5;
      ok(pasoDeGuia(d, p) === 0, `nivel ${n.numero}: lejos de la marca, la guía sigue en el paso 1`);
      // Dónde frenó y dónde está andando, en metros antes de la marca 1 (3 cm, o el 2 % de un paso largo, ya es la marca).
      const { dir, tramos } = d.pasos[0], justo = Math.max(0.03, 0.02 * tramos.reduce((suma, t) => suma + t.s, 0));
      const antesDeLaMarca = m => ({ x: c.x - dir * m * Math.cos(c.rumbo), y: c.y - dir * m * Math.sin(c.rumbo) });
      const guia = (freno, esta) => {
        const sentido = Math.sign(freno - esta) * dir;
        Object.assign(p.paradas[0].est, antesDeLaMarca(freno), { rumbo: c.rumbo });
        Object.assign(p.est, antesDeLaMarca(esta), { v: sentido * 0.1 });
        Object.assign(p, { seMovio: Math.abs(freno - esta) > 0.01, signo: sentido });
        return pasoDeGuia(d, p) + 1;
      };
      ok(guia(-0.1, -0.1) === 2, `nivel ${n.numero}: pasarse 10 cm de la marca 1 también es haber llegado`);
      ok(guia(justo - 0.005, justo + 0.004) === 2 && guia(justo - 0.005, justo + 0.01) === 2,
        `nivel ${n.numero}: al salir de la marca 1 la guía no vuelve por un instante al paso 1`);
      ok(guia(justo + 0.004, justo - 0.005) === 1, `nivel ${n.numero}: al arrancar hacia la marca 1 la guía no muestra por un instante el paso 2`);
      ok(guia(0.2, 0.35) === 1 && guia(0.2, 0.45) === 2,
        `nivel ${n.numero}: quien frena 20 cm antes y se va para el otro lado pasa al paso 2 cuando se alejó más de esos 20 cm`);
      ok(guia(0.6, 1.5) === 1, `nivel ${n.numero}: volver desde lejos de la marca 1 para rehacer el paso no adelanta la guía`);
    }
    for (const tropiezo of ['frenar a mitad de un paso', 'arrancar en falso', 'ir y volver unos centímetros']) {
      const mal = guiaConTropiezo(n, d, tropiezo);
      ok(!mal.length, `nivel ${n.numero}: ${tropiezo} no adelanta la guía`, `${mal.length} veces: ${[...new Set(mal)].join(', ')}`);
    }
  }
  for (const [clave, demas, paso] of [['encerrado', [0, 0], 4], ['encerrado', [0, 0.15], 4], ['cochera', [0.15], 3]]) {
    const muestra = guiaSinLugar(nivelPorClave(clave), demas);
    ok(muestra === String(paso), `${clave}: sin lugar para llegar a la marca ${paso - 1} (pasado ${demas[demas.length - 1] * 100} cm de la ${paso - 2}), la guía sigue con el paso ${paso}`,
      `muestra el ${muestra}`);
  }
  const corto = describirMovimiento({ dir: -1, tramos: [{ dir: -1, delta: 0, s: 0.08 }, { dir: -1, delta: 0.61, s: 2 }] }, 2, 3, NIVELES[0]);
  ok(corto.texto === 'Atrás: volante todo a la derecha, hasta la marca 2.' && corto.parteDeTramo.join() === '0,0',
    'los ajustes de centímetros no se nombran, pero cuentan como parte del paso', corto.texto);
}

/* -------------------------------- teclado -------------------------------- */

{
  // Las teclas manejan solo con un intento en juego; en el menú, en Ajustes y en los paneles son del navegador.
  const oyentes = {}, acciones = [];
  let maneja = false, recien = false;
  globalThis.window = { addEventListener: (tipo, f) => { oyentes[tipo] = f; } };
  const entrada = crearEntrada({ innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, {
    obtenerManejo: () => MANEJO, obtenerAjustes: () => ({ pxTope: 110 }), alAccion: a => acciones.push(a), manejando: () => maneja,
    recienTermino: () => recien,
  });
  delete globalThis.window;
  const est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  const pedal = () => entrada.control(est).velObjetivo;
  // Manda una tecla con el foco en un elemento y dice si el juego la anuló.
  const tecla = (code, { tipo = 'keydown', en = 'BODY', ...mas } = {}) => {
    let anulada = false;
    const closest = s => (s.toUpperCase().split(', ').includes(en) ? {} : null);
    oyentes[tipo]({ code, key: code, target: { tagName: en, closest }, preventDefault: () => { anulada = true; }, ...mas });
    return anulada;
  };
  const soltar = (code, mas) => tecla(code, { tipo: 'keyup', ...mas });
  const deCero = siManeja => { maneja = siManeja; entrada.soltar(); entrada.sincronizar(0.3); acciones.length = 0; };

  deCero(false);
  ok(!tecla('Enter', { en: 'A' }) && !tecla('Enter', { en: 'BUTTON' }) && !tecla('Space', { en: 'BUTTON' }) && !acciones.length,
    'teclado sin manejar: Enter y Espacio activan el enlace o el botón enfocado');
  deCero(false);
  ok(!['ArrowDown', 'Space', 'KeyC'].some(c => tecla(c)) && pedal() === 0 && entrada.control(est).deltaObjetivo === 0.3,
    'teclado sin manejar: las flechas y el Espacio desplazan la página y no mueven el auto ni el volante');
  deCero(false);
  ok(tecla('Escape', { en: 'INPUT' }) && !tecla('KeyR', { en: 'INPUT' }) && acciones.join() === 'menu',
    'desde un campo de Ajustes solo llega Escape', acciones.join());

  deCero(true);
  const avanza = tecla('ArrowUp') && pedal() > 0;
  ok(avanza && tecla('Space', { en: 'BUTTON' }) && pedal() === 0, 'teclado manejando: ↑ avanza y el Espacio frena, aunque el foco esté en un botón');
  // Ganó o tocó con el Espacio apretado: se abre el panel y el foco va a su botón.
  maneja = false;
  ok(tecla('Space', { en: 'BUTTON', repeat: true }) && soltar('Space', { en: 'BUTTON' }), 'soltar el Espacio con el que se frenaba no activa el botón del panel');
  ok(!tecla('Space', { en: 'BUTTON' }) && !soltar('Space', { en: 'BUTTON' }), 'apretarlo de nuevo, sí');
  // El que iba a frenar llega tarde: el Espacio de apenas terminado sigue siendo del freno.
  deCero(false);
  recien = true;
  ok(tecla('Space', { en: 'BUTTON' }) && soltar('Space', { en: 'BUTTON' }), 'el Espacio apretado apenas termina el intento tampoco activa el botón del panel');
  recien = false;

  deCero(true);
  const delNavegador = [['KeyR', 'ctrlKey'], ['KeyR', 'metaKey'], ['KeyD', 'ctrlKey'], ['KeyS', 'metaKey'], ['KeyH', 'ctrlKey'], ['ArrowLeft', 'altKey'], ['ArrowLeft', 'metaKey']];
  ok(!delNavegador.some(([c, con]) => tecla(c, { [con]: true })) && !acciones.length && pedal() === 0 && entrada.control(est).deltaObjetivo === 0.3,
    'con Ctrl, Cmd o Alt la combinación es del navegador: recargar, atrás, favoritos', acciones.join());
  deCero(true);
  ok(tecla('KeyZ', { ctrlKey: true }) && tecla('KeyZ', { metaKey: true }) && acciones.join() === 'deshacer,deshacer', 'Ctrl+Z y Cmd+Z vuelven a la última parada');
  tecla('ArrowUp');
  const iba = pedal() > 0;
  tecla('MetaLeft', { key: 'Meta', metaKey: true });
  ok(iba && pedal() === 0, 'al apretar Cmd se sueltan las teclas: la Mac no avisa si después se sueltan');
}

/* -------------------------------- medición -------------------------------- */

{
  const memoria = () => {
    const m = new Map();
    return { m, leer: k => (m.has(k) ? JSON.parse(m.get(k)) : null), escribir: (k, v) => { m.set(k, JSON.stringify(v)); }, borrar: k => { m.delete(k); } };
  };
  const enviados = [];
  const enviar = (url, cuerpo) => { enviados.push({ url, cuerpo: JSON.parse(cuerpo) }); };
  const ultimo = () => enviados[enviados.length - 1].cuerpo;
  let t = Date.UTC(2026, 11, 1, 15, 0, 0);
  const ahora = () => t;
  const lugar = (hostname, search = '', hash = '#/cochera') => ({ origin: `https://${hostname}`, pathname: '/', hash, hostname, search });
  const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A145M Build/TP1A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36 Instagram 330.0.0.0 Android';
  const crear = (op = {}) => crearMedicion({
    destino: { clave: 'phc_prueba', host: 'https://us.i.posthog.com' },
    almacen: op.almacen || memoria(), enviar: op.enviar || enviar, ahora,
    ubicacion: op.ubicacion || lugar('sacaelregistro.com.ar', '?r=reel03&utm_source=instagram'),
    referente: '', activa: op.activa || (() => true),
    entorno: () => ({ ua: UA, pantallaAncho: 393, pantallaAlto: 873, ventanaAncho: 393, ventanaAlto: 740 }),
  });

  const almacen = memoria();
  const m = crear({ almacen });
  m.visita({ nivel_inicial: 'cochera' });
  m.evento('nivel_abierto', { nivel: 'cochera' });
  ok(enviados.length === 2 && enviados.every(e => e.url === 'https://us.i.posthog.com/i/v0/e/'),
    'medición: cada evento va a la API de captura de PostHog', enviados.map(e => e.url).join(' '));
  const [v, e] = enviados.map(x => x.cuerpo);
  ok(v.api_key === 'phc_prueba' && v.event === '$pageview'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v.distinct_id),
    'la llegada va como $pageview con un identificador al azar (UUID v7)', v.distinct_id);
  ok(v.properties.$process_person_profile === false && e.distinct_id === v.distinct_id && e.properties.$session_id === v.properties.$session_id,
    'eventos anónimos, con el mismo identificador y la misma sesión');
  ok(v.properties.ref === 'reel03' && v.properties.utm_source === 'instagram' && v.properties.instagram === true
    && v.properties.$os === 'Android' && v.properties.$browser === 'Instagram' && v.properties.$device_type === 'Mobile',
    'la llegada dice de qué reel viene y desde qué navegador', JSON.stringify(v.properties));
  ok(!JSON.stringify(v).includes('SM-A145M') && v.properties.$current_url === 'https://sacaelregistro.com.ar/#/cochera' && v.properties.$referrer === '$direct',
    'no manda el user agent entero ni los parámetros de la dirección');
  t += 26 * 3600 * 1000;
  const otroDia = crear({ almacen });
  otroDia.visita();
  const vuelta = ultimo();
  ok(vuelta.distinct_id === v.distinct_id && vuelta.properties.$session_id !== v.properties.$session_id,
    'si vuelve otro día conserva el identificador y abre otra sesión (así se mide el regreso)');
  t += 10 * 60 * 1000;
  otroDia.evento('nivel_abierto');
  ok(ultimo().properties.$session_id === vuelta.properties.$session_id, 'a los 10 minutos sigue la misma sesión');

  let activa = true;
  const almacenApagado = memoria();
  const apagable = crear({ almacen: almacenApagado, activa: () => activa });
  apagable.evento('antes');
  const cuantos = enviados.length;
  activa = false;
  apagable.apagar();
  apagable.evento('despues');
  apagable.visita();
  ok(enviados.length === cuantos && !almacenApagado.m.has('id') && apagable.registro.length === 1 && !apagable.enviando,
    'apagada en Ajustes: no sale nada y se olvida el identificador');

  const n0 = enviados.length;
  const sinClave = crearMedicion({ destino: { clave: '', host: 'https://us.i.posthog.com' }, almacen: memoria(), enviar, ahora, ubicacion: lugar('sacaelregistro.com.ar') });
  sinClave.visita();
  const casa = crear({ ubicacion: lugar('192.168.1.132') });
  casa.visita();
  ok(enviados.length === n0 && sinClave.registro.length === 1 && casa.registro.length === 1 && !casa.enviando,
    'sin la clave del proyecto o desde la red de la casa no sale nada a la red');
  crear({ ubicacion: lugar('192.168.1.132', '?medicion=prueba') }).visita();
  ok(enviados.length === n0 + 1 && ultimo().properties.prueba === true, 'con ?medicion=prueba sale desde la casa, marcado como prueba');
  ok(['localhost', '127.0.0.1', '192.168.1.132', '10.0.0.5', '172.20.1.1', '100.72.36.72', '[::1]', 'mac.local'].every(esLocal)
    && !['sacaelregistro.com.ar', 'sacaelregistro.com', '8.8.8.8', '172.32.0.1', '100.128.0.1'].some(esLocal),
    'reconoce la compu, la red de la casa y Tailscale');

  const sinAlmacen = crear({ almacen: { leer: () => null, escribir() {}, borrar() {} } });
  sinAlmacen.evento('a');
  sinAlmacen.evento('b');
  const [a, b] = enviados.slice(-2).map(x => x.cuerpo);
  ok(a.distinct_id === b.distinct_id && a.properties.$session_id === b.properties.$session_id,
    'con el almacenamiento bloqueado (modo privado) el identificador dura lo que la página');
  let sigue = true;
  try { crear({ enviar: () => { throw new Error('sin red'); } }).evento('x'); } catch (err) { sigue = false; }
  ok(sigue, 'un error de red no frena el juego');
  ok(leerOrigen('?r=<b>reel 03</b>').ref === 'breel03b' && !('ref' in leerOrigen('?r=%3C%3E')) && leerOrigen('').ref === undefined,
    'el origen se limpia: solo letras, números, punto y guion');
  const iphoneIg = describirEntorno('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0');
  const escritorio = describirEntorno('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15');
  ok(iphoneIg.os === 'iOS' && iphoneIg.navegador === 'Instagram' && iphoneIg.dispositivo === 'Mobile'
    && escritorio.os === 'Mac OS X' && escritorio.navegador === 'Safari' && escritorio.dispositivo === 'Desktop',
    'distingue Instagram en iPhone de Safari en la compu');
}

/* --------------------------------- código --------------------------------- */

{
  const archivos = readdirSync(new URL('../js/', import.meta.url)).filter(f => f.endsWith('.js'));
  for (const f of archivos) {
    const ruta = fileURLToPath(new URL(`../js/${f}`, import.meta.url));
    let sintaxis = true;
    try { execFileSync(process.execPath, ['--check', ruta], { stdio: 'pipe' }); } catch (e) { sintaxis = false; }
    ok(sintaxis, `${f}: sintaxis válida`);
    const fuente = readFileSync(ruta, 'utf8');
    // Techo ES2020: navegadores internos viejos de Android e iOS 14.
    const prohibido = /\?\?=|\|\|=|&&=|\.at\(|structuredClone|Object\.hasOwn|\.replaceAll\(|\.findLast\(/;
    ok(!prohibido.test(fuente), `${f}: sin sintaxis ni métodos posteriores a ES2020`, (fuente.match(prohibido) || [''])[0]);
    // Lo único que sale a la red es la medición anónima (y solo a su destino).
    if (f !== 'medicion.js') {
      ok(!/\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket|EventSource/.test(fuente), `${f}: no manda nada a la red`);
    }
  }
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const m of html.matchAll(/(?:href|src)="([^"#?]+)/g)) {
    if (/^https?:/.test(m[1])) continue;
    // Una carpeta ("../", la portada del sitio) tiene que tener su index.html.
    const ruta = m[1].endsWith('/') ? `${m[1]}index.html` : m[1];
    let existe = true;
    try { readFileSync(new URL(`../${ruta}`, import.meta.url)); } catch (e) { existe = false; }
    ok(existe, `index.html referencia un archivo que existe: ${m[1]}`);
  }
  // Publicación: la CSP del sitio (../../herramientas/encabezados.mjs) prohíbe código
  // y estilos escritos dentro del HTML; con uno solo, en el sitio publicado algo deja de andar.
  ok(!/\son[a-z]+\s*=/i.test(html) && !/\sstyle\s*=/i.test(html) && !/<style\b/i.test(html)
    && [...html.matchAll(/<script\b([^>]*)>/gi)].every(m => /\ssrc=/.test(m[1])),
    'index.html sin código ni estilos en línea (lo exige la CSP del sitio publicado)');
  ok(!/<meta name="viewport"[^>]*(user-scalable\s*=\s*(no|0)|maximum-scale)/.test(html),
    'index.html deja agrandar la página con dos dedos (principal.js lo frena solo mientras se maneja)');
  ok(/<div id="carga"><div class="estado-carga" role="status">/.test(html) && html.includes('<script src="../js/aviso-carga.js"></script>')
    && readFileSync(new URL('../../js/aviso-carga.js', import.meta.url), 'utf8').includes('#carga .estado-carga')
    && readFileSync(new URL('../js/principal.js', import.meta.url), 'utf8').includes("$('#carga').remove()"),
    'mientras carga se ve «Cargando…» y, si un módulo no llega, el aviso con Reintentar');
  for (const f of archivos) {
    const fuente = readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
    ok(!/\son[a-z]+=["']|\sstyle=["']|setAttribute\(\s*['"](?:on|style)/i.test(fuente), `${f}: sin manejadores ni estilos en el HTML que arma (la CSP los bloquea)`);
  }
  const encabezados = archivoEncabezados(DESTINO.host);
  const csp = (encabezados.match(/Content-Security-Policy: (.*)/) || [])[1] || '';
  const conecta = (csp.match(/connect-src ([^;]*)/) || [])[1] || '';
  ok(/^\/\*$/m.test(encabezados) && /X-Content-Type-Options: nosniff/.test(encabezados)
    && /script-src 'self'(;|$)/.test(csp) && /frame-ancestors 'none'/.test(csp)
    && conecta.split(' ').sort().join(' ') === ["'self'", new URL(DESTINO.host).origin].sort().join(' '),
    '_headers: CSP que solo deja conectarse al sitio y al destino de la medición', conecta);
  ok(/^https:\/\/(us|eu)\.i\.posthog\.com$/.test(DESTINO.host) && (DESTINO.clave === '' || /^phc_\w{20,}$/.test(DESTINO.clave)),
    'medición: destino de PostHog (US o EU) y clave vacía o con forma de «Project API key»', `${DESTINO.host} ${DESTINO.clave}`);
  // Publicación: lo que muestran WhatsApp o Instagram al compartir el link.
  const meta = p => (html.match(new RegExp(`<meta property="${p}" content="([^"]*)"`)) || [])[1] || '';
  ok(meta('og:title') && meta('og:description') && meta('og:url') === 'https://sacaelregistro.com.ar/juego/'
    && /<link rel="canonical" href="https:\/\/sacaelregistro\.com\.ar\/juego\/">/.test(html),
    'index.html: título, descripción y dirección para compartir el link');
  ok(!/name="robots"[^>]*noindex/.test(html), 'index.html se puede indexar en buscadores');
  // Desde la etapa 6 se publica el sitio entero (../../herramientas/preparar-publicacion.mjs):
  // el robots.txt y el sitemap son los del sitio, y el juego va en /juego/.
  let robots = '', sitemap = '';
  try { robots = readFileSync(new URL('../../robots.txt', import.meta.url), 'utf8'); } catch (e) { robots = ''; }
  try { sitemap = readFileSync(new URL('../../sitemap.xml', import.meta.url), 'utf8'); } catch (e) { sitemap = ''; }
  ok(/^User-agent: \*$/m.test(robots) && /^Allow: \/$/m.test(robots) && !/^Disallow: \/\s*$/m.test(robots)
    && sitemap.includes('<loc>https://sacaelregistro.com.ar/juego/</loc>')
    && PUBLICO.includes('robots.txt') && ['index.html', 'css', 'js', 'img'].every(p => PUBLICO.includes(`juego/${p}`)),
    'el sitio publica el juego entero en /juego/, lo deja indexar y lo lista en el sitemap');
  const og = meta('og:image');
  let png = null;
  try { png = readFileSync(new URL(`../${og.replace('https://sacaelregistro.com.ar/juego/', '')}`, import.meta.url)); } catch (e) { png = null; }
  ok(og.startsWith('https://sacaelregistro.com.ar/juego/') && png && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630 && png.length < 300 * 1024,
    'la imagen para compartir existe, mide 1200 × 630 y pesa menos de 300 KB', png ? `${png.readUInt32BE(16)} × ${png.readUInt32BE(20)}, ${Math.round(png.length / 1024)} KB` : og);
  // Peso de lo que baja el celular. Lo que cuenta con datos móviles es lo
  // comprimido (todo hosting estático manda texto con gzip o brotli); el tope
  // sin comprimir frena agregados grandes por error (una imagen embebida, etc.).
  // 200 KB desde el 2026-12-11: con siete niveles y los arreglos de la etapa 7, lo
  // propio llegó a 180 KB de código y comentarios.
  let bytes = 0, comprimidos = 0;
  for (const f of ['index.html', 'css/juego.css', ...archivos.map(a => `js/${a}`)]) {
    const contenido = readFileSync(new URL(`../${f}`, import.meta.url));
    bytes += contenido.length;
    comprimidos += gzipSync(contenido, { level: 9 }).length;
  }
  ok(comprimidos < 60 * 1024, 'el juego completo baja en menos de 60 KB comprimido', `${(comprimidos / 1024).toFixed(1)} KB`);
  ok(bytes < 200 * 1024, 'y pesa menos de 200 KB sin comprimir', `${(bytes / 1024).toFixed(1)} KB`);
  console.log(`Peso del juego: ${(comprimidos / 1024).toFixed(1)} KB comprimido (${(bytes / 1024).toFixed(1)} KB sin comprimir)`);
  // Desde la integración el juego toma del sitio los estilos, los íconos, el tema, la
  // tipografía de los títulos y las imágenes de la marca. La lista tiene que estar
  // completa: todo lo de ../ que pide index.html y todo módulo del sitio que se importa.
  const DEL_SITIO = ['css/styles.css', 'js/tema-inicial.js', 'js/aviso-carga.js', 'js/iconos.js', 'js/tema.js', 'js/medicion.js', 'fuentes/bricolage-grotesque.woff2', 'img/volante-96.png', 'img/iconos/favicon-32.png'];
  const pedidos = new Set();
  for (const m of html.matchAll(/(?:href|src)="\.\.\/([^"#?]+)/g)) {
    if (!m[1].endsWith('/') && !/apple-touch-icon/.test(m[1])) pedidos.add(m[1]);   // el de iOS solo se pide al agregar a inicio
  }
  for (const f of archivos) {
    for (const m of readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8').matchAll(/from '\.\.\/\.\.\/([^']+)'/g)) pedidos.add(m[1]);
  }
  pedidos.add('fuentes/bricolage-grotesque.woff2');   // la pide ../css/styles.css
  const faltan = [...pedidos].filter(p => !DEL_SITIO.includes(p));
  let total = comprimidos;
  for (const f of DEL_SITIO) {
    const contenido = readFileSync(new URL(`../../${f}`, import.meta.url));
    total += /\.(css|js)$/.test(f) ? gzipSync(contenido, { level: 9 }).length : contenido.length;
  }
  ok(!faltan.length && total < 140 * 1024, 'con lo que toma del sitio, la página baja menos de 140 KB comprimido',
    faltan.length ? `falta contar ${faltan.join(', ')}` : `${(total / 1024).toFixed(1)} KB`);
  console.log(`Con lo que toma del sitio: ${(total / 1024).toFixed(1)} KB comprimido`);
  // Sin emoji de color (decisión del dueño del 10-12-2026): íconos de línea del sitio
  // (../js/iconos.js) y glifos de texto (✕ ← → ↺, y ▶︎ con U+FE0E).
  const emoji = /\p{Extended_Pictographic}(?!\uFE0E)|\uFE0F/u;
  const conEmoji = ['index.html', 'css/juego.css', ...archivos.map(a => `js/${a}`)]
    .filter(f => emoji.test(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')));
  ok(!conEmoji.length, 'sin emoji de color en el juego', conEmoji.join(', '));
}

console.log(fallas ? `\n${fallas} de ${pruebas} pruebas fallaron` : `\nTodo OK (${pruebas} pruebas)`);
process.exit(fallas ? 1 : 0);
