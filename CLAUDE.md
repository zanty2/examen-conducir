# Guía para Claude Code — repositorio oficial

Este repositorio (`web/`) es la **fuente oficial** de la web publicada en
<https://examen-conducir.vercel.app>, conectada a Vercel mediante `.vercel/`
(no tocar esa carpeta ni recrear el proyecto). Desde el **27 de agosto de 2026**
contiene el rediseño UX promovido desde `../boceto-ux/`, que queda fuera del
repositorio solo como referencia histórica: no editar allí.

## Orden de lectura

1. Este archivo.
2. [`docs/REDISENO_UX_2026-08-25_AL_27.md`](docs/REDISENO_UX_2026-08-25_AL_27.md): cronología del rediseño, antes/después y razones.
3. [`docs/INFORME.md`](docs/INFORME.md): procedencia del contenido, investigación normativa e historia del proyecto.
4. [`README.md`](README.md): ejecución, rutas, módulos y pruebas.

## Arquitectura

Aplicación estática: HTML, CSS y módulos JavaScript, sin compilación ni dependencias.

- `index.html` — armazón, navegación y carga de recursos (cache-busting `?v=N`; subirlo al cambiar CSS/JS de entrada).
- `css/styles.css` — sistema visual, responsive, teoría y simulador.
- `js/app.js` — vistas principales y coordinación del router.
- `js/ruta.js` — rutas hash con parámetros (`tipo`, `paso`, `ejercicio`, `modo`, `iniciar`).
- `js/progreso.js` — persistencia local versionada. Claves `examen-conducir:*` (migra automáticamente desde las viejas `boceto-ux:*`). El tema usa la clave histórica `tema`.
- `js/quiz.js` — estado puro de práctica y examen.
- `data/` — preguntas (135 crudas / 133 utilizables), señales (321 almacenadas / 137 visibles) y contenido de estacionamiento.
- `js/estacionamiento/` — física, escenarios, guía, evaluación, dibujo, teoría, simulador y `fotogramas-guia.js`.
- `test/` — suite completa (`node test/test.mjs`, resultado esperado `Todo OK`).

## Invariantes que no deben romperse

- Tres maniobras marcha atrás: paralelo, oblicuo 45° y perpendicular 90°, con 6/4/4 pasos (14 en total).
- Cada paso teórico corresponde a una fase real del simulador y tiene su referencia "Qué mirar".
- Los 14 fotogramas teóricos se generan de forma determinista con `js/estacionamiento/fotogramas-guia.js`
  usando los mismos escenarios, escala, vehículos, física y Canvas de la práctica. **No volver a crear
  ilustraciones manuales paralelas.**
- Cada fotograma: coordenadas finitas, dentro del escenario, sin colisiones, holgura ≥ 0,10 m y objetivo
  de fase cumplido; el último completa la maniobra.
- El coach muestra una sola instrucción visible por paso.
- Checklist de cierre con cuatro criterios: dentro del espacio, alineado, distancia segura y detenido.
  Los contactos cuentan para la evaluación pero no son un quinto requisito.
- En guiado, "Repetir paso" restaura el snapshot de la fase actual, no toda la maniobra.
- El autopiloto de pruebas completa las tres maniobras a dos velocidades sin colisiones.
- Deep links reproducibles; tema claro/oscuro; responsive; táctil cómodo; teclado, ARIA, foco y
  `prefers-reduced-motion` (estas últimas condiciones se revisan además a mano).
- No cambiar respuestas, preguntas, señales ni atribuciones como efecto secundario de un cambio visual.
- No presentar la técnica de estacionamiento como norma universal: depende del vehículo, el espacio y la jurisdicción.
- Ejecutar la suite completa tras tocar rutas, contenido, física, escenarios, guía, evaluación, teoría o simulador.

## Ejecutar y desplegar

```bash
python3 -m http.server 8742 --directory .
node test/test.mjs
```

No usar `file://` (la carga de JSON no es portable). Deploy: push a `main` dispara el deploy de
producción de Vercel; una rama pusheada genera un preview. También sirve `vercel deploy` (preview)
y `vercel deploy --prod` desde esta carpeta. Nunca `--force` ni sincronizaciones destructivas.
