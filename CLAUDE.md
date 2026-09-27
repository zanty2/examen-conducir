# Guía para Claude Code — repositorio oficial

Este repositorio (`web/`) es la **fuente oficial** de la web publicada en
<https://examen-conducir.vercel.app>, conectada a Vercel mediante `.vercel/`
(no tocar esa carpeta ni recrear el proyecto). Desde el **27 de agosto de 2026**
contiene el rediseño UX promovido desde `../boceto-ux/`, que queda fuera del
repositorio solo como referencia histórica: no editar allí. La etapa 1 del plan de
mejoras del 26-09-2026 se trabajó en la rama `etapa-1` y la etapa 2 (práctica y simulador) en la rama `etapa-2`.

## Orden de lectura

1. Este archivo.
2. [`docs/REDISENO_UX_2026-08-25_AL_27.md`](docs/REDISENO_UX_2026-08-25_AL_27.md): cronología del rediseño, antes/después y razones, más los cambios posteriores al 27-08.
3. [`docs/INFORME.md`](docs/INFORME.md): procedencia del contenido, investigación normativa e historia del proyecto.
4. [`README.md`](README.md): ejecución, rutas, módulos y pruebas.

## Decisiones del dueño (no revertir sin preguntar)

- Solo se muestran las **137 señales de la app municipal** ("Examen de reglas de tránsito").
  El resto del manual CABA queda oculto en `data/senales.json` (filtro `esDeLaApp`).
- Título de la portada: **"Prepará tu examen de conducir"** (también es el título de la pestaña en la portada).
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
  `?v=N` (hoy `v=37`) en `css/styles.css` y `js/app.js`: **subirlo cada vez que cambie el CSS o
  un JS de entrada**, porque si no el navegador sigue sirviendo la versión vieja. El `?v` renueva solo
  esos dos archivos: los módulos que importa `app.js` se piden sin versión y dependen de que se
  revaliden en cada carga (`vercel.json` declara `Cache-Control: public, max-age=0, must-revalidate`
  para `/js/*`). `python3 -m http.server` no manda ese encabezado: al probar en local después de cambiar
  de rama, recargar sin caché, o un submódulo viejo rompe los imports. Incluye una
  vigilancia de 12 s: si la app no arrancó (`window.__appLista`), el spinner se reemplaza por un
  aviso con Reintentar.
- `css/styles.css` — sistema visual, tokens de tema (`--foco`, `--sim-*`), responsive, teoría y simulador.
- `js/app.js` — vistas principales, router, resultado (errores primero, desglose, "Nuevo examen" /
  "Otra tanda" / "Repetir estas", "Recuperaste X de Y"), catálogo y aviso antes de pisar una sesión a medias.
  El quiz vive en `#/continuar` (recargar lo retoma; abre la sesión guardada aunque venga de otra pestaña)
  y el resultado en `#/resultado`, que reemplaza al quiz en el historial (`history.replaceState`). Sin
  almacenamiento, la sesión y el resultado quedan en memoria durante la visita. La portada suma, solo con
  datos propios, una línea de progreso (mejor examen, cuánto queda para repasar, "Ver tu último resultado").
- `js/ruta.js` — rutas hash con parámetros: `tipo`, `paso`, `sentido` (teoría); `ejercicio`, `modo`,
  `sentido`, `iniciar` (simulador); `cat`, `q`, `bn`, `pag` (catálogo). `seccionDeQuiz()` marca en la
  navegación la sección de la que salió el quiz.
- `js/progreso.js` — persistencia local versionada. Claves `examen-conducir:sesion-activa`, `:resumen`,
  `:estacionamiento` (migran automáticamente desde las viejas `boceto-ux:*`) y `:ultimo-resultado`
  (`guardarUltimoResultado` / `cargarUltimoResultado`). `sesionSinTerminar()` detecta una sesión a medias y
  `sesionParaContinuar()` elige la guardada (la copia en memoria solo si el último guardado falló); la usan
  `#/continuar`, la tarjeta "Continuá…" y el aviso de sesión pendiente. `resultadoParaMostrar()` aplica el
  mismo criterio al último resultado (portada y `#/resultado`). El resumen
  guarda los últimos 10 simulacros (`tendenciaExamenes`). En estacionamiento, `mejoresPorModo[tipo] =
  { guiado, libre, libreConAyudas }` convive con `mejores` (la mejor nota general, que lee la portada);
  `mejoresParkingPorModo()` lee lo guardado antes como guiado. El tema usa la clave histórica `tema`.
- `js/repaso.js` — historial por ítem (lógica pura), clave `examen-conducir:historial`: vistas, fallos,
  último fallo y última vista por `q001`, `senal:<id>` o `forma:<id>`. Las equivalentes de `GRUPOS_PREGUNTAS`
  comparten estado. Alimenta el fieldset "Qué practicar" (`ENFOQUES`: recomendado, fallos, nuevas, azar) y
  "Repasar mis errores (N)". El reintento del final de la tanda no recupera el fallo. Sin almacenamiento, al azar.
  Repetición espaciada con cajas de Leitner (`caja` 1-5 y `proxima`, campos agregados sin cambiar la versión 1):
  al acertar sube de caja y vuelve a tocar a los `INTERVALOS_DIAS` 0/1/2/4/7 días **de calendario** (desde las 0:00
  locales); al fallar vuelve a la caja 1. Una entrada sin caja la deduce (fallada la última vez → 1, acertada → 2).
  "Recomendado": primero lo fallado (caja 1), después **uno y uno** los repasos vencidos de las cajas altas y lo
  nunca visto (así una pila de vencidos no deja afuera lo nuevo), y al final lo que todavía no toca. El examen
  sigue al azar y solo alimenta el historial.
