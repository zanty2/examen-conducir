# Guía para Claude Code — repositorio oficial

Este repositorio (`web/`) es la **fuente oficial** de la web publicada en
<https://examen-conducir.vercel.app>, conectada a Vercel mediante `.vercel/`
(no tocar esa carpeta ni recrear el proyecto). Desde el **27 de agosto de 2026**
contiene el rediseño UX promovido desde `../boceto-ux/`, que queda fuera del
repositorio solo como referencia histórica: no editar allí. La etapa 1 del plan de
mejoras del 26-09-2026 se trabajó en la rama `etapa-1`.

## Orden de lectura

1. Este archivo.
2. [`docs/REDISENO_UX_2026-08-25_AL_27.md`](docs/REDISENO_UX_2026-08-25_AL_27.md): cronología del rediseño, antes/después y razones, más los cambios posteriores al 27-08.
3. [`docs/INFORME.md`](docs/INFORME.md): procedencia del contenido, investigación normativa e historia del proyecto.
4. [`README.md`](README.md): ejecución, rutas, módulos y pruebas.

## Decisiones del dueño (no revertir sin preguntar)

- Solo se muestran las **137 señales de la app municipal** ("Examen de reglas de tránsito").
  El resto del manual CABA queda oculto en `data/senales.json` (filtro `esDeLaApp`).
- Portada **sin** el rótulo "PRÁCTICA PARA EL EXAMEN · CABA", **sin** los conteos
  "133 preguntas y 137 señales disponibles" y **sin** las tarjetas Aprender/Practicar/Corregir.
- Filtros del catálogo **no pegajosos** (no acompañan el scroll).
- Paginación del catálogo y stepper de la teoría **solo con flechas**, cada una con `aria-label`.
- Pantalla completa del simulador = escena + controles + **↺ Reiniciar** + **✕** + cartel del paso.
  **Sin ⇄** en pantalla completa (el cambio de lado vive en la barra normal del juego).
- Commit `bab1066`: **ninguna mención de fuentes en la interfaz**, solo en el pie de página.
  Ni la corrección ni el catálogo citan fuentes ni notas internas.
- En pantalla completa se bloquea la orientación **horizontal** donde el navegador lo permite.
- El banco de preguntas es el **oficial de la municipalidad** (`2024 MATERIAL DE ESTUDIO AUTO.docx`):
  no se cambian enunciados, opciones ni respuestas. Las preguntas que el documento repite (8/85, 28/79,
  37/113, 102/104) y las de mismo enunciado con opciones distintas (86/93 y 118/119/120, cada una con su
  respuesta en rojo) **quedan como están** y no se marcan como duplicadas: 133 utilizables. Decisión del
  26-09-2026. Un simulacro toma como máximo una por grupo (`GRUPOS_PREGUNTAS`); la práctica muestra todas.

### Pendientes del dueño (no resolver por cuenta propia)

- Municipio exacto del examen.
- Las 2 señales ferroviarias del Decreto 196/2025 (P.1-1 y P.24-1).
- Redacción legal del pie sobre las **39 imágenes** y los **textos explicativos** que vienen de
  la app "Examen de reglas de tránsito" (hoy el pie atribuye las imágenes solo al GCBA).
- Alias visible del nombre de la app (`nombreApp`) en el catálogo (hoy se busca pero no se muestra).

## Arquitectura

Aplicación estática: HTML, CSS y módulos JavaScript, sin compilación ni dependencias.

- `index.html` — armazón, navegación, pie con las fuentes y carga de recursos. Cache-busting
  `?v=N` (hoy `v=35`) en `css/styles.css` y `js/app.js`: **subirlo cada vez que cambie el CSS o
  un JS de entrada**, porque si no el navegador sigue sirviendo la versión vieja. Incluye una
  vigilancia de 12 s: si la app no arrancó (`window.__appLista`), el spinner se reemplaza por un
  aviso con Reintentar.
- `css/styles.css` — sistema visual, tokens de tema (`--foco`, `--sim-*`), responsive, teoría y simulador.
- `js/app.js` — vistas principales, router, resultado (errores primero, desglose, "Nuevo examen" /
  "Otra tanda" / "Repetir estas"), catálogo y aviso antes de pisar una sesión a medias.
- `js/ruta.js` — rutas hash con parámetros: `tipo`, `paso`, `sentido` (teoría); `ejercicio`, `modo`,
  `sentido`, `iniciar` (simulador); `cat`, `q`, `bn`, `pag` (catálogo).
- `js/progreso.js` — persistencia local versionada. Claves `examen-conducir:*` (migra automáticamente
  desde las viejas `boceto-ux:*`); `sesionSinTerminar()` detecta una sesión a medias. El tema usa la clave histórica `tema`.
- `js/data.js` — carga de JSON y filtros: `preguntasParaExamen`, `preguntasParaPractica`, `esDeLaApp`,
  `senalesTodas`, `buscarSenales` (busca también por `nombreApp`, sin mostrarlo), `categoriasSenales`.
