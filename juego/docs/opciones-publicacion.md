# Opciones para publicar el juego

Preparado el **1 de diciembre de 2026** para que decida el dueño. Precios y condiciones consultados
ese día (fuentes al final): verificarlos al pagar.

> **Decidido el mismo día:** el dueño eligió la recomendación completa: «¿Cómo salís?»,
> `comosalis.com.ar` más el `.com`, Cloudflare y PostHog. Las compras, las cuentas y la publicación
> son suyas.
>
> **Cambio del 2026-12-09:** antes de comprar nada, el dueño reemplazó el nombre por **«Sacá el
> registro»** (`sacaelregistro.com.ar` más el `.com`; libres en las tres zonas ese día). El sitio no
> es solo el juego: tiene que decir que sirve para practicar el teórico y sacar el registro.
> «¿Cómo salís de esta?» queda como nombre del juego y de la serie de reels. Hosting y medición no
> cambian. Lo de abajo sobre el nombre queda como historia.

## Recomendación en una tabla

| Decisión | Recomiendo | Costo |
|---|---|---|
| Nombre | **«¿Cómo salís?»** (el juego de estacionar sigue llamándose «¿Cómo salís de esta?») | — |
| Dominio | **comosalis.com.ar**; opcional, **comosalis.com** redirigiendo al principal | $8.500 por año; el .com, ≈ US$11 por año |
| Hosting | **Cloudflare** (archivos estáticos) | Gratis |
| Medición | **PostHog**, con un identificador anónimo en el navegador | Gratis hasta 1 millón de eventos por mes |
| Cuándo | Con los 3 niveles actuales, apenas estén las cuentas | ≈ 1 día de trabajo mío después de que decidas |

## 1. Nombre

Disponibilidad consultada en el registro de cada zona (RDAP de NIC Argentina, Verisign y Google
Registry; contrastada con WHOIS para `.com.ar`) el 2026-12-01. «Libre» significa que no figura
registrado; se confirma recién al comprar.

| Nombre | .com.ar | .ar | .com | .app | A favor | En contra |
|---|---|---|---|---|---|---|
| **comosalis** («¿Cómo salís?») | libre | libre | libre | libre | Es el gancho de los reels. Tiene doble sentido: salir de un lugar justo y «¿cómo saliste en el examen?», así que sirve también para el teórico y el práctico. Es corto y está libre en las cuatro zonas. | Es una frase común: difícil de registrar como marca y otros creadores la usan. |
| **sacaelregistro** («Sacá el registro») | libre | libre | libre | libre | Dice para qué sirve el producto y es lo que la gente busca. Le queda bien a un pase pago. | Es largo y genérico, con poca personalidad; el juego no se luce. |
| **maniobra** | libre | libre | tomado | libre | Es neutro y describe lo que se practica (y lo que toma el examen práctico). | Le falta tono rioplatense y el .com está tomado. |
| **volantazo** | libre | libre | tomado | libre | Es pegadizo, rioplatense y fácil de recordar. | Dicho en voz alta se puede escribir «volantaso». Suena a maniobra imprudente y el .com está tomado. |

También se consultaron `comosalisdeesta` (libre en las 4), `probalovos` (libre en las 4; es el
cierre de los reels, pero no sirve como marca), `marchaatras` (libre en las 4), `saliste` y
`maniobras` (.com tomado) y `manejate` (tomado en .com.ar, .com y .app).

**Por qué «¿Cómo salís?»:** el reel ya promociona el nombre. Además, a diferencia de «¿Cómo salís de
esta?», queda bien sobre el teórico y el pase pago. Antes de imprimir nada con la marca conviene buscarla en
el INPI. El usuario de Instagram (@comosalis o parecido) lo tenés que mirar vos: no se puede consultar
sin una sesión iniciada.

## 2. Dominio

