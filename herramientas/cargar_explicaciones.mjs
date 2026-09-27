// Carga explicaciones en data/explicaciones.json a partir de líneas "N: texto",
// donde N es el número de la pregunta en el DOCX oficial (numeroFuente).
// Las preguntas equivalentes de GRUPOS_PREGUNTAS reciben la misma explicación.
//
//   node herramientas/cargar_explicaciones.mjs archivo.txt
//   node herramientas/cargar_explicaciones.mjs < archivo.txt
//
// Una explicación ya cargada se reemplaza. No toca data/preguntas.json.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { GRUPOS_PREGUNTAS } from '../js/quiz.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const rutaExplicaciones = join(raiz, 'data/explicaciones.json');

const entrada = readFileSync(process.argv[2] || 0, 'utf8');
const banco = JSON.parse(readFileSync(join(raiz, 'data/preguntas.json'), 'utf8')).preguntas.filter(q => !q.duplicadaDe);
const porNumero = new Map(banco.map(q => [String(q.numeroFuente).replace(/\D/g, ''), q.id]));
const gemelas = new Map();
for (const g of GRUPOS_PREGUNTAS) {
  if (g.tipo !== 'equivalente') continue;
  for (const id of g.ids) gemelas.set(id, g.ids);
}

const archivo = JSON.parse(readFileSync(rutaExplicaciones, 'utf8'));
archivo.preguntas = archivo.preguntas || {};
const cargadas = [];
const problemas = [];

// Una entrada empieza con "N:" / "N -" / "N." al comienzo de la línea y sigue
// hasta la próxima entrada (admite párrafos de varias líneas).
const bloques = entrada.split(/\n(?=\s*\d+\s*[:.\-–])/);
for (const bloque of bloques) {
  const m = bloque.match(/^\s*(\d+)\s*[:.\-–]\s*([\s\S]+)$/);
  if (!m) { if (bloque.trim()) problemas.push(`sin número: «${bloque.trim().slice(0, 60)}»`); continue; }
  const id = porNumero.get(m[1]);
  const texto = m[2].replace(/\s+/g, ' ').trim();
  if (!id) { problemas.push(`no hay una pregunta utilizable con el número ${m[1]}`); continue; }
  if (!texto) { problemas.push(`${m[1]}: texto vacío`); continue; }
  for (const destino of gemelas.get(id) || [id]) archivo.preguntas[destino] = texto;
  cargadas.push(`${m[1]} → ${(gemelas.get(id) || [id]).join(', ')}`);
}

archivo.preguntas = Object.fromEntries(Object.entries(archivo.preguntas).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(rutaExplicaciones, JSON.stringify(archivo, null, 2) + '\n');
console.log(`Cargadas ${cargadas.length}: ${cargadas.join(' · ') || '—'}`);
console.log(`Total con explicación: ${Object.keys(archivo.preguntas).length} de ${banco.length}`);
if (problemas.length) { console.log('Problemas:\n  ' + problemas.join('\n  ')); process.exitCode = 1; }
