# Guía para Claude Code — «Sacá el registro»

Este repositorio (`web/`) es la **fuente oficial** del sitio publicado en <https://sacaelregistro.com.ar>
(Cloudflare, desde el 2026-12-10): el teórico en `/` y el juego de estacionar «¿Cómo salís de esta?» en `/juego/`.
**Esta es la única guía de los dos** (etapa 7 de la integración, 2026-12-10), y [`PUBLICAR.md`](PUBLICAR.md) es la
única guía de publicación. `examen-conducir.vercel.app` sigue conectado a Vercel mediante `.vercel/`
(no tocar esa carpeta ni recrear el proyecto), pero solo sirve la mudanza al dominio nuevo.

Desde el **27 de agosto de 2026** el repositorio contiene el rediseño UX promovido desde `../boceto-ux/`, que queda
fuera del repositorio solo como referencia histórica: no editar allí. La etapa 1 del plan de
mejoras del 26-09-2026 se trabajó en la rama `etapa-1`, la etapa 2 (práctica y simulador) en la rama `etapa-2`
y la etapa 4 (sin conexión, imágenes livianas, repetición espaciada y simulador) en la rama `etapa-4`. El juego
nació el 2026-12-01 en `../juego/`, un repositorio aparte que quedó **archivado** el 2026-12-10: ahí no se edita ni
se publica (su configuración de Cloudflare pasó a llamarse `wrangler.jsonc.archivado`, para que un
`npx wrangler deploy` desde esa carpeta no pueda pisar el sitio con el juego viejo).

> **Etapa 6 publicada el 2026-12-10, con el OK del dueño.** El sitio entero (teórico y juego) está en
> `sacaelregistro.com.ar` (Cloudflare, Worker `sacaelregistro`, versión `b4fd4e72`) y `examen-conducir.vercel.app`
> quedó para la mudanza: la página que traspasa el progreso y el service worker de apagado; el resto redirige.
> Paso a paso, comprobaciones y registro de publicaciones en [`PUBLICAR.md`](PUBLICAR.md); cada publicación
> necesita el OK del dueño.

## Reglas de trabajo con el dueño

- Español rioplatense, directo. Si algo es mala idea o los números no dan, decirlo.
- Avanzar sin consultar en lo reversible (código, estructura, librerías).
- **Frenar y preguntar** antes de gastar plata, crear cuentas, tocar pagos, **hacer público algo** (publicar, un
  push a GitHub o cualquier deploy con URL pública, aunque sea de prueba) o definir **nombre y dominio**. Traer
  opciones; decide el dueño.
- Al cerrar cada etapa: qué se hizo, cómo se prueba, qué se verificó, qué se supone y qué decisión hace falta.
- Mantener al día las decisiones y los pendientes de este archivo; la historia va en [`docs/INFORME.md`](docs/INFORME.md).
- Preguntarle en qué jurisdicción rindió cuando el trabajo llegue a esa parte (lo pide el brief).

## Integración «Sacá el registro» (2026-12-10, terminada)

El dueño decidió integrar el teórico y el juego en un solo sitio en `sacaelregistro.com.ar`. Plan por
etapas en [`juego/docs/plan-integracion.md`](juego/docs/plan-integracion.md); las siete se hicieron el 2026-12-10.

- **Etapas hechas:**
  - 1: respaldo.
  - 2: marca «Sacá el registro» con el estilo publicado (ver «Estilo único»), sexta sección «Juego» en la
    barra, una fila del juego en la portada y rótulo genérico del banco («Del material oficial de un
    municipio…»).
  - 3: el juego vive en `juego/` y se sirve en `/juego/`, con su propia suite. Los links viejos
    `#/cuadra`, `#/encerrado` y `#/cochera` (también con `/como`) redirigen ahí y conservan el `?r=`.
  - 4: el simulador, los 14 fotogramas y el resultado se dibujan como el juego (`dibujo.js`): asfalto
    oscuro, veredas con baldosas, auto naranja con parabrisas, techo, luces (y las de marcha atrás) y
    ruedas delanteras con Ackermann; los estacionados con los colores del juego y un contorno claro; la
    silueta guía como el auto fantasma del juego. La escena es **la misma en los dos temas**: los bloques
    oscuros ya no redefinen `--sim-*`. La física, los escenarios, la guía y la evaluación no cambiaron
    (decisión: los fotogramas, la checklist y el autopiloto dependen de ellas).
  - 5: medición anónima de todo el sitio con PostHog (ver «Medición anónima»): el teórico y el juego comparten
    el identificador y una sola elección para apagarla, con el aviso y la casilla en el pie.
  - 6 (publicada el 2026-12-10, con el OK del dueño): seguridad y publicación (ver «Publicación»).
    - Todo el sitio con CSP y sin código ni estilos en línea: los dos scripts de `index.html` pasaron a archivos
      (`js/tema-inicial.js`, compartido con el juego, y `js/aviso-carga.js`), los anchos de las barras van por
      CSSOM y el `<style>` del `<noscript>` es `@media (scripting: none)` en `css/styles.css`.
    - Las cabeceras de `vercel.json` pasaron al `_headers` de Cloudflare.
    - El service worker usa cachés `sacaelregistro-*`.
    - `examen-conducir.vercel.app` queda como mudanza: traspasa el progreso y apaga el service worker viejo.
    - Los links viejos del juego por número (`#/3`, `?n=3`) también van a `/juego/`.
  - 7: documentación unificada. Esta guía absorbió la del juego (su arquitectura quedó en
    [`juego/README.md`](juego/README.md) y su registro de estado, en `docs/INFORME.md`, § 21), `PUBLICAR.md` es el
    único y `../juego/` quedó archivado. `../Probar juego.command` sirve `web/` y, desde el 2026-12-11, también la
    vista previa «juego» de `../.claude/launch.json`.
- **Estilo único (pedido del dueño del 10-12):** todo el sitio, el juego incluido, tiene exactamente el
  estilo publicado en Vercel: estructura, colores del tema claro y del oscuro (los tokens de `main`),
  Bricolage Grotesque en los títulos y la fuente del sistema en el texto. **Sin emoji de color:** los
  conceptos se dibujan con los íconos de línea de `js/iconos.js` (`currentColor`, mismo trazo) y quedan solo
  los glifos de texto del vocabulario (▶︎ ↺ ← → ✕ ✓ ✗ ⋯ ⓘ ⛶ ⚐ ⚑ ⇄). La suite lo controla en el sitio y en
  el juego.
  - El juego (`juego/`) carga `../css/styles.css`, `../js/iconos.js` y `../js/tema.js`; su `css/juego.css`
    solo lo acomoda con esas variables. Su menú es una página más del sitio: el mismo encabezado con la
    barra de secciones y «Juego» como página actual (la suite compara el encabezado y el `?v` de la hoja con
    los de `index.html`: **al cambiar el encabezado o el `?v`, cambiarlos también en `juego/index.html`**) y
    los niveles como filas de la portada. Jugando, el juego ocupa la pantalla entera, sin encabezado; con el
    celular acostado o en el horizontal forzado, el menú va compacto, sin encabezado y con «← Sacá el registro».
  - La escena (asfalto, autos, marcas) es el mundo del juego, igual en los dos temas: el dueño confirmó el
    10-12 que no vuelve al dibujo de Vercel. Lo que flota sobre ella usa `--sim-texto-fondo` y `--sim-texto`,
    con el anillo de foco `--sim-foco`.
  - El juego ya no se publica solo: se publica el sitio entero (etapa 6; el `preparar-publicacion.mjs` y el
    `robots.txt` propios del juego se borraron). Pesa ≈ 59 KB comprimido propio y ≈ 134 KB con lo que toma del sitio
    (tipografía y medición incluidas); la suite del juego pone topes de 60 y 140 KB.
- **Decisiones del dueño del 10-12:**
  - Se mide todo el sitio con PostHog: anónimo, con aviso y con apagado. Reemplaza «Sin analítica»;
    hecho en la etapa 5 (ver «Medición anónima»).
  - La casilla de la medición queda a la vista en el pie, no solo plegada en «ⓘ Información».
  - Commits locales: a GitHub se sube solo con su OK, cada vez (ver «Push a `main`», más abajo).
  - Rótulo genérico del banco.
  - Estilo exacto de Vercel en todo el sitio, juego incluido, sin emojis: íconos de línea (ver «Estilo único»).
  - La escena del simulador se queda con el dibujo del juego (etapa 4); el estilo de Vercel rige para todo lo demás.
  - El título de la portada sigue siendo «Prepará tu examen de conducir», bajo la marca.
- **Comandos:**
  - Suites: `node test/test.mjs` (teórico), `node juego/test/test.mjs` y
    `node juego/test/test-navegador.mjs` (juego).
  - Servidor local de todo el sitio, con los encabezados del sitio publicado (CSP incluida):
    `node herramientas/servir.mjs 8744` (vista previa «sitio»); con `--publicar`, sirve `publicar/` como
    Cloudflare (404 incluido). `node juego/herramientas/servir.mjs` levanta lo mismo en el 8743, con el juego
    en `/juego/`.
  - En navegador, con la CSP: `node test/test-navegador.mjs` (y `--publicar` para probar `publicar/`).
  - Publicar: `node herramientas/preparar-publicacion.mjs` y `npx wrangler@4 deploy` (solo con el OK del dueño);
    después, `node test/test-publicado.mjs` comprueba producción con `?medicion=prueba`.
  - `../Probar juego.command` (doble clic) y la vista previa «juego» de `../.claude/launch.json` corren
    `node juego/herramientas/servir.mjs` en el 8743: el sitio entero, con el juego en `/juego/`. El lanzador abre
    `http://localhost:8743/juego/`; la vista previa abre `/`, y el juego está en `/juego/`. (Hasta el 2026-12-11
    la vista previa apuntaba a la carpeta archivada.)
  - **Nunca publicar desde `../juego/`** (archivado): era el mismo Worker y pisaría el sitio entero con el juego viejo.
- **Push a `main`:** desde la etapa 6 solo publica la mudanza en Vercel (siempre la misma), pero igual nada se
  sube a GitHub sin el OK del dueño (una rama pusheada publica una vista previa).
- **Git:** se trabaja en la rama local `integracion`, que sale de `main`; GitHub la recibe con
  `git push origin integracion:main` (un avance directo, con el OK del dueño). La `main` local quedó atrás (en
  `4d149d6`): no trabajar en ella sin ponerla al día.

## Orden de lectura

1. Este archivo.
2. [`PUBLICAR.md`](PUBLICAR.md), antes de publicar o de subir algo a GitHub.
3. [`README.md`](README.md): ejecución, rutas, módulos y pruebas del sitio. [`juego/README.md`](juego/README.md):
   cómo está hecho el juego (módulos, física, niveles, pantallas, controles y «Ver cómo se hace»).
4. [`juego/docs/contexto-producto.md`](juego/docs/contexto-producto.md): el brief del dueño (por qué el juego va
   primero, los reels, el cobro). Leerlo antes de trabajar en el juego o en el rumbo del producto.
