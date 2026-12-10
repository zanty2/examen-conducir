# Juego de estacionar — guía para Claude Code

> **Desde el 2026-12-10 el juego vive acá, en `web/juego/`**, como sección `/juego/` del sitio «Sacá el
> registro» (rama `integracion` de `web/`). La carpeta `../../juego/` quedó como historia (commit `6e3a1f1`):
> no se edita. Los comandos de este archivo se corren desde `web/juego/`. La publicación pasa a ser la del
> sitio entero (ver `../CLAUDE.md`); el plan está en [`docs/plan-integracion.md`](docs/plan-integracion.md).

Prototipo web del juego de estacionar por niveles: vista aérea, el auto lo maneja el jugador,
situaciones reales al estilo de los reels de «¿cómo salís de esta?». Es el **paso 1** del plan del
dueño. El brief completo, con el análisis de mercado y el orden de pasos, está en
[`docs/contexto-producto.md`](docs/contexto-producto.md): leerlo al empezar una sesión.

## Pregunta que responde el prototipo

**¿Se siente bien manejar y estacionar este auto en un celular?** Todo lo demás (reels, teórico,
cobro, app) espera esa respuesta, y solo el dueño la puede dar jugando en su teléfono.

## Reglas de trabajo con el dueño

- Español rioplatense, directo. Si algo es mala idea o los números no dan, decirlo.
- Avanzar sin consultar en lo reversible (código, estructura, librerías).
- **Frenar y preguntar** antes de gastar plata, crear cuentas, tocar pagos, **hacer público el sitio**
  (un deploy de prueba con URL pública también cuenta) o definir **nombre y dominio**. Traer opciones;
  decide el dueño.
- Al cerrar cada etapa: qué se hizo, cómo se prueba, qué se verificó, qué se supone y qué decisión hace falta.
- Mantener al día «Registro de decisiones» y «Estado» de este archivo.

## Probar

```bash
node herramientas/servir.mjs          # el sitio entero en http://localhost:8743 (el juego en /juego/), también por Wi-Fi y Tailscale
node test/test.mjs                    # suite base, sin dependencias → «Todo OK (219 pruebas)»
node test/test-navegador.mjs [dir]    # Chromium con celular táctil emulado → «Navegador OK (75 pruebas)»
```

- En el celular: el servidor imprime las direcciones. Misma Wi-Fi: `http://192.168.1.132:8743/juego/`;
  desde cualquier red con Tailscale prendido en el teléfono: `http://100.72.36.72:8743/juego/`. Las IP
  pueden cambiar: mirar lo que imprime el servidor. `../../Probar juego.command` todavía sirve la carpeta
  vieja `../../juego/`.
- Para probarlo **dentro de Instagram**, mandarse el link por mensaje directo y abrirlo ahí.
- `?fps` en la URL muestra los cuadros por segundo en el HUD.
- El servidor manda `Cache-Control: no-store`; con `python3 -m http.server` el celular puede quedarse
  con módulos viejos.
- `test-navegador.mjs` usa `playwright-core` de otra carpeta de esta Mac (ver `RUTAS_PLAYWRIGHT`); si no
  está, se saltea. `[dir]` guarda capturas.

## Arquitectura

HTML + Canvas 2D + módulos ES, sin dependencias externas ni compilación (≈ 46 KB comprimido, 149 KB sin
comprimir; la suite exige < 60 KB comprimido). Del sitio toma la hoja de estilos, los íconos de línea, el
tema, la medición, la tipografía y dos imágenes (lista `DEL_SITIO` de la suite): con eso, ≈ 118 KB comprimido
(la suite exige < 140). Lógica pura (sin DOM) separada del navegador para que los tests la ejecuten en Node.

