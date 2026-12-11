# Plan: integrar el teórico y el juego en «Sacá el registro»

> **Plan cumplido:** las siete etapas se hicieron el 2026-12-10. Lo que sigue quedó como se escribió esa mañana,
> con cada etapa marcada al terminarla; el estado vigente está en [`../../CLAUDE.md`](../../CLAUDE.md).

Escrito el **10 de diciembre de 2026** a pedido del dueño: integrar de verdad el sitio del teórico
(`../web/`, publicado en <https://examen-conducir.vercel.app>) con el juego, en `sacaelregistro.com.ar`.
El juego tiene que quedar como una sección aparte y el simulador de estacionamiento tiene que adoptar el
estilo gráfico del juego.

> **Decidido por el dueño el 2026-12-10:**
> - Medir todo el sitio con PostHog: anónimo, con aviso y con apagado. Reemplaza el «sin analítica» de
>   `web/`.
> - Commits locales como respaldo, sin subir a GitHub sin su OK.
> - Rótulo genérico para el banco de preguntas: un municipio, sin nombrarlo, hasta sumar otros bancos o
>   tener algo oficial.
> - Todo el sitio, el juego incluido, con exactamente el estilo publicado en Vercel (estructura, colores
>   del tema claro y del oscuro, tipografía) y sin emojis: íconos de línea minimalistas. Reemplaza la idea
>   de armonizar los colores del sitio con los del juego (etapa 2).
> - La escena del simulador se queda con el dibujo del juego (etapa 4); el estilo de Vercel rige para todo
>   lo demás.
> - Base `web/` y título «Prepará tu examen de conducir» bajo la marca: lo eligió Claude, con lo
>   reversible a su cargo.

## Lo que hay hoy

| | `web/` (teórico) | `juego/` (juego) |
|---|---|---|
| Publicado en | `examen-conducir.vercel.app` (Vercel) | `sacaelregistro.com.ar` (Cloudflare) |
| Contenido | 133 preguntas oficiales de un municipio, 137 señales, simulacro de 50 + 20, catálogo, repaso espaciado y estacionamiento (teoría en 14 pasos más simulador guiado de 3 maniobras) | 3 niveles, «Ver cómo se hace», guía y repetición |
| Código | ≈ 5.200 líneas JS, 466 imágenes (5,3 MB), service worker, PWA | ≈ 3.000 líneas JS, sin service worker |
| Git | Repo con remoto en GitHub, historia completa | Repo local **sin ningún commit** |
| Medición | **Ninguna**: es una decisión del dueño en `web/CLAUDE.md` | PostHog anónimo, con aviso y apagado |
| Estilo | Claro y oscuro, tokens `--sim-*` | Oscuro, auto naranja, dibujo propio |

## Cómo quedaría

- **`sacaelregistro.com.ar/`**: la portada de la marca, con estas secciones:
  - **Preguntas**, **Señales** y **Examen**: el teórico de hoy.
  - **Estacionar**: la teoría en 14 pasos y el simulador guiado, con el dibujo del juego.
  - **Juego · ¿Cómo salís de esta?**: los niveles.
- **`sacaelregistro.com.ar/juego/`**: el juego como sección aparte, con el encabezado y la barra de
  secciones del sitio (en el menú compacto, «← Sacá el registro»). Los links con `#/cochera` que ya existan siguen funcionando: redirigen a `/juego/#/cochera`.
- **`examen-conducir.vercel.app`**: redirige al dominio nuevo, para que no queden dos copias.
- **Una sola base de código, una suite, un `PUBLICAR.md` y un hosting** (Cloudflare).

## Recomendación de base: `web/`

El sitio unificado conviene armarlo sobre `web/`, sumándole el juego como carpeta `juego/` adentro:

- Es lo más grande y más cuidado: rutas, service worker, accesibilidad y una suite con muchas reglas.
  Mudarlo es más riesgoso que mudar el juego.
- Ya tiene GitHub como respaldo. `juego/` no tiene ni un commit.
- Lo que se muda del juego: la configuración de Cloudflare (`wrangler.jsonc`), el `_headers` con la CSP,
  la medición y `preparar-publicacion.mjs`.
- Vercel queda solo para redirigir el dominio viejo.

## Etapas

1. **Respaldo.** Primer commit de `juego/` y una rama `integracion` en `web/`, sin subir nada a GitHub
   hasta que el dueño lo decida (un push genera una vista previa pública en Vercel).
2. **Marca y portada.**
   - «Sacá el registro» como marca, con «Prepará tu examen de conducir» como título de la portada; es una
     decisión del dueño en `web/`, se consulta.
   - La tarjeta del juego en la portada.
   - Colores, estructura y tipografía: los del sitio publicado, en claro y oscuro (pedido del dueño del
     10-12, que reemplazó armonizarlos con los del juego). **Hecha el 2026-12-10.**
3. **Juego como sección.**
   - Mover el juego a `web/juego/`: página propia, rutas `#/cuadra`, `#/encerrado` y `#/cochera`, el
     encabezado del sitio y la redirección de los links viejos.
   - Sus pruebas (222 + 75 ese día; después, 7 pasaron a la suite del sitio) corren desde `web/`:
     `node juego/test/test.mjs` y `node juego/test/test-navegador.mjs`.
   - Con el estilo del sitio: sus botones, tarjetas, encabezado y barra de secciones, e íconos de línea en
     vez de emojis. **Hecha el 2026-12-10.**
4. **Simulador con el estilo del juego.**
   - El simulador guiado y los 14 fotogramas de la teoría se dibujan con el pintor del juego: autos,
     colores, piso y marcas.
   - Si conviene, también con su física, que es la del simulador ampliada (esquinas redondeadas, contacto
     exacto). **Hecha el 2026-12-10 solo con el dibujo:** la física queda la del simulador, porque los
     fotogramas, la checklist y el autopiloto dependen de ella y el cambio no se ve.
   - Se mantienen todos los invariantes de `web/CLAUDE.md`:
     - 14 pasos generados por el simulador, nunca ilustraciones a mano.
     - La checklist de 4 criterios y el coach con una instrucción por paso.
     - El autopiloto que completa las 3 maniobras sin choques.
     - El sentido espejado, la accesibilidad y la vista de celular en vertical.
5. **Medición en todo el sitio** (el dueño la aprobó el 2026-12-10). **Hecha el 2026-12-10.**
   - Los mismos principios que en el juego: anónima, con aviso y con apagado. Un solo módulo (`js/medicion.js`,
     el del juego mudado al sitio), un mismo identificador y una sola elección para apagarla: la casilla del
     pie o la de los ajustes del juego. La casilla queda a la vista en el pie (decisión del dueño del
     2026-12-10).
   - Eventos nuevos: cada pantalla con su sección, práctica o examen iniciado y terminado con su resultado
     (uno por práctica en vez de uno por pregunta respondida), maniobra terminada en el simulador, señales
     guardadas sin conexión e instalación de la app.
   - El service worker no manda nada. Solo se mide el sitio publicado: las vistas previas de Vercel no.
6. **Seguridad y publicación.** **Publicada el 2026-12-10, con el OK del dueño**
   ([`../../PUBLICAR.md`](../../PUBLICAR.md)).
   - CSP para todo el sitio: hay que sacar 2 scripts inline del `index.html` de `web/`. Hecho: pasaron a
     `js/tema-inicial.js` y `js/aviso-carga.js`; los anchos de las barras van por CSSOM y el estilo del
     `<noscript>`, por `@media (scripting: none)`. La suite controla que no vuelva nada en línea, y una prueba en
     Chromium con la CSP puesta (`test/test-navegador.mjs`) recorre el sitio sin una sola violación.
   - Las cabeceras de `vercel.json` pasan al `_headers` de Cloudflare. Hecho (`herramientas/encabezados.mjs`),
     con `Permissions-Policy` y un solo `Cache-Control` por ruta.
   - Service worker con cachés renombradas. Hecho: `sacaelregistro-*`.
   - Publicar en `sacaelregistro.com.ar` con el OK del dueño y redirigir `examen-conducir.vercel.app`. Armado:
     `wrangler.jsonc` con `"404-page"` y sin `workers.dev`; en Vercel queda solo `dominio-viejo/` (página de
     mudanza y service worker de apagado) y el resto redirige con 308. Orden: primero Cloudflare, después el
     push a `main`. **Hecho el 2026-12-10:** Worker `b4fd4e72` y push a `main` (`b630d20`), comprobados en
     producción con `test/test-publicado.mjs` (40 de 40).
7. **Documentación.** Un solo `CLAUDE.md` y un solo `PUBLICAR.md` para el sitio. `juego/` queda archivado
   como historia. **Hecha el 2026-12-10:**
   - [`../../CLAUDE.md`](../../CLAUDE.md) es la guía única: absorbió reglas, decisiones, pendientes, invariantes e
     ideas del juego.
   - La referencia técnica del juego quedó en [`../README.md`](../README.md), y su registro de estado, en
     [`../../docs/INFORME.md`](../../docs/INFORME.md) (§ 21).
   - [`../../PUBLICAR.md`](../../PUBLICAR.md) es el único y suma la redirección del `.com`, por si el dueño lo compra.
   - `../../../juego/` quedó archivado: su `wrangler.jsonc` pasó a llamarse `wrangler.jsonc.archivado`, para que
     no se pueda publicar desde ahí.
   - `Probar juego.command` sirve `web/`; la vista previa «juego» de `.claude/launch.json`, desde el 2026-12-11.

Cada etapa termina con la suite completa en verde, capturas en celular (vertical, horizontal e Instagram)
y un informe al dueño. Las etapas 2 y 4 cambian lo que se ve: se muestran antes de seguir.

## Decisiones del dueño que hacen falta

1. **Medición en el teórico.** Revierte el «sin analítica» de `web/` (está marcado «no revertir sin
   preguntar»).
2. **Base del sitio:** `web/` (recomendado) o `juego/`.
3. **Commits locales** como respaldo durante el trabajo, sin subir a GitHub.
4. **Título de la portada:** «Sacá el registro» como marca y «Prepará tu examen de conducir» como título,
   o solo la marca.
5. **Jurisdicción** (el brief pide preguntarla en esta etapa): de qué municipio son las 133 preguntas y
   cómo rotularlo para gente de otras provincias. `web/` lo dejó «en espera hasta que haya algo oficial».

## Riesgos

- **Cambios visibles:** el teórico está publicado y lo usa gente; la portada y el simulador van a cambiar.
  Hasta publicar, todo vivió en la rama `integracion`; desde el 2026-12-10 está entera en la `main` de GitHub.
- **Service worker:** quien ya visitó `examen-conducir.vercel.app` tiene su copia sin conexión. Al
  redirigir el dominio hay que dejar ahí un service worker que se apague solo; el «interruptor» de
  `web/CLAUDE.md` sirve para eso. **Resuelto en la etapa 6:** `dominio-viejo/sw.js` es ese interruptor y
  `vercel.json` no redirige `/sw.js` (un navegador no sigue redirecciones para el service worker); además, la
  página de mudanza lo desregistra y borra sus cachés antes de irse.
- **Progreso guardado:** el progreso del teórico (claves `examen-conducir:*`) y la elección sobre la
  medición viven en el `localStorage` de `examen-conducir.vercel.app`, que otro dominio no puede leer. Al
  redirigir, quien llega a `sacaelregistro.com.ar` empieza de cero, salvo que se arme un traspaso (por
  ejemplo, una página en el dominio viejo que pase el progreso en el link de la redirección) o se avise.
  Visto en la etapa 5. **Resuelto en la etapa 6** con esa página: `dominio-viejo/index.html` manda el progreso
  en el fragmento (`#traspaso=…`, no llega a ningún servidor) y `js/traspaso.js` lo guarda del lado nuevo sin pisar
  nada. En el dominio viejo no había elección sobre la medición que pasar: `main` nunca midió.
- **Simulador:** cambiar el dibujo es seguro. Cambiar la física obliga a regenerar los 14 fotogramas y
  volver a validar el autopiloto. Si algo no cierra, el simulador conserva su física y solo cambia el
  dibujo.