5. [`docs/INFORME.md`](docs/INFORME.md): procedencia del contenido, investigación normativa e historia del proyecto
   (el juego y la integración, en § 21).
6. [`docs/REDISENO_UX_2026-08-25_AL_27.md`](docs/REDISENO_UX_2026-08-25_AL_27.md): cronología del rediseño, antes/después y razones, más los cambios posteriores al 27-08.
7. [`juego/docs/plan-integracion.md`](juego/docs/plan-integracion.md) (el plan de la integración, cumplido) y
   [`juego/docs/opciones-publicacion.md`](juego/docs/opciones-publicacion.md) (las opciones de nombre, dominio,
   hosting y medición que se le presentaron al dueño).
8. La investigación del 2026-12-11 sobre lo que el brief dejó abierto, con fuentes y con lo que no se pudo confirmar.
   Es para decidir, no para publicar:
   [qué maniobras toma el práctico](docs/investigacion/2026-12-11-examen-practico.md) (y con qué medidas),
   [los bancos oficiales del teórico](docs/investigacion/2026-12-11-bancos-teorico.md),
   [cómo se cobra un juego web](docs/investigacion/2026-12-11-monetizacion-juego.md) y
   [qué tendría que ofrecer el teórico pago](docs/investigacion/2026-12-11-teorico-pago.md).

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
- **Página simple** (27-09-2026): poco texto, sin distracciones; preferir íconos que se entiendan solos antes que
  explicaciones largas. Cualquier agregado tiene que justificar el lugar que ocupa. Uso principal: celular Android.
  **Un concepto, un ícono en todo el sitio**; el ícono acompaña a una palabra corta y solo la reemplaza en controles
  universales (✕, ←, →, ⋯). **Todo control que quede solo con ícono lleva nombre accesible** (`aria-label` o `<span
  class="visualmente-oculto">`) que empieza por lo que se ve; cada emoji o glifo decorativo va con
  `aria-hidden="true"`; nada depende solo del color; objetivos táctiles de 44 px o más (donde el dibujo es más chico
  crece solo el área que responde al dedo, con `pointer: coarse`). Desde el rediseño del 04-12-2026 los conceptos se
  dibujan con **íconos de línea propios** (`js/iconos.js`, `icono(nombre)`, siempre `aria-hidden`) y, desde el
  10-12-2026, **ninguna pantalla usa emoji de color** (la suite lo controla); en la tabla, `nombre` es el ícono de
  `js/iconos.js` y el resto son glifos de texto. Glifos de texto para que Android no los pinte como emoji de color: ✓
  ✗ (U+2713/U+2717, nunca ✔ ✘) y ▶︎ con U+FE0E. Vocabulario (no agregar otro ícono para lo mismo):

  | Concepto | Ícono | Nombre accesible |
  |---|---|---|
  | Preguntas · Señales · Examen | `preguntas` · `senales` · `examen` | «Preguntas» · «Señales» · «Examen» (palabra visible u oculta) |
  | Catálogo · Estacionar · Juego | `catalogo` · `estacionar` · `juego` | «Catálogo» · «Estacionar» · «Juego» |
  | Empezar / Continuar / Practicar / Seguir | ▶︎ | la palabra visible |
  | Repetir / Reiniciar / Reintentar | ↺ (nunca ↻ ni 🔁); en el juego, `reiniciar` (la misma flecha, de línea) | la palabra visible |
  | Volver / Anterior / ir a la guía | ← | «Volver», «Anterior» (aria-label si va sola), «Guía» |
  | Siguiente / página o paso siguiente | → | «Siguiente», «Página siguiente», «Paso siguiente» |
  | Lado de la maniobra | → / ← (y ⇄ en el botón del juego) | «Derecha» / «Izquierda» |
  | Correcta / incorrecta | ✓ / ✗ | oculto «Correcta:» / «Tu respuesta:» cuando va solo |
  | Marcar para revisar | ⚐ / ⚑ | «Marcar» (con `aria-pressed`) / «Ir a marcada» |
  | Mejor intento de estacionamiento | `trofeo` | oculto «Mejores intentos:» / «Mejor intento:» |
  | Tiempo del simulacro · tendencia | `reloj` · `tendencia` | oculto «Tiempo:» · «Últimos simulacros:» |
  | Pista / consejo · Recomendado | `pista` · `estrella` | «Pista» · «Recomendado» (en la recomendación del resultado, la pista es decorativa) |
  | Información / explicación plegada | ⓘ | «Información» · «Explicación» |
  | Errores frecuentes · Más opciones | `aviso` · ⋯ | «Errores frecuentes» · «Más» + oculto « opciones» |
  | Pantalla completa | ⛶ Ampliar / ✕ | «Ampliar» / oculto «Reducir» (y `title`) |
  | Volante · Teclado | `img/volante-96.png` · `teclado` | oculto «Volante:» · «Teclado» |
  | Juego: niveles · volver a la última parada · horizontal · ajustes | `niveles` · `deshacer` · `horizontal` · `ajustes` | `aria-label` «Niveles», «Volver a la última parada», «Jugar en horizontal», «Ajustes» |
  | Juego: repetición · compartir · meta del nivel | `repeticion` · `compartir` · `objetivo` | la palabra visible (la meta es decorativa) |
  | Juego: «Ver cómo se hace» y controles | `anterior` · `pausa` · `reproducir` · `siguiente`; `girar-izquierda` · `girar-derecha` · `avanzar` · `retroceder` | «Paso anterior», «Pausa», «Paso siguiente»; «Girar a la izquierda», «Adelante»… |
- **Lo legal y el municipio, al mínimo** (27-09-2026): todo vive plegado en "ⓘ Información" del pie
  (aviso de uso educativo y municipio, fuentes, referencias aproximadas del simulador) y solo se ve si
  se toca. No se agregan avisos legales ni del municipio en otras pantallas, ni se trabaja en redacción
  legal o cotejos municipales hasta que haya algo oficial.
- **Medición anónima** (2026-12-10, reemplaza «Sin analítica»): lo único que sale del sitio son los eventos
  anónimos de `js/medicion.js` a PostHog, con aviso y con apagado (ver «Medición anónima»). Nada más manda
  datos a terceros (tampoco el service worker: solo pide al mismo origen). La casilla para apagarla va **a la
  vista en el pie**, fuera de «ⓘ Información» (decisión del 10-12-2026).
- El banco de preguntas es el **oficial de la municipalidad** (`2024 MATERIAL DE ESTUDIO AUTO.docx`):
  no se cambian enunciados, opciones ni respuestas. Las preguntas que el documento repite (8/85, 28/79,
  37/113, 102/104) y las de mismo enunciado con opciones distintas (86/93 y 118/119/120, cada una con su
  respuesta en rojo) **quedan como están** y no se marcan como duplicadas: 133 utilizables. Decisión del
  26-09-2026. Un simulacro toma como máximo una por grupo (`GRUPOS_PREGUNTAS`); la práctica muestra todas.

### Del juego

Registro de decisiones del juego desde el prototipo. Las del 2026-12-10 sobre la integración (medir todo el sitio,
estilo de Vercel, escena del simulador, casilla en el pie) están en «Integración», más arriba.

| Fecha | Decisión | Por qué |
|---|---|---|
| 2026-12-01 | HTML + Canvas 2D + módulos ES, sin dependencias ni compilación. | Carga en segundos con datos móviles y Android de gama media; nada que instalar. |
| 2026-12-01 | Física propia (bicicleta + rectángulos redondeados + bisección), sin motor de física. | Un motor genérico no da radio de giro real ni contacto al milímetro; esto pesa pocos KB. |
| 2026-12-01 | Un toque termina el intento; deshacer vuelve a la última parada. | Precisión por centímetros como en el género, sin obligar a rehacer 6 movimientos. |
| 2026-12-01 | Cámara fija con todo el nivel a la vista. | Se ve la situación entera (sirve para reels) y no marea. |
| 2026-12-01 | Rutas con fragmento (`#/encerrado`). | Funcionan en cualquier hosting estático. |
| 2026-12-01 | Nivel 3 (`cochera`, hoy el 7) = última cochera del pasillo (pared al fondo). | Con lugar para pasarse, el buscador resolvía la cochera en 2 movimientos: no era «muy precisa». |
| 2026-12-01 | **Veredicto del dueño:** dirección con volante arrastrado (queda por defecto); pedal: deslizar está bien, pero se mantienen las dos opciones. | Lo probó en su celular. |
| 2026-12-01 | Juego jugable en horizontal: automático al girar el celular y forzado por CSS como opción. | Pedido del dueño: a mucha gente le resulta más cómodo. El forzado cubre la rotación bloqueada y navegadores internos (Instagram) que quizás no giran. |
| 2026-12-01 | Dentro de Instagram el horizontal se pide con el botón. | El dueño lo probó: el navegador interno de Instagram no gira aunque se acueste el celular; con el botón anduvo. |
| 2026-12-01 | «Ver cómo se hace»: la solución manejada por el motor del juego, no un video grabado. | Pedido del dueño (no le salía el nivel 3). Pesa < 3 KB, sirve en las dos orientaciones, muestra volante y pedal, y no se desincroniza si cambia la física: la suite la repite. |
| 2026-12-01 | Soluciones «para enseñar»: mismo mínimo de movimientos, menos cambios de volante y, si alcanza, solo volante a fondo o derecho. | Las anteriores tenían ajustes de 8 cm (17 tramos en el nivel 3). Ahora son 3, 6 y 8 tramos y el nivel 1 es el estacionamiento en paralelo de manual. |
| 2026-12-01 | El presupuesto de peso se mide comprimido (< 60 KB) en vez de < 120 KB sin comprimir. | Es lo que baja con datos móviles. |
| 2026-12-01 | Ganar con la guía no deja récord; el panel propone repetirlo sin ayuda. | La meta es que aprenda la maniobra. Seguir la guía da siempre el mínimo, así que el récord y el reto se cumplían solos. |
| 2026-12-01 | **Veredicto del dueño:** manejar y estacionar se siente bien en el celular; la pregunta del prototipo queda respondida. | Lo probó en su celular, con el nivel 3 incluido. |
| 2026-12-01 | El nivel 3 (`cochera`) queda como está: es «el difícil». | El dueño no podía solo y con la guía lo pasó: la guía es la salida del que se traba y la dificultad es el gancho de «¿cómo salís de esta?». Se revisa si la medición muestra abandono. |
| 2026-12-01 | **Decisión del dueño:** hosting en Cloudflare y medición con PostHog. La marca «¿Cómo salís?» y el dominio `comosalis.com.ar` **se reemplazaron el 2026-12-09.** | Las opciones y los números están en [`juego/docs/opciones-publicacion.md`](juego/docs/opciones-publicacion.md). Cuentas, compras y publicaciones las hace o autoriza él. |
| 2026-12-01 | El juego vive en `juego/`, repositorio propio, separado de `web/`. **Reemplazada el 2026-12-10 por la integración.** | `web/` estaba publicado y el prototipo no era público. |
| 2026-12-04 | CSP estricta en el sitio publicado (`_headers`), armada con el destino de PostHog. Desde la etapa 6 vale para todo el sitio. | Hace cumplir en el navegador el invariante «lo único que sale a la red es la medición». |
| 2026-12-09 | **Decisión del dueño:** el sitio se llama «Sacá el registro» (`sacaelregistro.com.ar`, más el `.com` redirigido si lo compra). «¿Cómo salís de esta?» queda como nombre del juego y de la serie de reels. | El sitio no es solo el juego: tiene que decir que sirve para practicar el teórico y sacar el registro. |
| 2026-12-09 | La portada del juego sumó el teórico como «Muy pronto» y medía cuántos lo tocaban (`teorico_interes`). **Se quitó el 2026-12-10**, con el estilo del sitio. | Medía la demanda del teórico antes de integrarlo; con el teórico en la barra de secciones dejó de hacer falta. |
| 2026-12-10 | **Pedido del dueño:** el juego con exactamente el estilo del sitio publicado en Vercel (estructura, colores de los dos temas y tipografía) y sin emojis, con íconos de línea. El menú pasa a ser una página del sitio. | El juego es una sección más de «Sacá el registro». |
| 2026-12-10 | La medición del juego pasa a ser la de todo el sitio (`js/medicion.js`): mismo identificador, una sola elección para apagarla y solo desde el sitio publicado (`DESTINO.dominios`). | Etapa 5. Así no se cuentan las vistas previas de Vercel, y quien la apagó en el juego publicado sigue sin contarse en ninguna sección. |
| 2026-12-11 | Siete niveles: entran `vuelta`, `justo`, `porton` y `doble-fila` entre `cuadra` y `encerrado`, de más fácil a más difícil. **Nombres, orden y cuáles quedan son provisorios: decide el dueño.** | Situaciones que no estaban y que se ven en la calle, cada una con un truco distinto. El orden sale de una medición: cuántas veces sale igual la maniobra con errores de centímetros. |
| 2026-12-11 | El nivel se nombra por su `id` en todos lados; el número es solo el lugar en la lista. `#/1`, `#/2` y `#/3` siguen llevando a los tres niveles viejos. | Sumar un nivel en el medio no cambia los links de los reels, los récords ni la medición (los eventos llevan `nivel`, el id; ya no llevan `numero`). |
| 2026-12-11 | Una página por nivel, `/juego/<id>/`, que es la que manda «Compartir» (con `?r=compartido`). No van en el sitemap. | WhatsApp e Instagram no ven lo que va después del `#`: todos los links mostraban la misma imagen. Para un buscador son la misma página. |
| 2026-12-11 | Acostado, el panel de victoria va al costado opuesto al auto, al otro costado o en una franja arriba o abajo con los cuatro botones en fila: donde menos tape el auto y, si empatan, el lugar (`ubicarPanel()`). Mientras una franja está arriba, la píldora del tiempo no se ve. **Falta que el dueño lo vea.** | Al costado ocupa dos tercios de la escena: en «El portón de casa» tapaba el auto entero justo al ganar, también en el horizontal forzado de Instagram. |