| Zona | Precio | Dónde | Requisitos |
|---|---|---|---|
| `.com.ar` | $8.500 por año (alta y renovación) | NIC Argentina | CUIT o CUIL y Clave Fiscal nivel 2 o más; el trámite se hace en Trámites a Distancia (TAD). Vence a los 12 meses. |
| `.ar` | $25.500 por año | NIC Argentina | Los mismos. Es más corto (`comosalis.ar`), pero mucha gente agrega el «.com» por costumbre. |
| `.com` | ≈ US$10,5 a 11,2 por año | Cloudflare (cobra lo que cobra el registro, sin recargo) | Una cuenta de Cloudflare y una tarjeta. El DNS tiene que quedar en Cloudflare. |
| `.app` | ≈ US$8,20 el primer año y US$14,20 las renovaciones | Cloudflare | Lo mismo. Obliga a usar HTTPS, que es justamente lo que vamos a tener. |

Recomiendo `.com.ar` como dominio principal: el producto es para Argentina y es lo más barato.
Comprar también el `.com` cuesta menos de un dólar por mes y evita que otro lo tome si el nombre
crece. Un dominio de NIC Argentina se delega a los servidores de nombres del hosting que elijas.

## 3. Hosting

Una visita nueva pide hoy 13 archivos: el HTML, la hoja de estilos y 11 módulos JS.

| Opción | Costo | Límites que importan | Uso comercial |
|---|---|---|---|
| **Cloudflare** (Workers con archivos estáticos) | Gratis | Los pedidos de archivos estáticos son gratis e ilimitados. Solo el código propio del servidor tiene tope (100.000 por día), y el juego no lo usa. Tiene centros de datos en Argentina. | Permitido |
| **Vercel Hobby** (ya tenés cuenta; ahí está `web/`) | Gratis | 1 millón de pedidos y 100 GB por mes. Son ≈ 75.000 visitas nuevas: un reel que pega fuerte lo pasa, y si se pasa el sitio queda frenado hasta 30 días. | **No**: el plan es para uso personal y no comercial. |
| **Vercel Pro** | US$20 por mes | 10 veces el tope de Hobby, y después cobra el excedente | Permitido |
| GitHub Pages | Gratis | — | Descartado: no admite sitios comerciales. |

**Recomiendo Cloudflare:** no tiene tope de tráfico para archivos estáticos ni cláusula de uso no
comercial. Cuando llegue el cobro con Mercado Pago, sus Workers sirven para recibir los avisos de
pago sin mudarse. Requiere crear una cuenta gratis (la creás vos). Vercel Hobby sirve para arrancar
sin cuentas nuevas, con dos condiciones: mudarse antes de cobrar y aceptar el riesgo del tope.

## 4. Medición

El brief pide tres cosas: **llegadas** (y desde qué reel), **niveles jugados** y **regreso**.

El regreso es lo difícil en celular. Las analíticas «sin cookies» (Plausible, Vercel Web Analytics,
Cloudflare Web Analytics, Umami) no guardan nada en el navegador. Como mucho reconocen al visitante
por su IP y su navegador, con una clave que cambia cada día o cada mes. Con datos móviles la IP
cambia seguido, y el que vuelve aparece como nuevo. Para medir el regreso hace falta un **identificador anónimo y
aleatorio guardado en el navegador**: no es un dato personal, pero hay que avisarlo.

| Opción | Costo | Llegadas | Niveles | Regreso | Nota |
|---|---|---|---|---|---|
| **PostHog** | Gratis hasta 1 millón de eventos por mes; no pide tarjeta | Sí | Sí: eventos propios y embudo nivel 1 → 2 → 3 | Sí: retención al día 1 y al día 7 | Se le manda cada evento con unas líneas propias, sin su librería, que pesa más que el juego entero. Guarda los datos un año en el plan gratis. |
| Umami Cloud | Gratis hasta 100.000 eventos por mes (≈ 20.000 visitas), 6 meses de datos | Sí | Sí | Flojo en celulares (no guarda identificador) | Liviano y simple. |
| Cloudflare Web Analytics | Gratis | Sí | No (no tiene eventos propios) | No | Sirve de complemento si el hosting es Cloudflare. |
| Medición propia (un Worker de Cloudflare más su base de datos) | Gratis | Sí | Sí | Sí | Es lo más privado, pero los tableros hay que armarlos: más trabajo. |
| Google Analytics 4 | Gratis | Sí | Sí | Sí | Descartado: script pesado y cookies de Google en un juego que tiene que cargar al instante. |

