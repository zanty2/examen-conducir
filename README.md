# Práctica de examen de conducir

Web estática para practicar el examen teórico de conducir: preguntas multiple choice,
señales de tránsito, examen completo con revisión, catálogo y una sección de
estacionamiento con teoría por pasos y simulador 2D.

**Producción:** <https://examen-conducir.vercel.app> (proyecto de Vercel enlazado vía `.vercel/`).

## Contenido

- **Preguntas:** 135 registros crudos en `data/preguntas.json`; 133 utilizables tras los
  filtros de duplicados/respuesta.
- **Señales:** 321 registros e imágenes en `data/senales.json` + `img/senales/`; la interfaz
  expone las 137 señales del material de estudio de la app municipal. Cada una se sirve en WebP
  (`img/senales/X.webp`, generado con `node herramientas/convertir_senales_webp.mjs`) con el PNG de
  respaldo; `data/senales.json` sigue apuntando a los `.png`.
- **Examen:** 50 preguntas + 20 señales, revisable antes de entregar (mapa, marcado, resumen).
- **Estacionamiento:** tres maniobras marcha atrás (paralelo, oblicuo 45°, perpendicular 90°),
  14 pasos de teoría cuyos fotogramas se generan con el propio simulador, y práctica guiada o libre
  con coach, checklist y evaluación.

## Rutas

- `#/` — portada (con continuación de sesión guardada).
- `#/continuar` — el quiz en curso (preguntas, señales o examen): la sesión guardada (aunque venga de otra pestaña) o, si el
  último guardado falló (almacenamiento bloqueado o lleno), la copia en memoria de la visita. Empezar una tanda navega acá,
  así que recargar la retoma y Atrás vuelve a la configuración. Sin sesión, redirige a `#/`.
- `#/resultado` — el último resultado entregado (`examen-conducir:ultimo-resultado`, aunque venga de otra
  pestaña; la copia en memoria solo si no se pudo guardar). Al entregar reemplaza a `#/continuar` en el historial (`history.replaceState`): Atrás
  vuelve a la configuración y recargar no pierde la revisión. Una tanda nueva desde el resultado
  también lo reemplaza. Sin resultado guardado, redirige a `#/`.
- `#/preguntas` — práctica de preguntas.
- `#/senales` — práctica de señales (por nombre o por tipo, a color o en blanco y negro).
- `#/examen` — examen de 50 preguntas + 20 señales, con revisión antes de entregar.
- `#/catalogo?cat=…&q=…&bn=1&pag=2` — catálogo paginado. Los filtros (`cat` categoría, `q` búsqueda,
  `bn` blanco y negro, `pag` página) viven en el hash, así que se pueden compartir y sobreviven al volver.
- `#/estacionamiento?tipo=paralelo&paso=1&sentido=izq` — teoría por pasos (`tipo`, `paso`; `sentido`
  solo se conserva para volver a la práctica del mismo lado).
- `#/simulador?ejercicio=paralelo&modo=guiado&sentido=der&iniciar=1` — práctica. `ejercicio`:
  `paralelo` | `oblicuo` | `perpendicular`; `modo`: `guiado` | `libre`; `sentido`: `der` | `izq`
  (escena espejada); `iniciar=1` salta el selector.

## Módulos

- `js/app.js` — vistas, router, resultado y catálogo; `js/ruta.js` — rutas hash con parámetros.
- `js/progreso.js` — progreso local versionado (claves `examen-conducir:*`, con migración
  automática desde el prototipo), detección de sesiones a medias y último resultado.
- `js/data.js` — carga y filtros (`preguntasParaExamen`, `senalesTodas`, `buscarSenales`, …).
- `js/quiz.js` — lógica pura de práctica y examen: opciones barajadas con referenciales fijas
  (`OPCION_REFERENCIAL`, `presentarOpcion`), distractores de la misma familia, `GRUPOS_PREGUNTAS`
  (una por grupo en el examen), `armarExamenCompleto`, `nuevaTanda`, `rearmarItems`, `desgloseResultado`,
  `relanzarFallado` (lo fallado vuelve al final de la práctica) y `actualizarSesion`: una sesión guardada
  lleva la versión del contenido (el campo `version` de `preguntas.json` y `senales.json`); si al continuar
  no coincide, los ítems corregidos se arman de nuevo sin respuesta y los que ya no están se quitan.
  Al corregir una respuesta o una señal, subir ese `version`.