### Pendientes del dueño (no resolver por cuenta propia)

- Alias visible del nombre de la app (`nombreApp`) en el catálogo (hoy se busca pero no se muestra).
- Cualquier cambio en los textos de la teoría de estacionamiento.
- **Explicaciones de las preguntas** (etapa 3): el dueño aporta el contenido; se cargan en
  `data/explicaciones.json` por id. No se inventan ni se completan por cuenta propia.
- **Juego:** jugar los cuatro niveles del 2026-12-11 (`vuelta`, `justo`, `porton` y `doble-fila`) y decidir nombres,
  orden y cuáles quedan; probar la cochera sin la guía (dice si la guía enseña la maniobra o solo lleva de la mano) y
  decir si la velocidad máxima y la sensibilidad del volante están bien como vienen. Antes de publicar, mirar el panel
  de victoria acostado en franja, con los cuatro botones en fila (ver «Del juego», 2026-12-11): también en la compu,
  donde «Lugar en la cuadra», «El lugar justo» y el portón pasan a la franja de arriba aunque al costado ya se veía
  el auto.
- **`sacaelregistro.com`:** comprarlo o no (≈ US$11 por año en Cloudflare; es un gasto). Si lo compra, la
  redirección al `.com.ar` está en `PUBLICAR.md`.
- Ver si `@sacaelregistro` está libre en Instagram.
- Abrir `examen-conducir.vercel.app` en un celular que haya usado el teórico viejo y confirmar que llega al dominio
  nuevo con su progreso: es lo único de la mudanza que no se puede comprobar sin un dispositivo real.
- **De la investigación del 2026-12-11** (cada informe termina con sus preguntas). Las que destraban trabajo:
  - en qué municipio y año rindió, qué maniobras le tomaron y cómo fue el teórico (preguntas, tiempo y nota; con la
    nota se corrige `APROBADO_DESDE` en `js/app.js`, que la medición usa provisoriamente en 75 %);
  - si se levanta la espera de «tamaño examen» y del simulacro con nota y tiempo: ya hay reglas oficiales de CABA y de
    la Provincia de Buenos Aires;
  - si lo que se cobre va a llevar preguntas textuales de los bancos oficiales (ninguno trae una licencia que lo cubra
    con certeza) o solo contenido propio;
  - si el juego queda siempre gratis;
  - si ya es monotributista: define cuántos pases por mes hacen falta para empatar.
- **De la revisión del 2026-12-11** (quedaron sin resolver porque cambian el diseño o un tope):
  - el horizontal forzado de un celular de 320 px con poco alto (320 × 480 y 320 × 440, un 16:9 dentro de Instagram):
    el menú del juego todavía se desplaza 174–191 px, con «Volver a vertical» y «Controles y ajustes» fuera de la
    vista hasta desplazarlo, y Ajustes se pasa 25 px de alto y 23–37 px de costado: de «Listo» se ve el 47 % (320 ×
    480) o el 29 % (320 × 440, donde además «Velocidad máxima» pisa «10 km/h»); todo se alcanza arrastrando. Para que
    entre del todo hay que elegir: tarjetas más angostas en el forzado angosto u ocultar la ayuda cuando hay dos
    botones;
  - la práctica del simulador con la letra del celular agrandada: las cuatro marcas de la checklist compacta se pisan
    desde el 130 % y, al 200 %, ensanchan la página (369 px a 360 de ancho y 395 a 390; a 320, con «⛶ Ampliar» en la
    barra de arriba, llega a 350). El arreglo probado (`flex-wrap` en `.sim-checklist` y en `.sim-topbar-acciones`)
    las baja a dos renglones, pero cambia «la fila de cuatro marcas», que controla `test/test-estacionamiento.mjs`, y
    a 320 × 568 con la letra al 130 % la práctica deja de entrar sin desplazar: pasa de 568 px de alto, con las marcas
    pisadas, a 583;
  - parado, el panel de victoria tapa el auto (360 × 740): en «El portón de casa» el 100 %, en «Te taparon» el 69 %,
    en «El lugar justo» el 58 % y en «Lugar en la cuadra» el 42 %. Acostado lo resuelve `ubicarPanel()`, y parado se
    podría medir igual.
    Parados, los paneles del choque y de victoria tapan además la píldora del tiempo;
  - con la letra al 130 % en celulares bajos, el cartel del principio de la cochera, a media altura, deja ver la
    cochera 14 pero tapa hasta un tercio del auto y buena parte de la camioneta; se va con el primer toque. Un cartel
    más compacto con la letra grande sería otro cambio de diseño;
  - con la letra del celular al 200 %: parado en la cochera, el cartel del principio no entra en la escena: a
    320 × 568 sale 52 px arriba y abajo y pierde el primer y el último renglón; a 320 × 640 sale 25 px y esos dos
    renglones se leen, apenas recortados (en lo publicado se perdía el final: tres renglones a 320 × 568 y dos a
    320 × 640). Para que se lea entero hay que elegir: letra del cartel acotada por el alto o cartel desplazable; con
    `max-height: 100%` arrancaría arriba y perdería solo el final. Acostado a 568 × 320 y en el forzado de
    320 × 568, el panel de victoria al costado no entra (el título queda 103–123 px afuera y el rótulo de
    «Siguiente nivel →» se sale de su botón hasta 22 px), igual que en lo publicado: hace falta otro diseño del
    panel acostado con la letra grande, en franja o en la pantalla entera;
  - «Nuevo récord» con el mismo tiempo que «Tu mejor» (pasa desde lo publicado): 12,76 s contra 12,8 guardado da
    «12,8 s · Nuevo récord»; desde 60 s alcanza cualquier mejora dentro del mismo m:ss, y entre 59,95 y 60 s el
    panel y el menú muestran tiempos distintos. El arreglo está probado (`formatoTiempo()` redondea a 0,1 s antes de
    formatear y `registrarResultado()` compara lo que se ve: décimas hasta 60 s, segundos enteros desde ahí, con su
    prueba en `juego/test/test.mjs`), pero cambia qué cuenta como `record` en el evento `nivel_ganado` y suma
    0,2 KB (59,2 de 60). Decidir si entra;
  - en la práctica del teórico, «Siguiente» no atiende los 500 ms después de contestar (`barraDesde`), tampoco con el
    teclado: «1» y enseguida Enter o → no pasan de ítem (en lo publicado sí pasaban). Frena justo a quien se
    saltearía la corrección; si el teclado tiene que pasar, es un cambio chico en `renderPregunta()`;
  - el peso del juego: 59,0 KB comprimido contra el tope de 60 de la suite (decisión del 2026-12-01). Queda 1 KB para
    lo que se sume.

### Para la próxima ronda (conocidos y menores; nada que decidir)

Salieron de la verificación final del 2026-12-11. Son de gravedad baja, pasaban también en lo publicado salvo donde
se aclara, y no se tocaron antes de publicar para no sumar riesgo:

- Doble toque en «Revisar examen» con el botón a media pantalla: el segundo cae en «Ir a pendiente» (o «Ir a
  marcada», «← Volver») y saca de la revisión, sin perder nada. Arreglo: en `renderRevisionEntrega()`, la misma
  guarda en captura de 500 ms sobre la vista (con `dibujadoEn`), que deja de hacer falta en `#confirmar-entrega`.
- Cerrar «ⓘ Información» con un doble toque al fondo de una página: el pie se achica sin `render()` y el segundo
  toque cae en una fila de la portada o en «▶︎ Empezar». Arreglo: anotar cuándo se cierra (evento `toggle`) y frenar
  en captura, 500 ms, los clics fuera de su summary.
- La guía de Estacionar que llega con el hashchange en camino hacia otra dirección de Estacionar (otro tipo o paso)
  todavía la pisa (2 de 51 veces con la CPU 6× más lenta). Arreglo: guardar `location.hash` al crear la vista y
  comparar la dirección entera en `mostrarContenido()`.