**Recomiendo PostHog.** Mandaría unos 5 eventos por visita, así que el millón alcanza para unas
200.000 visitas por mes:

- `visita`: con el reel de origen, la orientación y si viene del navegador de Instagram.
- `nivel`: el resumen de cada nivel jugado (intentos, toques, segundos, si ganó).
- `victoria`: con guía o sin guía.
- `demostracion`: cuando alguien abre «Ver cómo se hace».

Configuración:

- **Origen de cada visita:** cada reel lleva su propio link con un parámetro (por ejemplo
  `?r=reel03`), así se sabe qué reel trae gente.
- **Privacidad:** se desactiva el guardado de IP en PostHog y se agrega un aviso breve («medimos de
  forma anónima qué niveles se juegan; no pedimos datos personales»).
- **`web/`:** sigue sin analítica. Esa regla es de ese sitio y la medición del juego no lo toca.
  *Cambió el 2026-12-10:* con la integración se mide todo el sitio con la misma medición (ver
  `../../CLAUDE.md`, «Medición anónima»).

## 5. Qué falta para salir

**Lo tuyo (plata y cuentas):**

1. Elegir el nombre.
2. Registrar el `.com.ar` en NIC Argentina (por TAD) y, si querés, el `.com`.
3. Crear las cuentas de Cloudflare y PostHog.
4. Autorizar la publicación.

**Lo mío (código, ≈ 1 día):**

1. Programar la medición: el identificador, los eventos y el aviso de privacidad.
2. Preparar el sitio para publicar:
   - Título, descripción e imagen para cuando se comparte el link.
   - Caché larga para los archivos con versión.
   - La configuración del hosting.
3. Dejar armado el tablero de PostHog con llegadas por reel, el embudo de niveles y el regreso.
4. Probarlo en tu celular ya con el dominio y HTTPS. Con HTTPS también se puede sumar el giro
   automático por acelerómetro dentro de Instagram.

**Cuándo:** con los 3 niveles alcanza. El brief pide medir antes de hacer decenas de niveles, y cada
reel nuevo puede traer su nivel nuevo con su propio link.

## Fuentes (consultadas el 2026-12-01)

- NIC Argentina, aranceles vigentes: <https://nic.ar/es/dominios/aranceles>
- Requisitos para registrar un .com.ar (CUIT/CUIL, Clave Fiscal nivel 2, TAD), nota de enero de 2024:
  <https://www.iprofesional.com/tecnologia/397387-cual-es-el-costo-de-registrar-un-dominio-en-internet-en-argentina>
- Vercel Hobby (cupos y pausa de 30 días): <https://vercel.com/docs/plans/hobby>; uso no comercial:
  <https://vercel.com/docs/limits/fair-use-guidelines>
- Cloudflare, archivos estáticos gratis e ilimitados:
  <https://developers.cloudflare.com/workers/static-assets/billing-and-limitations> y
  <https://developers.cloudflare.com/workers/platform/pricing/>
- PostHog, primer millón de eventos gratis y sin tarjeta: <https://posthog.com/docs/product-analytics/pricing>;
  un proyecto y un año de datos en el plan gratis: <https://posthog.com/pricing>
- Umami Cloud, plan Hobby: <https://umami.is/docs/cloud/faq>
- Precios de .com y .app en Cloudflare (comparador externo, noviembre de 2026):
  <https://domainoffer.net/tld/com/cloudflare> y <https://domainoffer.net/tld/app/cloudflare>