| Archivo | Qué hace |
|---|---|
| `js/geometria.js` | Rectángulos redondeados (núcleo + radio), SAT, distancia exacta entre formas, inclusión en zona. |
| `js/fisica.js` | Auto (`AUTO`, `MANEJO`), integración y avance con **contacto exacto** (bisección), holgura, trayectoria prevista. |
| `js/niveles.js` | Los 3 niveles, `crearNivelCochera(parámetros)`, rutas (`nivelDeRuta`, `rutaDe`). |
| `js/partida.js` | Un intento: movimientos, tiempo, paradas, deshacer, victoria, recorrido para la repetición. |
| `js/demostracion.js` | «Ver cómo se hace»: maneja la solución guardada con el motor del juego, cuadro por cuadro; pasos con texto, recorrido y marca; qué paso mostrar en la guía. |
| `js/soluciones.js` | La solución de cada nivel. La genera `resolver.mjs`: no editar a mano. |
| `js/entrada.js` | Controles táctiles (2 esquemas por mitad) y teclado → `{ deltaObjetivo, velVolante, velObjetivo }`. |
| `js/dibujo.js` | Render: capa fija (suelo, autos estacionados) + auto, zona, guías y medida en cm por cuadro. `calcularCamara` encaja el nivel y lo gira 90° en horizontal. |
| `js/sonido.js` | Web Audio sin archivos: sensor de estacionamiento, golpe, acorde. |
| `js/almacen.js` | Ajustes y mejores intentos en `localStorage` (todo con try/catch). |
| `../../js/medicion.js` | **Del sitio desde la etapa 5** (antes era `js/medicion.js` del juego): la medición anónima de todo el sitio con PostHog, por su API de captura y sin la librería. La clave del proyecto va en `DESTINO`. Lo único que usa la red. |
| `js/principal.js` | Arranque, rutas, HUD, paneles, ajustes, repetición, eventos de medición y bucle (física fija a 120 Hz). Pone los íconos de `../../js/iconos.js` (`icono()` y los `data-icono` del HTML) y arranca el tema con `../../js/tema.js`. |
| `../js/tema-inicial.js` | **Del sitio desde la etapa 6** (antes era `js/tema-inicial.js` del juego): aplica el tema guardado antes de pintar, en un archivo por la CSP. Lo cargan `../index.html` y `index.html`. |
| `img/` | `compartir.png` (1200 × 630, la del link compartido). La pestaña y el ícono de iOS son los del sitio (`../img/iconos/`); `icono.svg` e `icono-180.png` quedan solo para `generar-imagenes.mjs`. |
| `herramientas/resolver.mjs` | Buscador: mínimo de movimientos y, entre esas, la de menos cambios de volante (solo a fondo o derecho si alcanza) → `js/soluciones.js`. `--rapido`: solo el mínimo. |
| `herramientas/servir.mjs` | Levanta el servidor del sitio (`../../herramientas/servir.mjs`, todas las interfaces, sin caché) en el 8743: todo `web/`, con el juego en `/juego/`. |
| `herramientas/generar-imagenes.mjs` | Regenera `img/compartir.png` (con `imagen-compartir.html`: el nivel 3 y su maniobra) e `img/icono-180.png`. Usa playwright-core. |
| `../herramientas/preparar-publicacion.mjs` | **Del sitio desde la etapa 6** (el del juego se borró): corre la suite del sitio y la del juego y arma `../publicar/` con el sitio entero, el juego en `juego/`, más `_headers`. |
| `../herramientas/encabezados.mjs` | **Del sitio desde la etapa 6** (antes `herramientas/encabezados.mjs`): arma el `_headers` de Cloudflare, con la CSP de todo el sitio. |
| `../wrangler.jsonc` | **Del sitio desde la etapa 6:** el mismo Worker `sacaelregistro`, ahora con el sitio entero, `"404-page"` y sin `workers.dev`. La configuración vieja quedó en `../../juego/`. |
| `test/repeticion.mjs` | Juega una lista de tramos con el motor del juego, como un jugador. |

### Física (no volver a un modelo arcade)

- Cinemática de bicicleta con dirección en las ruedas de adelante; (x, y) es el **centro del eje trasero**,
  que siempre avanza en la dirección del auto. El auto no rota sobre su centro: en un lugar justo hay
  que ir y volver. Posición integrada con el arco exacto en cada paso.
- Sedán compacto: 4,40 × 1,76 m, entre ejes 2,60, voladizo trasero 0,95, trocha 1,50, esquinas de 0,28 m.
  Giro máximo 35° → radio del eje trasero 3,72 m, diámetro entre cordones ≈ 10,3 m. Ruedas dibujadas
  con Ackermann.
- 10 km/h adelante, 7 atrás; acelera 1,6 m/s², frena 4,5 m/s²; soltar el pedal frena. El volante se
  puede girar con el auto quieto (dirección asistida) y queda donde se lo deja.
- **Contacto exacto:** si un paso termina tocando algo, se busca por bisección el instante del contacto
  y el auto queda ahí (< 1 mm, verificado). Las formas que chocan son las que se dibujan (rectángulos
  redondeados). Tocar un obstáculo termina el intento; los bordes del encuadre solo frenan.

### Niveles

Calles en vertical, encuadre 3:4 dentro de la pantalla parada. Ruta por nivel: `#/cuadra`, `#/encerrado`,
`#/cochera` (también `#/1`…`#/3` y `?n=2`, por si un acortador pierde el fragmento).

| # | Nivel | Situación | Mínimo hallado |
|---|---|---|---|
| 1 | Lugar en la cuadra | Paralelo en un hueco de 6,45 m; a ≤ 45 cm del cordón, ±6° | 2 mov. |
| 2 | Te encerraron | Salir con 40 cm adelante (camioneta) y 40 cm atrás | 4 mov. |
| 3 | La última cochera | Última del pasillo (5 m): pared al fondo, columna; boca de 2,25 m para 1,76 m; ±4° | 6 mov. |

`par` de cada nivel = movimientos de la solución de `resolver.mjs` (discretización 10 cm / 3°, margen
3 cm): es «el mínimo que encontramos», no una cota demostrada. **Al cambiar la geometría de un nivel:**
`node herramientas/resolver.mjs <nivel> --rapido` para conocer el mínimo, actualizar `par` y después
`node herramientas/resolver.mjs` (≈ 2,5 min; el 3 tarda ≈ 2,3), que guarda las soluciones que muestra «Ver
cómo se hace». La suite falla si `par` y la solución no coinciden o si la solución deja de ganar con el
motor del juego.

### Pantalla vertical y horizontal

- **Vertical** (pensada para reels): HUD arriba, escena 3:4, controles abajo.
- **Horizontal**: si el navegador está acostado, el diseño se reacomoda solo: escena al medio, volante a
  la izquierda y pedal a la derecha, cada uno con sus botones del HUD arriba. La escena se dibuja girada
  90° en sentido horario (lo que en el nivel va hacia arriba, en pantalla va hacia la derecha; la vereda
  de la derecha queda abajo). **La física y los niveles no cambian: solo la cámara.**