- `js/quiz.js` — estado puro de práctica y examen:
  - `presentarOpcion()` unifica mayúscula inicial y puntuación **solo al mostrar** (el JSON no cambia);
    las opciones se barajan salvo las referenciales de `OPCION_REFERENCIAL` ("Ambas…", "Ninguna…"), que quedan fijas.
  - `itemDePregunta()` no pasa notas internas ni fuente a la interfaz.
  - `itemDeSenal()` elige distractores de la misma categoría y subcategoría primero.
  - `TRANSITORIAS_ROMBO` + `senalesParaPractica()`: en "tipo por forma" en blanco y negro se excluyen
    las transitorias con rombo (serían indistinguibles de las preventivas).
  - `GRUPOS_PREGUNTAS`: preguntas repetidas no marcadas como `duplicadaDe`; un examen toma como máximo
    una por grupo (`armarExamenCompleto`, 50 preguntas + 20 señales).
  - `nuevaTanda`, `armadoDe`, `rearmarItems`, `opcionesRepaso`, `desgloseResultado`.
- `data/` — preguntas (135 crudas / 133 utilizables), señales (321 almacenadas / 137 visibles) y
  contenido de estacionamiento. **No se modifica como efecto secundario de otra tarea.**
- `js/estacionamiento/` — física, escenarios, guía, evaluación, dibujo, teoría, simulador y `fotogramas-guia.js`:
  - `config.js`: `CONFIG.fisica.autocentrado = 0` (el volante queda donde se lo deja; se endereza con E / "Recto").
  - `evaluacion.js`: `detectarContacto()` distingue el borde de la zona de práctica (detiene el auto, no
    cuenta como choque) de los obstáculos; `crearRegistroContactos()` cuenta un contacto sostenido una sola
    vez y se reinicia con el intento.
  - `simulador.js`: `crearMandos(espejo)` traduce izquierda/derecha según el sentido; `duracionCartel(texto)`
    da a los carteles de pantalla completa entre 5 y 12 s según el largo. El cartel del paso reaparece si el
    auto queda quieto fuera del espacio y se puede fijar tocándolo.
  - `dibujo.js`: `pintor.espejo` dibuja la escena invertida con `sentido=izq`; la paleta sale de los tokens `--sim-*`.
- `vercel.json` — el build de Vercel corre `node test/test.mjs`: **si la suite falla, el deploy no se publica.**
- `test/` — suite completa (`node test/test.mjs`, resultado esperado `Todo OK ✔`).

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
- El sentido invertido (`sentido=izq`) es **solo presentación**: física, escenarios, guía y evaluación no cambian.
  Los enlaces entre guía y práctica conservan el sentido.
- Deep links reproducibles; tema claro/oscuro; responsive; táctil cómodo; teclado, ARIA, foco y
  `prefers-reduced-motion` (estas últimas condiciones se revisan además a mano).
- No cambiar respuestas, preguntas, señales ni atribuciones como efecto secundario de un cambio visual.
- No presentar la técnica de estacionamiento como norma universal: depende del vehículo, el espacio y la jurisdicción.
- Ejecutar la suite completa tras tocar rutas, contenido, física, escenarios, guía, evaluación, teoría o simulador.

### Reglas que la suite hace cumplir

- **Sintaxis ES2020 como techo**: nada de `??=`, `||=` ni `&&=` en `js/` (un solo módulo con sintaxis
  ES2021 deja sin cargar toda la app en navegadores viejos). `??` y `?.` sí se permiten.
- **Contraste de la escena**: en tema claro y oscuro, la línea amarilla, las líneas de bahía, el borde del
  espacio (y del espacio completado), el cordón, los otros autos, la silueta guía, el auto propio y el anillo
  de foco deben llegar a 3:1 sobre la calzada o su fondo. Los tokens salen de `css/styles.css`; el oscuro
  del sistema y el del botón deben coincidir.
- **Huella de contenido** (`test/huella-contenido.json`): guarda el contenido visible que no puede
  cambiar por accidente (en esencia, la respuesta correcta de cada pregunta utilizable y el nombre de
  cada señal visible). Si el contenido se aparta de la huella, la suite falla. Cambiar una respuesta o un
  nombre requiere aprobación del dueño; recién entonces se regenera la huella a propósito y se commitea
  junto con el cambio de datos. La misma red de seguridad comprueba las decisiones del dueño que se
  pueden verificar sin navegador.
- Sin notas internas ni fuentes en la interfaz; enlaces a la guía que conservan el sentido; mandos espejados coherentes.

### Chequeos manuales antes de publicar

- Simulador, después de ⇄: **Izq. gira a la izquierda en pantalla y el HUD dice izquierda** (y lo mismo con Der.),
  con teclado y con los botones táctiles.
- Pantalla completa en el celular: escena, controles en las esquinas, ↺, ✕ y cartel del paso; sin ⇄.
- Tema claro y oscuro de la escena; foco visible; quiz en celular con la barra de acción fija.

## Ejecutar y desplegar

```bash
python3 -m http.server 8742 --directory .
node test/test.mjs
```

No usar `file://` (la carga de JSON no es portable). Deploy: push a `main` dispara el deploy de
producción de Vercel; una rama pusheada genera un preview. En ambos casos el build corre la suite
(`vercel.json`) y un fallo frena la publicación. También sirve `vercel deploy` (preview) y
`vercel deploy --prod` desde esta carpeta. Nunca `--force` ni sincronizaciones destructivas.
