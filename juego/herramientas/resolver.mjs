// Buscador de soluciones para diseñar niveles: encuentra una maniobra que
// resuelve cada nivel con la MENOR cantidad de movimientos (cambios de
// sentido) que permite su discretización, usando la geometría del juego con
// un margen de seguridad. Sirve para saber si un nivel se puede resolver y
// cuán difícil es antes de que lo juegue nadie.
//
//   node herramientas/resolver.mjs            → resuelve todos (modo para enseñar) y guarda js/soluciones.js
//   node herramientas/resolver.mjs encerrado  → solo ese nivel (muestra, no guarda)
//   --guardar                                 → con un nivel: lo guarda y deja los demás como están
//   --rapido                                  → solo el mínimo de movimientos, sin ordenar por volantazos
//   --salida=ruta                             → guarda en otro archivo
//
// Movimiento = tramo en un mismo sentido. Dentro de un tramo se puede frenar,
// girar el volante con el auto quieto y seguir: no suma un movimiento.
//
// Modo para enseñar (el de siempre al guardar): entre las maniobras con el
// mínimo de movimientos elige la de menos cambios de volante, y prueba primero
// solo con el volante a fondo o derecho, que es lo que una persona puede
// copiar mirando la demostración. Si así no llega al par, admite medio volante.
// Un nivel con `aire` guarda una maniobra que pasa más lejos de todo: perdona los
// centímetros de más de quien la copia.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NIVELES, nivelPorClave } from '../js/niveles.js';
import { AUTO, MANEJO, crearMundo, formaAuto } from '../js/fisica.js';
import { separacion } from '../js/geometria.js';
import { objetivoCumplido } from '../js/partida.js';

const MARGEN = 0.03;   // holgura que deja la solución contra todo (m); un nivel puede pedir más con `aire`
const DS = 0.025;      // paso de muestreo sobre el recorrido del eje trasero (m)
const LARGOS = [0.08, 0.2, 0.4, 0.7, 1.1, 1.6, 2.3, 3.2, 4.4, 6.0];
const FRACCIONES = [-1, -0.5, 0, 0.5, 1];
const FRACCIONES_SIMPLES = [-1, 0, 1];
const CELDA = 0.1, CELDA_ANG = 3 * Math.PI / 180;

// Ningún punto de la carrocería se mueve más de ~1,6 veces lo que avanza el
// eje trasero (esquina delantera de afuera, con el volante a fondo).
const FACTOR_BARRIDO = 1.7;

// Distancia libre del auto inflado a todo (obstáculos y límites).
function libreHasta(est, todos, inflado) {
  const f = formaAuto(est, inflado);
  let d = Infinity;
  for (const o of todos) {
    const lejos = Math.hypot(f.cx - o.forma.cx, f.cy - o.forma.cy) - f.envolvente - o.forma.envolvente;
    if (lejos >= d) continue;
    const s = separacion(f, o.forma).d;
    if (s < d) d = s;
    if (d <= 0) return d;
  }
  return d;
}

const inflar = margen => ({
  ...AUTO,
  largo: AUTO.largo + 2 * margen,
  ancho: AUTO.ancho + 2 * margen,
  radio: AUTO.radio + margen,
  voladizoTras: AUTO.voladizoTras + margen,
});

// Pose después de recorrer `s` metros con el volante fijo en `delta`.
export function poseEnArco(x, y, th, delta, dir, s) {
  const k = Math.tan(delta) / AUTO.distEjes;
  if (Math.abs(k) < 1e-9) return { x: x + dir * s * Math.cos(th), y: y + dir * s * Math.sin(th), rumbo: th };
  const th2 = th + dir * k * s;
  return { x: x + (Math.sin(th2) - Math.sin(th)) / k, y: y - (Math.cos(th2) - Math.cos(th)) / k, rumbo: th2 };
}

function clave(x, y, th, ultimo) {
  const a = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return `${Math.round(x / CELDA)},${Math.round(y / CELDA)},${Math.round(a / CELDA_ANG) % 120},${ultimo}`;
}

