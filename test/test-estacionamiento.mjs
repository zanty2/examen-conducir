// Pruebas del simulador de estacionamiento (módulos puros, sin DOM).
// La prueba clave es un autopiloto que maneja el auto siguiendo las mismas
// instrucciones del modo guiado: si logra estacionar en los tres escenarios,
// la física, la geometría de los escenarios y la guía son coherentes.

import { readdirSync, readFileSync } from 'node:fs';
import { CONFIG } from '../js/estacionamiento/config.js';
import {
  crearEstado, integrar, esquinasAuto, esquinasRect, chocanOBB,
  distanciaOBB, dentroDeRect, difAngulo,
} from '../js/estacionamiento/fisica.js';
import { ESCENARIOS, obstaculosColision, R_GIRO } from '../js/estacionamiento/escenarios.js';
import {
  criteriosManiobra, evaluar, maniobraCompleta, estadoEnObjetivo, crearRegistroContactos,
  detectarContacto, resumenIntento, contarSentido, crearGrabadorRecorrido, puntoDeContacto, resumenRecorrido,
} from '../js/estacionamiento/evaluacion.js';
import { crearGuia } from '../js/estacionamiento/guia.js';
import { cantidadPasosIlustrados, chip } from '../js/estacionamiento/teoria.js';
import { generarFotogramasGuia, poseInicialPaso, poseAlRepetir } from '../js/estacionamiento/fotogramas-guia.js';
import { crearPintor, encuadre, tamanoRotulo } from '../js/estacionamiento/dibujo.js';
import {
  crearMandos, duracionCartel, presentarChecklist, textoMejores, pasoPedido, crearAnunciador, crearEscritorAnuncios, GUARDA_REPETIR_MS,
  CONSULTA_VERTICAL, recorteVertical, RESERVA_HUD_REM,
} from '../js/estacionamiento/simulador.js';
import { cargarParking, guardarResultadoParking, mejoresParkingPorModo } from '../js/progreso.js';

let fallos = 0;
function check(cond, msg) {
  if (!cond) { console.error('  ✘', msg); fallos++; }
}

/* ------------------------- física básica ------------------------- */

function probarFisica() {
  console.log('— Física del auto —');
  const dt = CONFIG.fisica.pasoDt;

  // recto: acelera, avanza en X y no gira
  let est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  for (let t = 0; t < 3; t += dt) integrar(est, { avanzar: true }, dt);
  check(est.x > 4 && Math.abs(est.y) < 0.01 && Math.abs(est.rumbo) < 0.01, 'avanza en línea recta');
  check(est.v <= CONFIG.fisica.vMaxAdelante + 1e-9, 'respeta la velocidad máxima');

  // frenado: se detiene y no invierte el sentido
  for (let t = 0; t < 3; t += dt) integrar(est, { freno: true }, dt);
  check(est.v === 0, 'el freno detiene sin invertir el sentido');

  // giro a la derecha avanzando: rumbo positivo (horario) y radio ≈ L/tanδ
  est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  est.delta = CONFIG.fisica.deltaMax;
  for (let t = 0; t < 20 && est.rumbo < Math.PI / 2; t += dt) {
    integrar(est, { avanzar: true, der: true }, dt);
  }
  check(est.rumbo > 0, 'girar a la derecha avanzando aumenta el rumbo');
  // tras un cuarto de giro, el eje trasero se desplazó ≈ (R, R)
  check(Math.abs(est.x - R_GIRO) < 0.35 && Math.abs(est.y - R_GIRO) < 0.35,
    `radio de giro coherente (esperado ≈${R_GIRO.toFixed(2)}, dio ${est.x.toFixed(2)}, ${est.y.toFixed(2)})`);

  // marcha atrás con el mismo volante: el rumbo gira al revés
  est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  est.delta = CONFIG.fisica.deltaMax;
  for (let t = 0; t < 1.5; t += dt) integrar(est, { atras: true, der: true }, dt);
  check(est.rumbo < 0, 'marcha atrás invierte el sentido de giro');

  // sin autocentrado: el volante queda donde se lo deja aunque el auto ruede
  est = crearEstado({ x: 0, y: 0, rumbo: 0 });
  for (let t = 0; t < 0.3; t += dt) integrar(est, { der: true }, dt);
  const deltaSuelto = est.delta;
  for (let t = 0; t < 3; t += dt) integrar(est, { atras: true }, dt);
  check(deltaSuelto > 0.3 && est.delta === deltaSuelto && est.v < -1,
    `marcha atrás sin tocar el volante conserva el giro (${deltaSuelto.toFixed(2)} → ${est.delta.toFixed(2)} rad)`);
  for (let t = 0; t < 1; t += dt) integrar(est, { atras: true, enderezar: true }, dt);
  check(est.delta === 0, 'el volante se endereza a pedido');

  // colisiones OBB
  const A = esquinasRect({ cx: 0, cy: 0, largo: 4, ancho: 2, ang: 0 });
  const B = esquinasRect({ cx: 3, cy: 0, largo: 4, ancho: 2, ang: 0 });
  const C = esquinasRect({ cx: 8, cy: 0, largo: 4, ancho: 2, ang: 0.7 });
  check(chocanOBB(A, B), 'OBB superpuestos chocan');
  check(!chocanOBB(A, C), 'OBB separados no chocan');
  const D = esquinasRect({ cx: 3.5, cy: 0, largo: 4, ancho: 2, ang: Math.PI / 4 });
  check(chocanOBB(A, D), 'OBB rotado que pisa la esquina choca');
  const dist = distanciaOBB(A, C);
  check(dist.d > 3.3 && dist.d < 4.3, `distancia entre OBB razonable (${dist.d.toFixed(2)})`);
  check(dentroDeRect(A, { cx: 0, cy: 0, largo: 5, ancho: 3, ang: 0 }, 0), 'dentroDeRect verdadero');
  check(!dentroDeRect(B, { cx: 0, cy: 0, largo: 5, ancho: 3, ang: 0 }, 0), 'dentroDeRect falso');
}

/* --------------------- escenarios bien formados --------------------- */

function probarEscenarios() {
  console.log('— Escenarios —');
  for (const esc of Object.values(ESCENARIOS)) {
    const est = crearEstado(esc.inicio);
    const auto = esquinasAuto(est);
    const obst = obstaculosColision(esc).map(esquinasRect);
    check(!obst.some(o => chocanOBB(auto, o)), `${esc.id}: la pose inicial no colisiona`);
    check(auto.every(p => p.x > 0 && p.y > 0 && p.x < esc.mundo.ancho && p.y < esc.mundo.alto),
      `${esc.id}: la pose inicial está dentro del mundo`);
    const objetivo = esquinasRect(esc.objetivo);
    check(!esc.obstaculos.some(o => chocanOBB(objetivo, esquinasRect(o))),
      `${esc.id}: el espacio objetivo no pisa otros autos`);
    check(esc.guia.length >= 4 && esc.guia.every(f => f.texto && typeof f.hecho === 'function'),
      `${esc.id}: fases de guía completas`);
    check(cantidadPasosIlustrados(esc.id) === esc.guia.length,
      `${esc.id}: una ilustración por cada fase de guía`);
    check(esc.marca && esc.marca.x > 0 && esc.marca.x < esc.mundo.ancho, `${esc.id}: marca de giro dentro del mundo`);
    // la flecha se dibuja hacia +x y se espeja con la escena: acompaña la
    // aproximación del auto en las dos variantes
    check(esc.decorado.sentido && esc.inicio.rumbo === 0 && esc.guia[0].receta.avanzar,
      `${esc.id}: la flecha de sentido coincide con el avance de aproximación`);
  }
  check(!ESCENARIOS.paralelo.decorado.lineas.length,
    'paralelo: calle de una mano, sin línea central que el auto pise en los pasos 1 y 2');

  // la fase de giro en batería solo avanza cerca del rumbo final, no con
  // el auto apuntando 100° hacia el otro lado
  const grados = g => g * Math.PI / 180;
  for (const [id, rumboFinal] of [['perpendicular', -Math.PI / 2], ['oblicuo', -Math.PI / 4]]) {
    const giro = ESCENARIOS[id].guia[1];
    const pose = rumbo => ({ ...crearEstado(ESCENARIOS[id].inicio), rumbo: difAngulo(rumbo, 0) });
    check(!giro.hecho(pose(rumboFinal - grados(100))), `${id}: un rumbo equivocado no completa el giro`);
    check(!giro.hecho(pose(rumboFinal + grados(100))), `${id}: tampoco pasado hacia el otro lado`);
    check(giro.hecho(pose(rumboFinal + grados(5))) && giro.hecho(pose(rumboFinal - grados(5))),
      `${id}: a ±5° del rumbo final el giro está completo`);
  }
}

/* ------------------- autopiloto que sigue la guía ------------------- */

const ALINEAR_DESDE = 2 * Math.PI / 180;

// `paso` (1…n): arranca como "▶︎ Paso N", desde la pose con la
// que empieza ese paso y con la guía en esa fase.
// `centrar`: en el último paso ("centrate en el espacio") corrige el ángulo
// con tramos cortos y un poco de volante, como haría una persona. Sin eso
// aplica las recetas tal cual; solo se usa donde la suite lo declara.
// `desde`: otra pose para arrancar ese paso (la de "Repetir paso").
function conducirSegunGuia(esc, factorVel = 1, paso = 1, centrar = false, desde = null) {
  const inicio = poseInicialPaso(esc, paso);
  const est = { ...(desde || inicio.est) };
  const stats = { colisiones: 0, cambiosSentido: 0, cambiosVolante: 0, segundos: 0, primerSentido: 0 };
  const obst = obstaculosColision(esc).map(esquinasRect);
  const dt = CONFIG.fisica.pasoDt;
  const vTope = CONFIG.fisica.vMaxAdelante * factorVel;
  let fase = inicio.fase;
  let signoMarcha = 0; // mismo conteo de cambios de sentido que el simulador
  let quieto = 0; // el cierre exige parada sostenida, como en la interfaz
  // la guía de la interfaz acompaña al autopiloto: siguiendo las
  // instrucciones nunca vuelve atrás ni se desfasa
  const guia = crearGuia(esc);
  guia.irAFase(inicio.fase);
  let guiaCoherente = true;
  const avisos = []; // de giro a destiempo
  const fotos = [];  // la pose de cada cambio de paso, como el snapshot del simulador

  for (let t = 0; t < 90; t += dt) {
    const antes = fase;
    while (fase < esc.guia.length - 1 && esc.guia[fase].hecho(est, CONFIG)) fase++;
    if (fase !== antes) fotos.push({ fase, est: { ...est } });
    const seguida = guia.actualizar(est);
    if (seguida.indice !== fase) guiaCoherente = false;
    if (seguida.aviso) avisos.push(seguida.aviso);
    const receta = esc.guia[fase].receta;
    let ent;
    if (receta.final) {
      quieto = maniobraCompleta(est, esc) ? quieto + dt : 0;
      if (quieto >= CONFIG.evaluacion.msDetenidoParaCerrar / 1000) { stats.segundos = t; break; }
      const g = estadoEnObjetivo(est, esc);
      // si quedó con la cola hacia adentro (invertido), adelante y atrás se espejan
      const alineado = Math.cos(difAngulo(est.rumbo, esc.objetivo.ang)) >= 0;
      const haciaAdentro = alineado ? { avanzar: true, enderezar: true } : { atras: true, enderezar: true };
      const haciaAfuera = alineado ? { atras: true, enderezar: true } : { avanzar: true, enderezar: true };
      if (Math.abs(est.v) > 0.5) ent = { freno: true, enderezar: true };
      else if (centrar && Math.abs(g.difAngulo) > ALINEAR_DESDE) {
        // primero queda derecho con un tramo corto y despacio
        ent = { ...(g.desvioLong < 0 ? haciaAdentro : haciaAfuera) };
        delete ent.enderezar;
        const sentido = ent.avanzar ? 1 : -1;
        if (Math.abs(est.v) > 0.6) { delete ent.avanzar; delete ent.atras; }
        ent[-Math.sign(g.difAngulo) * sentido > 0 ? 'der' : 'izq'] = true;
      } else if (g.desvioLong < -0.25) ent = haciaAdentro;
      else if (g.desvioLong > 0.25) ent = haciaAfuera;
      else ent = { freno: true, enderezar: true };
    } else {
      ent = { ...receta };
      const tope = Math.min(vTope, receta.vMax ?? Infinity);
      if (ent.avanzar && est.v > tope) delete ent.avanzar;   // simula ir más despacio
      if (ent.atras && -est.v > tope) delete ent.atras;
      if (ent.apuntar && esc.apuntar) ent.deltaObjetivo = esc.apuntar(est, CONFIG);
    }
    const previo = { x: est.x, y: est.y, rumbo: est.rumbo, v: est.v, delta: est.delta };
    integrar(est, ent, dt);
    const pts = esquinasAuto(est);
    const fuera = pts.some(p => p.x < 0 || p.y < 0 || p.x > esc.mundo.ancho || p.y > esc.mundo.alto);
    if (fuera || obst.some(o => chocanOBB(pts, o))) {
      Object.assign(est, previo);
      est.v = 0;
      stats.colisiones++;
    }
    signoMarcha = contarSentido(stats, signoMarcha, est.v);
    stats.segundos = t;
  }
  return { est, stats, fase, guiaCoherente, avisos, fotos };
}