- Nuevo desde `bced89f`: una tecla apretada justo cuando una sesión retomada se redibuja sola con contenido corregido
  contesta el ítem rearmado (hacen falta contenido corregido, sesión retomada y teclado). Arreglo: marcar el
  redibujo de `revisarVersion` y de `releerSesion` y no atender atajos en los 500 ms siguientes.
- Service worker, en la transición desde el publicado el 2026-12-10: quien vuelve por el link de un nivel con el
  service worker viejo queda con el `index.html` viejo del juego y los módulos nuevos en la copia; si después abre el
  juego sin red o con la página tardando más de 3,5 s, no arranca hasta que rige el nuevo (al cerrar y abrir el
  navegador). Con el viejo, además, una página de `/juego/` sin copia y lenta recibe la portada del teórico; eso ya
  lo corrige el nuevo. No borrar entera `sacaelregistro-armazon-v1` en el install: rompe el link del nivel en la
  misma transición. La variante que anduvo borra de la copia vieja solo las rutas del `PRECACHE` nuevo.
- «Link copiado» tapa medio rótulo de «Repetición» y «Compartir» durante 2,2 s a 740 × 280, en «Te encerraron» y en la
  cochera; si se gira con el aviso a la vista (esto es nuevo de esta ronda), queda donde iba en la orientación
  anterior (sacar a una función el cálculo de su `bottom` y llamarla también desde `ubicarPanel()`). Si falla el
  portapapeles, el aviso con la URL no se puede copiar (`pointer-events: none`, y se va a los 2,2 s).
- `herramientas/servir.mjs` sin `--publicar` no lleva `/juego` ni `/juego/<nivel>` sin la barra final a la dirección
  con barra, como hace Cloudflare (solo afecta lo que se prueba en la compu).
- `probarApagado` de `test/test-offline.mjs` mira solo el texto del interruptor: una errata que recién falla al
  activarse no la ve ninguna suite. Antes de usarlo, ejecutarlo en un entorno falso con cachés viejas.

### En espera hasta que haya algo oficial del municipio (no trabajar)

- Municipio exacto, umbral de aprobación, tiempo del examen y medidas del práctico (nivel "tamaño examen"). Desde el
  2026-12-11 hay reglas oficiales de CABA y de la Provincia en `docs/investigacion/`; igual no se trabaja hasta que el
  dueño lo diga.
- Las 2 señales ferroviarias del Decreto 196/2025 (P.1-1 y P.24-1).
- Redacción legal detallada del pie.

## Arquitectura

Aplicación estática: HTML, CSS y módulos JavaScript, sin compilación ni dependencias.

