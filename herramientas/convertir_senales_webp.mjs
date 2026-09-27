// Genera img/senales/X.webp junto a cada PNG de las señales visibles
// (las 137 de la app: el mismo filtro esDeLaApp de la interfaz) y la
// versión chica del volante del encabezado (img/volante-96.png).
//
//   node herramientas/convertir_senales_webp.mjs
//
// Requiere cwebp (brew install webp); sips (macOS) solo para el volante.
// Los PNG quedan como fuente y como respaldo: la interfaz pinta
// <picture><source type="image/webp" srcset="…X.webp"><img src="…X.png"></picture>
// y data/senales.json sigue apuntando a los .png.
//
// Por cada señal se prueban dos variantes y queda la más liviana:
// - con pérdida: -q 90 -sharp_yuv -m 6 (bordes de color nítidos);
// - sin pérdida: -lossless -z 9 (gana en las de pocos colores planos).
// Revisadas a ojo, ampliadas, las de texto chico ("Zona de explosivos",
// "Fin construcción", el cartel del taxi, "Argentina" de la Panamericana):
// con pérdida se leen igual que el PNG, que ya trae artefactos de JPEG, y
// sin pérdida pesarían de 1,2 a 4,5 veces más. Si una variante no queda más
// liviana que su PNG, no se genera el .webp y se avisa: la prueba
// (test/test.mjs) exige que exista y pese menos.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esDeLaApp } from '../js/data.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const CWEBP = process.env.CWEBP || (existsSync('/opt/homebrew/bin/cwebp') ? '/opt/homebrew/bin/cwebp' : 'cwebp');
const VARIANTES = {
  'con pérdida': ['-q', '90', '-sharp_yuv', '-m', '6'],
  'sin pérdida': ['-lossless', '-z', '9'],
};

const senales = JSON.parse(readFileSync(join(raiz, 'data/senales.json'), 'utf8')).senales.filter(esDeLaApp);
const temporal = mkdtempSync(join(tmpdir(), 'senales-webp-'));
const cuenta = { 'con pérdida': 0, 'sin pérdida': 0 };
const sinWebp = [];
let totalPng = 0;
let totalWebp = 0;

try {
  for (const s of senales) {
    const png = join(raiz, s.img);
    const destino = png.replace(/\.png$/i, '.webp');
    if (destino === png) throw new Error(`${s.img}: se esperaba un .png`);
    const pesoPng = statSync(png).size;
    let mejor = null;
    for (const [nombre, opciones] of Object.entries(VARIANTES)) {
      const salida = join(temporal, `${s.id}.${nombre === 'con pérdida' ? 'perdida' : 'exacta'}.webp`);
      execFileSync(CWEBP, ['-quiet', '-metadata', 'none', ...opciones, png, '-o', salida]);
      const peso = statSync(salida).size;
      if (!mejor || peso < mejor.peso) mejor = { nombre, salida, peso };
    }
    totalPng += pesoPng;
    if (mejor.peso >= pesoPng) {
      rmSync(destino, { force: true });
      sinWebp.push(s.img);
      totalWebp += pesoPng;
      continue;
    }
    copyFileSync(mejor.salida, destino);
    cuenta[mejor.nombre]++;
    totalWebp += mejor.peso;
  }
} finally {
  rmSync(temporal, { recursive: true, force: true });
}

const kb = n => `${Math.round(n / 1024)} KB`;
console.log(`${senales.length} señales: ${cuenta['con pérdida']} con pérdida y ${cuenta['sin pérdida']} sin pérdida (${kb(totalPng)} en PNG → ${kb(totalWebp)}).`);
if (sinWebp.length) console.log(`Sin .webp (no quedaba más liviano que el PNG): ${sinWebp.join(', ')}`);

// El volante se muestra a 24 px (encabezado) y 22 px (simulador): 96 px
// alcanzan hasta pantallas de densidad 4. Mismo dibujo, sin recortar.
const volante = join(raiz, 'img/volante.png');
const volanteChico = join(raiz, 'img/volante-96.png');
try {
  execFileSync('sips', ['-z', '96', '96', volante, '--out', volanteChico], { stdio: 'ignore' });
  console.log(`Volante: ${kb(statSync(volante).size)} (512 px) → ${kb(statSync(volanteChico).size)} (96 px) en img/volante-96.png.`);
} catch {
  console.log('Volante: sin sips (macOS) no se regenera img/volante-96.png.');
}