function probarAutopiloto() {
  console.log('— Autopiloto siguiendo el modo guiado —');
  for (const esc of Object.values(ESCENARIOS)) {
    for (const factor of [1, 0.6]) {
      const { est, stats, fase, guiaCoherente, avisos } = conducirSegunGuia(esc, factor);
      const res = evaluar(est, esc, stats);
      const g = res.geometria;
      const et = `${esc.id} (vel ×${factor})`;
      check(guiaCoherente, `${et}: la guía de la interfaz sigue al autopiloto sin volver atrás`);
      check(!avisos.length, `${et}: girando donde dice la guía no avisa que giró a destiempo (${avisos.join(' · ')})`);
      check(stats.colisiones === 0, `${et}: sin colisiones (hubo ${stats.colisiones})`);
      check(res.completada,
        `${et}: maniobra completa — fase ${fase}, desvíoLong ${g.desvioLong.toFixed(2)}, `
        + `desvíoLat ${g.desvioLat.toFixed(2)}, áng ${(g.difAngulo * 180 / Math.PI).toFixed(1)}°, `
        + `dentro=${g.dentro}, v=${est.v.toFixed(2)}`);
      if (res.completada) {
        check(res.nota >= 60, `${et}: nota razonable siguiendo la guía (${res.nota})`);
      }
      // el avance de aproximación no cuenta como movimiento
      const movimientos = resumenIntento(stats).movimientos;
      const esperados = { paralelo: 2, perpendicular: 1, oblicuo: 1 }[esc.id];
      check(movimientos === esperados, `${et}: ${esperados} movimiento(s) siguiendo la guía (dio ${movimientos})`);
      // las tres maniobras se enseñan de cola: el auto termina con la trompa
      // hacia la calle (en el paralelo, alineado con el cordón)
      const rumboEsperado = { perpendicular: -Math.PI / 2, oblicuo: -Math.PI / 4 }[esc.id];
      if (rumboEsperado !== undefined) {
        check(Math.abs(difAngulo(est.rumbo, rumboEsperado)) < 0.2,
          `${et}: terminó marcha atrás, con la trompa hacia el carril (rumbo ${(est.rumbo * 180 / Math.PI).toFixed(0)}°)`);
      }
    }
  }
}

/* ---------------------- aviso del punto de giro ---------------------- */

// El aviso mira dónde empezó el giro, no por dónde va el auto: el arco sigue
// corriendo el eje trasero (en el paralelo lo aleja de la línea amarilla; en
// batería lo trae de vuelta).
function probarAvisoDeGiro() {
  console.log('— Aviso del punto de giro —');
  const esc = ESCENARIOS.paralelo;
  const linea = esc.marca.x;
  const { deltaMax } = CONFIG.fisica;
  const recto = { enderezar: true }, aFondo = { der: true };
  const hasta = x => est => est.x <= x;
  const inclinado = grados => est => est.rumbo <= -grados * Math.PI / 180;
  const nuevoIntento = () => ({ est: crearEstado({ ...esc.refs.fantasma, x: linea + 2 }), guia: crearGuia(esc), avisos: [] });
  const manejar = ({ est, guia, avisos }, entradas, listo) => {
    for (let t = 0; t < 30 && !listo(est); t += CONFIG.fisica.pasoDt) {
      integrar(est, { ...entradas, atras: entradas.atras && est.v > -1.2, avanzar: entradas.avanzar && est.v < 1.2 }, CONFIG.fisica.pasoDt);
      const { aviso } = guia.actualizar(est);
      if (aviso) avisos.push(/pronto/.test(aviso) ? 'pronto' : 'tarde');
    }
  };
  const retroceder = (intento, entradas, listo) => manejar(intento, { ...entradas, atras: true }, listo);
  const frenar = intento => manejar(intento, { freno: true }, est => est.v === 0);
  const probarElVolante = intento => {
    manejar(intento, aFondo, est => est.delta === deltaMax);
    manejar(intento, recto, est => est.delta === 0);
  };

  for (const [metros, esperado] of [[1.3, 'pronto'], [0.5, ''], [0, ''], [-0.5, ''], [-1.3, 'tarde']]) {
    const intento = nuevoIntento();
    retroceder(intento, recto, hasta(linea + metros));
    retroceder(intento, aFondo, inclinado(35));
    check(intento.avisos.join() === esperado,
      `paralelo: empezar a girar a ${metros} m de la línea → ${esperado || 'sin aviso'} (dio ${intento.avisos.join() || 'sin aviso'})`);
  }

  const enDosTramos = nuevoIntento();
  retroceder(enDosTramos, recto, hasta(linea + 0.5));
  retroceder(enDosTramos, aFondo, hasta(linea - 0.5));
  retroceder(enDosTramos, recto, hasta(linea - 1.1));
  retroceder(enDosTramos, aFondo, inclinado(35));
  check(!enDosTramos.avisos.length, 'paralelo: enderezar un instante a mitad de un giro empezado a tiempo no es girar tarde');

  const conPrueba = nuevoIntento();
  probarElVolante(conPrueba);
  retroceder(conPrueba, recto, hasta(linea - 1.3));
  retroceder(conPrueba, aFondo, inclinado(35));
  check(conPrueba.avisos.join() === 'tarde', 'paralelo: haber movido el volante en el paso anterior no tapa que se giró tarde');

  const repetido = nuevoIntento();
  retroceder(repetido, recto, hasta(linea));
  const foto = { ...repetido.est };
  for (const [metros, esperado] of [[-1.3, 'tarde'], [0, ''], [-1.3, 'tarde']]) {
    Object.assign(repetido.est, poseAlRepetir(esc, foto));
    repetido.guia.irAFase(esc.marca.faseGiro);
    repetido.avisos.length = 0;
    retroceder(repetido, recto, hasta(linea + metros));
    retroceder(repetido, aFondo, inclinado(20));
    check(repetido.avisos.join() === esperado,
      `paralelo: "Repetir paso" a mitad del giro lo empieza de cero (a ${metros} m → ${esperado || 'sin aviso'}, dio ${repetido.avisos.join() || 'sin aviso'})`);
  }

  // En batería, entrar, frenar a mitad del arco y adelantar un poco para
  // corregir (con el volante como quedó o al otro lado) no es girar pronto.
  for (const bat of [ESCENARIOS.oblicuo, ESCENARIOS.perpendicular]) {
    const llegar = metros => {
      const intento = { est: crearEstado({ ...bat.inicio, x: bat.marca.x - 4 }), guia: crearGuia(bat), avisos: [] };
      probarElVolante(intento);
      manejar(intento, { avanzar: true }, est => est.x >= bat.marca.x + metros);
      return intento;
    };
    for (const [metros, esperado] of [[-1.5, 'pronto'], [-0.8, ''], [-0.2, ''], [0.6, ''], [1.1, 'tarde']]) {
      for (const otroLado of [false, true]) {
        const intento = llegar(metros);
        frenar(intento);
        const desde = intento.est.x - bat.marca.x;
        manejar(intento, aFondo, est => est.delta === deltaMax);
        retroceder(intento, aFondo, inclinado(25));
        frenar(intento);
        if (otroLado) manejar(intento, { izq: true }, est => est.delta === -deltaMax);
        manejar(intento, { avanzar: true }, est => est.v >= 0.7);
        check(intento.avisos.join() === esperado,
          `${bat.id}: girar ${Math.abs(desde).toFixed(1)} m ${desde < 0 ? 'antes' : 'después'} de la línea y adelantar a mitad del arco${otroLado ? ' con el volante al otro lado' : ''} → ${esperado || 'sin aviso'} (dio ${intento.avisos.join() || 'sin aviso'})`);
      }
    }
    const andando = llegar(-1.5);
    manejar(andando, { avanzar: true, der: true }, est => est.x >= bat.marca.x - 0.9);
    check(andando.avisos.join() === 'pronto', `${bat.id}: girar andando, antes de llegar a la línea, es girar pronto (dio ${andando.avisos.join() || 'sin aviso'})`);
  }
}

/* ---------------- practicar un paso suelto desde la teoría ---------------- */

// Quien arranca quieto en la línea amarilla y gira a fondo sin moverse
// empieza el arco antes que el recorrido continuo del fotograma y termina a
// −3,7°, con una esquina 5–7 cm fuera del margen: ahí "centrate" pide un
// retoque de volante. Es la única práctica por paso que lo necesita.
const CENTRAR_CON_VOLANTE = { paralelo: [3] };