// Costo: movimientos; en modo para enseñar, además, tramos (cambios de volante
// o de sentido), que desempatan entre soluciones con los mismos movimientos.
export function resolver(nivel, { maxMovimientos = 16, maxNodos = 600000, fracciones = FRACCIONES, ensenar = false } = {}) {
  const mundo = crearMundo(nivel.obstaculos, nivel.limites);
  const todos = [...mundo.obstaculos, ...mundo.limites];
  const salir = nivel.objetivo.tipo === 'salir';
  const inflado = inflar(nivel.aire || MARGEN);
  const nodos = [];
  const mejor = new Map();
  const costo = n => (ensenar ? n.mov * 1000 + n.tramos : n.mov);

  // Cola: 0-1 BFS (deque con cabeza móvil) o, para enseñar, montículo por costo.
  const cola = [];
  let cabeza = 0;
  const frente = [];
  const monticulo = [];
  const menor = (a, b) => costo(nodos[a]) < costo(nodos[b]);
  function encolar(j, sinCosto) {
    if (!ensenar) { (sinCosto ? frente : cola).push(j); return; }
    monticulo.push(j);
    let k = monticulo.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (!menor(monticulo[k], monticulo[p])) break;
      [monticulo[k], monticulo[p]] = [monticulo[p], monticulo[k]];
      k = p;
    }
  }
  function desencolar() {
    if (!ensenar) return frente.length ? frente.pop() : (cabeza < cola.length ? cola[cabeza++] : -1);
    if (!monticulo.length) return -1;
    const primero = monticulo[0];
    const ultimo = monticulo.pop();
    if (monticulo.length) {
      monticulo[0] = ultimo;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < monticulo.length && menor(monticulo[l], monticulo[m])) m = l;
        if (r < monticulo.length && menor(monticulo[r], monticulo[m])) m = r;
        if (m === k) break;
        [monticulo[k], monticulo[m]] = [monticulo[m], monticulo[k]];
        k = m;
      }
    }
    return primero;
  }

  const inicio = { x: nivel.inicio.x, y: nivel.inicio.y, th: nivel.inicio.rumbo, ultimo: 0, delta: NaN, mov: 0, tramos: 0, padre: -1, prim: null };
  nodos.push(inicio);
  encolar(0, false);
  mejor.set(clave(inicio.x, inicio.y, inicio.th, 0), 0);
  let expandidos = 0;
  let solucion = null;

  const camino = i => {
    const prims = [];
    for (let n = nodos[i]; n.padre >= 0; n = nodos[n.padre]) prims.push(n.prim);
    return prims.reverse();
  };

  for (;;) {
    const i = desencolar();
    if (i < 0) break;
    const n = nodos[i];
    if (solucion && costo(n) >= solucion.costo) break;
    if (mejor.get(clave(n.x, n.y, n.th, n.ultimo)) < costo(n)) continue;
    if (++expandidos > maxNodos) break;
    for (const dir of [1, -1]) {
      const sinCosto = n.ultimo === dir;
      const mov = n.mov + (sinCosto ? 0 : 1);
      if (mov > maxMovimientos) continue;
      for (const f of fracciones) {
        const delta = f * MANEJO.deltaMax;
        const tramos = n.tramos + (sinCosto && n.delta === delta ? 0 : 1);
        const c = ensenar ? mov * 1000 + tramos : mov;
        let li = 0, libre = 0;
        const sMax = LARGOS[LARGOS.length - 1];
        let s = DS;
        while (s <= sMax + 1e-9) {
          const p = poseEnArco(n.x, n.y, n.th, delta, dir, s);
          const est = { x: p.x, y: p.y, rumbo: p.rumbo, v: 0, delta };
          const d = libreHasta(est, todos, inflado);
          if (d <= 0) break;
          libre = s;
          if (salir && objetivoCumplido(est, nivel).ok) {
            if (!solucion || c < solucion.costo) {
              nodos.push({ x: p.x, y: p.y, th: p.rumbo, ultimo: dir, delta, mov, tramos, padre: i, prim: { dir, delta, s } });
              solucion = { movimientos: mov, tramos, costo: c, primitivas: camino(nodos.length - 1), expandidos };
            }
            break;
          }
          if (li < LARGOS.length && s >= LARGOS[li] - 1e-9) {
            li++;
            emitir(p, s);
          }
          // Avance conservador: lejos de todo, pasos largos; cerca, de a DS.
          let siguiente = s + Math.max(DS, d / FACTOR_BARRIDO);
          if (li < LARGOS.length && siguiente > LARGOS[li]) siguiente = Math.max(s + 1e-6, LARGOS[li]);
          s = siguiente;
        }
        // «Hasta casi tocar»: el último punto libre del arco.
        if (libre > 0.04 && (li === 0 || libre > LARGOS[li - 1] + 0.02)) {
          emitir(poseEnArco(n.x, n.y, n.th, delta, dir, libre), libre);
        }
        function emitir(p, s) {
          const k = clave(p.x, p.y, p.rumbo, dir);
          const previo = mejor.get(k);
          if (previo !== undefined && previo <= c) return;
          mejor.set(k, c);
          nodos.push({ x: p.x, y: p.y, th: p.rumbo, ultimo: dir, delta, mov, tramos, padre: i, prim: { dir, delta, s } });
          const j = nodos.length - 1;
          if (!salir && objetivoCumplido({ x: p.x, y: p.y, rumbo: p.rumbo, v: 0, delta }, nivel).ok) {
            if (!solucion || c < solucion.costo) solucion = { movimientos: mov, tramos, costo: c, primitivas: camino(j), expandidos };
            return;
          }
          encolar(j, sinCosto);
        }
      }
    }
  }
  if (solucion) solucion.expandidos = expandidos;
  return solucion;
}

