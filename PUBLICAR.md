# Publicar «Sacá el registro»

Desde la etapa 6 de la integración (2026-12-10) el sitio entero, con el teórico en `/` y el juego en `/juego/`,
se publica en Cloudflare, en `sacaelregistro.com.ar`. `examen-conducir.vercel.app` queda solo para la mudanza.
**Cada publicación necesita el OK del dueño.** La primera fue el 2026-12-10 (ver «Registro de publicaciones»).

Esta es la única guía de publicación. La de `../juego/` quedó archivada el 2026-12-10 junto con esa carpeta: publicar
desde ahí reemplazaría todo el sitio por el juego viejo, solo (por eso su `wrangler.jsonc` pasó a llamarse
`wrangler.jsonc.archivado`).

| Dirección | Qué sirve | Cómo se publica |
|---|---|---|
| `sacaelregistro.com.ar` y `www` | El sitio entero. | Worker `sacaelregistro` de Cloudflare (`wrangler.jsonc`) con lo que arma `herramientas/preparar-publicacion.mjs` en `publicar/`: `npx wrangler@4 deploy`. |
| `examen-conducir.vercel.app` | La página de mudanza en `/` y el service worker de apagado en `/sw.js`. Todo lo demás redirige (308) a la misma ruta del dominio nuevo. | Vercel (`vercel.json`, carpeta `dominio-viejo/`), con cada push a `main` de GitHub. El build corre `node test/test.mjs`. |

## Primera publicación (hecha el 2026-12-10): el orden importa

Primero Cloudflare y después Vercel. Si el dominio viejo mudaba antes, la gente llegaba con su progreso al juego,
que ocupaba la raíz de `sacaelregistro.com.ar` y no sabe recibirlo.

1. **Armar y probar** (no publica nada):

   ```bash
   node herramientas/preparar-publicacion.mjs   # corre las dos suites y arma publicar/ con su _headers
   node test/test-navegador.mjs --publicar      # publicar/ servido como Cloudflare, con la CSP
   node juego/test/test-navegador.mjs           # el juego en navegador, con la CSP
   ```

2. **Publicar en Cloudflare** (con el OK del dueño; `wrangler login` ya está hecho, con una sola cuenta):

   ```bash
   npx wrangler@4 deploy
   ```

   Reemplazó al juego que ocupaba la raíz. Los links de los reels (`/?r=reel03#/cochera`, `#/3`, `?n=3`) siguen
   andando: la portada los manda a `/juego/` con su `?r=`. Desde esta publicación la copia de prueba
   `sacaelregistro.sacaelregistro.workers.dev` deja de responder (`workers_dev: false`).

3. **Comprobar el dominio nuevo.** Toda visita automática va con `?medicion=prueba`. `node test/test-publicado.mjs`
   hace estas comprobaciones y las del paso 5 (la mudanza, con un perfil de Chromium nuevo y progreso inventado),
   menos dos que van a mano: mirar PostHog (Live) y abrir el dominio viejo en un celular que ya lo usaba.
   - `curl -sI https://sacaelregistro.com.ar/` responde 200 con `content-security-policy`, `x-content-type-options`
     y `x-frame-options`.
   - `curl -sI https://sacaelregistro.com.ar/no-existe` responde 404, y `/juego` hace 307 a `/juego/`.
   - En el navegador, `https://sacaelregistro.com.ar/?medicion=prueba` y
     `https://sacaelregistro.com.ar/?medicion=prueba#/cochera`: la portada y el juego en la cochera, sin errores en
     la consola (un error de CSP ahí significa que algo quedó en línea).
   - En PostHog (Live), las visitas aparecen marcadas como prueba.

4. **Mudar el dominio viejo** (con el OK del dueño: es el push a GitHub). `integracion` sale de `main`, así que el
   push es un avance directo, sin cambiar de rama:

   ```bash
   git push origin integracion:main
   ```

   Vercel corre la suite. Si falla, no publica y el dominio viejo sigue como estaba.

5. **Comprobar el dominio viejo:**
   - `curl -sI https://examen-conducir.vercel.app/` responde 200 con la página de mudanza (`cache-control: no-cache`).
   - `curl -s https://examen-conducir.vercel.app/sw.js` devuelve el service worker de apagado, sin redirigir.
   - `curl -sI https://examen-conducir.vercel.app/js/app.js` responde 308 con
     `location: https://sacaelregistro.com.ar/js/app.js`.
   - En el navegador, `https://examen-conducir.vercel.app/?medicion=prueba#/examen` termina en
     `https://sacaelregistro.com.ar/?r=examen-conducir&medicion=prueba#/examen`.
   - Con un celular que haya usado el teórico viejo: al abrirlo llega al dominio nuevo con su progreso (mejor
     examen y «Último resultado» en la portada).