- **Horizontal forzado** (`ajustes.pantalla = 'horizontal'`, botón del HUD o del menú, o en Ajustes): con el
  navegador parado, `#pantalla` se gira 90° por CSS (para un celular acostado con la parte de arriba a la
  izquierda). Sirve con la rotación bloqueada y **es el único horizontal dentro de Instagram**: su
  navegador interno no gira aunque se acueste el celular (probado por el dueño el 2026-12-01).
  `entrada.js` traduce el puntero (`fijarGiro`): arrastre «a la derecha» del jugador = hacia abajo en la
  pantalla parada.
- Menú, ajustes y panel de victoria tienen diseño propio en horizontal y entran sin desplazar desde
  280 px de alto (Chrome acostado con su barra a la vista) y en el forzado dentro de Instagram
  (pantalla parada de 360 × 620). Medido en `test-navegador.mjs`. En los dos el menú va compacto: sin el
  encabezado del sitio y con «← Sacá el registro».

### Controles

Mitad izquierda dirección, mitad derecha pedal (en horizontal, columnas a los costados); Ajustes cambia cada
una por separado (se guarda):

- Dirección **Volante** (por defecto): arrastre horizontal relativo, 110 px del centro al tope (ajustable).
  **Flechas**: mantener la de cada lado gira a ritmo de mano (1,2 rad/s de rueda). «Recto» endereza en los dos.
- Pedal **Deslizar** (por defecto): arrastre vertical relativo, velocidad proporcional (curva ^1,6 para
  tener más control lento), soltar frena. **Botones**: mantener adelante o atrás.
- Teclado: flechas/WASD, Shift despacio, C endereza, R reinicia, Z deshace, Enter siguiente, Esc menú.

### Interfaz

- **Estilo del sitio** (pedido del dueño del 2026-12-10): el menú es una página más del sitio (el mismo
  encabezado y barra de secciones, «Juego» como página actual, los niveles como filas de la portada) y los
  paneles, botones y tarjetas son los de `../css/styles.css`, en claro y en oscuro. Jugando no se ve el
  encabezado. **Sin emojis:** íconos de línea de `../js/iconos.js`; solo quedan glifos de texto (✕, →, ←,
  ▶︎ con U+FE0E). La suite lo controla.
- HUD: niveles, título, deshacer (volver a la última parada), pista (ver cómo se hace), reiniciar
  (instantáneo), horizontal y ajustes. Píldora con tiempo y movimientos. Etiqueta en cm al obstáculo más cercano (< 1 m) y
  sensor con pitidos.
- El cartel del nivel se va con el primer toque. Los paneles de choque y de victoria se ubican en la
  mitad de la escena opuesta al punto que hay que ver.
- **Repetición** (botón del panel de victoria): el intento ganado, sin lo deshecho, en pantalla completa sin
  HUD ni controles, para grabar la pantalla y armar reels. Las bandas oscuras de arriba y abajo quedan
  libres para textos.

### Ver cómo se hace y guía

Pedido del dueño (no le salía el nivel 3): que nadie se frustre sin poder aprender la solución.

- **Dónde se abre:** la pista del HUD, «Ver cómo se hace» en el panel del toque, «Ver cómo» al ganar con más
  movimientos que el mínimo, la tecla H y la ruta `#/<nivel>/como` (link directo a la solución, por
  ejemplo para un reel).
- **Demostración:** la solución de `js/soluciones.js` manejada por el motor del juego a 1,1 m/s (≈ 4 km/h),
  con pausas al cambiar de sentido. El volante y el pedal de la pantalla se mueven solos (con el esquema
  elegido). En el piso: el recorrido de cada movimiento (verde adelante, celeste atrás) y un auto
  fantasma numerado donde frena. Una franja dice «Paso 2 de 6 · Atrás · volante todo a la derecha →
  todo a la izquierda · hasta la marca 2», con la parte en curso resaltada. Anterior, pausa y siguiente arriba (en horizontal,
  donde van los botones del HUD); tocar la escena pausa.
- **«Probalo vos»:** reinicia el nivel con el recorrido marcado. El paso que se muestra sigue a los
  movimientos del jugador; si está quieto cerca de la marca, ya muestra el siguiente. ✕ saca la guía.
- **Ganar con la guía** no deja récord ni da el reto por cumplido (seguirla siempre da el mínimo): el
  panel dice «Lo hiciste con la guía. ¿Te sale sin ayuda?» y su botón principal (y Enter) reinicia sin
  la guía. Cuenta como guiado todo intento que arrancó con la guía, aunque se la saque en el medio.
- En vertical la franja va entre el HUD y la escena (no tapa el nivel); en horizontal, arriba de la escena.
- Los textos salen solos de la solución (tramos < 25 cm no se nombran). Si cambia una solución, cambian.

### Medición anónima

Lo pide el brief: llegadas (y desde qué reel), niveles jugados y regreso. Herramienta: PostHog, por su
API de captura con unas líneas propias. **Desde la etapa 5 es la medición de todo el sitio**
(`../../js/medicion.js`; reglas comunes en `../CLAUDE.md`, «Medición anónima»): el juego la arranca con
`fijas: { seccion: 'juego' }`, así que todos sus eventos dicen `seccion: 'juego'`.

- **Identidad:** un identificador al azar (UUID v7) en `localStorage` (`estacionar:id`) permite ver el
  regreso aunque cambie la IP con datos móviles. Una sesión dura hasta 30 minutos sin eventos. Los
  eventos son anónimos (`$process_person_profile: false`) y no se manda el user agent entero.