- `index.html` — armazón, navegación, pie (el botón de guardar señales, la casilla de la medición anónima y "ⓘ
  Información" plegado, con el aviso del municipio, las fuentes y el detalle de la medición) y carga de recursos.
  Cache-busting `?v=N` (hoy `v=46`, también en `juego/index.html` y `404.html`) en `css/styles.css` y `js/app.js`:
  **subirlo cada vez que cambie el CSS o un JS de entrada**, porque si no el navegador sigue sirviendo la versión
  vieja. `juego/index.html` pide además `css/juego.css` y `js/principal.js` con un `?v` propio cada uno, que se sube
  cuando cambia ese archivo (el del sitio no los renueva). Cada `?v` renueva solo su archivo: los módulos que importa
  `app.js` se piden sin versión y dependen de que se revaliden en cada carga (el `_headers` del sitio publicado
  declara `Cache-Control: public, max-age=0, must-revalidate` para `/js/*`). `python3 -m http.server` no manda ese
  encabezado (`herramientas/servir.mjs` manda `no-store`): al probar en local después de cambiar de rama, recargar
  sin caché, o un submódulo viejo rompe los imports. **Sin código ni estilos en línea** (lo exige la CSP; la suite
  lo controla): en el `<head>`,
  `js/tema-inicial.js` (script clásico, compartido con el juego) aplica el tema guardado antes de pintar, y después de
  `js/app.js`, `js/aviso-carga.js` vigila 12 s: si la app no arrancó (`window.__appLista`), el spinner se reemplaza
  por un aviso con Reintentar. El juego usa el mismo archivo: ahí el spinner está en `#carga`, que
  `juego/js/principal.js` saca entero al arrancar. En el `<head>`: viewport con `viewport-fit=cover`,
  `manifest.webmanifest`, `theme-color` claro (`#fbfaf7`) y oscuro (`#16181b`; `js/tema.js` los pisa con el
  `--superficie` del tema elegido con el botón), `canonical`, Open Graph y `twitter:card` con `img/compartir.png`
  (1200 × 630, URL absoluta), favicon `img/iconos/favicon-32.png` y `apple-touch-icon` de 180. Sin JavaScript, un
  `<noscript>` adentro de `#app` pide activarlo. El título de la pestaña en la portada sale de `data-titulo-pestana`
  de la vista; en una tanda es "Ítem N de T — <práctica>"; en el resto, "<h1> — Sacá el registro".
- `js/iconos.js` — íconos de línea (SVG en línea, mismo trazo, `currentColor`): preguntas, señales, examen,
  catálogo, estacionar, juego, trofeo, reloj, tendencia, estrella, pista, teclado y aviso, más los del juego
  (niveles, deshacer, reiniciar, horizontal, ajustes, repetición, compartir, objetivo, anterior, pausa,
  reproducir, siguiente, girar-izquierda, girar-derecha, avanzar y retroceder). Agregar uno nuevo acá, nunca
  un emoji.
- `js/medicion.js` — medición anónima de todo el sitio, el juego incluido (ver «Medición anónima»):
  `iniciarMedicion()` la arranca una vez por página y los módulos mandan con `medir()`; la casilla del pie la
  maneja `iniciarAvisoMedicion()` de `js/app.js`.
- `fuentes/` — Bricolage Grotesque (SIL OFL, `OFL.txt`), solo para títulos; la precarga `index.html` y
  la guarda el service worker. Tokens `--fuente-titulo` y `--fuente-texto` en `css/styles.css`.
- `sw.js` — service worker propio (ver "Sin conexión: service worker" más abajo). Lo registra
  `registrarServiceWorker()` al final de `js/app.js`, solo en https o en `localhost`.
- `manifest.webmanifest` — app instalable: `name` "Sacá el registro", `short_name` "Registro",
  `lang` es-AR, `start_url` `./#/`, `display` standalone, íconos de `img/iconos/` (192 y 512 `any`, 512
  `maskable`) y accesos directos a `#/examen` y `#/estacionamiento`. Los íconos se generaron fuera del repo
  (Pillow); la suite comprueba que cada PNG declarado mida lo que dice. `robots.txt` y `sitemap.xml` (la portada y `/juego/`)
  acompañan. En la app instalada en iOS el encabezado (y la práctica del simulador, que no lo tiene) deja lugar
  a la barra de estado (`env(safe-area-inset-top)`, que sin `viewport-fit=cover` vale 0). Con `cover`, en
  horizontal el `body` y la pantalla completa del simulador dejan los laterales del notch
  (`safe-area-inset-left/right`); adentro de la pantalla completa los carteles y los controles no los vuelven a
  sumar. La suite lo comprueba; en un iPhone real conviene mirarlo después de tocar estas reglas.
- `css/styles.css` — sistema visual, tokens de tema (`--foco`, `--sim-*`), responsive, teoría y simulador.
- `js/app.js` — vistas principales, router, resultado (errores primero, desglose, "Nuevo examen" / "Otra tanda" / "↺
  Repetir" / "Repasar errores", "Recuperaste X de Y"), catálogo y aviso antes de pisar una sesión a medias.
  «Descartar» (en la tarjeta) y «Descartarlo y empezar» (en el aviso) borran solo la sesión que muestran
  (`sesionVigente()`): si otra pestaña o Atrás la cambió, se vuelve a dibujar la vista o a avisar. Contra el doble
  toque, lo que queda bajo el dedo no atiende el segundo toque: todo el ítem nuevo, 500 ms (opciones, «Siguiente»,
  «←», «Marcar», «Revisar examen», «Salir» y el mapa: en el examen la barra de abajo no se mueve al pasar de ítem y el
  segundo toque salteaba uno o sacaba del examen; es un solo resguardo en la fase de captura de `renderPregunta`; los
  atajos del teclado lo pasan, porque una tecla se aprieta a propósito y la que queda apretada ya la descarta
  `accionDeTecla`), y «Siguiente» recién aparecido en la práctica, 500 ms (`barraDesde`); «Entregar examen» y todo el
  pie (la casilla de la medición, «ⓘ Información» y «Guardar señales sin conexión») después de cambiar de pantalla
  (`dibujadoEn`), 500 ms; «Descartarlo y empezar», 1 s. El quiz vive en `#/continuar` (recargar lo retoma; abre la
  sesión guardada aunque venga de otra pestaña, y `releerSesion()` la vuelve a leer al volver a la página, también con
  Atrás desde el juego. La sesión no usa el evento `storage`: dos pestañas con versiones distintas del banco se
  contestarían sin parar; la casilla de la medición del pie sí lo usa, porque pintarla no guarda nada) y el resultado
  en `#/resultado`, que reemplaza al quiz en el historial (`history.replaceState`). Sin almacenamiento, la sesión y el
  resultado quedan en memoria durante la visita. La portada suma, solo con datos propios, una línea de progreso (mejor
  examen, cuánto queda para repasar, "Último resultado →"). La portada, la teoría y el simulador **no esperan el
  banco**: se dibujan enseguida y, desde la portada, `precargarDatos()` baja los JSON en segundo plano (si fallan, la
  portada sigue igual y la próxima pantalla reintenta). Las demás pantallas muestran «Cargando…» mientras el banco no
  llega y, si falla, `vistaError()`, con su título y «Reintentar». Sin conexión aparece un aviso discreto
  (`.aviso-conexion`, `role="status"`, oculto en el simulador). El pie ofrece "Guardar señales sin conexión (≈ N MB)"
  (`iniciarGuardarSenales`, 0,6 MB en WebP y 1,9 en PNG): solo con el service worker controlando la página, baja las
  137 visibles en el formato que pinta la interfaz (`soportaWebp()`) y cuenta lo que de verdad quedó en la caché.
- `js/ruta.js` — rutas hash con parámetros: `tipo`, `paso`, `sentido` (teoría; ahí `paso` vale solo si es un entero
  de 1 en adelante, como en `pasoPedido()` del simulador: si no, abre el paso guardado o el 1); `ejercicio`, `modo`,
  `sentido`, `iniciar`, `paso` (simulador); `cat`, `q`, `bn`, `pag` (catálogo). `seccionDeQuiz()` marca en la
  navegación la sección de la que salió el quiz.
- `js/progreso.js` — persistencia local versionada. Claves `examen-conducir:sesion-activa`, `:resumen`,
  `:estacionamiento` (migran automáticamente desde las viejas `boceto-ux:*`) y `:ultimo-resultado`
  (`guardarUltimoResultado` / `cargarUltimoResultado`). `sesionSinTerminar()` detecta una sesión a medias y
  `sesionParaContinuar()` elige la guardada (la copia en memoria solo si el último guardado falló); la usan
  `#/continuar`, la tarjeta "Continuá…" y el aviso de sesión pendiente. `resultadoParaMostrar()` aplica el mismo
  criterio al último resultado (portada y `#/resultado`). Con progreso guardado, `pedirPersistencia()` pide una vez
  por visita `navigator.storage.persist()` (también al guardar las señales). El resumen guarda los últimos 10
  simulacros (`tendenciaExamenes`). En estacionamiento, `mejoresPorModo[tipo] = { guiado, libre, libreConAyudas }`
  convive con `mejores` (la mejor nota general, que la portada lee con `mejoresParking()`: solo números y solo de las
  tres maniobras). Lo guardado puede haber llegado en un link `#traspaso=`: `validarQuiz()` descarta la sesión o el
  resultado que no tenga la forma que escribe la app (textos que no son texto, ítems sin opciones, «Salir» fuera de
  `#/`) y lee las marcadas como sí o no. Al sumar un intento o una nota, lo que no es un número cuenta como 0;
  `mejoresParkingPorModo()` lee lo guardado antes como guiado. El tema usa la clave histórica `tema`.
- `js/repaso.js` — historial por ítem (lógica pura), clave `examen-conducir:historial`: vistas, fallos, último fallo y
  última vista por `q001`, `senal:<id>` o `forma:<id>`. Las equivalentes de `GRUPOS_PREGUNTAS` comparten estado.
  Alimenta el fieldset "Qué practicar" (`ENFOQUES`: recomendado, fallos, nuevas, azar) y "Repasar errores (N)". El
  reintento del final de la tanda no recupera el fallo. Sin almacenamiento, al azar. Repetición espaciada con cajas de
  Leitner (`caja` 1-5 y `proxima`, campos agregados sin cambiar la versión 1): al acertar sube de caja y vuelve a
  tocar a los `INTERVALOS_DIAS` 0/1/2/4/7 días **de calendario** (desde las 0:00 locales); al fallar vuelve a la
  caja 1. Una entrada sin caja la deduce (fallada la última vez → 1, acertada → 2). "Recomendado": primero lo fallado
  (caja 1), después **uno y uno** los repasos vencidos de las cajas altas y lo nunca visto (así una pila de vencidos
  no deja afuera lo nuevo), y al final lo que todavía no toca. Una fecha más lejana que la que puede dar su caja (se
  anotó con el reloj del celular adelantado) cuenta como vencida. El examen sigue al azar y solo alimenta el
  historial.
- `data/explicaciones.json` — el porqué de cada respuesta, por id de pregunta (`{ "preguntas": { "q001": "…" } }`),
  aparte del banco oficial para no tocarlo. `sumarExplicaciones()` (`js/data.js`) las copia a cada pregunta al
  cargar y `itemDePregunta()` las pasa a la corrección y la revisión. Si el archivo falta, las preguntas se
  corrigen igual. Las preguntas equivalentes (`GRUPOS_PREGUNTAS`) llevan la misma explicación con su propio id.
- `js/data.js` — carga de JSON y filtros: `preguntasParaExamen`, `preguntasParaPractica`, `esDeLaApp`,
  `senalesTodas`, `buscarSenales` (busca también por `nombreApp`, sin mostrarlo), `categoriasSenales`,
  `rutaImagenWebp` y `rutasParaPrecargar` (al empezar o retomar una sesión se precargan sus imágenes).
- **Contrato WebP de las señales** (lo usan otros grupos): cada imagen visible `img/senales/X.png` tiene al lado
  `img/senales/X.webp`, más liviano. La interfaz pinta `<picture><source type="image/webp" srcset="…X.webp"><img
  src="…X.png">` y `data/senales.json` sigue apuntando a los `.png`. Si una imagen no carga se prueba el PNG y
  después queda un aviso del mismo alto con Reintentar. Los `.webp` (y `img/volante-96.png`, la versión chica
  del volante que usan el encabezado y el HUD) se generan con `node herramientas/convertir_senales_webp.mjs`
  (necesita `cwebp`; el volante, `sips` de macOS): por señal prueba con y sin pérdida y se queda con el más
  liviano, y el resultado es el mismo al volver a correrlo. La suite exige que cada `.webp` exista y pese menos
  que su PNG. Al corregir una señal: reemplazar el PNG, volver a correr la herramienta y subir `VERSION_IMAGENES`
  en `sw.js` (la copia guardada se busca por nombre). `img/volante.png` (512 px) queda solo como fuente.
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
  - `versionDatos()` / `actualizarSesion()`: la sesión guarda el `version` de `preguntas.json` y `senales.json`; al
    continuar con otra versión, los ítems corregidos se rearman y los que ya no están se quitan. En la práctica,
    «Siguiente» va al próximo sin responder (`proximoSinResponder()`), así la pregunta corregida que ya había pasado
    se vuelve a preguntar antes del resultado.
  - `marcarTiempo()` / `textoDuracion()`: el simulacro mide tiempo activo (el resultado muestra el ícono `reloj` y
    "23 min", con "Tiempo:" oculto para lectores de pantalla), sin límite ni cuenta regresiva; el porcentaje va en
    color neutro (no hay umbral oficial confirmado).
  - `accionDeTecla()`: atajos opcionales del quiz (1-4/A-D, Enter, ←/→, M), sin repetición de tecla.
- `data/` — preguntas (135 crudas / 133 utilizables), señales (321 almacenadas / 137 visibles) y
  contenido de estacionamiento. **No se modifica como efecto secundario de otra tarea.**
- `js/estacionamiento/` — física, escenarios, guía, evaluación, dibujo, teoría, simulador y `fotogramas-guia.js`:
  - `config.js`: `CONFIG.fisica.autocentrado = 0` (el volante queda donde se lo deja; se endereza con E / "Recto").
  - `evaluacion.js`: `detectarContacto()` distingue el borde de la zona de práctica (detiene el auto, no cuenta como
    choque) de los obstáculos; `crearRegistroContactos()` cuenta un contacto sostenido una sola vez, dure lo que dure
    (`sostener` renueva la pausa mientras el auto siga apretado), y se reinicia con el intento. El aspecto "Distancia
    a los otros autos" usa `holguraAutos` (solo autos, no el cordón); el criterio "Distancia segura" de la checklist
    sigue exigiendo 0,10 m contra todo. `contarSentido()` cuenta los movimientos (tramos en un mismo sentido, sin el
    avance de aproximación) y la usan el simulador y el autopiloto de pruebas.
  - `escenarios.js`: el paralelo es una calle de una mano (sin línea central). Cada escenario define
    `deVueltaAlCarril`; desde el paso del giro, la guía vuelve atrás (`irAFase`) si el alumno sale a realinearse. El
    aviso de giro a destiempo (`guia.js`) mira dónde empezó el giro (`xGiro`: el punto más adelantado con el volante
    girado dentro del paso, porque los tres giros van marcha atrás) y no por dónde va el auto: en el paralelo, para
    «tarde»; en oblicuo y perpendicular, para «pronto».
  - `simulador.js`: `pasoPedido()` lee `paso=N` (1…n, solo en guiado; fuera de rango se ignora) y el intento arranca
    desde `poseInicialPaso(esc, N)` con la guía en esa fase (`paso=1` es la maniobra completa). El último paso arranca
    ya dentro del espacio: por eso el cierre automático cuenta la parada desde que la persona usa un pedal, freno
    incluido (`usoPedal`). El título dice "· desde el paso N", el intento **no cuenta como mejor nota** y el resultado
    ofrece "↺ Repetir paso N" y "Maniobra completa". "← Guía" de la barra del juego vuelve a la teoría en el paso
    actual (en guiado). En la teoría, "▶︎ Paso N" (`[data-practicar-paso]`) se actualiza con el paso activo y va junto
    a "▶︎ Practicar" entre las flechas (se oculta en el paso 1 y en el último del oblicuo y del perpendicular, donde
    el auto ya arranca estacionado), también a 320 px; con la letra del celular agrandada, lo que no entra baja de
    renglón. Las opciones del selector («Lado» y «Ayuda») van a la par mientras entran y, si no (320 px o la letra
    agrandada), una debajo de la otra.
    Celular en vertical (`CONSULTA_VERTICAL`, la misma consulta que el CSS: `(max-width: 700px) and
    (orientation: portrait)`): coach compacto, checklist en una fila de cuatro marcas, cámara recortada a donde pasa
    algo y el HUD en una franja libre arriba del dibujo (`RESERVA_HUD_REM`), para que la escena y los seis controles
    entren sin desplazar la página; la pantalla completa no cambia (todo va bajo `:not(.sim-fs-activa)`). Resultado:
    "Tu recorrido contra el ideal" (`crearGrabadorRecorrido` de `evaluacion.js`, eje trasero cada 0,1 s, hasta 900
    puntos, sin puntos con el auto quieto; `puntoDeContacto` marca cada contacto con una cruz; `resumenRecorrido` da
    el texto para el lector). Avisos por una región viva (`crearEscritorAnuncios`: dos avisos en la misma vuelta se
    leen los dos) y "↺ Repetir" ignora los clics los primeros `GUARDA_REPETIR_MS` (el Espacio del freno puede seguir
    apretado). `crearMandos(espejo)` traduce izquierda/derecha según el sentido; `duracionCartel(texto)` da a los
    carteles de pantalla completa entre 5 y 12 s según el largo. El cartel del paso reaparece si el auto queda quieto
    fuera del espacio y se puede fijar tocándolo. `presentarChecklist()` muestra 0 de 4 mientras el auto no está
    dentro del espacio (solo presentación). HUD, coach y checklist se refrescan cada 125 ms y solo escriben lo que
    cambió. El resultado muestra "N movimientos · T s · K contactos"; el selector, el ícono `trofeo` y "Guiado ·
    Libre" (oculto «Mejor intento:», `textoMejores`), y con 80 o más en guiado se ofrece "Probalo sin ayuda".
  - `fotogramas-guia.js`: cada fotograma guarda `recorrido`, el eje trasero desde el inicio hasta esa pose; la teoría
    lo dibuja con el token `--sim-guia` (el trazo del paso). `poseInicialPaso(esc, n)` es la pose del paso anterior
    después de frenar hasta quedar quieto (tomar el fotograma con v = 0 dejaba el auto torcido). `poseAlRepetir(esc,
    foto)` hace lo mismo con la foto de "Repetir paso": frena desde 1,4 m/s como mucho y queda justo antes de lo que
    iría a tocar.
  - `teoria.js`: la guía (`data/estacionamiento.json`) que llega con otra sección ya pedida no reescribe la
    dirección: `mostrarContenido()` mira la ruta, como `guardarEnHash()` del catálogo. Si llegaba entre el cambio
    de dirección y su hashchange, el `replaceState` del paso dejaba la página en Estacionar.
  - `dibujo.js`: `pintor.espejo` dibuja la escena invertida con `sentido=izq`; la paleta sale de los tokens `--sim-*`
    (iguales en los dos temas) y los autos se dibujan como en el juego (`dibujarAuto`, `dibujarSilueta`; los
    estacionados toman `COLORES_AJENOS` en orden, solo presentación);
    `devicePixelRatio` con tope 2.
- **Publicación** (etapa 6; paso a paso en [`PUBLICAR.md`](PUBLICAR.md)):
  - `herramientas/encabezados.mjs` — arma el `_headers` de Cloudflare. En todo el sitio: la CSP
    (`default-src 'self'`, scripts y estilos solo de archivos propios, imágenes propias y `data:`, `connect-src` al
    sitio y al destino de la medición, sin marcos, plugins, `<base>` ni envíos de formularios), `nosniff`,
    `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` y `Permissions-Policy` (sin cámara,
    micrófono, ubicación ni pagos). `sw.js` y `manifest.webmanifest` con `no-cache`; `/js/*` con `public, max-age=0,
    must-revalidate`; `/img/*` con `public, max-age=86400, stale-while-revalidate=604800` (un día, sin `immutable`:
    una imagen corregida conserva su nombre). Lo demás, con el de Cloudflare (`public, max-age=0,
    must-revalidate`). **Un solo `Cache-Control` por ruta:** Cloudflare junta con coma los de dos reglas.
    `encabezadosDe()` lo lee como Cloudflare (lo usan `servir.mjs` y las pruebas).
  - `herramientas/preparar-publicacion.mjs` — corre las dos suites y, si pasan, arma `publicar/` con la lista
    cerrada `PUBLICO` (sin pruebas, herramientas, documentos ni `dominio-viejo/`), el `_headers` y la página de cada
    nivel (`juego/<id>/index.html`). Comprueba que esté todo lo que piden las páginas y lo que guarda el service
    worker, y los límites de Cloudflare. Lo de `PUBLICO` se copia tal cual, menos `sw.js`, que sale con la huella de
    su copia. Si una suite falla, dice qué falló.
  - `herramientas/paginas-niveles.mjs` — la página para compartir de cada nivel (`/juego/<id>/`): `juego/index.html`
    con el título, la descripción, la dirección y la imagen de ese nivel. No hay copias en el repositorio: la escribe
    `preparar-publicacion.mjs` y `servir.mjs` la arma en el momento. Si esas etiquetas de `juego/index.html` cambian
    de forma, el armado y la suite fallan en vez de publicar una página con los datos de otra.
  - `wrangler.jsonc` — el Worker `sacaelregistro` (solo archivos estáticos) con `publicar/`, `"404-page"` (no
    «single-page-application»: devolvería la portada con 200 para una imagen que falta, y el service worker la
    guardaría), sin `workers.dev` y con `sacaelregistro.com.ar` y `www`.
  - `404.html` — lo que no existe, con estado 404 y rutas absolutas (se sirve a cualquier profundidad).
  - `herramientas/servir.mjs` — servidor local con los mismos encabezados; arma en el momento `/juego/<id>/`
    (`--publicar`: `publicar/` como Cloudflare).
  - `vercel.json` y `dominio-viejo/` — lo único que queda en `examen-conducir.vercel.app`. El build corre
    `node test/test.mjs` (**si la suite falla, el deploy no se publica**) y publica solo `dominio-viejo/`. Su
    `index.html` traspasa el progreso al dominio nuevo y su `sw.js` apaga el service worker viejo. Todo lo
    demás redirige con 308 a la misma ruta del dominio nuevo; `/`, `/index.html` y `/sw.js` quedan afuera de la
    redirección, porque un navegador nunca sigue una redirección para el service worker.
  - `js/traspaso.js` — recibe el progreso (`#traspaso=…`). Es el primer import de `js/app.js`, antes que `progreso.js`
    y la medición. Guarda solo las claves que no existen y limpia la dirección. La práctica a medias se recibe una
    sola vez (marca `sacaelregistro:sesion-recibida`): al terminarla o descartarla se borra su clave, y la copia del
    dominio viejo la traería de vuelta.
  - Links viejos del juego: `esLinkDelJuego()` (`js/ruta.js`) reconoce `#/cuadra`, `#/encerrado`, `#/cochera`,
    `#/1`…`#/3` (con `/como` o sin) y `?n=…`, y `navegar()` los manda a `juego/` con su `?r=`. Antes de redirigir,
    `navegar()` deja en la pestaña (`sessionStorage`, `estacionar:referente`) la página de la que llegó la visita, sin
    parámetros (vacía si llegó directo). El juego la toma una sola vez como página anterior de su medición, y solo si
    llegó desde el sitio (`referenteDeLlegada()` en `juego/js/principal.js`). Sin eso, PostHog contaba esas llegadas
    como venidas del propio sitio. Límites aceptados: si se recarga el juego de la llegada, vuelve a contar el
    propio sitio (una sesión nueva queda atribuida al sitio); si el juego no llega a arrancar, la clave queda para
    el próximo «Juego» de esa pestaña.
- `herramientas/convertir_senales_webp.mjs` — genera los `.webp` de las señales y el volante chico.
- `herramientas/cargar_explicaciones.mjs` — carga en `data/explicaciones.json` líneas "N: texto" (N = número de la
  pregunta en el DOCX); las equivalentes reciben la misma explicación. La lista para el dueño está en
  `../Explicaciones - lista de preguntas.md` (fuera del repo).
- `test/` — suite completa (`node test/test.mjs`, resultado esperado `Todo OK ✔`): `test.mjs` importa
  `test-estacionamiento.mjs`, `test-decisiones.mjs`, `test-offline.mjs` (service worker, manifest, cabeceras, SEO,
  persistencia, guardar señales), `test-medicion.mjs` (medición anónima) y `test-publicacion.mjs` (sin código en
  línea, `_headers`, lo que se publica, links viejos del juego y la mudanza). Aparte, en Chromium con la CSP puesta:
  `node test/test-navegador.mjs`, que también revisa los celulares chicos (también con las barras del navegador a la
  vista), la letra agrandada y los 44 px para tocar (necesita playwright-core; `--publicar` prueba `publicar/`).
  Después de publicar, contra producción y con `?medicion=prueba`: `node test/test-publicado.mjs` (encabezados, CSP en
  cada pantalla, links de los reels, 404, service worker (si no se activa en 30 s lo marca como falla y sigue; con el
  interruptor publicado comprueba que no quede ninguno), medición y la mudanza de punta a punta).

## Juego de estacionar (`juego/`)

Es el paso 1 del plan del dueño (brief en [`juego/docs/contexto-producto.md`](juego/docs/contexto-producto.md)): un
juego de estacionar por niveles, con vista aérea y situaciones reales al estilo de los reels de «¿cómo salís de
esta?», que se difunde con esos reels. El prototipo tenía que responder **«¿se siente bien manejar y estacionar este
auto en un celular?»**, y el dueño respondió que sí el 2026-12-01, jugando en su teléfono. Cómo está hecho (módulos,
física, niveles, pantallas, controles, interfaz y «Ver cómo se hace») está en [`juego/README.md`](juego/README.md).

- **Probar** (desde `web/`):

  ```bash
  node juego/herramientas/servir.mjs     # el sitio entero en el 8743 (el juego en /juego/), también por Wi-Fi y Tailscale
  node juego/test/test.mjs               # suite base, sin dependencias → «Todo OK (437 pruebas)»
  node juego/test/test-navegador.mjs     # Chromium con celular táctil emulado y la CSP → «Navegador OK (178 pruebas)»
  ```

  - En el celular: el servidor imprime las direcciones de la misma Wi-Fi y de Tailscale; el juego está en
    `/juego/`. Las IP pueden cambiar. `../Probar juego.command` levanta lo mismo con doble clic.
  - Para probarlo **dentro de Instagram**, mandarse el link por mensaje directo y abrirlo ahí.
  - El servidor manda `Cache-Control: no-store`; con `python3 -m http.server` el celular puede quedarse
    con módulos viejos.
  - `test-navegador.mjs` usa `playwright-core` de otra carpeta de esta Mac (ver `RUTAS_PLAYWRIGHT`); si no
    está, se saltea. Con una carpeta como argumento guarda capturas.
- **Al cambiar la geometría de un nivel o sumar uno:** `node juego/herramientas/resolver.mjs <nivel> --rapido` da el
  mínimo de movimientos; se actualiza `par`, `node juego/herramientas/resolver.mjs <nivel> --guardar` guarda la
  solución que muestra «Ver cómo se hace» y `node juego/herramientas/generar-imagenes.mjs` rehace las imágenes para
  compartir (la del juego y la de cada nivel).
- **Invariantes del juego:**
  - Física realista: dirección delantera, radio de giro real, nada de rotar sobre el centro. No volver a un modelo
    arcade.
  - La forma dibujada es la forma que choca; contacto exacto; un toque termina el intento.
  - Cada nivel con su URL (`#/cochera`) y su página para compartir (`/juego/cochera/`), por `id`; reintento
    instantáneo; composición vertical.
  - Todo nivel tiene una solución guardada que gana con el motor del juego (la que muestra «Ver cómo se hace»).
  - Sin dependencias externas; del sitio, solo lo que lista la suite (`DEL_SITIO`); techo ES2020 en `juego/js/`.
  - Lo único que sale a la red es la medición del sitio (`js/medicion.js`): las suites controlan que ningún otro
    módulo use la red.
  - Lo público del juego es `juego/index.html`, `css/`, `js/` e `img/` (en `/juego/`) y la página de cada nivel
    (`/juego/<id>/`, que sale de `juego/index.html`), más lo del sitio que lista la suite; se publica con el sitio
    entero. El `robots.txt` y el sitemap son los del sitio.
  - Nada de código ni estilos en línea en el HTML (`on…=`, `style=`, `<script>` sin `src`): la CSP los bloquea.
- **Ideas anotadas, sin hacer:**
  - Más niveles, con `resolver.mjs` como herramienta de diseño.
  - Niveles «de examen»: las maniobras y medidas por jurisdicción ya están investigadas
    ([informe](docs/investigacion/2026-12-11-examen-practico.md)); falta que el dueño levante la espera.
  - Con la medición: cuántos abren «Ver cómo se hace» en cada nivel (dice qué nivel frustra) y cuántos lo ganan
    después sin la guía (dice si enseña).
  - Dentro de Instagram, que no gira: detectar con el acelerómetro que el jugador acostó el celular y girar solo,
    eligiendo el sentido. Necesita HTTPS (el sitio publicado ya lo tiene) y en iOS pide permiso.
  - Cloudflare Web Analytics, gratis, para ver la velocidad real de carga por país y dispositivo. Su script lo
    inyecta Cloudflare y la CSP lo bloquea: por eso se apagó el 2026-12-10. Para usarlo habría que abrirle la CSP.

## Sin conexión: service worker

`sw.js` (sin dependencias, ES2020) guarda el teórico y el juego para abrirlos sin conexión:

- **Código y datos** (navegación, JS, CSS, JSON): **red primero**. Si la red responde, se usa; si falla o da 5xx,
  se usa la copia (`sacaelregistro-armazon-v<VERSION_ARMAZON>`). Si la página responde antes del tope, llega lo
  último. Con la red más lenta que el tope se ve la versión guardada, y la nueva se instala mientras tanto.
- **La copia es siempre de una sola versión:** se guarda entera al instalar y nada de lo que llega después la toca.
  No hay que versionar nada a mano: `preparar-publicacion.mjs` le pone a `VERSION_ARMAZON` la huella de los archivos
  de `PRECACHE`; si cambió alguno, cambia `sw.js` y el navegador instala la copia nueva (pide con `no-cache`: lo que
  no cambió no se vuelve a bajar).
- **La copia nueva rige cuando se cierran todas las pestañas del sitio.** `sw.js` no llama a `skipWaiting()` a
  propósito: si la versión nueva tomara una visita por la mitad, la página saldría de una y sus módulos de la otra, y
  no arrancaría. Con red no se nota (el código llega de la red). El interruptor de apagado sí lo llama.
- Solo la **navegación** tiene tope (`TOPE_RED_MS` = 3,5 s). Si la página sale de la copia, el resto de esa carga
  también (`cargasDesdeCopia`), porque los imports entre módulos no llevan `?v` y mezclar versiones rompe los exports.
  Una página sin copia da el error de red del navegador, nunca la portada: sus rutas relativas no andan en otra
  carpeta. Dos direcciones no pasan por la red, ni siquiera con conexión: `/juego`, sin la barra final, lleva a
  `/juego/` con su `?r=`, y la página de un nivel (`/juego/cochera/`, con la barra final o sin ella), que no se
  guarda, va directo al nivel adentro del juego (`/juego/?r=…#/cochera`, o con el `#` que traiga), que sí está
  guardado, así que abre también sin conexión. Para el service worker es página de un nivel toda `/juego/<id>` de
  minúsculas, números y guiones menos `css`, `js` e `img` (`PAGINA_DE_NIVEL` y `rutaEnElJuego()`): si no es un
  nivel, abre el menú del juego, y una página de verdad que se sume en `/juego/` tiene que quedar afuera de esa
  expresión. Con el service worker instalado se ve lo mismo que sin él, pero no llega el HTML de la página del nivel
  (sus `og:*`): para revisarlo, `curl` o una ventana privada nueva.
- **Imágenes** (`img/`): **caché primero** (`sacaelregistro-imagenes-v<VERSION_IMAGENES>`). Cada señal queda
  guardada la primera vez que se ve o con "Guardar señales sin conexión" del pie. Si falta la copia se pide con
  `cache: 'no-cache'`: el `_headers` deja `img/` un día (y una semana más de `stale-while-revalidate`) en la caché
  HTTP, y sin eso el service worker nuevo guardaría la imagen vieja aunque se haya subido `VERSION_IMAGENES`.
- Solo GET del mismo origen y sin `Range`. La copia se busca sin `?v`, `#` ni `index.html`, y de las imágenes solo se
  guardan las respuestas 200.
- `PRECACHE` lista lo necesario para abrir sin conexión el teórico y el juego. `test-offline.mjs` la compara con lo
  que referencian `index.html` y `juego/index.html`, el **grafo real de imports** desde sus módulos, los JSON que
  piden y los íconos del manifest: **si se agrega, renombra o quita un módulo de `js/` o de `juego/js/` (o un recurso
  de esas páginas), la suite falla hasta actualizar `PRECACHE`**. Es a propósito.
- Al activarse borra las cachés `sacaelregistro-*` de otras versiones (hasta la etapa 6 eran `examen-conducir-*`: las
  del dominio viejo las borra la mudanza). `VERSION_ARMAZON` no se sube a mano (la huella la pone
  `preparar-publicacion.mjs`), salvo que cambie la forma de guardar; `VERSION_IMAGENES` se sube al corregir una imagen
  con el mismo nombre (a quien ya la tenía guardada le llega al cerrar las pestañas del sitio y volver a entrar).
- En local funciona en `http://localhost:8742`, pero ahí `sw.js` va sin huella y la copia no se renueva sola: para
  probar sin conexión después de un cambio, "Unregister" y "Clear site data" en las herramientas del navegador. Para
  verla como en producción: `preparar-publicacion.mjs` y `node herramientas/servir.mjs --publicar`.

### Interruptor de apagado (emergencia)

Si el service worker publicado causa un problema (por ejemplo, deja a la gente con una versión rota):

1. **Reemplazar** el contenido de `sw.js` (mismo nombre y lugar) por el código de abajo. **No borrar el
   archivo**: un 404 no desinstala nada y deja funcionando el anterior.

   ```js
   'use strict';
   const PREFIJO = 'sacaelregistro-';
   self.addEventListener('install', () => self.skipWaiting());
   self.addEventListener('activate', event => {
     event.waitUntil(caches.keys()
       .then(nombres => Promise.all(nombres.filter(n => n.startsWith(PREFIJO)).map(n => caches.delete(n))))
       .then(() => self.registration.unregister()));
   });
   ```

2. En `js/app.js`, quitar la llamada `registrarServiceWorker();`, casi al final del archivo (la función puede quedar),
   para que la app no lo vuelva a registrar en cada visita. No se recargan las pestañas abiertas a propósito:
   con la app todavía registrando el service worker, eso sería un bucle de recargas.
3. Subir el `?v` de `index.html` (cambió `app.js`) y correr `node test/test.mjs`: `test-offline.mjs` reconoce el
   apagado (sin `PRECACHE` y con `registration.unregister()`) y solo verifica que se active sin esperar, borre las
   cachés del sitio y no intercepte pedidos, así la emergencia no queda frenada por el build.
4. Publicar (`PUBLICAR.md`). En la próxima visita con conexión, el navegador baja el `sw.js` nuevo (se sirve con
   `no-cache`), borra las cachés y se desregistra; desde la navegación siguiente todo se pide a la red. Después,
   `node test/test-publicado.mjs` reconoce el interruptor publicado (sin `PRECACHE` y con `registration.unregister()`)
   y, en vez de esperar al service worker, comprueba que la visita no deje service worker ni cachés del sitio. Con un
   perfil nuevo casi siempre da bien: no demuestra que el apagado le llegue a quien ya lo tenía.

El del dominio viejo ya es este mismo código, con el prefijo `examen-conducir-`: `dominio-viejo/sw.js` (ver
«Publicación» en «Arquitectura»).

Para volver a encenderlo: restaurar `sw.js` desde git (`git show <commit>:sw.js`), volver a poner
`registrarServiceWorker();`, subir `?v` y verificar que la suite pase con las pruebas completas del service worker.

## Medición anónima

Decisión del dueño del 2026-12-10 (etapa 5 de la integración): todo el sitio se mide con PostHog, anónimo,
con aviso y con apagado. El módulo es `js/medicion.js`, el mismo para el teórico y el juego (era el del juego).

- **Cómo:** la API de captura de PostHog con unas líneas propias, sin su librería. El proyecto (región US)
  descarta la IP y borra ciudad, código postal y coordenadas (ver `docs/INFORME.md`, § 21). Una medición
  por página: la arranca `js/app.js` (o `juego/js/principal.js`) con `iniciarMedicion()` y los módulos mandan
  con `medir()`.
- **Identidad:** un número al azar (UUID v7) en `localStorage` (`estacionar:id`) y una sesión que dura hasta
  30 minutos sin eventos (`estacionar:sesion`). La sesión lleva anotados el link por el que llegó la visita (`ref` y
  `utm_*`; uno nuevo reemplaza al anterior) y si es una prueba: así valen en las dos secciones. Eventos anónimos
  (`$process_person_profile: false`), sin el user agent entero y sin los parámetros de la dirección, de la página
  anterior (`$referrer`) ni de la ruta (la búsqueda del catálogo no sale). Un link viejo del juego pasa por la
  portada, que redirige sin medir y le deja al juego la página anterior de verdad en `sessionStorage`
  (`estacionar:referente`, se borra al leerla; ver «Links viejos del juego»).
  Las claves conservan el prefijo del juego publicado: no se pierde el regreso de quien ya jugó.
- **Aviso y apagado:** en el pie, la casilla «Medición anónima de uso, sin datos personales» (oculta hasta que
  arranca la app) y una línea en «ⓘ Información» con el detalle; en el juego, el aviso del menú (en vertical) y la
  casilla de Ajustes («Privacidad»; «Restablecer» no la toca). **Es una sola elección para todo el sitio** (`estacionar:medir`):
  apagarla borra el identificador y la sesión (con su origen y la marca de prueba), y prenderla de nuevo empieza otro
  identificador, también en las páginas que quedaron abiertas. La casilla del pie sigue en el momento a la elección
  hecha en otra pestaña (evento `storage` de `estacionar:medir`, como el tema) y la relee al volver con Atrás desde el
  juego. Se respeta la que alguien apagó en el juego publicado
  antes de la integración (`estacionar:ajustes` con `medir: false`), que pasa a la clave nueva. Para no contarse, el
  dueño la apaga en sus dispositivos.
- **Cuándo no sale nada:** sin la clave (`DESTINO.clave`), con la medición apagada, en la compu, la red de la
  casa o Tailscale, y fuera del sitio publicado (`DESTINO.dominios`: `sacaelregistro.com.ar` con sus
  subdominios y `examen-conducir.vercel.app`; una vista previa de Vercel no cuenta). **Si el sitio se sirve en
  otra dirección, sumarla a `DESTINO.dominios`.** Con `?medicion=prueba` se manda igual y toda la
  visita queda marcada `prueba: true`, también al pasar a la otra sección (PostHog lo filtra de los informes). Toda
  comprobación automática contra el sitio publicado va con `?medicion=prueba`.
- **Eventos.** Todos llevan `ref` y `utm_*` si la visita llegó por el link de un reel, en las dos secciones (para
  contar llegadas por reel: personas o sesiones, no eventos), e `instalada` si se abrió la app instalada. Las
  visitas, las prácticas, el simulador y todos los del juego llevan además `seccion` (`portada`, `preguntas`,
  `senales`, `examen`, `catalogo`, `estacionamiento` o `juego`):
  - `$pageview` por pantalla, con `ruta` (`/preguntas`, `/continuar`, `/resultado`, `/simulador`…). La misma
    ruta seguida no se repite y los pasos de la teoría no cuentan aparte. Desde el 2026-12-11 (pedido del dueño) la
    pantalla también va en `$pathname` y `$current_url` de todos los eventos (`/#/examen`, `/#/catalogo`,
    `/#/resultado`; la portada, `/`; en el juego, `/juego/#/cochera`). Sale del router (la opción `pantalla` de
    `crearMedicion`: en el teórico, la última pantalla medida; en el juego, `nivelDeRuta`), así que una ruta que no
    existe cuenta como la portada o el menú y un link viejo del juego (`#/3`, `?n=3`), como su nivel. Va sin
    parámetros ni lo que no sea una ruta (`rutaDelFragmento()`): antes `$current_url` llevaba el fragmento hasta el
    `?`, `#traspaso=…` incluido, y `$pathname` era `/` en todo el teórico. Lo registrado antes se separa por
    `seccion`, que estuvo siempre. La tanda en curso es `/#/continuar` y su resultado `/#/resultado` en todas las
    secciones: esas dos se separan por `seccion`.
  - **Qué vistas de PostHog separan las pantallas:** la pestaña «Paths» de Web Analytics (vistas y visitantes), los
    insights con desglose o filtro por `$pathname` o `seccion`, el insight «Paths» y el SQL. **No las separan**
    «Entry paths», «End paths», la columna de rebote de «Paths» ni «Page reports»: PostHog las arma con la dirección
    cortada en el `#` (`path($current_url)`), así que ahí el teórico entero sigue siendo `/`, y el rebote de `/`
    junta todas sus sesiones (no es el de la portada). Separarlas ahí pediría rutas reales en lugar de `#/…`: lo
    decide el dueño. Por qué sección entra la gente (PostHog → SQL; para la pantalla exacta, `$pathname` en lugar
    de `seccion`):

    ```sql
    SELECT entrada, count() AS sesiones
    FROM (
      SELECT properties.$session_id AS sesion, argMin(properties.seccion, timestamp) AS entrada
      FROM events
      WHERE event = '$pageview' AND timestamp > now() - INTERVAL 30 DAY
        AND properties.prueba IS NULL AND coalesce(properties.ref, '') != 'prueba'
      GROUP BY sesion
    )
    GROUP BY entrada
    ORDER BY sesiones DESC
    ```

  - `practica_iniciada` y `practica_terminada`, con `tipo` (`preguntas`, `senales`, `examen` o `errores`),
    `correccion`, `enfoque`, `modo`, `bn` e `items`. Al terminar suman `correctas`, `porcentaje`,
    `sin_responder` y, en el examen, `segundos`.
  - `pregunta_respondida` (desde el 2026-12-11, pedido del dueño), una por ítem de la tanda: la primera opción que
    se elige (en el examen se puede cambiar hasta entregar; lo final va en `examen_terminado`). Lleva lo de la
    práctica, `item` (la clave del ítem: `q001`, `senal:<id>` o `forma:<id>`), `correcta`, `posicion` y
    `reintento` si es uno que volvió al final de la tanda. Ni el texto ni la opción elegida. Las preguntas
    equivalentes (las parejas de `GRUPOS_PREGUNTAS`, en `js/quiz.js`) comparten `item`, como en el historial.
  - `examen_empezado` y `examen_terminado` (desde el 2026-12-11), solo del examen completo y además de los de
    práctica: lo de la práctica, `items` y, al empezar, `mezclado` (señales entreveradas con las preguntas); al
    terminar, `correctas`, `puntaje` (el porcentaje de la pantalla),
    `aprobado`, `aprobado_desde`, `sin_responder` y `segundos`. **`aprobado` es provisorio:** la pantalla no da un
    umbral (depende del municipio) y la medición usa 75 %, el de la Provincia de Buenos Aires (30 de 40), hasta
    que el dueño diga el suyo (`APROBADO_DESDE` en `js/app.js`; cada evento lleva el que usó, en `aprobado_desde`).
  - `simulador_terminado`, una vez por intento: `maniobra`, `modo`, `ayudas`, `nota`, `movimientos`,
    `segundos`, `contactos`, `desde_paso` y `sentido`.
  - `senales_guardadas` (guardar sin conexión) y `app_instalada`, sin sección: se hacen desde cualquier pantalla.
  - Los del juego. Lo pide su brief: llegadas (y desde qué reel), niveles jugados y regreso. El nivel va en `nivel`,
    por su id. Lo registrado antes de publicar los siete niveles trae también `numero`, con la lista vieja (1 cuadra,
    2 encerrado, 3 cochera): no filtrar por él.
    - `$pageview` al cargar, con `nivel_inicial` y `orientacion`.
    - `nivel_abierto`, con `desde`: `link`, `menu`, `siguiente` o `navegacion`.
    - `nivel_ganado`, con movimientos, segundos, intentos, toques, `con_guia` y `record`.
    - `demostracion_abierta`, con `desde`: `link`, `boton`, `toque` o `victoria`.
    - `guia_iniciada`, con hasta dónde había llegado la demostración, en porcentaje (saltar pasos la adelanta y
      repetirla la vuelve a 0).
    - `compartido`, con `ganado` y `via` (`nativo` o `portapapeles`): uno cada vez que se comparte o se copia el
      link (cerrar la hoja de compartir sin elegir no cuenta). «Compartir» atiende un toque por segundo: un doble
      toque cuenta uno. Lo registrado antes de publicar ese arreglo (2026-12-11) puede traer pares a menos de 1 s en
      el mismo usuario.
- **Pruebas:** `test/test-medicion.mjs` (dentro de `node test/test.mjs`) y las del juego. En el navegador,
  `window.__medicion.eventos` lista lo registrado en la página (los últimos 200, solo lectura); en el juego,
  `window.__juego.eventos` y `window.__juego.medicionActiva`.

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
- En guiado, "Repetir paso" restaura el snapshot de la fase actual, no toda la maniobra, y el auto vuelve quieto. Si
  la guía vuelve atrás, los snapshots de los pasos posteriores se descartan y se toman de nuevo al llegar.
- El autopiloto de pruebas completa las tres maniobras a dos velocidades sin colisiones.
- El sentido invertido (`sentido=izq`) es **solo presentación**: física, escenarios, guía y evaluación no cambian.
  Los enlaces entre guía y práctica conservan el sentido.
- Deep links reproducibles; tema claro/oscuro; responsive; táctil cómodo; teclado, ARIA, foco y
  `prefers-reduced-motion` (estas últimas condiciones se revisan además a mano). Con `prefers-reduced-motion`, el
  bloque general de `css/styles.css` deja las transiciones en `0s`, no en `.01ms`. Como el valor inicial de
  `transition-property` es `all`, con `.01ms` cada cambio de tamaño arrancaba una transición y lo que se medía en ese
  momento daba el tamaño viejo (el lienzo del juego quedaba estirado al girar). La suite de navegador del juego lo
  prueba.
- No cambiar respuestas, preguntas, señales ni atribuciones como efecto secundario de un cambio visual.
- No presentar la técnica de estacionamiento como norma universal: depende del vehículo, el espacio y la jurisdicción.
- Ejecutar la suite completa tras tocar rutas, contenido, física, escenarios, guía, evaluación, teoría o simulador.
- Los del juego están en «Juego de estacionar».

### Reglas que la suite hace cumplir

- **Sintaxis ES2020 como techo**: nada de `??=`, `||=` ni `&&=` en `js/` (un solo módulo con sintaxis ES2021 deja sin
  cargar toda la app en navegadores viejos). `??` y `?.` sí se permiten. En `js/estacionamiento/` tampoco métodos
  posteriores a ES2020 (`.at()`, `.replaceAll()`, `.findLast()`, `Object.hasOwn()`, `structuredClone()`): por un
  `.at()`, el simulador no abría en iOS 14.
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
- **Módulos que cargan**: cada archivo de `js/` pasa por `node --check` (una declaración repetida en un módulo
  ES deja sin cargar toda la app).
- **`PRECACHE` completa** (ver "Sin conexión: service worker") y `sw.js` sin `skipWaiting()` y sin sintaxis ni métodos
  posteriores a ES2020.
- **Tema oscuro**: los dos bloques oscuros de `styles.css` (el del sistema y el del botón) siguen separados por
  decisión documentada, y la suite exige que declaren las mismas variables con los mismos valores.
- **WebP**: cada señal visible tiene su `.webp` más liviano que el PNG.
- **Medición**: solo `js/medicion.js` tiene direcciones de otros servidores o vías para mandar datos (en `js/`
  y en `juego/js/`); los eventos no llevan preguntas, respuestas ni textos; el aviso del pie (a la vista, fuera
  de «Información») y el apagado compartido con el juego siguen en su lugar.
- **CSP** (`test-publicacion.mjs`): ninguna página tiene `<script>` sin `src`, `<style>`, `style=`, `on…=` ni
  `javascript:`; el HTML que arman los módulos (de `js/` y `juego/js/`) tampoco, ni `eval`, `new Function` u hojas de
  estilo armadas en el momento; cada `<form>` frena el envío (`form-action 'none'`). Un ancho o un color que
  dependa de un dato va por CSSOM (`el.style.width = …`), que la CSP permite.
- **Publicación** (`test-publicacion.mjs`): `_headers` dentro de los límites de Cloudflare y con un solo
  `Cache-Control` por ruta; lo que piden las páginas y lo que guarda el service worker se publica, y nada de
  pruebas, herramientas ni documentos; `wrangler.jsonc` con `"404-page"`, sin `workers.dev` y con el dominio;
  `vercel.json` que solo publica `dominio-viejo/` y no redirige `/`, `/index.html` ni `/sw.js`; la mudanza
  (traspaso con su tope de 1 MB, apagado del service worker viejo) y los links viejos del juego.

### Chequeos manuales antes de publicar

- Simulador, después de ⇄: **Izq. gira a la izquierda en pantalla y el HUD dice izquierda** (y lo mismo con Der.),
  con teclado y con los botones táctiles.
- Pantalla completa en el celular: escena, controles en las esquinas, ↺, ✕ y cartel del paso; sin ⇄.
- Tema claro y oscuro de la escena; foco visible; quiz en celular con la barra de acción fija.
- Simulador en un celular en vertical (360 × 640): escena y seis controles sin desplazar la página, en las tres
  maniobras (el alto se estimó sin navegador: perpendicular ≈ 560 px, oblicuo ≈ 528, paralelo ≈ 469).
- Sin conexión, en un navegador real: abrir una vez con conexión, cortar la red (modo avión o DevTools) y recargar
  portada, práctica, teoría, simulador y el juego (`/juego/`, aunque no se haya abierto antes); "Guardar señales sin
  conexión" y el aviso "Sin conexión".
- Medición, en el sitio publicado y con `?medicion=prueba`: la visita aparece en PostHog (Live) marcada como
  prueba y la casilla del pie la apaga (también en el juego).
- Después de publicar: las comprobaciones de `PUBLICAR.md` (encabezados, 404, links de los reels y la mudanza
  desde el dominio viejo).

## Ejecutar y desplegar

```bash
python3 -m http.server 8742 --directory .
node test/test.mjs
node juego/test/test.mjs
```

No usar `file://` (la carga de JSON no es portable). Para probar con los encabezados del sitio publicado (la CSP
incluida), `node herramientas/servir.mjs 8744`.

**Desde la etapa 6** (publicada el 2026-12-10): el sitio se publica en Cloudflare con `node herramientas/preparar-publicacion.mjs`
y `npx wrangler@4 deploy`, siempre con el OK del dueño ([`PUBLICAR.md`](PUBLICAR.md)). Un push a `main` solo
publica `dominio-viejo/` en `examen-conducir.vercel.app` (el build corre la suite y un fallo lo frena); una rama
pusheada genera un preview de lo mismo. Nunca `--force` ni sincronizaciones destructivas.
