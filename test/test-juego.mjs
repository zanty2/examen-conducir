// Simulador por niveles (js/juego/): física, contactos exactos, victoria,
// niveles, cámara, la solución guardada de cada nivel y «Ver cómo se hace».
// Viene de la suite del juego «¿Cómo salís de esta?», sin la medición.

import { readFileSync, readdirSync } from 'node:fs';
import { AUTO, MANEJO, crearEstado, paso, avanzar, crearMundo, formaAuto, rectAuto, radioGiroMinimo, angulosRuedas } from '../js/juego/fisica.js';
import { prepararForma, separacion, rectEjes, dentroDe, difAngulo } from '../js/juego/geometria.js';
import { NIVELES, nivelPorClave } from '../js/juego/niveles.js';
import { crearPartida, objetivoCumplido, QUIETO_PARA_GANAR } from '../js/juego/partida.js';
import { calcularCamara, camaraAPantalla, camaraAMundo } from '../js/juego/dibujo.js';
import { SOLUCIONES } from '../js/juego/soluciones.js';
import { prepararDemostracion, describirMovimiento, pasoDeGuia } from '../js/juego/demostracion.js';
import { repetir } from './repeticion-juego.mjs';
import { nivelPedido, NIVEL_DE_MANIOBRA } from '../js/juego/vista.js';

console.log('— Simulador por niveles —');
let fallas = 0;
function ok(cond, nombre, detalle = '') {
  if (!cond) { fallas++; console.error(`  ✘ ${nombre}${detalle ? ` — ${detalle}` : ''}`); }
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
  // Tocar termina el intento; deshacer vuelve a la última parada.
  const n = nivelPorClave('encerrado');
  const p = crearPartida(n);
  for (let i = 0; i < 60; i++) p.avanzar({ deltaObjetivo: 0, velObjetivo: -0.5 }, dt);
  while (p.est.v !== 0) p.avanzar({ deltaObjetivo: 0, velObjetivo: 0 }, dt);
  const parada = { ...p.est };
  let n2 = 0;
  while (p.estado === 'jugando' && n2++ < 2000) p.avanzar({ deltaObjetivo: 0, velObjetivo: -1 }, dt);
  ok(p.estado === 'tocado' && p.contacto && p.contacto.obstaculo.modelo === 'suv', 'encerrado: retroceder derecho toca la camioneta de atrás');
  const quieto = { ...p.est };
  p.avanzar({ velObjetivo: 1 }, dt);
  ok(p.est.x === quieto.x && p.est.y === quieto.y, 'después de tocar, el auto no se mueve más');
  ok(p.deshacer() && p.estado === 'jugando' && cerca(p.est.y, parada.y, 1e-9) && p.deshechos === 1, 'deshacer vuelve a la última parada y sigue el intento');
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
    for (const crucero of [0.6, 1.4]) {
      const p = repetir(n, sol.tramos, { crucero });
      ok(p.estado === 'ganado', `nivel ${n.numero}: la solución gana con el motor del juego (crucero ${crucero} m/s)`,
        `${p.estado}${p.contacto ? ` contra ${p.contacto.obstaculo.tipo}` : ''}`);
      ok(p.movimientos === sol.movimientos, `nivel ${n.numero}: la repetición cuenta ${sol.movimientos} movimientos (crucero ${crucero})`, String(p.movimientos));
    }
  }
}

/* ----------------------------- ver cómo se hace ----------------------------- */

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
      p.est.x += 1.5;
      ok(pasoDeGuia(d, p) === 0, `nivel ${n.numero}: lejos de la marca, la guía sigue en el paso 1`);
    }
  }
  const corto = describirMovimiento({ dir: -1, tramos: [{ dir: -1, delta: 0, s: 0.08 }, { dir: -1, delta: 0.61, s: 2 }] }, 2, 3, NIVELES[0]);
  ok(corto.texto === 'Atrás: volante todo a la derecha, hasta la marca 2.' && corto.parteDeTramo.join() === '0,0',
    'los ajustes de centímetros no se nombran, pero cuentan como parte del paso', corto.texto);
}


/* --------------------- niveles del examen (45° y 90°) --------------------- */