- `js/repaso.js` — historial por ítem (`examen-conducir:historial`: vistas, fallos, último fallo y
  última vista por `q001`, `senal:<id>` o `forma:<id>`; las preguntas equivalentes comparten estado)
  y "Qué practicar": recomendado, solo las falladas, nunca vistas o al azar. Sin almacenamiento, al azar.
  El reintento del final de la tanda no recupera el fallo: lo pendiente se resuelve en otra tanda.
  Repetición espaciada con cajas de Leitner (0/1/2/4/7 días de calendario; al fallar, vuelve a la caja 1).
  "Recomendado" trae primero lo fallado y después, uno y uno, los repasos vencidos y lo nunca visto; al
  final, lo que todavía no toca.
- `js/estacionamiento/` — `config`, `fisica`, `escenarios`, `guia`, `evaluacion`
  (`detectarContacto`, `crearRegistroContactos`, `holguraAutos`, `contarSentido`), `dibujo`,
  `fotogramas-guia` (14 fotogramas deterministas), `teoria`, `simulador` (`crearMandos`,
  `duracionCartel`, `presentarChecklist`). Desde la etapa 2:
  - el paralelo es una calle de una mano (sin línea central), así las dos variantes de sentido son correctas;
  - la checklist arranca en 0 de 4 mientras el auto no está dentro del espacio (solo presentación; siguen
    siendo cuatro criterios);
  - el resultado muestra "N movimientos · T s · K contactos" (movimientos sin el avance de aproximación;
    contactos con autos y cordón) y el aspecto "Distancia a los otros autos" mide solo contra los autos;
  - la guía vuelve atrás cuando el alumno sale a realinearse (`deVueltaAlCarril` en cada escenario);
  - el progreso guarda el mejor intento por modo (`mejoresPorModo[tipo] = { guiado, libre, libreConAyudas }`,
    junto a `mejores`); el selector dice "Mejor intento: Guiado · Libre" y con 80 o más en guiado el
    resultado ofrece "Probalo sin ayuda";
  - HUD, coach y checklist se refrescan a ~8 Hz y solo escriben lo que cambió; el lienzo usa
    `devicePixelRatio` con tope 2;
  - el stepper de la teoría hace un solo anuncio por cambio de paso.
- `js/dom.js`, `js/tema.js` — utilidades de DOM y tema claro/oscuro.

## Ejecutar en local

```bash
python3 -m http.server 8742 --directory .
```

Abrir <http://localhost:8742>. No usar `file://`: la aplicación carga JSON. Al cambiar el CSS o
un JS de entrada, subir el `?v=N` de `index.html` (hoy `v=36`). El `?v` no alcanza a los módulos que
importa `js/app.js` (se piden sin versión): en producción los revalida el `Cache-Control` de
`vercel.json`, pero este servidor no lo manda, así que después de cambiar de rama hay que recargar sin
caché (Cmd+Shift+R) o el navegador puede mezclar módulos viejos y nuevos.

## Pruebas

```bash
node test/test.mjs
```

Resultado esperado: `Todo OK ✔`. Cubre integridad de datos, ítems y distractores, opciones
barajadas, ausencia de notas y fuentes en la interfaz, examen (50 + 20, una pregunta por grupo
repetido), nueva tanda y repetición, sesiones y resultado, búsqueda del catálogo, rutas, física,
escenarios, autopiloto a dos velocidades, los 14 fotogramas de teoría, mandos y variante
espejada, contraste de la escena en los dos temas y evaluación, historial y "Qué practicar",
relanzamiento de lo fallado, versión de la sesión, guía que vuelve atrás, mejores por modo y tamaño
mínimo de las etiquetas del simulador (.75rem). Además:

- rechaza `??=`, `||=` y `&&=` en `js/` (el techo de sintaxis es ES2020);
- compara el contenido visible (respuestas correctas y nombres de señales) contra la huella de
  `test/huella-contenido.json` y comprueba las decisiones del dueño verificables sin navegador;
  la huella se regenera solo a propósito, con aprobación del dueño.

Responsive, tacto, foco y lectores de pantalla se revisan además a mano. Chequeo manual del
simulador: después de ⇄, "Izq." gira a la izquierda en pantalla y el HUD dice izquierda.

## Despliegue

Push a `main` publica en producción (integración Git de Vercel); pushear una rama genera un
deployment de preview. `vercel.json` hace que el build corra `node test/test.mjs`: si la suite
falla, el deploy no se publica. Alternativa por CLI desde esta carpeta: `vercel deploy` (preview) y
`vercel deploy --prod`. El paquete `../web-examen-conducir.zip` es solo una copia alternativa
del sitio (no se usa para publicar).

## Documentación

- [`CLAUDE.md`](CLAUDE.md) — guía operativa e invariantes.
- [`docs/REDISENO_UX_2026-08-25_AL_27.md`](docs/REDISENO_UX_2026-08-25_AL_27.md) — cronología del rediseño UX.
- [`docs/INFORME.md`](docs/INFORME.md) — fuentes, licencias e historia del proyecto.
