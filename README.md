# Práctica de examen de conducir

Web estática para practicar el examen teórico de conducir: preguntas multiple choice,
señales de tránsito, examen completo con revisión, catálogo y una sección de
estacionamiento con teoría por pasos y simulador 2D.

**Producción:** <https://examen-conducir.vercel.app> (proyecto de Vercel enlazado vía `.vercel/`).

## Contenido

- **Preguntas:** 135 registros crudos en `data/preguntas.json`; 133 utilizables tras los
  filtros de duplicados/respuesta.
- **Señales:** 321 registros e imágenes en `data/senales.json` + `img/senales/`; la interfaz
  expone las 137 señales del material de estudio de la app municipal.
- **Examen:** 50 preguntas + 20 señales, revisable antes de entregar (mapa, marcado, resumen).
- **Estacionamiento:** tres maniobras marcha atrás (paralelo, oblicuo 45°, perpendicular 90°),
  14 pasos de teoría cuyos fotogramas se generan con el propio simulador, y práctica guiada o libre
  con coach, checklist y evaluación.

## Rutas

- `#/` — portada (con continuación de sesión guardada).
- `#/preguntas` — práctica de preguntas.
- `#/senales` — práctica de señales.
- `#/examen` — examen con revisión.
- `#/catalogo` — catálogo paginado con búsqueda.
- `#/estacionamiento?tipo=paralelo&paso=1` — teoría por pasos (`tipo`, `paso`).
- `#/simulador?ejercicio=paralelo&modo=guiado&iniciar=1` — práctica (`ejercicio`, `modo`, `iniciar`).

## Módulos

- `js/app.js` — vistas y router; `js/ruta.js` — rutas hash con parámetros.
- `js/progreso.js` — progreso local versionado (claves `examen-conducir:*`, con migración
  automática desde el prototipo).
- `js/quiz.js` — lógica pura de práctica y examen; `js/data.js` — carga y filtros.
- `js/estacionamiento/` — `config`, `fisica`, `escenarios`, `guia`, `evaluacion`, `dibujo`,
  `fotogramas-guia` (14 fotogramas deterministas), `teoria`, `simulador`.

## Ejecutar en local

```bash
python3 -m http.server 8742 --directory .
```

Abrir <http://localhost:8742>. No usar `file://`: la aplicación carga JSON.

## Pruebas

```bash
node test/test.mjs
```

Resultado esperado: `Todo OK`. Cubre integridad de datos, sesiones, examen, rutas, física,
colisiones, escenarios, autopiloto a dos velocidades, los 14 fotogramas de teoría, navegación
de fases y coherencia del checklist. Responsive, tacto, foco y lectores de pantalla se
revisan además manualmente.

## Despliegue

Push a `main` publica en producción (integración Git de Vercel); pushear una rama genera un
deployment de preview. Alternativa por CLI desde esta carpeta: `vercel deploy` (preview) y
`vercel deploy --prod`. El paquete `../web-examen-conducir.zip` es solo una copia alternativa
del sitio (no se usa para publicar).

## Documentación

- [`CLAUDE.md`](CLAUDE.md) — guía operativa e invariantes.
- [`docs/REDISENO_UX_2026-08-25_AL_27.md`](docs/REDISENO_UX_2026-08-25_AL_27.md) — cronología del rediseño UX.
- [`docs/INFORME.md`](docs/INFORME.md) — fuentes, licencias e historia del proyecto.