{
  ok(NIVELES.map(n => n.id).join() === 'diagonal,bateria,cuadra,encerrado,cochera', 'cinco niveles, del más fácil al más difícil',
    NIVELES.map(n => n.id).join());
  ok(NIVELES.every((n, i) => n.numero === i + 1), 'cada nivel lleva su número según el orden');
  ok(NIVELES.every((n, i) => i === 0 || n.par >= NIVELES[i - 1].par), 'el mínimo de movimientos nunca baja de un nivel al siguiente');
  ok(new Set(NIVELES.map(n => n.id)).size === NIVELES.length, 'ids únicos');
  ok(nivelPorClave('2') === NIVELES[1] && nivelPorClave('BATERIA') === NIVELES[1] && nivelPorClave('nada') === null, 'nivel por número o por nombre');
  for (const id of ['diagonal', 'bateria']) {
    const n = nivelPorClave(id);
    const z = n.objetivo.zona;
    const centrado = rumbo => {
      const d = AUTO.largo / 2 - AUTO.voladizoTras;
      return crearEstado({ x: z.cx - Math.cos(rumbo) * d, y: z.cy - Math.sin(rumbo) * d, rumbo });
    };
    ok(objetivoCumplido(centrado(n.objetivo.rumbo), n).ok, `${id}: de culata, centrado y derecho cumple`);
    ok(!objetivoCumplido(centrado(n.objetivo.rumbo + Math.PI), n).ok, `${id}: de trompa no cuenta (el examen es marcha atrás)`);
    ok(!objetivoCumplido(centrado(n.objetivo.rumbo + n.objetivo.tolAngulo + 0.01), n).ok, `${id}: torcido más que la tolerancia no cuenta`);
    const p = crearPartida(n);
    p.est = centrado(n.objetivo.rumbo);
    ok(p.medirHolgura().d > 0.25, `${id}: centrado en el lugar queda lejos de los vecinos`, p.medirHolgura().d.toFixed(2));
    const sol = SOLUCIONES[id];
    ok(sol && sol.tramos.at(-1).dir === -1, `${id}: la solución termina marcha atrás`);
  }
}

/* ------------------------- la capa en la web ------------------------- */

{
  const vista = readFileSync(new URL('../js/juego/vista.js', import.meta.url), 'utf8');
  const archivos = readdirSync(new URL('../js/juego/', import.meta.url)).filter(f => f.endsWith('.js'));
  ok(!archivos.includes('medicion.js'), 'el simulador no trae la medición del juego publicado aparte');
  for (const f of archivos) {
    const fuente = readFileSync(new URL(`../js/juego/${f}`, import.meta.url), 'utf8');
    ok(!/\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket|EventSource|posthog/i.test(fuente), `js/juego/${f}: no manda nada a la red`);
    ok(!/\.at\(|structuredClone|Object\.hasOwn|\.replaceAll\(|\.findLast\(/.test(fuente), `js/juego/${f}: sin métodos posteriores a ES2020`);
  }
  // Todo botón que queda solo con ícono tiene nombre accesible que empieza por lo que se ve.
  const botones = [...vista.matchAll(/<(?:button|a)\b[^>]*class="boton-hud"[^>]*>/g)].map(m => m[0]);
  ok(botones.length >= 8 && botones.every(b => /aria-label="[^"]+"/.test(b)), `los botones del HUD tienen nombre (${botones.length})`);
  for (const [simbolo, nombre] of [['↺', 'Reiniciar'], ['⋯', 'Más'], ['←', 'Niveles'], ['→', 'Paso siguiente']]) {
    ok(new RegExp(`aria-label="${nombre}[^"]*"[^>]*><span aria-hidden="true">${simbolo}</span>`).test(vista), `${simbolo} se llama «${nombre}…»`);
  }
  ok(/aria-label="Pista: ver cómo se hace"[^>]*>\$\{icono\('pista'\)\}/.test(vista), 'la lamparita de la ayuda se llama «Pista: ver cómo se hace»');
  ok(/<button type="button" class="demo-cerrar" aria-label="Cerrar"><span aria-hidden="true">✕<\/span>/.test(vista), '✕ de la franja del paso se llama «Cerrar»');
  ok(!/🎬|📤|☰|⚙︎|💡/.test(vista), 'sin los íconos del juego que no están en el vocabulario del sitio (🎬 📤 ☰ ⚙︎ 💡)');
  const q = t => nivelPedido(new URLSearchParams(t));
  ok(q('nivel=cuadra') === nivelPorClave('cuadra') && q('nivel=5') === nivelPorClave('cochera'), 'nivel=… abre el nivel (por nombre o número)');
  ok(q('') === null && q('nivel=nada') === null, 'sin nivel válido se ve la lista');
  ok(q('ejercicio=paralelo&modo=guiado&iniciar=1') === nivelPorClave('cuadra') && q('ejercicio=oblicuo&iniciar=1&paso=3') === nivelPorClave('diagonal')
    && q('ejercicio=perpendicular&modo=libre&sentido=izq&iniciar=1') === nivelPorClave('bateria'), 'los enlaces del simulador anterior abren el nivel de su maniobra');
  ok(q('ejercicio=paralelo') === null, 'el selector viejo (sin iniciar) lleva a la lista');
  ok(Object.values(NIVEL_DE_MANIOBRA).every(id => nivelPorClave(id)), 'cada maniobra de la teoría tiene su nivel');
}

export function probar() {
  return fallas;
}