## Las publicaciones siguientes

- **Cambios del sitio:** `node herramientas/preparar-publicacion.mjs` y `npx wrangler@4 deploy`. Siguen valiendo las
  reglas del `?v=` y del service worker de `CLAUDE.md`. Después, `node test/test-publicado.mjs` y una fila en el
  registro de abajo.
- **Si cambió un nivel (la geometría, el nombre o la situación) o el dibujo del juego:** antes de armar,
  `node juego/herramientas/generar-imagenes.mjs` rehace la imagen que se ve al compartir el link del juego
  (`juego/img/compartir.png`) y la de cada nivel (`juego/img/niveles/`). Las páginas `/juego/<nivel>/` las escribe
  `preparar-publicacion.mjs` con los textos del nivel: no hay nada que tocar a mano.
- **Push a `main`:** solo cambia el dominio viejo, que publica siempre lo mismo (`dominio-viejo/`). Sirve para
  guardar el código en GitHub; no publica el sitio.

## Cómo funciona la mudanza

- **Progreso.** El del teórico vive en el `localStorage` de `examen-conducir.vercel.app`, y otro dominio no lo
  puede leer. La página de mudanza (`dominio-viejo/index.html`) junta las claves `examen-conducir:*`, `boceto-ux:*`
  y `tema` y redirige a `https://sacaelregistro.com.ar/?r=examen-conducir#traspaso=…`.
  - El fragmento no llega a ningún servidor.
  - En el dominio nuevo, `js/traspaso.js` (el primer import de `js/app.js`) guarda solo lo que todavía no
    existe ahí y deja la dirección con la ruta original (`#/examen`). Ni el router ni la medición ven el traspaso.
  - Si la dirección pasara de 1 MB, quedan afuera primero la práctica a medias, el último resultado y el
    historial. El resumen de los simulacros y el tema viajan siempre.
  - La copia en el dominio viejo no se borra, así que la mudanza se puede repetir. Un traspaso nunca pisa lo que ya
    hay del lado nuevo, y la práctica a medias llega una sola vez: si se termina o se descarta acá, no vuelve.
- **Copia sin conexión.** Quien ya usó el teórico tiene el service worker viejo instalado. La página de mudanza
  lo desregistra y borra sus cachés (`examen-conducir-*`) antes de irse. Además, `/sw.js` sirve uno que se
  apaga solo: el navegador lo baja al revisar si hay versión nueva.
  - **No borrar `dominio-viejo/sw.js` ni sacar `sw.js` de la excepción de `vercel.json`.** Un navegador nunca
    sigue una redirección para el service worker: el viejo quedaría instalado.
- **App instalada desde el dominio viejo.** Abre la página de mudanza y sigue en el navegador. Para tenerla como
  app, hay que volver a instalarla desde `sacaelregistro.com.ar`.
- **Medición.** La visita que llega por la mudanza se cuenta con `ref = examen-conducir`. La página de mudanza
  pasa `?medicion=prueba` cuando lo trae, así las comprobaciones siguen marcadas del otro lado.
- **Buscadores.** La página de mudanza lleva `noindex` y `canonical` al dominio nuevo. `robots.txt` y
  `sitemap.xml` redirigen a los del dominio nuevo, que lista la portada y `/juego/`.
- **Cuánto tiempo mantenerlo:** sin fecha. Vercel no cobra, y cada visita al dominio viejo trae a alguien con
  su progreso.

## Si algo sale mal

- **El sitio nuevo tiene un problema:** `npx wrangler@4 rollback` vuelve a la versión anterior del Worker (antes de
  `bb2b58ef`, la del 2026-12-12, estaba `b4fd4e72`, la primera del sitio entero; antes de esa, `32a31418`, la del
  juego solo en la raíz). Con la mudanza ya hecha, conviene arreglar y volver a publicar antes que volver atrás: la
  gente del teórico ya está llegando al dominio nuevo.
- **El service worker del sitio nuevo deja a la gente con una versión rota:** «Interruptor de apagado» en
  `CLAUDE.md`, ahora con el prefijo `sacaelregistro-`.
- **La mudanza tiene un problema:** arreglarla y volver a pushear. «Instant Rollback» ya no lleva al teórico viejo:
  el plan gratis de Vercel solo vuelve al deploy de producción inmediatamente anterior, y ese (`rh5rrkxgt`) también es
  de la mudanza. Para que el dominio viejo vuelva a servir el sitio entero: `git show 4d149d6:vercel.json > vercel.json`,
  poner ahí `"buildCommand": ""` (la suite exige la mudanza y frenaría el deploy), commit y push a `main` con el OK
  del dueño.