- **Eventos:**
  - `$pageview` al cargar, con `ref` (el `?r=` de cada reel), los `utm_*` si vienen, `nivel_inicial` y
    `orientacion`.
  - `nivel_abierto`, con `desde`: `link`, `menu`, `siguiente` o `navegacion`.
  - `nivel_ganado`, con movimientos, segundos, intentos, toques, `con_guia` y `record`.
  - `demostracion_abierta`, con `desde`: `link`, `boton`, `toque` o `victoria`.
  - `guia_iniciada`, con el porcentaje de la demostración que se vio.
  - `compartido`.
- **No sale nada a la red** sin la clave en `DESTINO.clave`, con la medición apagada, en la compu, la red de
  la casa o Tailscale, o fuera del sitio publicado (`DESTINO.dominios`). Para probar el envío real desde la
  casa: `?medicion=prueba` (marca los eventos con `prueba: true`).
- **Apagarla** (Ajustes, «Privacidad») borra el identificador y vale para todo el sitio: es la misma elección
  que la casilla del pie del sitio (`estacionar:medir`). La que se había apagado en los ajustes del juego
  publicado (`ajustes.medir`) se respeta y pasa a esa clave; los ajustes ya no la guardan. «Restablecer» de
  Ajustes no la toca. El menú vertical avisa en una línea; en horizontal queda solo en Ajustes, por espacio.
- `window.__juego.eventos` lista lo registrado y `window.__juego.medicionActiva` dice si está prendida: las
  pruebas los leen.

## Invariantes

- Física realista: dirección delantera, radio de giro real, nada de rotar sobre el centro.
- La forma dibujada es la forma que choca; contacto exacto; un toque termina el intento.
- Cada nivel con su URL; reintento instantáneo; composición vertical.
- Todo nivel tiene una solución guardada que gana con el motor del juego (la que muestra «Ver cómo se hace»).
- Sin dependencias externas; del sitio, solo lo que lista la suite (`DEL_SITIO`); techo ES2020 en `js/` (la suite lo exige).
- Lo único que sale a la red es la medición anónima del sitio (`../../js/medicion.js`): sin datos personales,
  apagable en Ajustes (o en el pie del sitio) y nunca desde la compu ni sin clave. Las suites controlan que
  ningún otro módulo use la red.
- Lo público del juego es `index.html`, `css/`, `js/` e `img/` (en `/juego/`), más lo del sitio que lista la suite;
  se publica con el sitio entero (`../PUBLICAR.md`). El `robots.txt` y el sitemap son los del sitio.
- Nada de código ni estilos en línea en el HTML (`on…=`, `style=`, `<script>` sin `src`): la CSP los bloquea.

## Relación con el sitio

Desde el 2026-12-10 el juego es una sección de `web/` (este repositorio): carga la hoja de estilos, los
íconos y el tema del sitio, y el simulador del teórico se dibuja como el juego (`../js/estacionamiento/dibujo.js`,
etapa 4). La física del juego parte de `../js/estacionamiento/fisica.js`, copiada y ampliada acá (esquinas
redondeadas, contacto exacto, Ackermann); el simulador conserva la suya, porque sus fotogramas, su checklist
y su autopiloto dependen de ella. Desde la etapa 5 la medición es la del sitio (`../../js/medicion.js`), con
un solo apagado para todo.

## Publicar

> **Desde el 2026-12-10 el juego ya no se publica solo:** usa archivos del sitio y se publica con el sitio entero
> ([`../PUBLICAR.md`](../PUBLICAR.md)). La etapa 6 se publicó ese mismo día: el juego pasó de la raíz de
> `sacaelregistro.com.ar` a `/juego/`, y los links viejos de los reels siguen andando (la portada los redirige).
> Lo que sigue describe la publicación anterior, hecha desde `../../juego/` (versión `32a31418` del Worker, ya
> reemplazada). **No volver a publicar desde `../../juego/`:** su `wrangler.jsonc` apunta al mismo Worker y
> pisaría el sitio entero con el juego solo.

Sitio «Sacá el registro»: dominio `sacaelregistro.com.ar` (NIC Argentina) y `sacaelregistro.com`
(Cloudflare, redirigido al .com.ar). El juego se sigue llamando «¿Cómo salís de esta?».
Hosting en Cloudflare: Worker solo con archivos estáticos (`wrangler.jsonc`). **Cada publicación
necesita el OK del dueño.** El paso a paso para el dueño (cuentas, dominios, clave, comprobaciones) está
en [`PUBLICAR.md`](../../juego/PUBLICAR.md).

```bash
node herramientas/generar-imagenes.mjs     # si cambió el nivel 3 o el dibujo (imagen para compartir)
node herramientas/preparar-publicacion.mjs # corre la suite, arma publicar/ y lista lo pendiente
npx wrangler@4 deploy                      # publica; la primera vez el dueño hace `npx wrangler@4 login`
```

- **Antes de la primera publicación:**
  1. Pegar la clave de PostHog en `js/medicion.js` (`DESTINO.clave`; la región US o EU va en `host`).
  2. Activar «Discard client IP data» en el proyecto de PostHog.
  3. Cuando el .com.ar esté activo en Cloudflare, descomentar `routes` en `wrangler.jsonc` (la coma ya está).
  4. En Cloudflare, una Redirect Rule del `sacaelregistro.com` al `.com.ar`.
- **Link de cada reel:** `https://sacaelregistro.com.ar/?r=reel03#/cochera`. Primero el `?r=`, después el
  nivel; `#/cochera/como` abre directo «Ver cómo se hace». Con el sitio publicado, los reels nuevos van directo
  a `https://sacaelregistro.com.ar/juego/?r=reel04#/cochera` (los viejos siguen andando con una redirección).
