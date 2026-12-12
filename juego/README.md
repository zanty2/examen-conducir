# Juego de estacionar «¿Cómo salís de esta?»

Referencia técnica del juego, la sección `/juego/` de «Sacá el registro»: vista aérea, el auto lo maneja el
jugador, situaciones reales al estilo de los reels de «¿cómo salís de esta?».

Este archivo explica cómo está hecho. Lo demás está en la guía única del sitio, [`../CLAUDE.md`](../CLAUDE.md)
(«Juego de estacionar»): reglas de trabajo, decisiones del dueño, invariantes y cómo se prueba. Cómo se publica está
en [`../PUBLICAR.md`](../PUBLICAR.md). El brief del producto está en
[`docs/contexto-producto.md`](docs/contexto-producto.md), y la historia del juego, del prototipo a la integración, en
[`../docs/INFORME.md`](../docs/INFORME.md) (§ 21). Las rutas de este archivo son relativas a `juego/`, y los
comandos se corren desde `web/`.

## Arquitectura

HTML + Canvas 2D + módulos ES, sin dependencias externas ni compilación. Lo propio pesa ≈ 59 KB comprimido
(187 KB sin comprimir) y la suite exige menos de 60 KB comprimido y de 200 KB sin comprimir.

Del sitio toma la hoja de estilos, los íconos de línea, el tema, la medición, el aviso de carga, la tipografía y dos
imágenes (lista `DEL_SITIO` de la suite). Con eso suma ≈ 134 KB comprimido, y la suite exige menos de 140.

La lógica pura (sin DOM) va separada del navegador para que las pruebas la ejecuten en Node.

| Archivo | Qué hace |
|---|---|
| `index.html` | La página del juego. El encabezado, la barra de secciones y el `?v` de la hoja son los de `../index.html`: la suite del sitio (`node test/test.mjs`) los compara, así que se cambian en los dos. `css/juego.css` y `js/principal.js` llevan su propio `?v`: se sube el de cada uno cuando cambia. |
| `css/juego.css` | Solo acomoda el juego con las variables de `../css/styles.css`: escena, HUD, controles y paneles, en vertical y en horizontal. |
| `js/geometria.js` | Rectángulos redondeados (núcleo + radio), SAT, distancia exacta entre formas, inclusión en zona. |
| `js/fisica.js` | Auto (`AUTO`, `MANEJO`), integración y avance con **contacto exacto** (bisección), holgura, trayectoria prevista. |
| `js/niveles.js` | Los 7 niveles en orden de dificultad, `crearNivelCochera(parámetros)`, rutas (`nivelDeRuta`, `rutaDe`). |
| `js/partida.js` | Un intento: movimientos (un roce que no aleja el auto 1 cm de la última parada no cuenta), tiempo, paradas, deshacer, victoria, recorrido para la repetición. |
| `js/demostracion.js` | «Ver cómo se hace»: maneja la solución guardada con el motor del juego, cuadro por cuadro; pasos con texto, recorrido y marca; qué paso mostrar en la guía. |
| `js/soluciones.js` | La solución de cada nivel. La genera `herramientas/resolver.mjs`: no editar a mano. |
| `js/entrada.js` | Controles táctiles (2 esquemas por mitad) y teclado → `{ deltaObjetivo, velVolante, velObjetivo }`. |
| `js/dibujo.js` | Render: capa fija (suelo, autos estacionados) + auto, zona, guías y medida en cm por cuadro. `calcularCamara` encaja el nivel y lo gira 90° en horizontal. |
| `js/sonido.js` | Web Audio sin archivos: sensor de estacionamiento, golpe, acorde. |
| `js/almacen.js` | Ajustes y mejores intentos en `localStorage` (todo con try/catch). |
| `js/principal.js` | Arranque, rutas, HUD, paneles, ajustes, repetición, eventos de medición y bucle (física fija a 120 Hz). Pone los íconos de `../js/iconos.js` (`icono()` y los `data-icono` del HTML) y arranca el tema con `../js/tema.js`. |
| `img/` | `compartir.png` (1200 × 630, la del link del juego) y `niveles/<id>.png` (la del link de cada nivel). La pestaña y el ícono de iOS son los del sitio (`../img/iconos/`); `icono.svg` e `icono-180.png` quedan solo para `generar-imagenes.mjs`. |
| `herramientas/resolver.mjs` | Buscador: mínimo de movimientos y, entre esas, la de menos cambios de volante (solo a fondo o derecho si alcanza). Con un nivel, lo muestra; con `--guardar`, lo deja en `js/soluciones.js`. `--rapido`: solo el mínimo. |
| `herramientas/servir.mjs` | Levanta el servidor del sitio (`../herramientas/servir.mjs`: todas las interfaces, sin caché, con los encabezados publicados) en el 8743: todo `web/`, con el juego en `/juego/`. |
| `herramientas/generar-imagenes.mjs` | Regenera con `imagen-compartir.html` la imagen del juego (la cochera y su maniobra) y la de cada nivel (como empieza, sin la solución), e `img/icono-180.png`. Usa playwright-core. |
| `herramientas/grabar-reel.mjs` | Graba un nivel en video vertical para los reels (ver «Clips para los reels»). `grabar-reel-escenas.js` dice qué se ve en cada cuadro y `grabar-reel.html` lo pinta. Usa playwright-core y ffmpeg. |
| `test/test.mjs` | Suite base, sin dependencias: física, colisiones exactas, victoria, niveles, rutas, teclado (qué teclas son del juego y cuáles del navegador), que la solución de cada nivel gane con el motor, y reglas del código (ES2020, nada en línea, sin emojis, red solo para la medición, peso y lo que toma del sitio). |
| `test/test-navegador.mjs` | Chromium con un celular táctil emulado y la CSP puesta: vertical, horizontal acostado y forzado (también con las medidas de Instagram), fluidez con la CPU 4× más lenta, dos dedos a la vez, el doble toque, solo con el teclado (y dónde queda el foco), la guía (también con letra grande o zoom de página), los paneles en pantallas bajas (y, acostado, que el de victoria deje ver el auto, que la píldora del tiempo no quede debajo de una franja de arriba y que «Link copiado» no tape botones), el nombre del nivel en la barra con la letra al 200 %, los rótulos del panel de victoria en 568 × 320 y en el forzado de 320 px, el menú y Ajustes en el forzado angosto, el cartel del principio de la cochera, el zoom con dos dedos y el recorrido de lo agrandado, el aviso de carga, la repetición y la medición. |
| `test/repeticion.mjs` | Juega una lista de tramos con el motor del juego, como un jugador. |