- **La CSP bloquea algo publicado:** aparece como error en la consola. Se arregla en el código, sin
  `unsafe-inline`. Si es urgente, `herramientas/encabezados.mjs` arma la política para el próximo
  `preparar-publicacion.mjs`.

## `sacaelregistro.com` (si el dueño decide comprarlo)

Se decidió tenerlo redirigido al `.com.ar`, pero no está comprado: cuesta ≈ US$11 por año y lo decide el dueño.
Hoy el nombre no resuelve. Si lo compra, todo se hace en el panel de Cloudflare, sin tocar el código:

1. **Domain Registration → Register Domains:** comprar `sacaelregistro.com` (con tarjeta). Queda agregado a la
   cuenta solo.
2. En `sacaelregistro.com` → **DNS → Records**: dos registros **A** con la nube naranja (**Proxied**), nombres `@` y
   `www`, contenido `192.0.2.1`. Es una dirección de relleno: no llega a ningún lado, solo hace que Cloudflare
   atienda el pedido y lo redirija.
3. En `sacaelregistro.com` → **Rules → Redirect Rules → Create rule**:
   - Cuando: *Hostname* **is in** `sacaelregistro.com` y `www.sacaelregistro.com`.
   - Entonces: tipo **Dynamic**, expresión `concat("https://sacaelregistro.com.ar", http.request.uri.path)`,
     código **301**, con **Preserve query string** (así no se pierde el `?r=` de los reels).
4. Comprobar: `curl -sI "https://sacaelregistro.com/juego/?r=prueba"` responde 301 con
   `location: https://sacaelregistro.com.ar/juego/?r=prueba`.

## Links de los reels

Cada nivel tiene su página: `https://sacaelregistro.com.ar/juego/cochera/?r=reel04`. Al compartirla muestra el nombre
y la imagen de ese nivel, y `?r=` dice en PostHog qué reel trajo a cada persona (un nombre distinto por reel). Los
niveles: `cuadra`, `vuelta`, `justo`, `porton`, `doble-fila`, `encerrado` y `cochera`.

- Para abrir directo «Ver cómo se hace»: `/juego/cochera/?r=reel04#/cochera/como`.
- Los links viejos (`/juego/?r=reel04#/cochera`, `/?r=reel03#/cochera`, `#/3`, `?n=3`) siguen andando y conservan el
  `?r=`.

## Registro de publicaciones

| Fecha | Qué | Versión | Comprobado |
|---|---|---|---|
| 2026-12-10 | Primera publicación del sitio entero en Cloudflare (etapa 6), con el OK del dueño. | Worker `b4fd4e72` (reemplazó a `32a31418`, el juego solo), desde el commit `b630d20`. | Encabezados, 404 y CSP sin violaciones en todas las pantallas; links de los reels, service worker (36 de 36 archivos) y medición marcada como prueba. |
| 2026-12-10 | Mudanza de `examen-conducir.vercel.app`: push a `main` (`4d149d6..b630d20`), con el OK del dueño. | Deploy de producción `rh5rrkxgt` de Vercel (el anterior era `5mpq24gfy`). | 308 a la misma ruta, con la consulta; `/` y `/sw.js` sin redirigir; la mudanza de punta a punta con progreso inventado. `node test/test-publicado.mjs`: 40 de 40. |
| 2026-12-10 | Push a `main` (`b630d20..ecdfd84`), con el OK del dueño: el registro de la etapa 6 (`28d80d0`) y la documentación de la etapa 7 (`ecdfd84`). Solo documentos y pruebas: la mudanza no cambió. | Deploy de producción `1p2imgupc` de Vercel, desde `ecdfd84` (el anterior era `rh5rrkxgt`). Cloudflare no se tocó (Worker `b4fd4e72`). | `node test/test-publicado.mjs`: 40 de 40. |
| 2026-12-12 | Segunda publicación del sitio entero, con el OK del dueño: los cuatro niveles nuevos (`cuadra`, `vuelta`, `justo` y `porton`), la página de cada nivel, la medición por sección y los arreglos de las dos revisiones del 2026-12-11. Push a `main` (`ecdfd84..` este commit) en la misma tanda. | Worker `bb2b58ef` (reemplazó a `b4fd4e72`), desde el commit `0bfa702`. | `node test/test-publicado.mjs`: 42 de 42 (antes del push); las siete páginas de nivel con su imagen, `VERSION_ARMAZON` `1-5eef78f05fc9` y los `?v=` nuevos (46, 8 y 9) en lo servido. |

Falta, a mano: abrir el dominio viejo en un celular que haya usado el teórico (paso 5).