- `js/data.js` — carga de JSON y filtros: `preguntasParaExamen`, `preguntasParaPractica`, `esDeLaApp`,
  `senalesTodas`, `buscarSenales` (busca también por `nombreApp`, sin mostrarlo), `categoriasSenales`,
  `rutaImagenWebp` y `rutasParaPrecargar` (al empezar o retomar una sesión se precargan sus imágenes).
- **Contrato WebP de las señales** (lo usan otros grupos): cada imagen visible `img/senales/X.png` tiene al lado
  `img/senales/X.webp`, más liviano. La interfaz pinta `<picture><source type="image/webp" srcset="…X.webp"><img
  src="…X.png">` y `data/senales.json` sigue apuntando a los `.png`. Si una imagen no carga se prueba el PNG y
  después queda un aviso del mismo alto con Reintentar. Los `.webp` (y `img/volante-96.png`, la versión chica
  del volante) se generan con `node herramientas/convertir_senales_webp.mjs` (cwebp); la suite exige que cada
  `.webp` exista y pese menos que su PNG. Pendiente al integrar: `index.html` y `js/estacionamiento/simulador.js`
  todavía piden `img/volante.png`; pasarlos a `img/volante-96.png` junto con la lista de precarga del service worker.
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
  - `relanzarFallado()`: en la práctica, lo fallado vuelve una vez al final de la tanda con las opciones en
    otro orden; el porcentaje y la revisión miden el primer intento. El examen nunca relanza.
  - `versionDatos()` / `actualizarSesion()`: la sesión guarda el `version` de `preguntas.json` y
    `senales.json`; al continuar con otra versión, los ítems corregidos se rearman y los que ya no están se quitan.
  - `marcarTiempo()` / `textoDuracion()`: el simulacro mide tiempo activo ("Tardaste X min"), sin límite ni
    cuenta regresiva; el porcentaje va en color neutro (no hay umbral oficial confirmado).
  - `accionDeTecla()`: atajos opcionales del quiz (1-4/A-D, Enter, ←/→, M), sin repetición de tecla.
- `data/` — preguntas (135 crudas / 133 utilizables), señales (321 almacenadas / 137 visibles) y
  contenido de estacionamiento. **No se modifica como efecto secundario de otra tarea.**
- `js/estacionamiento/` — física, escenarios, guía, evaluación, dibujo, teoría, simulador y `fotogramas-guia.js`:
  - `config.js`: `CONFIG.fisica.autocentrado = 0` (el volante queda donde se lo deja; se endereza con E / "Recto").
  - `evaluacion.js`: `detectarContacto()` distingue el borde de la zona de práctica (detiene el auto, no
    cuenta como choque) de los obstáculos; `crearRegistroContactos()` cuenta un contacto sostenido una sola
    vez y se reinicia con el intento. El aspecto "Distancia a los otros autos" usa `holguraAutos` (solo autos,
    no el cordón); el criterio "Distancia segura" de la checklist sigue exigiendo 0,10 m contra todo.
    `contarSentido()` cuenta los movimientos (tramos en un mismo sentido, sin el avance de aproximación) y la
    usan el simulador y el autopiloto de pruebas.
  - `escenarios.js`: el paralelo es una calle de una mano (sin línea central). Cada escenario define
    `deVueltaAlCarril`; desde el paso del giro, la guía vuelve atrás (`irAFase`) si el alumno sale a realinearse.
  - `simulador.js`: `crearMandos(espejo)` traduce izquierda/derecha según el sentido; `duracionCartel(texto)`
    da a los carteles de pantalla completa entre 5 y 12 s según el largo. El cartel del paso reaparece si el
    auto queda quieto fuera del espacio y se puede fijar tocándolo. `presentarChecklist()` muestra 0 de 4 mientras
    el auto no está dentro del espacio (solo presentación). HUD, coach y checklist se refrescan cada 125 ms y
    solo escriben lo que cambió. El resultado muestra "N movimientos · T s · K contactos"; el selector,
    "Mejor intento: Guiado · Libre", y con 80 o más en guiado se ofrece "Probalo sin ayuda".
  - `dibujo.js`: `pintor.espejo` dibuja la escena invertida con `sentido=izq`; la paleta sale de los tokens `--sim-*`;
    `devicePixelRatio` con tope 2.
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
  Los contactos cuentan para la evaluación pero no son un quinto requisito. Fuera del espacio se muestra 0 de 4.
- En guiado, "Repetir paso" restaura el snapshot de la fase actual, no toda la maniobra. Si la guía vuelve
  atrás, los snapshots de los pasos posteriores se descartan y se toman de nuevo al llegar.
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