Lo que usa del sitio, además de la hoja, la tipografía y las imágenes:

- `../js/medicion.js`: la medición anónima de todo el sitio (desde la etapa 5; antes era `js/medicion.js` del
  juego). Es lo único que usa la red.
- `../js/tema-inicial.js`: aplica el tema guardado antes de pintar, en un archivo aparte por la CSP (desde la
  etapa 6). Lo cargan `../index.html` y `index.html`.
- `../js/aviso-carga.js`: si a los 12 s el juego no arrancó, cambia «Cargando…» (`#carga`) por un aviso con
  Reintentar. Es el mismo del teórico; al arrancar, `js/principal.js` saca `#carga` entero.
- `../js/iconos.js` y `../js/tema.js`: los íconos de línea y el botón del tema.
- `../sw.js`: guarda el juego para abrirlo sin conexión a quien ya pasó por el teórico (el juego no lo registra). Si se
  agrega, renombra o quita un módulo de `js/`, hay que actualizar su `PRECACHE`: lo pide la suite del sitio.
- Para publicar, `../herramientas/preparar-publicacion.mjs` (corre la suite del sitio y la del juego y arma
  `../publicar/`, con el juego en `juego/`), `../herramientas/encabezados.mjs` (el `_headers` con la CSP) y
  `../wrangler.jsonc` (el Worker `sacaelregistro`).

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
- Parte de `../js/estacionamiento/fisica.js`, la del simulador del teórico, copiada y ampliada acá (esquinas
  redondeadas, contacto exacto, Ackermann). El simulador conserva la suya: sus fotogramas, su checklist y su
  autopiloto dependen de ella. Desde la etapa 4 sí comparten el dibujo (`../js/estacionamiento/dibujo.js` dibuja
  los autos como el juego).

### Niveles

Calles en vertical, encuadre 3:4 dentro de la pantalla parada. Cada nivel se nombra por su `id`, que no cambia
aunque cambie el orden: lo usan la dirección, los récords y la medición. El número es solo el lugar en la lista.