// Junta tramos seguidos con el mismo sentido y el mismo volante.
export function compactar(primitivas) {
  const out = [];
  for (const p of primitivas) {
    const u = out[out.length - 1];
    if (u && u.dir === p.dir && Math.abs(u.delta - p.delta) < 1e-12) u.s += p.s;
    else out.push({ ...p });
  }
  return out.map(p => ({ dir: p.dir, delta: +p.delta.toFixed(6), s: +p.s.toFixed(4) }));
}

// Modo para enseñar: primero solo volante a fondo o derecho; si así no llega
// al par del nivel, con medio volante también.
export function resolverParaEnsenar(nivel, opciones = {}) {
  const base = { ensenar: true, maxNodos: 1500000, ...opciones };
  const simple = resolver(nivel, { ...base, fracciones: FRACCIONES_SIMPLES });
  if (simple && simple.movimientos <= nivel.par) return simple;
  return resolver(nivel, base);
}

// js/soluciones.js: un tramo por renglón, para que se lea y pese poco.
export function modulo(salida) {
  const niveles = Object.entries(salida).map(([id, s]) => {
    const tramos = s.tramos.map(t => `      ${JSON.stringify(t)}`).join(',\n');
    return `  ${JSON.stringify(id)}: {\n    "movimientos": ${s.movimientos},\n    "margen": ${s.margen},\n    "tramos": [\n${tramos}\n    ]\n  }`;
  }).join(',\n');
  return '// Generado por herramientas/resolver.mjs: no editar a mano.\n'
    + '// Una maniobra por nivel con el mínimo de movimientos y, entre esas, la de\n'
    + '// menos cambios de volante: la muestra «Ver cómo se hace» y la suite la\n'
    + '// repite con el motor del juego.\n'
    + `export const SOLUCIONES = {\n${niveles}\n};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const rapido = args.includes('--rapido');
  const salidaArg = args.find(a => a.startsWith('--salida='));
  const pedido = args.find(a => !a.startsWith('--'));
  const otra = args.find(a => a.startsWith('--') && a !== '--rapido' && a !== '--guardar' && a !== salidaArg);
  const lista = pedido ? [nivelPorClave(pedido)] : NIVELES;
  if (otra || !lista[0]) {
    console.error(otra ? `No conozco ${otra}` : `No hay un nivel «${pedido}»: ${NIVELES.map(n => n.id).join(', ')}`);
    process.exit(1);
  }
  const salida = {};
  for (const nivel of lista) {
    const t0 = Date.now();
    const sol = rapido ? resolver(nivel) : resolverParaEnsenar(nivel);
    const ms = Date.now() - t0;
    if (!sol) { console.log(`${nivel.numero} ${nivel.id}: SIN SOLUCIÓN (${ms} ms)`); continue; }
    const prims = compactar(sol.primitivas);
    console.log(`${nivel.numero} ${nivel.id}: ${sol.movimientos} movimientos, ${prims.length} tramos, ${sol.expandidos} nodos, ${ms} ms`);
    for (const p of prims) console.log(`   ${p.dir > 0 ? 'adelante' : 'atrás   '} volante ${(p.delta * 180 / Math.PI).toFixed(1).padStart(6)}°  ${p.s.toFixed(2)} m`);
    salida[nivel.id] = { movimientos: sol.movimientos, margen: nivel.aire || MARGEN, tramos: prims };
  }
  const guardar = !pedido || salidaArg || args.includes('--guardar');
  if (guardar && !rapido && lista.every(n => salida[n.id])) {
    const destino = salidaArg ? salidaArg.slice('--salida='.length) : fileURLToPath(new URL('../js/soluciones.js', import.meta.url));
    const { SOLUCIONES } = await import('../js/soluciones.js');
    const juntas = { ...(pedido && !salidaArg ? SOLUCIONES : {}), ...salida };
    writeFileSync(destino, modulo(Object.fromEntries(NIVELES.filter(n => juntas[n.id]).map(n => [n.id, juntas[n.id]]))));
    console.log(`guardado en ${destino}`);
  } else if (guardar) {
    console.log(rapido ? 'Con --rapido no se guarda: esa maniobra no es la de «Ver cómo se hace».' : 'No se guardó nada: falta la solución de algún nivel.');
  }
}
