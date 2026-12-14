# Sacá el registro

Web gratuita para preparar el examen de conducir en la Argentina: practicá el **teórico** (preguntas, señales y un
examen completo), aprendé a **estacionar** con una guía paso a paso y un simulador, y jugá a **«¿Cómo salís de
esta?»**, un juego de estacionar con situaciones reales y un auto que dobla como uno de verdad.

**Sitio en vivo:** <https://sacaelregistro.com.ar> (el juego, en <https://sacaelregistro.com.ar/juego/>)

<p>
  <img src="docs/capturas/portada.jpg" alt="Portada en el celular: preguntas, señales, examen, estacionar, juego y catálogo" width="200">
  <img src="docs/capturas/simulador.jpg" alt="Simulador de estacionamiento en paralelo con el paso guiado y los controles" width="200">
  <img src="docs/capturas/juego.jpg" alt="Menú del juego ¿Cómo salís de esta? con los niveles" width="200">
  <img src="docs/capturas/juego-nivel.jpg" alt="Nivel «La última cochera» del juego, con volante y pedal táctiles" width="200">
</p>

## Qué tiene

- **Preguntas y señales:** 133 preguntas del material de estudio oficial de un municipio y 137 señales de tránsito,
  con corrección al toque, repaso de errores y repetición espaciada (cajas de Leitner).
- **Examen completo:** 50 preguntas y 20 señales, con mapa, marcadas y revisión antes de entregar.
- **Estacionar:** paralelo, oblicuo y perpendicular, con 14 pasos de teoría cuyos dibujos salen del propio
  simulador, y práctica guiada o libre con checklist y evaluación.
- **Juego «¿Cómo salís de esta?»:** siete niveles con física de dirección real (modelo de bicicleta, radio de giro
  verdadero, choque al centímetro) y «Ver cómo se hace», que maneja la solución con el mismo motor del juego.
- **Pensada para el celular:** funciona sin conexión (service worker propio), se instala como app, tiene tema claro
  y oscuro, y se puede usar con teclado y lector de pantalla.
- **Liviana y sin dependencias:** HTML, CSS y módulos de JavaScript, sin compilación ni librerías. El juego pesa
  ≈ 59 KB comprimido.
- **Privacidad:** el progreso se guarda solo en el navegador. Lo único que sale del sitio es una medición anónima
  de uso (PostHog, sin datos personales) que se apaga con una casilla en el pie. La CSP lo hace cumplir.

## Probarla en tu compu