| # | Nivel (`id`) | Situación | Mínimo hallado |
|---|---|---|---|
| 1 | Lugar en la cuadra (`cuadra`) | Paralelo en un hueco de 6,45 m; a ≤ 45 cm del cordón, ±6° | 2 mov. |
| 2 | Entraste de contramano (`vuelta`) | Pegar la vuelta donde entre fila y fila quedan 4 m, con dos entradas de garaje enfrentadas a medias | 3 mov. |
| 3 | El lugar justo (`justo`) | Paralelo en un hueco de 5,20 m (el auto más 80 cm); ±4° | 4 mov. |
| 4 | El portón de casa (`porton`) | Portón de 2,40 m en un pasaje de 3,30 m libres; de trompa son cinco movimientos o más, de cola cuatro | 4 mov. |
| 5 | Te taparon (`doble-fila`) | Salir de un lugar a 90° con un auto en doble fila a 1,50 m de la cola y otro esperando el lugar | 4 mov. |
| 6 | Te encerraron (`encerrado`) | Salir con 40 cm adelante (camioneta) y 40 cm atrás | 4 mov. |
| 7 | La última cochera (`cochera`) | Última del pasillo (5 m): pared al fondo, columna; boca de 2,25 m para 1,76 m; ±4° | 6 mov. |

Van de más fácil a más difícil, medido con errores de centímetros al manejar la solución (cuántas veces sale igual).

- **Direcciones:** `#/cochera` adentro del juego y `/juego/cochera/` para compartir: es la misma página con el
  título, la descripción y la imagen de ese nivel, porque WhatsApp e Instagram no ven lo que va después del `#`. Al
  abrirla, `principal.js` entra al nivel y deja `/juego/#/cochera` (con el service worker instalado la lleva él, sin
  pedirla, aun sin conexión: ver «Sin conexión» en `../CLAUDE.md`). Las arma `../herramientas/paginas-niveles.mjs`:
  no hay copias en el repositorio. También anda `?n=cochera`, por si un acortador pierde el fragmento, y los números
  de cuando había tres niveles (`#/1` cuadra, `#/2` encerrado, `#/3` cochera) siguen llevando al mismo lugar. `#/`
  es siempre el menú, aunque la dirección siga trayendo el `?n=` del link.
- **`par`** = movimientos de la solución de `resolver.mjs` (discretización 10 cm / 3°): es «el mínimo que
  encontramos», no una cota demostrada.
- **`aire`:** con cuánta luz contra todo se busca la maniobra que se enseña. Sin él, 3 cm. Los niveles nuevos piden
  entre 9 y 16: la maniobra de «Ver cómo se hace» perdona más que la más corta posible.
- **`idea`:** el truco en una frase, escrito a mano. Es lo que queda en pantalla al terminar «Ver cómo se hace».
- **Al cambiar la geometría de un nivel** (o sumar uno):
  1. `node juego/herramientas/resolver.mjs <nivel> --rapido` para conocer el mínimo, y actualizar `par`.
  2. `node juego/herramientas/resolver.mjs <nivel> --guardar`, que guarda la solución que muestra «Ver cómo se hace»
     y deja las demás como están (la cochera tarda ≈ 2,3 min).
  3. `node juego/herramientas/generar-imagenes.mjs`, para la imagen de su link.

  La suite falla si `par` y la solución no coinciden, si la solución deja de ganar con el motor del juego o si falta
  la imagen.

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
  encabezado del sitio y con «← Sacá el registro». En el forzado de un celular de menos de 350 px de ancho, el menú
  y Ajustes van tan compactos como acostado con poco alto y entran sin desplazar desde 320 × 600 (en 320 × 568 los
  dos se desplazan un poco, con sus botones a la vista; en 320 × 480 todavía no entran).

### Controles

Mitad izquierda dirección, mitad derecha pedal (en horizontal, columnas a los costados); Ajustes cambia cada
una por separado (se guarda):

- Dirección **Volante** (por defecto): arrastre horizontal relativo, 110 px del centro al tope (ajustable).
  **Flechas**: mantener la de cada lado gira a ritmo de mano (1,2 rad/s de rueda). «Recto» endereza en los dos.
- Pedal **Deslizar** (por defecto): arrastre vertical relativo, velocidad proporcional (curva ^1,6 para
  tener más control lento), soltar frena. **Botones**: mantener adelante o atrás.
- Con un pulgar apoyado en el volante o en el pedal, los botones responden igual al otro dedo: el navegador no les da
  el click y se lo da `principal.js` si el toque fue corto y quieto. Después de «De nuevo» o «Última parada», ese
  pulgar sigue manejando sin levantarlo. En Ajustes también, aunque cambiar los mandos rehaga el que tiene el pulgar,
  y tocar afuera de la hoja la cierra.
- En un doble toque, el segundo no cuenta si donde estaba el botón apareció otra cosa (lo que abrió o cerró el primero).
- «Compartir» atiende un toque por segundo: un doble toque copia el link (o abre una sola hoja de compartir) y cuenta
  un solo «compartido».