- **Encabezados:** `preparar-publicacion.mjs` escribe `publicar/_headers` con `herramientas/encabezados.mjs`:
  CSP (solo archivos propios y `connect-src` al `host` de PostHog), `nosniff`, `Referrer-Policy`,
  `X-Frame-Options: DENY` y `Permissions-Policy`. Cache-Control queda el de Cloudflare
  (`public, max-age=0, must-revalidate`), que revalida los módulos sin `?v`. La CSP prohíbe `on…=` y
  `style=` en el HTML: la suite lo controla en `index.html` y en el HTML que arman los módulos.
- `wrangler.jsonc` validado con `npx wrangler@4 deploy --dry-run` (4.171.0), con y sin `routes`.
- La imagen para compartir es la misma para todo el sitio: con rutas `#/` los buscadores y WhatsApp no
  ven el nivel.

## Registro de decisiones

| Fecha | Decisión | Por qué |
|---|---|---|
| 2026-12-01 | El juego vive en `juego/`, repositorio Git propio, separado de `web/`. | `web/` está publicado; el prototipo no es público. |
| 2026-12-01 | HTML + Canvas 2D + módulos ES, sin dependencias ni compilación. | Carga en segundos con datos móviles y Android de gama media; nada que instalar. |
| 2026-12-01 | Física propia (bicicleta + rectángulos redondeados + bisección), sin motor de física. | Un motor genérico no da radio de giro real ni contacto al milímetro; esto pesa pocos KB. |
| 2026-12-01 | Un toque termina el intento; ↶ vuelve a la última parada. | Precisión por centímetros como en el género, sin obligar a rehacer 6 movimientos. |
| 2026-12-01 | Cámara fija con todo el nivel a la vista. | Se ve la situación entera (sirve para reels) y no marea. |
| 2026-12-01 | Rutas con fragmento (`#/encerrado`). | Funcionan en cualquier hosting estático; URLs lindas (`/encerrado`) se ven al publicar. |
| 2026-12-01 | Nivel 3 = última cochera del pasillo (pared al fondo). | Con lugar para pasarse, el buscador resolvía la cochera en 2 movimientos: no era «muy precisa». |
| 2026-12-01 | **Veredicto del dueño:** dirección con volante arrastrado (queda por defecto); pedal: deslizar está bien, pero se mantienen las dos opciones. | Lo probó en su celular. |
| 2026-12-01 | Juego jugable en horizontal: automático al girar el celular y forzado por CSS como opción. | Pedido del dueño: a mucha gente le resulta más cómodo. El forzado cubre la rotación bloqueada y navegadores internos (Instagram) que quizás no giran. |
| 2026-12-01 | Dentro de Instagram el horizontal se pide con el botón. | El dueño lo probó: el navegador interno de Instagram no gira aunque se acueste el celular; con el botón anduvo. |
| 2026-12-01 | «Ver cómo se hace»: la solución manejada por el motor del juego, no un video grabado. | Pedido del dueño (no le salía el nivel 3). Pesa < 3 KB, sirve en las dos orientaciones, muestra volante y pedal, y no se desincroniza si cambia la física: la suite la repite. |
| 2026-12-01 | Soluciones «para enseñar»: mismo mínimo de movimientos, menos cambios de volante y, si alcanza, solo volante a fondo o derecho. | Las anteriores tenían ajustes de 8 cm (17 tramos en el nivel 3). Ahora son 3, 6 y 8 tramos y el nivel 1 es el estacionamiento en paralelo de manual. |
| 2026-12-01 | El presupuesto de peso se mide comprimido (< 60 KB) en vez de < 120 KB sin comprimir. | Es lo que baja con datos móviles; hoy 42 KB. |
| 2026-12-01 | Ganar con la guía no deja récord; el panel propone repetirlo sin ayuda. | La meta es que aprenda la maniobra. Seguir la guía da siempre el mínimo, así que el récord y el reto se cumplían solos. |
| 2026-12-01 | **Veredicto del dueño:** manejar y estacionar se siente bien en el celular; la pregunta del prototipo queda respondida. | Lo probó en su celular, con el nivel 3 incluido. Se pasa a preparar la primera versión pública. |
| 2026-12-01 | **Decisión del dueño:** marca «¿Cómo salís?» (el juego de estacionar sigue como «¿Cómo salís de esta?»), dominio `comosalis.com.ar` más `comosalis.com` redirigido, hosting en Cloudflare y medición con PostHog. **El nombre y el dominio se reemplazaron el 2026-12-09.** | Las opciones y los números están en [`docs/opciones-publicacion.md`](docs/opciones-publicacion.md). Cuentas, compras y la publicación las hace o autoriza él. |
| 2026-12-04 | CSP estricta en el sitio publicado (`_headers`), armada con el destino de PostHog. | Hace cumplir en el navegador el invariante «lo único que sale a la red es la medición». Obligó a sacar el `onsubmit` del HTML (ahora en `principal.js`). |
| 2026-12-09 | **Decisión del dueño:** el sitio se llama «Sacá el registro» (`sacaelregistro.com.ar` más `.com` redirigido). «¿Cómo salís de esta?» queda como nombre del juego y de la serie de reels. | El sitio no es solo el juego: tiene que decir que sirve para practicar el teórico y sacar el registro. Hosting y medición no cambian. |
| 2026-12-09 | La portada suma el teórico como «Muy pronto» (en vertical) y mide cuántos lo tocan (`teorico_interes`, una vez por visita). | El nombre promete el teórico. Mandar al simulador actual de `web/` no sirve: es de una sola jurisdicción y esa pregunta está pendiente. Así se mide la demanda antes de construirlo. |
| 2026-12-10 | **Decisión del dueño:** integrar de verdad el teórico (`../web/`) y el juego en «Sacá el registro»: el juego como sección aparte y el simulador de estacionar con el estilo del juego. Se mide todo el sitio (reemplaza el «sin analítica» de `web/`). Commits locales permitidos, sin push. Rótulo genérico para el banco de preguntas. | Plan por etapas en [`docs/plan-integracion.md`](docs/plan-integracion.md). Base: `web/`. |
| 2026-12-10 | **Pedido del dueño:** el juego con exactamente el estilo del sitio publicado en Vercel (estructura, colores de los dos temas y tipografía) y sin emojis, con íconos de línea minimalistas. El menú pasa a ser una página del sitio; se quitan la tarjeta «Muy pronto» del teórico y su evento `teorico_interes`. | El juego es una sección más de «Sacá el registro», y el teórico ya está en la barra de secciones. |
| 2026-12-10 | **Decisión del dueño:** la escena del simulador del teórico se queda con el dibujo del juego; el estilo de Vercel rige para todo lo demás. | El pedido de «exactamente Vercel» chocaba con la etapa 4: se le preguntó y eligió el dibujo del juego. |
| 2026-12-10 | La medición del juego pasa a ser la de todo el sitio (`../../js/medicion.js`): mismo identificador, una sola elección para apagarla y solo desde el sitio publicado (`DESTINO.dominios`). | Etapa 5 del plan (el dueño decidió medir todo el sitio). Así no se cuentan las vistas previas de Vercel y quien la apagó en el juego publicado sigue sin contarse en ninguna sección. |
| 2026-12-10 | **Decisión del dueño:** la casilla de la medición queda a la vista en el pie del sitio, además de la línea en «ⓘ Información». | Se le preguntó al cerrar la etapa 5: es el aviso que pidió, como la línea del menú del juego. |
| 2026-12-01 | El nivel 3 queda como está: es «el difícil». | El dueño no podía solo y con la guía lo pasó: la guía es la salida del que se traba y la dificultad es el gancho de «¿cómo salís de esta?». Se revisa si la medición muestra abandono. |