function probarPracticarPaso() {
  console.log('— Practicar un paso —');
  let pasos = 0;
  for (const esc of Object.values(ESCENARIOS)) {
    const fotogramas = generarFotogramasGuia(esc);
    const uno = poseInicialPaso(esc, 1);
    check(uno.fase === 0 && JSON.stringify(uno.est) === JSON.stringify(crearEstado(esc.inicio)), `${esc.id}: el paso 1 arranca en la pose inicial`);
    for (let n = 1; n <= esc.guia.length; n++) {
      pasos++;
      const inicio = poseInicialPaso(esc, n);
      if (n > 1) {
        // el fotograma del paso anterior, después de frenar sin tocar el volante
        const foto = fotogramas[n - 2].est;
        const auto = esquinasAuto(inicio.est);
        check(inicio.fase === n - 1 && inicio.est.v === 0 && inicio.est.delta === foto.delta
          && Math.hypot(inicio.est.x - foto.x, inicio.est.y - foto.y) < 0.5
          && Math.abs(difAngulo(inicio.est.rumbo, foto.rumbo)) < 5 * Math.PI / 180
          && esc.guia[n - 2].hecho(inicio.est, CONFIG) && !obstaculosColision(esc).map(esquinasRect).some(o => chocanOBB(auto, o)),
        `${esc.id} paso ${n}: arranca quieto donde frena el fotograma del paso ${n - 1}, con el volante como quedó`);
      }
      check(maniobraCompleta(inicio.est, esc) === (n === esc.guia.length),
        `${esc.id} paso ${n}: solo el último arranca ya dentro del espacio (por eso el cierre espera un pedal)`);
      const centro = estadoEnObjetivo(inicio.est, esc);
      check((Math.hypot(centro.desvioLong, centro.desvioLat) < 0.1) === (esc.id !== 'paralelo' && n === esc.guia.length),
        `${esc.id} paso ${n}: en oblicuo y perpendicular, y solo en el último paso, el auto arranca ya estacionado en el centro`);
      const centrar = (CENTRAR_CON_VOLANTE[esc.id] || []).includes(n);
      for (const factor of [1, 0.6]) {
        const et = `${esc.id} desde el paso ${n} (vel ×${factor})`;
        const literal = conducirSegunGuia(esc, factor, n);
        const literalOk = evaluar(literal.est, esc, literal.stats).completada;
        // la lista de excepciones es exacta: si un paso deja de necesitarla
        // (o empieza a necesitarla), la suite lo marca
        check(literalOk !== centrar,
          `${et}: ${centrar ? 'figura en CENTRAR_CON_VOLANTE pero las recetas tal cual ya completan' : 'las recetas tal cual completan la maniobra'}`);
        const { est, stats, guiaCoherente, avisos } = centrar ? conducirSegunGuia(esc, factor, n, true) : literal;
        const res = evaluar(est, esc, stats);
        check(stats.colisiones === 0, `${et}: el autopiloto no choca (hubo ${stats.colisiones})`);
        check(res.completada, `${et}: el autopiloto completa la maniobra`);
        check(guiaCoherente, `${et}: la guía lo acompaña sin desfasarse`);
        check(!avisos.length, `${et}: sin avisos de giro a destiempo (${avisos.join(' · ')})`);
      }
    }
    check(poseInicialPaso(esc, 99).fase === esc.guia.length - 1 && poseInicialPaso(esc, 0).fase === 0,
      `${esc.id}: un paso fuera de rango se limita a los que hay`);
  }
  check(pasos === 14, `se prueban los 14 pasos (${pasos})`);

  // el parámetro paso=N de #/simulador
  const par = ESCENARIOS.paralelo;
  const q = texto => new URLSearchParams(texto);
  check(pasoPedido(q('paso=3'), par, 'guiado') === 3 && pasoPedido(q('paso=6'), par, 'guiado') === 6, 'paso=N válido en guiado');
  check([q(''), q('paso=0'), q('paso=7'), q('paso=2.5'), q('paso=abc')].every(p => pasoPedido(p, par, 'guiado') === null),
    'paso vacío, fuera de rango o no entero: maniobra completa');
  check(pasoPedido(q('paso=3'), par, 'libre') === null, 'en libre no hay pasos');

  const sim = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
  check(/if \(final && !resultadoGuardado && !desdePaso\) \{\s*guardarResultadoParking\(/.test(sim),
    'practicar desde un paso no guarda la nota como mejor intento');
  check(/const desdePaso = guiado && pasoElegido > 1 \? pasoElegido : null;/.test(sim), 'el paso 1 es la maniobra completa y sí cuenta');
  check(/if \(entradas\.avanzar \|\| entradas\.atras \|\| entradas\.freno\) usoPedal = true;\s*quieto = completa && usoPedal \? quieto \+ dt : 0;/.test(cuerpoFuncion(sim, 'pasoSim'))
    && ['reiniciar', 'restaurar'].every(f => /usoPedal = false;/.test(cuerpoFuncion(sim, f))),
    'el último paso suelto no se completa solo: la parada cuenta desde que se usa un pedal, también al repetirlo');
  check(/id="sim-a-guia" href="\$\{enlaceGuia\(esc\.id, espejo, guiado \? faseInicial \+ 1 : null\)\}">/.test(sim)
    && /escribirAtributo\(elAGuia, 'href', enlaceGuia\(esc\.id, espejoActivo, guia\.fase \+ 1\)\)/.test(sim)
    && /escribirAtributo\(elAGuia, 'href', enlaceGuia\(esc\.id, espejoActivo, guiado \? guia\.fase \+ 1 : null\)\)/.test(sim)
    && !/sim-ver-guia/.test(sim),
    '"← Guía" es la única puerta a la guía: en guiado sigue al paso actual y conserva el sentido');
  check(/iniciar=1\$\{desdePaso \? `&paso=\$\{desdePaso\}` : ''\}/.test(sim), 'al cambiar de lado, el enlace de la práctica conserva el paso');
  const teoria = readFileSync(new URL('../js/estacionamiento/teoria.js', import.meta.url), 'utf8');
  check(/data-practicar-paso/.test(teoria) && /practicarPaso\.setAttribute\('href', enlacePracticarPaso\(tipo, sufijoSentido, indice\)\)/.test(teoria)
    && /&modo=guiado\$\{sufijoSentido\}&iniciar=1&paso=\$\{indice \+ 1\}/.test(teoria),
    '"▶︎ Paso N" sigue al paso visible, en guiado y con el sentido');
  check(/practicarPaso\.hidden = indice === 0 \|\| \(tipo !== 'paralelo' && indice === pasos\.length - 1\);/.test(teoria),
    '"▶︎ Paso N" no se ofrece en el paso 1 (es "▶︎ Practicar") ni donde el auto arranca ya estacionado');
}

/* -------------------- "Repetir paso" en la maniobra -------------------- */

// La foto de cada paso se toma con el auto andando. "Repetir paso" lo
// devuelve quieto y en un lugar desde donde el paso se puede hacer: a la
// velocidad de los fotogramas (×0,6) alcanza con las recetas tal cual, que
// con v = 0 a secas dejan el auto 11–17 cm afuera desde los pasos 4, 5 y 6
// del paralelo.
function probarRepetirPaso() {
  console.log('— Repetir paso —');
  let fotos = 0;
  for (const esc of Object.values(ESCENARIOS)) {
    for (const factor of [1, 0.6]) {
      for (const foto of conducirSegunGuia(esc, factor).fotos) {
        fotos++;
        const et = `${esc.id}, repetir el paso ${foto.fase + 1} (vel ×${factor})`;
        const pose = poseAlRepetir(esc, foto.est);
        check(foto.est.v !== 0 && pose.v === 0 && pose.delta === foto.est.delta && !detectarContacto(pose, esc)
          && Math.hypot(pose.x - foto.est.x, pose.y - foto.est.y) < 0.3,
        `${et}: el auto vuelve quieto, donde empezó el paso y sin tocar nada`);
        const { est, stats, guiaCoherente } = conducirSegunGuia(esc, factor, foto.fase + 1, factor === 1, pose);
        check(guiaCoherente && stats.colisiones === 0 && evaluar(est, esc, stats).completada,
          `${et}: desde ahí la maniobra se completa siguiendo la guía (${stats.colisiones} contactos)`);
      }
    }
  }
  check(fotos === 22, `se prueban los 11 cambios de paso a las dos velocidades (${fotos})`);

  const perp = ESCENARIOS.perpendicular;
  const juntoAlCordon = poseInicialPaso(perp, 4).est;
  Object.assign(juntoAlCordon, { y: juntoAlCordon.y + 0.2, v: -1.4 });
  const pose = poseAlRepetir(perp, juntoAlCordon);
  check(pose.v === 0 && pose.y > juntoAlCordon.y && !detectarContacto(pose, perp) && detectarContacto({ ...pose, y: pose.y + 0.02 }, perp),
    'si al frenar tocaría el cordón, queda justo antes');
  check(/Object\.assign\(est, poseAlRepetir\(esc, snap\.est, cfg\)\);/.test(
    cuerpoFuncion(readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8'), 'restaurar')),
  'el simulador repone esa pose');
}

/* ------------ fotogramas teóricos producidos por el simulador ------------ */

function probarFotogramasGuia() {
  console.log('— Fotogramas reales de la guía —');
  for (const esc of Object.values(ESCENARIOS)) {
    const fotogramas = generarFotogramasGuia(esc);
    const repetidos = generarFotogramasGuia(esc);
    check(fotogramas.length === esc.guia.length,
      `${esc.id}: un fotograma real por cada paso`);
    check(JSON.stringify(fotogramas.map(f => f.est)) === JSON.stringify(repetidos.map(f => f.est)),
      `${esc.id}: la secuencia visual es determinista`);

    const obstaculos = obstaculosColision(esc).map(esquinasRect);
    fotogramas.forEach((fotograma, i) => {
      const est = fotograma.est;
      const etiqueta = `${esc.id} paso ${i + 1}`;
      check([est.x, est.y, est.rumbo, est.delta, est.v].every(Number.isFinite),
        `${etiqueta}: pose finita`);
      const auto = esquinasAuto(est);
      check(auto.every(p => p.x >= 0 && p.y >= 0 && p.x <= esc.mundo.ancho && p.y <= esc.mundo.alto),
        `${etiqueta}: auto dentro del escenario real`);
      check(!obstaculos.some(o => chocanOBB(auto, o)),
        `${etiqueta}: sin superposición con vehículos ni cordones`);
      check(fotograma.holgura >= 0.10,
        `${etiqueta}: conserva holgura física (${fotograma.holgura.toFixed(2)} m)`);
      if (i < esc.guia.length - 1) {
        check(esc.guia[i].hecho(est, CONFIG),
          `${etiqueta}: muestra el objetivo del paso ya alcanzado`);
      }
    });

    const final = fotogramas.at(-1).est;
    check(maniobraCompleta(final, esc), `${esc.id}: el último fotograma es una maniobra válida`);

    // el trazo de cada fotograma: el eje trasero desde el inicio hasta la pose
    fotogramas.forEach((fotograma, i) => {
      const r = fotograma.recorrido || [];
      const etiqueta = `${esc.id} paso ${i + 1}`;
      check(r.length >= 2 && r[0].x === esc.inicio.x && r[0].y === esc.inicio.y,
        `${etiqueta}: el recorrido arranca en la pose inicial (${r.length} puntos)`);
      const ultimo = r.at(-1) || {};
      check(ultimo.x === fotograma.est.x && ultimo.y === fotograma.est.y, `${etiqueta}: el recorrido termina en el eje trasero del fotograma`);
      check(r.every(pt => [pt.x, pt.y, pt.rumbo].every(Number.isFinite) && pt.x >= 0 && pt.y >= 0 && pt.x <= esc.mundo.ancho && pt.y <= esc.mundo.alto),
        `${etiqueta}: puntos del recorrido finitos y dentro del escenario`);
      if (i > 0) {
        const previo = fotogramas[i - 1].recorrido;
        const comun = previo.slice(0, -1);
        check(r.length >= previo.length && comun.every((pt, j) => pt.x === r[j].x && pt.y === r[j].y),
          `${etiqueta}: el recorrido sigue al del paso anterior`);
      }
      const saltos = r.slice(1, -1).map((pt, j) => Math.hypot(pt.x - r[j].x, pt.y - r[j].y));
      check(saltos.every(d => d <= 0.35), `${etiqueta}: puntos cada ~0,1 s (salto máximo ${Math.max(0, ...saltos).toFixed(2)} m)`);
    });
    check(fotogramas.at(-1).recorrido.length < 900, `${esc.id}: el recorrido ideal es liviano (${fotogramas.at(-1).recorrido.length} puntos)`);
  }
  const fuenteTeoria = readFileSync(new URL('../js/estacionamiento/teoria.js', import.meta.url), 'utf8');
  check(/trazos: \[\{ puntos: fotograma\.recorrido, token: 'sim-guia' \}\]/.test(fuenteTeoria)
    && /<i class="recorrido" aria-hidden="true"><\/i>Recorrido del eje trasero/.test(fuenteTeoria),
    'la teoría dibuja el recorrido en --sim-guia y la leyenda lo nombra');

  const paralelo = generarFotogramasGuia(ESCENARIOS.paralelo);
  check(paralelo[0].holgura >= 0.5 && paralelo[0].holgura <= 0.9,
    `paralelo paso 1: separación lateral realista (${paralelo[0].holgura.toFixed(2)} m)`);
  const colaPropia = paralelo[0].est.x - CONFIG.auto.voladizoTras;
  const colaAdelante = ESCENARIOS.paralelo.refs.autoA.cx - CONFIG.auto.largo / 2;
  check(Math.abs(colaPropia - colaAdelante) < 0.10,
    `paralelo paso 1: colas visualmente alineadas (${Math.abs(colaPropia - colaAdelante).toFixed(2)} m)`);
  check(Math.abs(paralelo[1].est.x - ESCENARIOS.paralelo.marca.x) < 0.25,
    'paralelo paso 2: eje trasero junto a la línea amarilla');
  const anguloDiagonal = Math.abs(paralelo[2].est.rumbo) * 180 / Math.PI;
  check(anguloDiagonal >= 35 && anguloDiagonal <= 55,
    `paralelo paso 3: diagonal cercana a 45° (${anguloDiagonal.toFixed(1)}°)`);
  const bordeCordon = 10.4;
  const autoFinal = esquinasAuto(paralelo.at(-1).est);
  const distanciaCordon = bordeCordon - Math.max(...autoFinal.map(p => p.y));
  check(distanciaCordon >= 0.18 && distanciaCordon <= 0.45,
    `paralelo final: distancia al cordón próxima a 30 cm (${distanciaCordon.toFixed(2)} m)`);
  const libreAtras = distanciaOBB(autoFinal, esquinasRect(ESCENARIOS.paralelo.refs.autoB)).d;
  const libreAdelante = distanciaOBB(autoFinal, esquinasRect(ESCENARIOS.paralelo.refs.autoA)).d;
  check(Math.abs(libreAtras - libreAdelante) < 0.08,
    `paralelo final: espacio equilibrado adelante y atrás (${libreAdelante.toFixed(2)}/${libreAtras.toFixed(2)} m)`);

  const rumbosFinales = { perpendicular: -Math.PI / 2, oblicuo: -Math.PI / 4 };
  for (const [id, rumbo] of Object.entries(rumbosFinales)) {
    const final = generarFotogramasGuia(ESCENARIOS[id]).at(-1).est;
    check(Math.abs(difAngulo(final.rumbo, rumbo)) < 0.2,
      `${id}: orientación final coincide con el simulador`);
  }

  const perpendicular = generarFotogramasGuia(ESCENARIOS.perpendicular);
  const bocaBahiaY = ESCENARIOS.perpendicular.decorado.lineas[0].y1;
  const libreHastaBoca = bocaBahiaY - Math.max(...esquinasAuto(perpendicular[0].est).map(p => p.y));
  check(libreHastaBoca >= 2.7 && libreHastaBoca <= 3.1,
    `perpendicular paso 1: carril de maniobra coherente con la explicación (${libreHastaBoca.toFixed(2)} m)`);
}

/* ------------------ mandos con el sentido espejado ------------------ */

function probarMandos() {
  console.log('— Mandos y variante espejada —');
  const m = crearMandos(false);
  m.pulsar('boton-izq', 'izq');
  check(m.entradas.izq && !m.entradas.der, 'sin espejo, Izq. gira a la izquierda');
  m.espejo = true; // se cambia de lado con el botón todavía apretado
  m.soltar('boton-izq');
  check(!m.entradas.izq && !m.entradas.der, 'al soltar se libera la misma acción que se activó');
  m.pulsar('boton-izq', 'izq');
  check(m.entradas.der && !m.entradas.izq, 'después de ⇄, Izq. se resuelve al pulsar (no al montar la vista)');
  m.soltar('boton-izq');
  check(!m.entradas.der, 'después de ⇄, soltar Izq. endereza la entrada activada');

  // teclado y táctil coherentes: la misma acción desde dos orígenes
  m.pulsar('tecla:arrowleft', 'izq');
  m.pulsar('boton-izq', 'izq');
  m.soltar('tecla:arrowleft');
  check(m.entradas.der, 'soltar la tecla no corta el botón que sigue apretado');
  m.soltar('boton-izq');
  check(!m.entradas.der, 'soltar el último origen libera la acción');
  m.pulsar('tecla:arrowup', 'avanzar');
  check(m.entradas.avanzar, 'avanzar no se espeja');
  m.liberar();
  check(Object.values(m.entradas).every(v => !v), 'liberar suelta todo');

  // carteles de pantalla completa: 2500 + 90 ms por carácter, entre 5 y 12 s
  check(duracionCartel('Frená.') === 5000, 'un cartel corto dura al menos 5 s');
  const pasoLargo = `Paso 2 de 6 · ${ESCENARIOS.paralelo.guia[1].texto}`;
  check(duracionCartel(pasoLargo) === 2500 + 90 * pasoLargo.length,
    `el cartel de un paso dura según su largo (${duracionCartel(pasoLargo)} ms)`);
  check(duracionCartel('x'.repeat(400)) === 12000, 'ningún cartel dura más de 12 s');
}

/* ---------------- contraste de la escena en los dos temas ---------------- */

// Tokens tal como los resuelve la cascada: bloques :root en orden y, para el
// oscuro, los del botón y los del sistema por separado.
function leerTemas() {
  const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  const bloques = { claro: {}, oscuroBoton: {}, oscuroSistema: {} };
  const selectores = {
    ':root': 'claro',
    ':root[data-tema="oscuro"]': 'oscuroBoton',
    ':root:not([data-tema="claro"])': 'oscuroSistema',
  };
  for (const [, selector, cuerpo] of css.matchAll(/(:root(?:\[data-tema="oscuro"\]|:not\(\[data-tema="claro"\]\))?)\s*\{([^}]*)\}/g)) {
    for (const [, nombre, valor] of cuerpo.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
      bloques[selectores[selector]][nombre] = valor.trim();
    }
  }
  return {
    claro: bloques.claro,
    oscuro: { ...bloques.claro, ...bloques.oscuroBoton },
    oscuroSistema: { ...bloques.claro, ...bloques.oscuroSistema },
  };
}

// 0 si falta el token o no es un #rrggbb, así el chequeo falla sin romper la suite
function contraste(a, b) {
  if (![a, b].every(c => /^#[0-9a-f]{6}$/i.test(c ?? ''))) return 0;
  const lum = hex => {
    const [r, g, bl] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [claro, oscuro] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

// Color resultante de pintar `capa` (rgba o #rrggbb) sobre `fondo` (#rrggbb).
function componer(capa, fondo) {
  const m = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/.exec(capa ?? '');
  if (!m || !/^#[0-9a-f]{6}$/i.test(fondo ?? '')) return capa;
  const a = Number(m[4]);
  const base = [1, 3, 5].map(i => parseInt(fondo.slice(i, i + 2), 16));
  return '#' + base.map((c, i) => Math.round(Number(m[i + 1]) * a + c * (1 - a)).toString(16).padStart(2, '0')).join('');
}

function probarContrastes() {
  console.log('— Contraste de la escena —');
  const temas = leerTemas();
  const nombresSim = Object.keys(temas.oscuro).filter(n => n.startsWith('sim-') || n === 'foco');
  const hoja = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  check(/\.sim-carteles,\s*\.sim-practica-pantalla\.sim-fs-activa\s*\{\s*--foco:\s*var\(--sim-foco\);\s*\}/.test(hoja),
    'los carteles y la pantalla completa (sobre la escena) usan el foco de la escena');
  check(nombresSim.every(n => temas.oscuro[n] === temas.oscuroSistema[n]),
    'el oscuro del sistema y el del botón usan los mismos colores de escena');
  for (const tema of ['claro', 'oscuro']) {
    const t = temas[tema];
    const sobreCalzada = nombre => contraste(t[nombre], t['sim-calzada']);
    const minimo = (texto, valor) => check(valor >= 3, `${tema}: ${texto} (${valor.toFixed(2)}:1, mínimo 3:1)`);
    // la marca y las líneas se distinguen por su color o por el ribete
    minimo('la línea amarilla se distingue de la calzada', Math.max(sobreCalzada('sim-amarillo'), sobreCalzada('sim-ribete')));
    minimo('las líneas de bahía se distinguen de la calzada', Math.max(sobreCalzada('sim-linea'), sobreCalzada('sim-ribete')));
    minimo('borde del espacio objetivo', sobreCalzada('sim-objetivo'));
    // al completar, el borde pasa a sólido y más grueso: no puede perder contraste
    minimo('borde del espacio completado', sobreCalzada('sim-ok'));
    check(sobreCalzada('sim-ok') >= sobreCalzada('sim-objetivo'),
      `${tema}: el borde completado contrasta al menos como el del espacio`);
    minimo('cordón sobre la calzada', sobreCalzada('sim-cordon'));
    minimo('cordón sobre la vereda', contraste(t['sim-cordon'], t['sim-vereda']));
    minimo('contorno de los otros autos', sobreCalzada('sim-ajeno-borde'));
    minimo('contorno de la silueta guía', sobreCalzada('sim-guia'));
    minimo('auto propio', sobreCalzada('sim-auto'));
    // el recorrido de los fotogramas cruza la calzada y el espacio marcado
    minimo('recorrido del eje trasero sobre la calzada', sobreCalzada('sim-guia'));
    minimo('recorrido del eje trasero sobre el espacio', contraste(t['sim-guia'], componer(t['sim-objetivo-fondo'], t['sim-calzada'])));
    // resultado: tu recorrido (color del auto) y la cruz de cada contacto
    minimo('tu recorrido sobre el espacio', contraste(t['sim-auto'], componer(t['sim-objetivo-fondo'], t['sim-calzada'])));
    minimo('cruz de contacto sobre la calzada', sobreCalzada('sim-peligro'));
    // el anillo de foco de la página va sobre el papel; lo que flota sobre la
    // escena (carteles y controles de pantalla completa) usa --sim-foco
    for (const fondo of ['fondo', 'tarjeta', 'superficie']) {
      minimo(`anillo de foco sobre ${fondo}`, contraste(t.foco, t[fondo]));
    }
    for (const fondo of ['sim-calzada', 'sim-vereda']) {
      minimo(`anillo de foco sobre la escena (${fondo})`, contraste(t['sim-foco'], t[fondo]));
    }
  }
}

/* --------------------------- evaluación --------------------------- */

function probarEvaluacion() {
  console.log('— Evaluación —');
  const esc = ESCENARIOS.paralelo;
  const stats0 = { colisiones: 0, cambiosSentido: 2, cambiosVolante: 3, segundos: 30 };

  // colocado perfecto en el objetivo
  const perfecto = crearEstado({
    x: esc.objetivo.cx - (CONFIG.auto.largo / 2 - CONFIG.auto.voladizoTras),
    y: esc.objetivo.cy,
    rumbo: 0,
  });
  const rPerf = evaluar(perfecto, esc, stats0);
  check(rPerf.completada, 'estado perfecto se considera completado');
  check(rPerf.nota >= 85, `estado perfecto con nota alta (${rPerf.nota})`);
  const criterios = criteriosManiobra(perfecto, esc, stats0);
  check(Object.values(criterios).filter(c => c.requerido).every(c => c.ok), 'checklist comparte los criterios de cierre');

  // checklist: fuera del espacio nada figura listo, aunque el auto esté
  // alineado y quieto; los criterios de cierre siguen siendo los mismos
  const inicial = crearEstado(esc.inicio);
  const criteriosInicio = criteriosManiobra(inicial, esc, stats0);
  check(criteriosInicio.alineado.ok && criteriosInicio.detenido.ok, 'al arrancar el paralelo el auto ya está alineado y quieto');
  const vistaInicio = presentarChecklist(criteriosInicio);
  check(vistaInicio.total === 4 && vistaInicio.listos === 0, `la checklist arranca en 0 de 4 (${vistaInicio.listos} de ${vistaInicio.total})`);
  check(vistaInicio.items.filter(i => i.id !== 'dentro').every(i => !i.ok && i.detalle === 'se evalúa dentro del espacio'
    && i.etiqueta.endsWith('pendiente, se evalúa dentro del espacio')), 'fuera del espacio los otros tres se evalúan dentro');
  check(vistaInicio.enEspera && vistaInicio.items.filter(i => i.id !== 'dentro').every(i => i.espera),
    'fuera del espacio la aclaración va una sola vez (enEspera), no repetida en cada criterio');
  for (const id of ['perpendicular', 'oblicuo']) {
    const otro = ESCENARIOS[id];
    check(presentarChecklist(criteriosManiobra(crearEstado(otro.inicio), otro, stats0)).listos === 0, `${id}: la checklist también arranca en 0 de 4`);
  }
  const vistaPerfecta = presentarChecklist(criterios);
  check(vistaPerfecta.listos === 4 && vistaPerfecta.items.every(i => i.ok && i.detalle === ''), 'dentro del espacio la checklist muestra lo que dice la física');
  const andando = presentarChecklist(criteriosManiobra({ ...perfecto, v: 0.5 }, esc, stats0));
  check(andando.items.find(i => i.id === 'dentro').ok && !andando.items.find(i => i.id === 'detenido').ok && andando.listos === 3,
    'dentro pero sin frenar: 3 de 4 y el que falta, pendiente');

  // cruzado a 30°: no completado
  const cruzado = crearEstado({ x: esc.objetivo.cx, y: esc.objetivo.cy, rumbo: 0.5 });
  check(!evaluar(cruzado, esc, stats0).completada, 'a 30° no se considera estacionado');

  // en movimiento: no completado
  const moviendose = { ...perfecto, v: 1 };
  check(!evaluar(moviendose, esc, stats0).completada, 'en movimiento no se considera estacionado');

  // choques bajan la nota
  const rChoques = evaluar(perfecto, esc, { ...stats0, colisiones: 2 });
  check(rChoques.nota < rPerf.nota, 'las colisiones bajan la nota');
  check(rChoques.recomendaciones.length > 0, 'siempre hay recomendaciones');

  // cordón: quedar a 15-35 cm es lo correcto; la distancia y su
  // recomendación se miden contra los autos (tocarlo sigue siendo contacto)
  const pegadoCordon = { ...perfecto, y: perfecto.y + 0.13 };
  const cordonInf = esc.veredas[1].cy - esc.veredas[1].ancho / 2;
  const aCordon = cordonInf - Math.max(...esquinasAuto(pegadoCordon).map(p => p.y));
  const rCordon = evaluar(pegadoCordon, esc, stats0);
  check(aCordon > 0.15 && aCordon < 0.2 && rCordon.completada, `a ${aCordon.toFixed(2)} m del cordón la maniobra está completa`);
  check(!rCordon.recomendaciones.some(r => /muy pegado/.test(r)), 'cerca del cordón no recomienda alejarse de un obstáculo');
  const aspectoDistancia = rCordon.aspectos.find(a => /^Distancia/.test(a.nombre));
  check(aspectoDistancia.nombre === 'Distancia a los otros autos' && aspectoDistancia.puntos === aspectoDistancia.max,
    `la distancia se mide contra los autos (${aspectoDistancia.puntos}/${aspectoDistancia.max}, ${aspectoDistancia.detalle})`);
  const pegadoAuto = { ...perfecto, x: perfecto.x + (esc.refs.colaA - (perfecto.x + CONFIG.auto.largo - CONFIG.auto.voladizoTras)) - 0.12 };
  const rAuto = evaluar(pegadoAuto, esc, stats0);
  check(rAuto.holguraAutos < 0.2 && rAuto.recomendaciones.some(r => /muy pegado a otro auto/.test(r)),
    `a ${rAuto.holguraAutos.toFixed(2)} m del auto de adelante sí recomienda más margen`);

  // conteo de sentidos: el mismo que usan el simulador y el autopiloto
  const conteo = { colisiones: 0, cambiosSentido: 0, cambiosVolante: 0, segundos: 0, primerSentido: 0 };
  let signo = 0;
  for (const v of [0, -0.1, -1, -2, 0, 0.05, -1, 1.2, 0.1, -0.8]) signo = contarSentido(conteo, signo, v);
  check(conteo.primerSentido === -1 && conteo.cambiosSentido === 2 && signo === -1,
    `arranca marcha atrás, frenar no cuenta y cada cambio suma uno (primero ${conteo.primerSentido}, cambios ${conteo.cambiosSentido})`);
  check(resumenIntento(conteo).movimientos === 3, `marcha atrás, adelante, marcha atrás = 3 movimientos (${resumenIntento(conteo).movimientos})`);
  const conAproximacion = { cambiosSentido: 0, primerSentido: 0 };
  let s2 = 0;
  for (const v of [1, 0, -1]) s2 = contarSentido(conAproximacion, s2, v);
  check(conAproximacion.primerSentido === 1 && conAproximacion.cambiosSentido === 1 && resumenIntento(conAproximacion).movimientos === 1,
    'el avance de aproximación marca el primer sentido pero no cuenta como movimiento');
  const simFuente = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
  check(/signoMarcha = contarSentido\(stats, signoMarcha, est\.v\);/.test(simFuente) && !/stats\.primerSentido =/.test(simFuente),
    'el simulador cuenta los sentidos con contarSentido, no con una copia propia');

  // resumen debajo de la nota: movimientos, tiempo y contactos
  const limpio = resumenIntento({ colisiones: 0, cambiosSentido: 2, cambiosVolante: 3, segundos: 41.6, primerSentido: 1 });
  check(limpio.linea === '2 movimientos · 42 s · 0 contactos' && limpio.titulo === 'Maniobra completada',
    `resumen sin contactos (${limpio.titulo} — ${limpio.linea})`);
  const directo = resumenIntento({ colisiones: 1, cambiosSentido: 0, segundos: 12, primerSentido: -1 });
  check(directo.movimientos === 1 && directo.linea === '1 movimiento · 12 s · 1 contacto',
    `sin aproximación, el primer tramo marcha atrás sí cuenta (${directo.linea})`);
  check(directo.titulo === 'Completada, con 1 contacto', `el título avisa el contacto (${directo.titulo})`);
  check(resumenIntento({ colisiones: 3, cambiosSentido: 0, segundos: 0, primerSentido: 0 }).titulo === 'Completada, con 3 contactos',
    'con varios contactos, en plural');
  check(rChoques.recomendaciones[0].startsWith('Movete más despacio cerca de los obstáculos'),
    'con contactos, la recomendación de choques va primero');

  // la guía es un objeto utilizable
  const guia = crearGuia(esc);
  const paso = guia.actualizar(crearEstado(esc.inicio));
  check(paso.indice === 0 && paso.texto.length > 10 && paso.total === esc.guia.length, 'guía inicial coherente');
  guia.irAFase(2);
  check(guia.fase === 2, 'la guía puede volver a una fase guardada');
  guia.irAFase(999);
  check(guia.fase === esc.guia.length - 1, 'la fase restaurada se limita al rango válido');

  // guía que vuelve atrás: desde una pose del paso 3, volver al carril
  // recupera el paso que corresponde, no deja la guía desfasada
  const fotosPar = generarFotogramasGuia(esc);
  const guiaPar = crearGuia(esc);
  const enGiro = { ...fotosPar[1].est };
  for (let t = 0; t < 0.8; t += CONFIG.fisica.pasoDt) integrar(enGiro, { atras: true, der: true }, CONFIG.fisica.pasoDt);
  guiaPar.irAFase(2);
  check(guiaPar.actualizar(enGiro).indice === 2 && enGiro.rumbo < -0.05, 'paralelo: girando en el paso 3 la guía sigue en el paso 3');
  const saliendo = { ...enGiro };
  let pasoAlSalir = 2;
  for (let t = 0; t < 3 && pasoAlSalir === 2; t += CONFIG.fisica.pasoDt) {
    integrar(saliendo, { avanzar: true, izq: true }, CONFIG.fisica.pasoDt);
    pasoAlSalir = guiaPar.actualizar(saliendo).indice;
  }
  check(pasoAlSalir === 0 && saliendo.x > esc.marca.x + 0.3,
    `paralelo: al volver a salir más allá de la marca, la guía vuelve al paso 1 (quedó en el paso ${pasoAlSalir + 1})`);
  guiaPar.irAFase(2);
  check(guiaPar.actualizar({ ...fotosPar[0].est }).indice === 1,
    'paralelo: realineado junto al auto de adelante, la guía retoma el paso 2 (retroceder hasta la marca)');
  guiaPar.irAFase(3);
  check(guiaPar.actualizar({ ...fotosPar[2].est }).indice === 3, 'paralelo: una pose del paso 4 no hace retroceder la guía');
  for (const id of ['perpendicular', 'oblicuo']) {
    const bat = ESCENARIOS[id];
    const guiaBat = crearGuia(bat);
    const alComienzo = { ...crearEstado(bat.inicio), x: bat.marca.x - 2, v: 1 };
    guiaBat.irAFase(2);
    check(guiaBat.actualizar(alComienzo).indice === 0, `${id}: avanzando por el carril antes de la marca, la guía vuelve al paso 1`);
    guiaBat.irAFase(1);
    check(guiaBat.actualizar({ ...alComienzo, v: -1 }).indice === 1, `${id}: marcha atrás por el carril no hace retroceder la guía`);
    guiaBat.irAFase(2);
    check(guiaBat.actualizar({ ...generarFotogramasGuia(bat)[1].est, v: 1 }).indice === 2,
      `${id}: avanzar dentro de la bahía no hace retroceder la guía`);
  }

  // contactos: uno sostenido cuenta una vez, y reiniciar vuelve a contar
  const contactos = crearRegistroContactos();
  check(contactos.registrar(30), 'el primer contacto cuenta');
  check(!contactos.registrar(30.5), 'un contacto sostenido no suma dos veces');
  const guardado = contactos.guardar();
  contactos.reiniciar();
  check(contactos.registrar(0.2), 'después de reiniciar (reloj en cero) el contacto vuelve a contar');
  contactos.restaurar(guardado);
  check(!contactos.registrar(31) && contactos.registrar(32), 'repetir paso restaura el último contacto registrado');

  // como en pasoSim: con el dedo en "Atrás" contra el cordón del fondo
  const perp = ESCENARIOS.perpendicular;
  const contraElFondo = poseInicialPaso(perp, 4).est;
  const registroFondo = crearRegistroContactos();
  let reloj = 0, contados = 0;
  const apretar = (entradas, segundos) => {
    for (const fin = reloj + segundos; reloj < fin; reloj += CONFIG.fisica.pasoDt) {
      const previo = { ...contraElFondo };
      integrar(contraElFondo, entradas, CONFIG.fisica.pasoDt);
      if (!detectarContacto(contraElFondo, perp)) continue;
      Object.assign(contraElFondo, previo, { v: 0 });
      if (registroFondo.registrar(reloj)) contados++; else registroFondo.sostener(reloj);
    }
  };
  apretar({ atras: true }, 10);
  check(contados === 1, `quedarse 10 s apretando contra el cordón es un solo contacto (contó ${contados})`);
  apretar({ avanzar: true }, 1); apretar({ freno: true }, 1.5); apretar({ atras: true }, 4);
  check(contados === 2, `alejarse y volver a tocar es otro contacto (contó ${contados})`);

  // el borde de la zona de práctica frena pero no es un contacto de examen
  const par = ESCENARIOS.paralelo;
  check(detectarContacto(crearEstado(par.inicio), par) === null, 'la pose inicial no toca nada');
  const contraB = detectarContacto({ ...crearEstado(par.inicio), y: par.refs.autoB.cy, x: par.refs.autoB.cx }, par);
  check(contraB?.tipo === 'auto' && contraB.examen, 'pisar otro auto es un contacto de examen');
  const contraCordon = detectarContacto({ ...crearEstado(par.inicio), y: 11.5 }, par);
  check(contraCordon?.tipo === 'vereda' && contraCordon.examen, 'pisar el cordón es un contacto de examen');

  // retroceder recto desde el inicio del paralelo: llega al borde y se detiene
  const est = crearEstado(par.inicio);
  const statsBorde = { colisiones: 0, cambiosSentido: 0, cambiosVolante: 0, segundos: 0 };
  const registro = crearRegistroContactos();
  let tocoBorde = false;
  for (let t = 0; t < 4; t += CONFIG.fisica.pasoDt) {
    const previo = { ...est };
    integrar(est, { atras: true }, CONFIG.fisica.pasoDt);
    const c = detectarContacto(est, par);
    if (!c) continue;
    Object.assign(est, previo, { v: 0 });
    if (c.tipo === 'borde') tocoBorde = true;
    if (c.examen && registro.registrar(t)) statsBorde.colisiones++;
  }
  check(tocoBorde && est.x < par.inicio.x - 1 && est.x > 0, 'el borde de la zona detiene el auto');
  check(statsBorde.colisiones === 0, 'llegar al borde no suma contactos ni baja la nota');
}

/* ----------------------- navegadores de iOS 14 ----------------------- */

// `.at()` no existe ahí: "Empezar" no abría el simulador y se iba el menú.
function probarMetodosES2020() {
  const carpeta = new URL('../js/estacionamiento/', import.meta.url);
  for (const f of readdirSync(carpeta).filter(nombre => nombre.endsWith('.js'))) {
    const usado = readFileSync(new URL(f, carpeta), 'utf8')
      .match(/\.at\(|\.replaceAll\(|\.findLast(?:Index)?\(|Object\.hasOwn\(|structuredClone\(/);
    check(!usado, `js/estacionamiento/${f}: sin métodos posteriores a ES2020${usado ? ` — ${usado[0]}` : ''}`);
  }
}

/* ------------------ simulador liviano en teléfonos ------------------ */

// Cuerpo de una función anidada del simulador, hasta la próxima al mismo nivel.
function cuerpoFuncion(fuente, nombre) {
  const i = fuente.indexOf(`\n  function ${nombre}(`);
  if (i < 0) return '';
  const fin = fuente.indexOf('\n  function ', i + 1);
  return fuente.slice(i, fin < 0 ? undefined : fin);
}

function probarSimuladorLiviano() {
  console.log('— Simulador liviano —');
  const fuente = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
  const pasoSim = cuerpoFuncion(fuente, 'pasoSim');
  check(pasoSim && !/textContent|escribirTexto|escribirAtributo|setAttribute|actualizarCoach\(|actualizarHud\(/.test(pasoSim),
    'el paso de física (120 por segundo) no escribe en el DOM');
  check((pasoSim.match(/criteriosManiobra\(/g) || []).length === 1 && !/maniobraCompleta\(|estadoEnObjetivo\(est, esc, cfg\)\.dentro/.test(pasoSim),
    'criteriosManiobra se calcula una sola vez por paso');
  check(/const nuevo = contactos\.registrar\(tiempo\);[^]*?\} else contactos\.sostener\(tiempo\);[^]*?if \(nuevo \|\| elToast\.hidden\) toast\(/.test(pasoSim),
    'mientras se sigue apretando, el contacto no vuelve a sumar y el aviso no se va');
  check(/if \(guiado\) seguirGuia\(\);/.test(pasoSim) && /snapshots\.set\(paso\.indice, snapshot\(\)\)/.test(cuerpoFuncion(fuente, 'seguirGuia')),
    'el snapshot de "Repetir paso" se sigue tomando dentro del paso de física');
  check(/t - ultimoRefresco >= 125\) \{ actualizarHud\(\); actualizarCoach\(\);/.test(cuerpoFuncion(fuente, 'frame')),
    'HUD, coach y checklist se refrescan a ~8 Hz desde frame()');
  const coach = cuerpoFuncion(fuente, 'actualizarCoach') + cuerpoFuncion(fuente, 'actualizarHud');
  check(!/\.textContent = |\.setAttribute\(/.test(coach), 'el refresco escribe solo lo que cambió');

  // devicePixelRatio con tope 2
  const ventana = globalThis.window;
  globalThis.window = { devicePixelRatio: 3 };
  try {
    const canvas = { getContext: () => ({}), clientWidth: 400, style: {}, parentElement: { clientWidth: 800, clientHeight: 400 } };
    const pintor = crearPintor(canvas, ESCENARIOS.paralelo.mundo);
    check(canvas.width === 800, `con DPR 3 el lienzo usa 2 píxeles por píxel CSS (${canvas.width} px para 400)`);
    pintor.ajustarAlto = true;
    pintor.redimensionar();
    check(canvas.width === 1600 && canvas.height === 800, `también en pantalla completa (${canvas.width}×${canvas.height})`);
    globalThis.window = { devicePixelRatio: 1.5 };
    pintor.ajustarAlto = false;
    pintor.redimensionar();
    check(canvas.width === 600, 'por debajo del tope se respeta el DPR del equipo');
  } finally {
    globalThis.window = ventana;
    if (ventana === undefined) delete globalThis.window;
  }
}

/* ------------- tu recorrido contra el ideal en el resultado ------------- */

function probarRecorridoIntento() {
  console.log('— Recorrido del intento en el resultado —');
  const fuente = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
  // el lienzo chico tiene el alto fijo en px: se repinta al girar el
  // teléfono o cambiar el tema con el resultado abierto
  check(/function pintarRecorridoResultado\(\) \{\s*paletaRecorrido = paletaActual\(\);/.test(fuente)
    && /if \(!overlay\.hidden && paletaActual\(\) !== paletaRecorrido\) pintarRecorridoResultado\(\);/.test(fuente)
    && /const onResize = \(\) => \{\s*aplicarCamara\(\);\s*if \(!overlay\.hidden\) pintarRecorridoResultado\(\);/.test(fuente),
  'el recorrido del resultado se vuelve a pintar al redimensionar y al cambiar el tema');
  const dt = CONFIG.fisica.pasoDt;
  // un intento de 20 minutos sigue entrando en 900 puntos, de punta a punta
  const g = crearGrabadorRecorrido();
  let t = 0;
  for (; t < 1200; t += dt) g.registrar(t, { x: t / 100, y: 1 });
  check(g.puntos.length <= 900 && g.puntos.length > 400, `un intento largo queda en ${g.puntos.length} puntos (máximo 900)`);
  check(g.puntos[0].x === 0 && 12 - g.puntos.at(-1).x < 0.5, 'conserva el principio y llega hasta el final del intento');
  const corto = crearGrabadorRecorrido();
  for (let u = 0; u < 3; u += dt) corto.registrar(u, { x: u, y: 0 });
  check(corto.puntos.length >= 29 && corto.puntos.length <= 31, `un punto cada 0,1 s (${corto.puntos.length} en 3 s)`);
  const copia = corto.guardar();
  for (let u = 3; u < 6; u += dt) corto.registrar(u, { x: u, y: 0 });
  corto.restaurar(copia);
  check(corto.puntos.length === copia.puntos.length && corto.registrar(3.2, { x: 3.2, y: 0 }),
    '"Repetir paso" vuelve el recorrido al snapshot y sigue grabando desde ahí');
  const quieto = crearGrabadorRecorrido();
  for (let u = 0; u < 600; u += dt) quieto.registrar(u, { x: 5, y: 5 });
  for (let u = 600; u < 603; u += dt) quieto.registrar(u, { x: 5 + (u - 600), y: 5 });
  check(quieto.puntos.length >= 29 && quieto.puntos.length <= 32,
    `diez minutos quieto no suman puntos ni le quitan detalle al recorrido (${quieto.puntos.length} puntos)`);

  // el recorrido del autopiloto contra el ideal: casi no se aparta
  const esc = ESCENARIOS.paralelo;
  const ideal = generarFotogramasGuia(esc).at(-1).recorrido;
  const propio = ideal.map(p => ({ x: p.x, y: p.y + 0.3 }));
  const r = resumenRecorrido(propio, ideal, 0);
  check(Math.abs(r.desvio - 0.3) < 0.02 && r.texto === 'Tu recorrido del eje trasero contra el ideal: te apartaste hasta 0,3 m del ideal; sin contactos.',
    `el resumen dice cuánto se apartó del ideal (${r.texto})`);
  check(/1 contacto, marcado con una cruz\.$/.test(resumenRecorrido(propio, ideal, 1).texto)
    && /2 contactos, marcados con una cruz\.$/.test(resumenRecorrido(propio, ideal, 2).texto), 'y los contactos, en singular o plural');
  check(resumenRecorrido(ideal, ideal).desvio < 1e-9, 'el ideal contra sí mismo no se aparta');
  check(r.cifra === '0,3 m del ideal', `bajo el dibujo se ve solo la cifra (${r.cifra})`);

  // la cruz va en la esquina del auto que tocó
  const autoA = esc.refs.autoA;
  const tocando = { x: autoA.cx - CONFIG.auto.largo / 2 - (CONFIG.auto.largo - CONFIG.auto.voladizoTras) + 0.05, y: autoA.cy, rumbo: 0, v: 0, delta: 0 };
  const marca = puntoDeContacto(tocando, autoA);
  check(Math.abs(marca.x - (autoA.cx - CONFIG.auto.largo / 2 + 0.05)) < 1e-9, `el contacto con el auto de adelante se marca en la trompa (x ${marca.x.toFixed(2)})`);

  const sim = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
  const pasoSim = cuerpoFuncion(sim, 'pasoSim');
  check(/recorrido\.registrar\(tiempo, est\);/.test(pasoSim) && /marcasContacto\.push\(puntoDeContacto\(/.test(pasoSim),
    'el paso de física graba el recorrido y dónde se tocó');
  check(/recorrido: recorrido\.guardar\(\), marcasContacto: marcasContacto\.slice\(\)/.test(sim) && /recorrido\.restaurar\(snap\.recorrido\);/.test(sim),
    'los snapshots de "Repetir paso" llevan el recorrido y los contactos');
  check(/<figure class="sim-recorrido">\s*<canvas aria-hidden="true"><\/canvas>\s*<figcaption>[^]*?\$\{escapar\(textoTrazo\)\}/.test(sim),
    'el resultado muestra el dibujo con un texto que lo resume (el lienzo, oculto al lector)');
  check(/trazos: \[\{ puntos: ideal, token: 'sim-guia', discontinuo: true \}, \{ puntos: propio, token: 'sim-auto' \}\],\s*contactos: marcasContacto/.test(sim),
    'el ideal va en --sim-guia de puntos, tu recorrido en --sim-auto y los contactos con una cruz');
}

/* ------------------ simulador en el celular en vertical ------------------ */

// Bloque @media completo (con sus reglas anidadas) a partir de su consulta.
function bloqueMedia(css, consulta) {
  const i = css.indexOf(`@media ${consulta} {`);
  if (i < 0) return '';
  let nivel = 0;
  for (let j = css.indexOf('{', i); j < css.length; j++) {
    if (css[j] === '{') nivel++;
    else if (css[j] === '}' && --nivel === 0) return css.slice(css.indexOf('{', i) + 1, j);
  }
  return '';
}

function probarCelularVertical() {
  console.log('— Simulador en el celular en vertical —');
  const ventana = globalThis.window;
  try {
    for (const dpr of [1, 2]) {
      globalThis.window = { devicePixelRatio: dpr };
      for (const esc of Object.values(ESCENARIOS)) {
        const r = recorteVertical(esc);
        const canvas = { getContext: () => ({}), clientWidth: 347, style: {}, parentElement: { clientWidth: 347, clientHeight: 600 } };
        const pintor = crearPintor(canvas, esc.mundo);
        const escalaMundo = pintor.escala;
        check(pintor.recorte === null, `${esc.id}: el pintor arranca sin recorte (la teoría lo usa así)`);
        check(encuadre(pintor, crearEstado(esc.inicio)).e === escalaMundo, `${esc.id}: sin recorte, el encuadre es el mundo entero`);
        pintor.recorte = r;
        pintor.reservaArriba = RESERVA_HUD_REM * 16;
        pintor.redimensionar();
        const alto = parseFloat(canvas.style.height);
        const franja = pintor.reservaArriba * dpr;
        check(alto <= 262 && pintor.escala > escalaMundo * 1.15,
          `${esc.id} (dpr ${dpr}): el recorte agranda la escena (${(pintor.escala / escalaMundo).toFixed(2)}×) y el lienzo mide ${alto.toFixed(0)} px de alto a 347 px de ancho`);
        const obstaculos = esc.obstaculos.filter(o => o.tipo === 'auto');
        const recorrido = generarFotogramasGuia(esc).at(-1).recorrido;
        for (const espejo of [false, true]) {
          pintor.espejo = espejo;
          const et = `${esc.id} ${espejo ? '←' : '→'} (dpr ${dpr})`;
          // un punto del mundo en píxeles del lienzo, con el espejo como en pintarEscena
          const enLienzo = (f, pt) => ({
            x: f.offX + (espejo ? esc.mundo.ancho - pt.x : pt.x) * f.e,
            y: f.offY + pt.y * f.e,
          });
          const adentro = (f, pts) => pts.every(pt => {
            const q = enLienzo(f, pt);
            return q.x >= -0.5 && q.y >= -0.5 && q.x <= canvas.width + 0.5 && q.y <= canvas.height + 0.5;
          });
          const f = encuadre(pintor, crearEstado(esc.inicio));
          check(obstaculos.every(o => adentro(f, esquinasRect(o))), `${et}: la cámara no esconde ningún auto estacionado`);
          check(esc.veredas.every(v => {
            const borde = v.cy < esc.mundo.alto / 2 ? v.cy + v.ancho / 2 : v.cy - v.ancho / 2;
            return adentro(f, [{ x: r.x0, y: borde }, { x: r.x1, y: borde }]);
          }), `${et}: los dos cordones quedan a la vista`);
          check(adentro(f, esquinasRect(esc.objetivo)) && adentro(f, esquinasAuto(crearEstado(esc.inicio))),
            `${et}: se ven el espacio y el auto al arrancar`);
          check(recorrido.every(pt => adentro(f, esquinasAuto(pt))), `${et}: el auto se ve en todo el recorrido ideal`);
          // la franja del HUD (todo el ancho, aunque el texto del volante sea
          // el más largo) no tapa autos, espacio, recorrido, flecha ni cordones
          const bajoFranja = pts => pts.every(pt => enLienzo(f, pt).y >= franja - 0.5);
          const s = esc.decorado.sentido;
          check(bajoFranja(obstaculos.flatMap(esquinasRect)) && bajoFranja(esquinasRect(esc.objetivo))
            && bajoFranja(esquinasAuto(crearEstado(esc.inicio))) && bajoFranja(recorrido.flatMap(pt => esquinasAuto(pt)))
            && bajoFranja([{ x: s.x, y: s.y - 0.4 }])
            && bajoFranja(esc.veredas.filter(v => v.cy < esc.mundo.alto / 2).map(v => ({ x: r.x0, y: v.cy + v.ancho / 2 - 0.15 }))),
          `${et}: la franja del HUD no tapa nada de la escena ni el cordón de arriba`);
          // si el auto sale del recorte, el encuadre se abre para mostrarlo
          const esquina = { x: 0.1 + CONFIG.auto.voladizoTras, y: esc.mundo.alto / 2, rumbo: 0, v: 0, delta: 0 };
          const abierto = encuadre(pintor, esquina);
          check(adentro(abierto, esquinasAuto(esquina)) && obstaculos.every(o => adentro(abierto, esquinasRect(o))),
            `${et}: con el auto contra el borde del mundo, el encuadre lo incluye sin perder los autos`);
        }
      }
    }
  } finally {
    globalThis.window = ventana;
    if (ventana === undefined) delete globalThis.window;
  }

  // los rótulos de distancia nunca bajan de 12 px CSS
  check(tamanoRotulo(10, 1) === 12 && tamanoRotulo(10, 2) === 24 && tamanoRotulo(40, 1) === 0.62 * 40,
    'rótulos del lienzo: 0,62 m de alto con un piso de 12 px CSS');
  const dibujo = readFileSync(new URL('../js/estacionamiento/dibujo.js', import.meta.url), 'utf8');
  check(/const tam = tamanoRotulo\(e, dpr\);\s*ctx\.font = `600 \$\{tam\}px/.test(dibujo), 'los rótulos de distancia usan el piso de tamaño');

  const sim = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
  const teoria = readFileSync(new URL('../js/estacionamiento/teoria.js', import.meta.url), 'utf8');
  check(!/recorte/.test(teoria), 'la teoría no usa la cámara recortada: los fotogramas muestran el mundo entero');
  check(/pintor\.recorte = vertical \? recorteVertical\(esc\) : null;/.test(sim) && /matchMedia\(CONSULTA_VERTICAL\)/.test(sim),
    'el simulador recorta solo en el celular en vertical');
  check(/async function entrarFs\(\) \{\s*fsActiva = true;[^]*?pintor\.ajustarAlto = true;[^]*?await /.test(sim),
    'al entrar en pantalla completa, ajustarAlto se fija antes de los await');
  check(/if \(!r \|\| p\.ajustarAlto\) return \{ e: p\.escala, offX: p\.offX, offY: p\.offY \};/.test(dibujo),
    'en pantalla completa el recorte no se aplica: el modo juego no cambia');

  const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  const bloque = bloqueMedia(css, CONSULTA_VERTICAL);
  const reglas = [...bloque.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, cuerpo]) => ({ sel: sel.replace(/\/\*[^]*?\*\//g, '').trim(), cuerpo }));
  check(reglas.length > 10, `el CSS tiene el bloque del celular en vertical con la misma consulta que el simulador (${reglas.length} reglas)`);
  check(reglas.every(r => r.sel.split(',').every(parte => parte.trim().startsWith('.sim-practica-pantalla:not(.sim-fs-activa) '))),
    'todas las reglas del celular en vertical excluyen el modo juego');
  const regla = sel => reglas.find(r => r.sel === `.sim-practica-pantalla:not(.sim-fs-activa) ${sel}`)?.cuerpo || '';
  check(/grid-area:\s*stage/.test(regla('.sim-layout > .sim-hud-datos')) && /pointer-events:\s*none/.test(regla('.sim-layout > .sim-hud-datos')),
    'el HUD va sobre la franja de arriba del lienzo sin tapar toques');
  check(/grid-template-columns:\s*repeat\(4,/.test(regla('.sim-checklist')), 'la checklist va en una fila de cuatro marcas');
  check(/display:\s*inline/.test(regla('.sim-checklist [data-criterio-corto]'))
    && reglas.some(r => r.sel.includes('.sim-checklist [data-criterio-texto]') && /clip-path:\s*inset\(50%\)/.test(r.cuerpo)),
  'se ve el rótulo corto y el nombre completo queda para el lector de pantalla');
  check(/grid-column:\s*1;/.test(regla('.sim-coach-primarias')) && /grid-column:\s*2;/.test(regla('.sim-coach-mas')),
    '"Repetir paso" y "Más opciones" en una línea');
  // a 390 px o menos, en libre, las dos acciones van solas en su fila y
  // "Más opciones" abajo (la regla del vertical es más específica que la
  // de una columna del bloque de 390 px, así que hay que decirlo ahí)
  const angosto = bloqueMedia(css, '(max-width: 390px)');
  check(/\.sim-practica-pantalla:not\(\.sim-fs-activa\) \.sim-coach-primarias:not\(\.una-accion\) \{ grid-column: 1 \/ -1; \}/.test(angosto)
    && /\.sim-coach-primarias:not\(\.una-accion\) \+ \.sim-coach-mas \{ grid-column: 1 \/ -1; \}/.test(angosto)
    && css.indexOf('@media (max-width: 390px)') > css.indexOf(`@media ${CONSULTA_VERTICAL}`),
  'a 390 px o menos, en libre, "Más opciones" baja a su propia fila');
  check(/<span aria-hidden="true" data-criterio-corto>/.test(sim), 'el rótulo corto de cada criterio es solo visual');
  check(/\.sim-selector-card,\s*\.sim-modos label \{[^}]*border-color:\s*var\(--borde-control, var\(--borde\)\);/.test(css),
    'las tarjetas del selector usan --borde-control (con --borde de respaldo)');
}

/* --------------- accesibilidad del simulador y la teoría --------------- */

function probarAccesibilidad() {
  console.log('— Accesibilidad del simulador y la teoría —');
  const sim = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
  const teoria = readFileSync(new URL('../js/estacionamiento/teoria.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');

  // Voice Access y WCAG 2.5.3: el nombre empieza por el texto visible
  const botones = [...sim.matchAll(/<button type="button" class="sim-boton[^"]*" data-entrada="(\w+)" aria-label="([^"]*)"[^>]*>.*?<small aria-hidden="true">([^<]*)<\/small><\/button>/g)];
  check(botones.length === 6, `los seis controles táctiles tienen nombre y rótulo (${botones.length})`);
  for (const [, entrada, nombre, visible] of botones) {
    check(nombre.startsWith(visible), `control "${entrada}": el nombre "${nombre}" empieza por lo visible ("${visible}")`);
  }
  check(/<div class="sim-tactil" role="group" aria-label=/.test(sim), 'el grupo de controles tiene rol para que su nombre se lea');

  const sinOculto = html => html.replace(/<span aria-hidden="true">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '').trim();
  const ampliar = sim.match(/const TEXTO_AMPLIAR = '([^']*)'/)?.[1] || '';
  const reducir = sim.match(/const TEXTO_REDUCIR = '([^']*)'/)?.[1] || '';
  check(sinOculto(ampliar) === 'Ampliar' && sinOculto(reducir) === 'Reducir' && /⛶/.test(ampliar) && /✕/.test(reducir),
    `⛶ Ampliar / ✕ (Reducir) se llaman "Ampliar" y "Reducir" (${sinOculto(ampliar)} / ${sinOculto(reducir)})`);
  check(/<span class="visualmente-oculto">Reducir<\/span>/.test(reducir) && /btnFs\.title = 'Reducir';/.test(sim),
    'en pantalla completa se ve solo ✕; "Reducir" queda como texto oculto y title');
  check(!/id="sim-fs"[^>]*aria-pressed/.test(sim) && !/btnFs\.setAttribute\('aria-pressed'/.test(sim),
    'Ampliar/Reducir cambia de texto, sin aria-pressed encima');

  const marcha = chip('Marcha R', 'Marcha: marcha atrás');
  check(!/aria-label/.test(marcha) && /<span aria-hidden="true">Marcha R<\/span><span class="visualmente-oculto">Marcha: marcha atrás<\/span>/.test(marcha),
    'el chip de la marcha lleva texto oculto real, no un aria-label sobre un span');
  check(chip('Volante: recto') === '<span class="teo-chip">Volante: recto</span>', 'un chip sin abreviatura queda como texto simple');

  check(!/class="teo-paso-contador"[^>]*aria-live/.test(teoria) && (teoria.match(/aria-live=/g) || []).length === 1,
    'el stepper tiene una sola región viva, separada del contador');
  check(/if \(enfocar\) \{[^}]*anuncio\.textContent = '';[^}]*focus\([^]*?\} else if \(anunciar\)/.test(teoria),
    'al cambiar de paso: foco en el título o anuncio, nunca los dos');
  check(/data-ir-paso[^]*?activarPaso\(i, false, true, true\)/.test(teoria), 'los números del stepper anuncian el paso elegido');
  check(/<div class="teo-indicadores" role="group" aria-label=/.test(teoria) && /teo-preview-leyenda[^"]*" role="group" aria-label=/.test(teoria),
    'los grupos de la teoría con nombre tienen rol');

  // etiquetas del HUD, los botones y la checklist: al menos .75rem en todos los anchos
  const reglas = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, cuerpo]) => ({ sel: sel.trim(), cuerpo }));
  const etiquetas = /\.sim-boton small|\.sim-checklist li|\.sim-dato\b|\.sim-paso-num|\.teo-chip\b/;
  for (const { sel, cuerpo } of reglas) {
    // el modo juego tiene sus propios tamaños; el celular en vertical
    // (:not(.sim-fs-activa)) sí respeta el mínimo
    if (!etiquetas.test(sel) || /(?<!:not\()\.sim-fs-activa/.test(sel)) continue;
    const tam = cuerpo.match(/font-size:\s*([\d.]+)rem/);
    if (tam) check(Number(tam[1]) >= 0.75, `${sel}: etiqueta de al menos .75rem (${tam[1]}rem)`);
  }
  check(reglas.some(r => /^\.sim-checklist li small$/.test(r.sel) && /font-size:\s*\.75rem/.test(r.cuerpo)),
    'el detalle de la checklist no hereda el achique de <small> (en el celular daba .64rem)');

  // avisos: una región viva fija, fuera de los carteles, que no satura
  check(/<p class="visualmente-oculto" id="sim-anuncio" aria-live="polite"><\/p>/.test(sim)
    && !/class="sim-carteles">[^]*?id="sim-anuncio"[^]*?<\/div>\s*<\/div>\s*<\/div>/.test(sim),
  'hay una región viva oculta y fija para los avisos, fuera de los carteles');
  check(/id="sim-toast" aria-hidden="true"/.test(sim) && !/id="sim-aviso-paso"[^>]*role=/.test(sim) && !/id="sim-toast"[^>]*role=/.test(sim),
    'los carteles visuales no son regiones vivas (el del choque, aria-hidden; el del paso conserva su botón)');
  check(/function toast\([^)]*\) \{\s*anunciar\(texto\);/.test(sim) && /function avisarPaso\([^]*?anunciar\(texto\);[^]*?\n  \}/.test(sim),
    'toast() y avisarPaso() escriben en la región viva');
  check(/clearTimeout\(toastTimer\);\s*elToast\.hidden = true;[^]*actualizarCoach\(true\)/.test(cuerpoFuncion(sim, 'reiniciar')),
    'reiniciar esconde el aviso del intento anterior (antes de refrescar la guía, que puede avisar algo nuevo)');
  const escritos = [];
  const anunciar = crearAnunciador(t => escritos.push(t), 5000);
  anunciar('Tocaste otro auto.', 0);
  anunciar('Tocaste otro auto.', 1200);
  anunciar('Paso 2 de 6 · Retrocedé.', 1300);
  anunciar('Tocaste otro auto.', 6000);
  check(escritos.join(' | ') === 'Tocaste otro auto. | Paso 2 de 6 · Retrocedé. | Tocaste otro auto.',
    `el mismo aviso no se repite antes de 5 s; uno distinto sale enseguida (${escritos.join(' | ')})`);
  // dos avisos en la misma vuelta (cambio de paso + toast) se leen los dos
  const region = { textContent: 'viejo' };
  const timers = [];
  const escribirRegion = crearEscritorAnuncios(region, 60, fn => { timers.push(fn); return timers.length; }, () => {});
  escribirRegion('Paso 3 de 6 · Girá a fondo');
  escribirRegion('Empezaste a girar demasiado pronto.');
  check(region.textContent === '', 'la región viva se vacía antes de escribir');
  timers.at(-1)();
  check(region.textContent === 'Paso 3 de 6 · Girá a fondo. Empezaste a girar demasiado pronto.',
    `los avisos que llegan juntos se juntan en vez de pisarse (${region.textContent})`);
  escribirRegion('Tocaste otro auto.');
  timers.at(-1)();
  check(region.textContent === 'Tocaste otro auto.', 'el siguiente anuncio ya no arrastra los anteriores');
  check(/const anunciar = crearAnunciador\(escritorAnuncios\);/.test(sim) && /escritorAnuncios\.cancelar\(\);/.test(sim),
    'el simulador usa el escritor que junta avisos y lo cancela al salir');

  // checklist: el estado se lee como texto, no como aria-label de un <li>
  check(/<span class="visualmente-oculto" data-criterio-estado><\/span>/.test(sim)
    && /escribirTexto\(fila\.estado, `, \$\{item\.estado\}`\)/.test(sim) && !/fila\.li, 'aria-label'/.test(sim),
  'cada criterio dice "listo" o "pendiente" con texto oculto');
  const vista = presentarChecklist(criteriosManiobra(crearEstado(ESCENARIOS.paralelo.inicio), ESCENARIOS.paralelo, {}));
  check(vista.items.every(i => i.estado === (i.ok ? 'listo' : 'pendiente')), 'el estado de cada criterio sale de presentarChecklist');

  // resultado: foco en el título, descripción y Espacio sostenido
  check(/<h2 id="sim-res-titulo" tabindex="-1">/.test(sim) && /panelResultado\.querySelector\('#sim-res-titulo'\)\.focus\(\)/.test(sim),
    'al abrir el resultado el foco va al título');
  check(/describe: `sim-res-nota sim-res-resumen\$\{desdePaso \? ' sim-res-paso' : ''\} sim-res-recomendacion`/.test(sim)
    && /<p class="sim-nota-paso" id="sim-res-paso">/.test(sim) && /describe: 'sim-res-diagnostico'/.test(sim)
    && /panelResultado\.setAttribute\('aria-describedby', describe\)/.test(sim)
    && ['sim-res-nota', 'sim-res-resumen', 'sim-res-recomendacion', 'sim-res-diagnostico'].every(id => sim.includes(`id="${id}"`)),
  'el diálogo se describe con la nota, el resumen, el aviso de que un paso suelto no cuenta y la recomendación (o el diagnóstico)');
  check(GUARDA_REPETIR_MS === 400 && /#sim-repetir'\)\?\.addEventListener\('click', \(\) => \{\s*[^]*?if \(performance\.now\(\) - abiertoEn < GUARDA_REPETIR_MS\) return;/.test(sim),
    '"↺ Repetir" ignora los clics de los primeros 400 ms (Espacio sostenido)');
  check(/const enLista = focos\.includes\(document\.activeElement\);/.test(sim), 'Mayús+Tab desde el título sigue dentro del diálogo');

  // el teclado solo maneja con la escena enfocada
  check(/if \(restaurarFoco\) wrap\.focus\(\);/.test(cuerpoFuncion(sim, 'cerrarEvaluacion')),
    '"▶︎ Seguir" y Escape devuelven el foco a la escena: las flechas siguen manejando');
  check(/btnFs\.addEventListener\('click', \(\) => \{[^}]*\}\s*salirFs\(\);\s*wrap\.focus\(\);/.test(sim),
    '✕ también: el Espacio frena y no vuelve a ampliar');
}

/* ------------------ mejor intento guiado y libre ------------------ */

function probarMejoresPorModo() {
  console.log('— Mejor intento por modo —');
  const almacen = new Map();
  const anterior = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: k => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => { almacen.set(k, String(v)); },
    removeItem: k => { almacen.delete(k); },
  };
  const visible = html => html.replace(/<span class="visualmente-oculto">[^<]*<\/span>/g, '').replace(/<svg\b[^]*?<\/svg>/g, '[trofeo]').replace(/<[^>]*>/g, '');
  try {
    check(textoMejores(mejoresParkingPorModo('paralelo')) === '', 'sin intentos, el selector no muestra nada');

    // formato viejo: un solo "mejores" sin modo
    almacen.set('examen-conducir:estacionamiento', JSON.stringify({ version: 1, pasos: { paralelo: 2 }, intentos: { paralelo: 3 }, mejores: { paralelo: 85 } }));
    const viejo = mejoresParkingPorModo('paralelo');
    check(viejo.guiado === 85 && viejo.libre === null, 'lo guardado antes de separar los modos se lee como guiado');
    check(visible(textoMejores(viejo)) === '[trofeo] Guiado 85 · Libre —', `selector: ${visible(textoMejores(viejo))}`);
    check(/Libre <span aria-hidden="true">—<\/span><span class="visualmente-oculto">sin intentos<\/span>/.test(textoMejores(viejo)),
      'el guion de "sin intentos" tiene texto para lectores de pantalla');
    check(/^<svg class="ico"[^>]*aria-hidden="true"[^>]*>[^]*?<\/svg> <span class="visualmente-oculto">Mejor intento: <\/span>Guiado /.test(textoMejores(viejo)),
      'el trofeo de línea es decorativo y el lector oye "Mejor intento:"');
    const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
    const bloqueDescendiente = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter(([, sel, cuerpo]) => /display:\s*block/.test(cuerpo) && /\.sim-selector-card\s+(span|em\s+span)\b/.test(sel));
    check(!bloqueDescendiente.length, 'el guion de "Libre —" queda en la misma línea (ningún span de la tarjeta pasa a bloque salvo el hijo directo)');

    guardarResultadoParking('paralelo', 70, 'libre', true);
    let m = mejoresParkingPorModo('paralelo');
    check(m.guiado === 85 && m.libre === 70 && m.libreConAyudas, 'un libre con pista queda marcado con ayudas');
    check(visible(textoMejores(m)) === '[trofeo] Guiado 85 · Libre 70 (con ayudas)', `selector: ${visible(textoMejores(m))}`);
    guardarResultadoParking('paralelo', 70, 'libre', false);
    check(!mejoresParkingPorModo('paralelo').libreConAyudas, 'a igual nota, el libre sin ayudas reemplaza al que las usó');
    guardarResultadoParking('paralelo', 60, 'libre', true);
    m = mejoresParkingPorModo('paralelo');
    check(m.libre === 70 && !m.libreConAyudas, 'un libre peor no pisa el mejor');
    guardarResultadoParking('paralelo', 92, 'guiado');
    m = mejoresParkingPorModo('paralelo');
    check(m.guiado === 92 && m.libre === 70, 'el guiado mejora sin tocar el libre');
    const guardado = cargarParking();
    check(guardado.mejores.paralelo === 92 && guardado.intentos.paralelo === 7 && guardado.pasos.paralelo === 2,
      'el formato viejo se conserva: mejor nota general, intentos y paso de la teoría');
    check(mejoresParkingPorModo('oblicuo').guiado === null, 'cada maniobra lleva sus propios mejores');
    delete globalThis.localStorage;
    guardarResultadoParking('paralelo', 50, 'libre', false); // sin almacenamiento no rompe

    const fuente = readFileSync(new URL('../js/estacionamiento/simulador.js', import.meta.url), 'utf8');
    check(/const invitaLibre = guiado && !desdePaso && res\.nota >= 80;/.test(fuente)
      && /\$\{invitaLibre \? `<a class="btn" href="\$\{enlaceSelector\(esc\.id, false, espejoActivo\)\}&iniciar=1">Probalo sin ayuda<\/a>`/.test(fuente),
      'con 80 o más en la maniobra guiada completa, el resultado invita a probar en libre con el mismo sentido');
    check(/guardarResultadoParking\(esc\.id, res\.nota, guiado \? 'guiado' : 'libre', usoAyudas\)/.test(fuente),
      'el simulador guarda el modo y si en libre se usaron ayudas');
  } finally {
    globalThis.localStorage = anterior;
    if (anterior === undefined) delete globalThis.localStorage;
  }
}

export function probar() {
  probarFisica();
  probarEscenarios();
  probarAutopiloto();
  probarAvisoDeGiro();
  probarPracticarPaso();
  probarRepetirPaso();
  probarFotogramasGuia();
  probarMandos();
  probarContrastes();
  probarEvaluacion();
  probarMejoresPorModo();
  probarMetodosES2020();
  probarSimuladorLiviano();
  probarRecorridoIntento();
  probarCelularVertical();
  probarAccesibilidad();
  return fallos;
}