- Teclado: flechas/WASD, Espacio frena, Shift despacio, C endereza, R reinicia, Z deshace, H ver cómo se hace, Enter
  siguiente, Esc menú (o cierra Ajustes; en el menú no hace nada). Las flechas y el Espacio manejan solo con un
  intento en juego. En el menú, en Ajustes y en los paneles son del navegador, igual que Enter sobre un enlace o un
  botón (Enter en «Recto» endereza) y las combinaciones con Ctrl, Cmd o Alt, menos Ctrl+Z y Cmd+Z, que deshacen. El
  Espacio con que se venía frenando, o el que se aprieta hasta 0,8 s después de que se ve el panel (0,8 s después del
  choque y 1,7 s después de ganar, porque el de victoria llega 0,9 s después: `mostrarPanel()` suma la demora de
  `panel-demora` leída del CSS), sigue siendo del freno: no activa el botón del panel.

### Interfaz

- **Estilo del sitio** (pedido del dueño del 2026-12-10): el menú es una página más del sitio (el mismo
  encabezado y barra de secciones, «Juego» como página actual, los niveles como filas de la portada) y los
  paneles, botones y tarjetas son los de `../css/styles.css`, en claro y en oscuro. Jugando no se ve el
  encabezado. **Sin emojis:** íconos de línea de `../js/iconos.js`; solo quedan glifos de texto (✕, →, ←,
  ▶︎ con U+FE0E). La suite lo controla.
- HUD: niveles, título, deshacer (volver a la última parada), pista (ver cómo se hace), reiniciar (instantáneo),
  horizontal y ajustes (con la hoja abierta, el intento queda en pausa; la hoja abre siempre desde arriba). Píldora
  con tiempo y movimientos, arriba a la izquierda (en la cochera, con el celular parado, abajo a la derecha: arriba
  tapaba el auto contra la pared del fondo). Etiqueta en cm al obstáculo más cercano (< 1 m) y sensor con pitidos.
  Parado, entre 350 y 520 px de ancho, el título va en dos o tres renglones; si no entra en tres (con la letra
  agrandada, o «Entraste de contramano» a 350 px), termina en «…»: así la barra no crece y el cartel del nivel sigue
  entrando en la escena.
- El cartel del nivel se va con el primer toque. Parado, en la cochera va a media altura, entre la cochera 14 y el
  auto: arriba tapaba la cochera. En horizontal va arriba al medio, en el lugar de la píldora del
  tiempo, que aparece cuando el cartel se va: así se ven el auto y la meta. Los paneles de choque y de victoria se
  ubican en la mitad de la escena opuesta al punto que hay que ver, también al girar el celular; el de victoria
  llega 0,9 s después, para que se vea dónde quedó el auto. En horizontal, el del choque es una franja
  arriba o abajo con los tres botones en fila. El de victoria va al costado opuesto al auto, al otro costado o en una
  franja arriba o abajo con los cuatro botones en fila: donde menos tape el auto y, si empatan, el lugar (lo mide
  `ubicarPanel()`; al costado ocupa dos tercios de la escena y en «El portón de casa» llegaba a tapar el auto
  entero). Mientras una franja está arriba, la píldora del tiempo no se ve (con la de victoria, recién cuando llega
  el panel). Con la franja de victoria abajo, el aviso «Link copiado» sale justo arriba de ella. Si no entran (letra
  grande, zoom, pantalla baja), se desplazan con el dedo y abren desde el título. Los botones chicos de abajo de los
  paneles, acostado o forzado, van sin relleno a los costados; si el rótulo no entra (568 × 320, el forzado de
  320 px, letra grande), corta con guion («Repeti-ción»; si el navegador no tiene diccionario de guiones, sin guion)
  en vez de salirse del botón.
- **Zoom con dos dedos:** agranda el menú y Ajustes, como en el resto del sitio, y lo agrandado se recorre con el dedo.
  Por eso la hoja de Ajustes y el menú acostado no llevan `overscroll-behavior: contain`: frena el arrastre en la caja
  y la vista agrandada no se mueve. Manejando, el zoom está bloqueado (`permitirAgrandar()` en `js/principal.js`): un
  nivel agrandado deja los botones afuera y no se puede achicar. No sacar ese bloqueo.
- **Repetición** (botón del panel de victoria): el intento ganado, sin lo deshecho ni la espera de antes de arrancar,
  en pantalla completa sin HUD ni controles, para grabar la pantalla y armar reels. Las bandas oscuras de arriba y
  abajo quedan libres para textos. Un toque en la escena muestra «Ver otra vez» y «Salir» sin esperar el final.
- `?fps` en la dirección muestra los cuadros por segundo en el HUD.

### Clips para los reels