Hace falta [Node.js](https://nodejs.org) 20 o más nuevo; no hay nada más que instalar:

```bash
git clone https://github.com/zanty2/examen-conducir.git
cd examen-conducir
node herramientas/servir.mjs 8744    # abrí http://localhost:8744 (el juego, en /juego/)
node test/test.mjs                   # suite del teórico → «Todo OK ✔»
node juego/test/test.mjs             # suite del juego
```

## Contribuir

Los reportes de errores y las ideas son bienvenidos en [Issues](https://github.com/zanty2/examen-conducir/issues).
Antes de mandar un cambio, leé [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licencia

El código está bajo la [licencia MIT](LICENSE). El contenido de terceros no: el banco de preguntas, las imágenes de
las señales y la tipografía tienen sus propias condiciones (ver [`LICENSE`](LICENSE)).

## In English

**Sacá el registro** ("Get your licence") is a free, mobile-first web app to prepare for the Argentine driving
test: a theory quiz with spaced repetition (133 official questions, 137 road signs, full mock exam), a step-by-step
parking guide with a 2D simulator, and **«¿Cómo salís de esta?»**, a parking puzzle game with realistic
car physics. It is plain HTML, CSS and ES modules, with no build step and no dependencies, works offline as an
installable PWA, ships under a strict CSP, and has its own test suites (`node test/test.mjs`,
`node juego/test/test.mjs`). Live at <https://sacaelregistro.com.ar>. Code under the MIT licence; third-party
content keeps its own terms.

---

## Detalles técnicos

Lo que sigue es la documentación para trabajar en el código. Las decisiones del proyecto y la arquitectura completa
están en [`CLAUDE.md`](CLAUDE.md); la publicación, en [`PUBLICAR.md`](PUBLICAR.md).

**Producción:** <https://sacaelregistro.com.ar> (Cloudflare, desde el 2026-12-10), con el teórico en `/` y el juego
en `/juego/`. <https://examen-conducir.vercel.app> quedó para la mudanza: lleva a cada uno al dominio nuevo con su
progreso.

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
  con coach, checklist y evaluación. Cada paso de la teoría se puede practicar suelto.
- **Sin conexión:** app instalable (`manifest.webmanifest`, íconos en `img/iconos/`) con un service
  worker propio (`sw.js`) que guarda el teórico y el juego, prioriza la red para el código y los datos y
  guarda las imágenes a medida que se ven. El pie ofrece guardar de una vez las 137 señales.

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
- `#/simulador?ejercicio=paralelo&modo=guiado&sentido=der&iniciar=1&paso=3` — práctica. `ejercicio`:
  `paralelo` | `oblicuo` | `perpendicular`; `modo`: `guiado` | `libre`; `sentido`: `der` | `izq`
  (escena espejada); `iniciar=1` salta el selector; `paso=N` (solo en guiado, 1…6 en el paralelo y 1…4 en
  los otros) arranca desde la pose con la que empieza ese paso. Ese intento no cuenta como mejor nota;
  `paso=1` o un número fuera de rango practican la maniobra completa. Lo usa "▶︎ Paso N" de la teoría.
- `/juego/#/cochera` (o el `id` de otro nivel; con `/como`, «Ver cómo se hace») — el juego. `/juego/cochera/` es la
  misma página con el título y la imagen de ese nivel, para compartirla: al abrirla queda `/juego/#/cochera`.
  Los links de cuando el juego ocupaba la raíz (`/?r=reel03#/cochera`, `#/3`, `?n=3`) llevan ahí con su `?r=`.
- `/?r=examen-conducir#traspaso=…` — llegada desde el dominio viejo: `js/traspaso.js` guarda el progreso que trae
  (sin pisar el de acá; la práctica a medias, una sola vez) y deja la ruta original.

## Módulos

- `js/app.js` — vistas, router, resultado y catálogo; `js/ruta.js` — rutas hash con parámetros.
- `js/medicion.js` — medición anónima de todo el sitio (el juego incluido) con PostHog, con el aviso y la
  casilla para apagarla en el pie; detalle en `CLAUDE.md`, «Medición anónima».
- `js/progreso.js` — progreso local versionado (claves `examen-conducir:*`, con migración
  automática desde el prototipo), detección de sesiones a medias y último resultado.
- `js/data.js` — carga y filtros (`preguntasParaExamen`, `senalesTodas`, `buscarSenales`, …),
  `rutaImagenWebp` y `rutasParaPrecargar` (al empezar o retomar una sesión se precargan sus imágenes).
- `js/quiz.js` — lógica pura de práctica y examen: opciones barajadas con referenciales fijas (`OPCION_REFERENCIAL`,
  `presentarOpcion`), distractores de la misma familia, `GRUPOS_PREGUNTAS` (una por grupo en el examen),
  `armarExamenCompleto`, `nuevaTanda`, `rearmarItems`, `desgloseResultado`, `relanzarFallado` (lo fallado vuelve al
  final de la práctica) y `actualizarSesion`: una sesión guardada lleva la versión del contenido (el campo `version`
  de `preguntas.json` y `senales.json`); si al continuar no coincide, los ítems corregidos se arman de nuevo sin
  respuesta (y `proximoSinResponder()` vuelve a ellos antes del resultado) y los que ya no están se quitan. Al
  corregir una respuesta o una señal, subir ese `version`.
- `js/repaso.js` — historial por ítem (`examen-conducir:historial`: vistas, fallos, último fallo y
  última vista por `q001`, `senal:<id>` o `forma:<id>`; las preguntas equivalentes comparten estado)
  y "Qué practicar": recomendado, solo las falladas, nunca vistas o al azar. Sin almacenamiento, al azar.
  El reintento del final de la tanda no recupera el fallo: lo pendiente se resuelve en otra tanda.
  Repetición espaciada con cajas de Leitner (0/1/2/4/7 días de calendario; al fallar, vuelve a la caja 1).
  "Recomendado" trae primero lo fallado y después, uno y uno, los repasos vencidos y lo nunca visto; al
  final, lo que todavía no toca. Con progreso guardado se pide almacenamiento persistente (`pedirPersistencia`).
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
    junto a `mejores`); el selector muestra el ícono `trofeo` y "Guiado · Libre" (oculto «Mejor intento:») y con
    80 o más en guiado el resultado ofrece "Probalo sin ayuda";
  - HUD, coach y checklist se refrescan a ~8 Hz y solo escriben lo que cambió; el lienzo usa
    `devicePixelRatio` con tope 2;
  - el stepper de la teoría hace un solo anuncio por cambio de paso.

  Desde la etapa 4:
  - cada fotograma de la teoría dibuja el recorrido del eje trasero hasta ese paso (`recorrido` en
    `fotogramas-guia.js`, color `--sim-guia`), y el resultado del simulador muestra tu recorrido contra el
    ideal, con una cruz en cada contacto (`crearGrabadorRecorrido`, `resumenRecorrido`);
  - "▶︎ Paso N" (teoría) y "← Guía" del juego, que en guiado cae en el paso actual, con `poseInicialPaso`;
  - en el celular en vertical (`CONSULTA_VERTICAL`) la escena y los seis controles entran sin desplazar
    la página: coach compacto, checklist en una fila y el HUD en una franja arriba del dibujo. La pantalla
    completa no cambia;
  - los avisos se anuncian por una región viva (`crearEscritorAnuncios`) y el Espacio sostenido no reinicia
    el resultado (`GUARDA_REPETIR_MS`).
- `js/dom.js`, `js/tema.js` — utilidades de DOM y tema claro/oscuro.
- `sw.js` — service worker: red primero (con tope de 3,5 s solo para la página) para navegación, JS, CSS y
  JSON; caché primero para `img/`. `PRECACHE` tiene que coincidir con lo que cargan el teórico y el juego
  (la suite lo comprueba). Al publicar, la herramienta le pone a `sw.js` la huella de esos archivos: si
  cambió alguno, la copia se renueva entera, y rige al cerrar las pestañas del sitio. El interruptor de
  apagado de emergencia está en [`CLAUDE.md`](CLAUDE.md).
- `herramientas/convertir_senales_webp.mjs` — regenera los `.webp` de las señales (necesita `cwebp`) y el
  volante de 96 px (`sips`, macOS).

## Ejecutar en local

```bash
python3 -m http.server 8742 --directory .
```

Abrir <http://localhost:8742>. No usar `file://`: la aplicación carga JSON. Al cambiar el CSS o un JS de entrada,
subir el `?v=N` de `index.html` (hoy `v=46`, el mismo que piden `juego/index.html` y `404.html`). El `?v` no alcanza a
los módulos que importa `js/app.js` (se piden sin versión): en producción los revalida el `Cache-Control` del
`_headers`, pero este servidor no lo manda, así que después de cambiar de rama hay que recargar sin caché
(Cmd+Shift+R) o el navegador puede mezclar módulos viejos y nuevos. En `localhost` el service worker también se
registra: si algo parece viejo, en las herramientas del navegador (Application) usar "Unregister" y "Clear site data".

Para regenerar las imágenes WebP después de cambiar un PNG de señal:

```bash
node herramientas/convertir_senales_webp.mjs
```

Si la imagen corregida conserva su nombre, subir también `VERSION_IMAGENES` en `sw.js`.

Para probar con los encabezados del sitio publicado, la CSP incluida (lo que la CSP frenaría se ve en la consola):

```bash
node herramientas/servir.mjs 8744              # la carpeta, sin caché
node herramientas/servir.mjs 8744 --publicar   # publicar/ como Cloudflare (404 incluido)
```

## Pruebas

```bash
node test/test.mjs
```

Resultado esperado: `Todo OK ✔`. Cubre integridad de datos, ítems y distractores, opciones barajadas, ausencia de
notas y fuentes en la interfaz, examen (50 + 20, una pregunta por grupo repetido), nueva tanda y repetición, sesiones
y resultado, búsqueda del catálogo, rutas, física, escenarios, autopiloto a dos velocidades, los 14 fotogramas de
teoría, mandos y variante espejada, contraste de la escena en los dos temas y evaluación, historial y "Qué practicar",
relanzamiento de lo fallado, versión de la sesión, guía que vuelve atrás, mejores por modo y tamaño mínimo de las
etiquetas del simulador (.75rem). Desde la etapa 4 también: WebP, imagen de la señal (lugar, precarga y reintento),
cajas de repetición espaciada con reloj simulado, bordes de los controles y barras fijas, practicar y repetir un paso,
aviso del punto de giro, recorrido del intento, simulador en vertical, y en `test/test-offline.mjs` el service worker
(lista de precarga contra el grafo de imports y estrategias simuladas con caché, red y reloj falsos), el manifest y
sus íconos, las cabeceras del `_headers`, Open Graph, `robots.txt` y `sitemap.xml`. En `test/test-medicion.mjs`, la
medición anónima: el módulo, el apagado compartido con el juego, que solo `js/medicion.js` hable con otro servidor, el
aviso del pie y dónde se mide. En `test/test-publicacion.mjs` (etapa 6): que no haya código ni estilos en línea (lo
exige la CSP), el `_headers`, lo que se publica, `wrangler.jsonc`, la página 404, los links viejos del juego y la
mudanza desde `examen-conducir.vercel.app` (traspaso del progreso y apagado del service worker viejo). Además:

- rechaza `??=`, `||=` y `&&=` en `js/` (el techo de sintaxis es ES2020) y, en `js/estacionamiento/`, los métodos
  posteriores a ES2020 (`.at()` y otros), y compila cada módulo con `node --check`;
- exige que los dos bloques del tema oscuro de `styles.css` declaren las mismas variables con los mismos valores;
- compara el contenido visible (respuestas correctas y nombres de señales) contra la huella de
  `test/huella-contenido.json` y comprueba las decisiones del dueño verificables sin navegador;
  la huella se regenera solo a propósito, con aprobación del dueño.

El juego tiene su propia suite, también sin dependencias: `node juego/test/test.mjs` (resultado esperado
`Todo OK (437 pruebas)`). Qué cubre está en [`juego/README.md`](juego/README.md).

En un navegador de verdad (Chromium sin ventana, con playwright-core y la CSP puesta), sin que nada salga de la compu:

```bash
node test/test-navegador.mjs              # sitio: CSP, teoría y simulador, links viejos del juego, página por nivel
                                          # y «Compartir», reel de origen,
                                          # sin conexión, traspaso, aviso de carga, celulares chicos y letra agrandada,
                                          # y lo que pasa entre pantallas (otra pestaña, banco lento, doble toque,
                                          # tema y medición elegidos en otra pestaña)
node test/test-navegador.mjs --publicar   # lo mismo sobre publicar/, más la 404
node juego/test/test-navegador.mjs        # el juego
```

Después de cada publicación, contra producción (con `?medicion=prueba` y un perfil de Chromium nuevo):
`node test/test-publicado.mjs`. Revisa encabezados, la CSP en cada pantalla, los links de los reels, la 404, el
service worker, la medición y la mudanza desde `examen-conducir.vercel.app` de punta a punta.

Responsive, tacto, foco y lectores de pantalla se revisan además a mano. Chequeo manual del
simulador: después de ⇄, "Izq." gira a la izquierda en pantalla y el HUD dice izquierda.

## Despliegue

**Desde la etapa 6** (publicada el 2026-12-10; paso a paso, orden y comprobaciones en [`PUBLICAR.md`](PUBLICAR.md);
siempre con el OK del dueño):

```bash
node herramientas/preparar-publicacion.mjs   # corre las suites y arma publicar/ con el _headers
npx wrangler@4 deploy                        # publica en sacaelregistro.com.ar (Cloudflare)
node test/test-publicado.mjs                 # comprueba producción
```

El `_headers` (de `herramientas/encabezados.mjs`) lleva la CSP, `nosniff`, `Referrer-Policy`,
`X-Frame-Options: DENY`, `Permissions-Policy`, `no-cache` para `sw.js` y el manifest, revalidación para `/js/*` y un
día de caché (más una semana de `stale-while-revalidate`) para `/img/*`.

Un push a `main` dispara Vercel, que desde la etapa 6 solo publica `dominio-viejo/` en `examen-conducir.vercel.app`:
la página que traspasa el progreso al dominio nuevo y el service worker que apaga el viejo; el resto redirige
(`vercel.json`). El build corre `node test/test.mjs`: si la suite falla, no se publica. El paquete `../web-examen-conducir.zip` es solo una copia alternativa
del sitio (no se usa para publicar).

## Documentación

- [`CLAUDE.md`](CLAUDE.md) — la guía única del sitio y del juego: reglas de trabajo, decisiones del dueño, pendientes,
  arquitectura e invariantes.
- [`PUBLICAR.md`](PUBLICAR.md) — cómo se publica el sitio y cómo se muda el dominio viejo (la única guía de publicación).
- [`juego/README.md`](juego/README.md) — cómo está hecho el juego: módulos, física, niveles, pantallas, controles y
  «Ver cómo se hace».
- [`juego/docs/contexto-producto.md`](juego/docs/contexto-producto.md) — el brief del dueño con el que arrancó el juego.
- [`juego/docs/plan-integracion.md`](juego/docs/plan-integracion.md) — el plan de la integración del teórico y el
  juego (cumplido el 2026-12-10); [`juego/docs/opciones-publicacion.md`](juego/docs/opciones-publicacion.md), las
  opciones de nombre, dominio, hosting y medición.
- [`docs/REDISENO_UX_2026-08-25_AL_27.md`](docs/REDISENO_UX_2026-08-25_AL_27.md) — cronología del rediseño UX.
- [`docs/INFORME.md`](docs/INFORME.md) — fuentes, licencias e historia del proyecto (el juego, en § 21).
- [`docs/investigacion/`](docs/investigacion/) — lo que el brief dejó abierto, investigado el 2026-12-11: el examen
  práctico, los bancos del teórico, cómo se cobra un juego web y el teórico pago.