## Estado

- 2026-12-01: prototipo jugable con 3 niveles, 2 × 2 esquemas de control, repetición para reels.
  El dueño lo probó en su celular: prefiere el volante arrastrado y pidió jugar en horizontal.
- 2026-12-01: modo horizontal (automático y forzado). Suite base 121/121 y navegador 43/43 (incluye 60 fps
  con la CPU 4× más lenta, horizontal acostado y forzado con arrastres táctiles). Sin commits todavía.
- 2026-12-01: el dueño lo probó dentro de Instagram: no gira solo; con el botón anduvo. Se compactaron
  menú, ajustes y panel de victoria en horizontal para los altos reales (barra de Chrome ≈ 280 px;
  barra de Instagram en el forzado). Navegador 49/49.
- 2026-12-01: el dueño no pudo con el nivel 3 y pidió un tutorial → «Ver cómo se hace» (demostración paso
  a paso con el motor) y «Probalo vos» (práctica con el recorrido marcado), en vertical y horizontal.
  Suite base 157/157, navegador 61/61. Sin commits todavía.
- 2026-12-01: el dueño probó la demostración y la guía en el celular: con la guía pasó el nivel 3. Ganar
  con la guía dejó de contar como récord (el panel propone hacerlo sin ayuda). Navegador 65/65.
- 2026-12-01: opciones para publicar (nombre, dominio, hosting, medición y cuándo), con precios y
  dominios libres consultados ese día, en [`docs/opciones-publicacion.md`](docs/opciones-publicacion.md).
  No se compró ni creó nada; espera la decisión del dueño.
- 2026-12-01: el dueño eligió la recomendación completa.
  - Hecho: la medición anónima (con su apagado en Ajustes y el aviso en el menú), el título y la
    descripción para compartir, la imagen 1200 × 630, el ícono, la configuración de Cloudflare y el
    armado de `publicar/`.
  - Suite base 190/190 y navegador 74/74.
  - Falta lo del dueño: dominios, cuentas, la clave de PostHog y el OK para publicar.

- 2026-12-04: publicación lista del lado del código: `PUBLICAR.md` (paso a paso del dueño), `_headers`
  con CSP, lista de pendientes en `preparar-publicacion.mjs` y `wrangler.jsonc` con la coma de `routes`
  puesta. Probado en Chromium con la CSP: sin violaciones, con la medición mandando a PostHog. Suite base
  205/205. No se crearon cuentas ni se publicó.
- 2026-12-09: el dueño **reabrió el nombre y el dominio**: el sitio no es solo el juego, tiene que
  decir que sirve para practicar el teórico y sacar el registro. Compra de dominios en pausa. El
  12-09 `comosalis.com.ar` y `.com` seguían libres, es decir, sin comprar. Candidatos libres en
  `.com.ar`, `.ar` y `.com`: `sacaelregistro`, `aprobaelexamen` y `renditranquilo`. Libres solo en
  `.com.ar` y `.ar`: `examenconducir`, `primerregistro`, `registroya`, `turegistro` y `elregistro`.