`node juego/herramientas/grabar-reel.mjs <nivel>` graba un nivel en 1080 × 1920 a 60 cuadros por segundo, sin HUD,
controles, textos ni sonido, y lo guarda en `reels/`, al lado de `web/` (fuera del repositorio). No graba la pantalla:
calcula cada cuadro con el motor del juego y lo pinta con su dibujo, así que no se pierde ninguno y sale siempre igual.
Nada sale a internet ni cuenta en la medición. Con `--ayuda` están todas las opciones; las que más se usan:

- `--escena=`: `solucion` (la de siempre), `situacion` (el nivel quieto, para el gancho), `solucion-con-marcas` (con
  el recorrido y los autos fantasma), `toque` (un intento que termina tocando algo) o `todas`.
- `--crucero=`, `--pausa=` y `--velocidad=`: el ritmo. La cochera dura 45 s; con
  `--crucero=8 --pausa=0.3 --velocidad=1.2`, 27.
- `--zoom=0.75 --subir=144`: deja toda la escena fuera de lo que tapa la interfaz de Instagram.
- `--prores`: además del MP4, un ProRes 422 HQ para editar.

Lo propio de cada nivel (en qué toca, los retoques de centímetros para que el clip termine derecho y los cambios del
dibujo) está en `TOQUES`, `RETOCADAS` y `DIBUJO` de `grabar-reel-escenas.js`. Un nivel que no esté ahí se graba igual:
el toque se arma solo a partir de la solución.

### Ver cómo se hace y guía

Pedido del dueño (no le salía la cochera): que nadie se frustre sin poder aprender la solución.

- **Dónde se abre:** la pista del HUD, «Ver cómo se hace» en el panel del toque, «Ver cómo» al ganar con más
  movimientos que el mínimo, la tecla H y la ruta `#/<nivel>/como` (link directo a la solución, por
  ejemplo para un reel).
- **Demostración:** la solución de `js/soluciones.js` manejada por el motor del juego a 1,1 m/s (≈ 4 km/h),
  con pausas al cambiar de sentido. El volante y el pedal de la pantalla se mueven solos (con el esquema
  elegido). En el piso: el recorrido de cada movimiento (verde adelante, celeste atrás) y un auto
  fantasma numerado donde frena. Una franja dice «Paso 2 de 6 · Atrás · volante todo a la derecha →
  todo a la izquierda · hasta la marca 2», con la parte en curso resaltada; al final dice «La idea» del nivel.
  Anterior, pausa y siguiente arriba (en horizontal, donde van los botones del HUD); tocar la escena pausa.
- **«Probalo vos»:** reinicia el nivel con el recorrido marcado. El paso que se muestra sigue a las marcas: pasa al
  siguiente cuando el auto queda quieto en la marca (a menos de 3 cm, o del 2 % de un paso largo), apenas pasado o ya
  sin lugar para seguir (menos de 4 cm libres en la segunda mitad del paso), y también cuando, a menos de 50 cm de la
  marca, se aleja de ella más de lo que le faltaba. Frenar a mitad, arrancar en falso o ir y volver unos centímetros
  no lo adelantan. ✕ saca la guía.
- **Ganar con la guía** no deja récord ni da el reto por cumplido (seguirla siempre da el mínimo): el
  panel dice «Lo hiciste con la guía. ¿Te sale sin ayuda?» y su botón principal (y Enter) reinicia sin
  la guía. Cuenta como guiado todo intento que arrancó con la guía, aunque se la saque en el medio.
- En vertical la franja va entre el HUD y la escena (no tapa el nivel). En horizontal va sobre la escena, arriba o
  abajo: del lado en que menos tapa, en ese paso, el auto y el lugar adonde va (`ubicarFranja()` lo mide); en la
  cochera, siempre abajo y más angosta. El lado se vuelve a elegir si cambian la orientación o el tamaño de la escena
  (girar el celular, «Jugar en horizontal», Ajustes), también en pausa, en «La idea» y en «¡Bien!»: `medir()` lo
  compara con lo que anotó `ubicarFranja()`.
- Los textos de los pasos salen solos de la solución (tramos < 25 cm no se nombran): si cambia una solución,
  cambian. «La idea» está escrita a mano: si cambia la maniobra, releerla.

### Medición

Es la del sitio (`../js/medicion.js`): el juego la arranca con `fijas: { seccion: 'juego' }`, así que todos sus
eventos dicen `seccion: 'juego'`. Las reglas, los eventos del juego y cómo probarla están en
[`../CLAUDE.md`](../CLAUDE.md), «Medición anónima». El apagado está en Ajustes («Privacidad») y es la misma
elección que la casilla del pie del sitio.