- 2026-12-09: el dueño eligió **`sacaelregistro`**.
  - Cambiados la dirección, la marca y el título para compartir, la imagen 1200 × 630, el Worker y
    `routes` de `wrangler.jsonc`, las pruebas y `PUBLICAR.md`.
  - La portada dice «Sacá el registro» arriba y suma la tarjeta del teórico «Muy pronto».
  - Suite base 205/205 y navegador 75/75.
- 2026-12-09, noche: el dueño registró `sacaelregistro.com.ar` en NIC (vence el 09-12-2027) y creó la cuenta
  de Cloudflare. Agregó el dominio a Cloudflare (plan Free, sin registros DNS) y lo delegó en NIC a
  `alla.ns.cloudflare.com` y `rob.ns.cloudflare.com`: el WHOIS ya lo muestra; falta que NIC lo publique
  y Cloudflare lo marque Active. Se sumó `robots.txt` (suite base 206/206).
  - Todavía faltan el `.com`, la clave de PostHog y `wrangler login`.
- 2026-12-09, 22:35: **primera publicación, con el OK del dueño, en la dirección de prueba**
  <https://sacaelregistro.sacaelregistro.workers.dev>.
  - `wrangler login` lo autorizó el dueño (una sola cuenta).
  - El subdominio `sacaelregistro.workers.dev` de la cuenta se registró por la API con ese permiso:
    Wrangler quería usar «juego», el nombre de la carpeta, y estaba tomado.
  - Versión `8566126a`. Todavía sin la clave de PostHog: no mide.
  - El certificado de un subdominio nuevo de workers.dev tarda unos minutos.
- 2026-12-09, noche: **PostHog configurado.**
  - Región US, proyecto 804934. «Discard client IP data» quedó activado con el OK del dueño, desde su
    Chrome.
  - La clave (`phc_rJrX…7D92`) está en `js/medicion.js`.
  - Se mandaron 7 eventos de prueba desde la casa (`?medicion=prueba`, marcados `prueba: true`):
    llegaron sin `$ip`. En Live aparecen enseguida; en Events tardaron unos 5 minutos.
  - PostHog suma la ubicación aproximada desde la IP antes de descartarla: país, provincia, ciudad,
    código postal y coordenadas, con un radio de 500 km.
  - Falta publicar de nuevo para que el sitio mida.
- 2026-12-09, noche: **segunda publicación, con el OK del dueño: el sitio publicado ya mide.**
  - Versión `cb5bdda9`; solo cambió `js/medicion.js`.
  - Probado desde el sitio publicado con `?medicion=prueba`: PostHog respondió 200, la CSP no frenó
    nada y el `$pageview` de `…workers.dev/#/cochera` apareció en Live.
  - Pendientes del dueño: el `.com`, el mail de Active del `.com.ar` (después hay que sacar las `//`
    de `routes` y publicar).
- 2026-12-10, madrugada: **ajustes opcionales de PostHog**, con el OK del dueño y desde su Chrome.
  - Transformación «Filter Properties» (prioridad 2, después de GeoIP). Borra `$geoip_city_name`,
    `$geoip_postal_code`, `$geoip_latitude`, `$geoip_longitude`, `$geoip_accuracy_radius` y
    `$geoip_subdivision_2_*`. Quedan continente, país, provincia (`$geoip_subdivision_1_*`) y huso
    horario.
  - Probarla en el editor de PostHog dio 503 por un mantenimiento anunciado. Se verificó con un
    evento real del sitio publicado: llegó sin ciudad, código postal ni coordenadas.
  - «Filter out internal and test users»: se sumó `prueba` no definido y se activó para todos los
    informes nuevos. Con el filtro prendido, Explore esconde los 13 eventos de prueba que hay hasta
    ahora.
  - Sigue sin comprarse nada.
- 2026-12-10, madrugada: **el sitio está en el dominio propio**, con el OK del dueño, después del mail
  de Active de Cloudflare.
  - Se activó `routes` en `wrangler.jsonc` y se publicó la versión `32a31418`. Wrangler creó los registros
    y el certificado de `sacaelregistro.com.ar` y `www` (Google Trust Services, hasta 03-2027).
  - Comprobado:
    - HTTPS 200, encabezados de seguridad, `robots.txt`, módulos e imagen.
    - Como un Android dentro de Instagram: nivel 3 por link en 0,5 s y medición enviada a PostHog
      (eventos marcados como prueba).
  - `www` responde (probado contra la IP de Cloudflare); en la Mac del dueño tardó en resolver por la
    caché de DNS.
  - **Cloudflare inyecta solo su Web Analytics** (`static.cloudflareinsights.com/beacon.min.js`). La CSP
    lo bloquea: no mide, pero deja un error en la consola. Se apaga en el panel de Cloudflare (Web
    Analytics del dominio).
  - `http://` responde 200 sin redirigir: falta activar «Always Use HTTPS» en Cloudflare.
  - `workers.dev` sigue activo (`workers_dev: true`); se puede apagar más adelante.
- 2026-12-10, madrugada: **ajustes de Cloudflare**, con el OK del dueño y desde su Chrome.
  - «Always Use HTTPS» activado: `http://` redirige con 301 y conserva el `?r=`.
  - RUM / Web Analytics de Cloudflare: «Disable completely» en Speed → Real user monitoring. Tardó
    ~1,5 minutos en dejar de inyectarse. Después, el sitio carga sin errores de consola y solo sale
    a PostHog.
  - Error propio: un script de comprobación abrió el dominio sin `?medicion=prueba`, y quedaron 3 visitas
    con `ref = prueba` sin marcar. Se sumó «`ref` distinto de `prueba`» a los filtros de prueba de
    PostHog: las oculta y deja pasar los eventos sin `ref` (comprobado).
  - **Toda comprobación automática contra el sitio publicado va con `?medicion=prueba`.**
  - Ya hay visitas reales en el dominio (4 al 10-12; una tocó el teórico). Probablemente sean del
    dueño: para no contarse, apaga «Medición anónima» en Ajustes en sus dispositivos.

- 2026-12-10: **integración en `web/`** (rama `integracion`, commits locales): etapas 1 a 4 hechas. El
  juego es la sección `/juego/` del sitio y el simulador del teórico se dibuja como el juego (misma
  escena en los dos temas). Faltan la medición del teórico, la CSP y la publicación del sitio entero, y
  la documentación unificada.

- 2026-12-10: **el juego con el estilo del sitio** (pedido del dueño): encabezado y barra de secciones,
  colores de los dos temas, tipografía, botones y tarjetas del sitio, e íconos de línea en vez de emojis.
  Suite base 222/222 y navegador 75/75; peso 49,8 KB propio y 116,3 KB con lo que toma del sitio. Capturas
  en celular parado y acostado y en la compu, revisadas contra las de Vercel.

- 2026-12-10: **etapa 5, la medición en todo el sitio.** `js/medicion.js` pasó a ser la del sitio
  (`../../js/medicion.js`): el teórico y el juego comparten el identificador y una sola elección para
  apagarla (la casilla del pie o la de Ajustes), y solo se mide el sitio publicado. Los eventos del juego
  suman `seccion: 'juego'`. Suite base 219/219 (3 pruebas menos: el módulo ya no está en `js/` del juego; las
  suyas siguen acá y las nuevas están en `../test/test-medicion.mjs`) y navegador 75/75; peso 46,4 KB propio y
  117,7 KB con lo que toma del sitio.

- 2026-12-10: **etapa 6, seguridad y publicación (publicada el mismo día).** El sitio entero se publica con
  `../herramientas/preparar-publicacion.mjs` y `../wrangler.jsonc` (paso a paso en `../PUBLICAR.md`), con la
  CSP del juego para todo el sitio. `js/tema-inicial.js` pasó al sitio y `herramientas/encabezados.mjs` también;
  el `preparar-publicacion.mjs` y el `robots.txt` propios del juego se borraron. La portada del sitio manda a
  `/juego/` también los links por número (`#/3`, `?n=3`). Suite base 215/215 (4 pruebas menos: las de
  `tema-inicial.js`, que ahora cubre la suite del sitio) y navegador 75/75 con la CSP puesta por
  `servir.mjs`; peso 46,1 KB propio y 117,8 KB con lo que toma del sitio.
- 2026-12-10, tarde: **etapa 6 publicada, con el OK del dueño.** Primero Cloudflare (`npx wrangler@4 deploy`
  desde `web/`: versión `b4fd4e72`, que reemplazó a la `32a31418` del juego solo) y después el push a `main`
  (`4d149d6..b630d20`), que dejó `examen-conducir.vercel.app` como mudanza. `test/test-publicado.mjs` del sitio lo
  comprueba en producción con `?medicion=prueba`: 40 de 40 (CSP sin violaciones, links de los reels, 404, service
  worker, medición marcada como prueba y la mudanza de punta a punta).

## Pendientes del dueño

- Probar el nivel 3 sin la guía: dice si la guía enseña la maniobra o solo lleva de la mano.
- Si velocidad máxima y sensibilidad del volante están bien como vienen.
- Para publicar (decidido el 2026-12-01; detalle en «Publicar»):
  1. Registrar `sacaelregistro.com.ar` en NIC Argentina (TAD, Clave Fiscal nivel 2; $8.500 por año).
  2. Crear la cuenta de Cloudflare y comprar `sacaelregistro.com` ahí (≈ US$11 por año).
  3. Agregar el .com.ar a Cloudflare y delegarlo en NIC a los servidores de nombres que da Cloudflare.
  4. Crear la cuenta de PostHog (sin tarjeta), activar «Discard client IP data» y pasar la clave del
     proyecto (`phc_…`, es pública).
  5. Correr `npx wrangler@4 login` una vez.
  6. Dar el OK para publicar.
  7. Ver si `@sacaelregistro` está libre en Instagram.

## Ideas anotadas, sin hacer

- Más niveles con `resolver.mjs` como herramienta de diseño (dificultad medida en movimientos).
- URLs lindas (`/cochera` en vez de `#/cochera`) con una página por nivel, para que cada link
  compartido muestre su propia imagen. Cloudflare ya sirve el juego en cualquier dirección.
- Cloudflare Web Analytics como complemento gratis (velocidad real de carga por país y dispositivo).
- Investigar qué maniobras toma el examen práctico por jurisdicción para niveles «de examen».
- Una línea escrita a mano por nivel con «la idea» (p. ej. «como no te podés pasar, das la vuelta y
  entrás de culata»), además del paso a paso automático.
- Cuando haya medición: cuántos abren «Ver cómo se hace» en cada nivel (dice qué nivel frustra) y
  cuántos lo ganan después sin la guía (dice si enseña).
- Dentro de Instagram (que no gira): detectar con el acelerómetro que el jugador acostó el celular y
  girar solo, eligiendo el sentido. En Android necesita HTTPS (no anda por la IP local) y en iOS pide
  permiso: va con la publicación.
