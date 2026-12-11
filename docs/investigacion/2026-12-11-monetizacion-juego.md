# Cómo se monetiza hoy un juego web

> Investigado el 2026-12-11 con búsquedas web hechas por agentes y fuentes verificadas una por una donde se pudo. Lo que
> dice «sin confirmar» no se pudo comprobar. Los números son para decidir, no para publicar.

## En corto

- Cobrar directo es la vía que mejor encaja, y nada de lo leído la contradice. De un pase de $4.999 quedan unos $4.619
  con Mercado Pago [1]. Pide un servidor chico [3], monotributo [10] y un botón de arrepentimiento [15].
- Los precios de referencia en la Argentina son de pases para el teórico: $4.999 por 180 días [18] y $14.900 por
  90 [19][20]. No apareció ninguna venta comprobable de esos pases ni un juego web de estacionar que cobre directo.
- Los anuncios en el sitio propio dejan poco: unos US$700 al año con 50.000 páginas vistas por mes, a un valor único
  para toda América [53]. Con público argentino hay que esperar menos (inferencia).
- De los dos portales grandes, CrazyGames deja seguir con el sitio propio [23], pero exige inglés [26] y una prueba de 7
  a 21 días sin ingresos [24]. Poki pide exclusividad en la web por 5 años [29].
- Los distribuidores dejan al empezar del 33 % [38] al 70 % [43] de los anuncios, sin decir qué gana un juego chico.
- La mayoría no gana plata con juegos: es el 63 % de las 445 respuestas de la encuesta Gamedev.js 2025 [36].
- Probaría primero un pase único del sitio entero, recién con unas 2.200 personas por mes desde la Argentina. Con esa
  gente se empata la cuota del monotributo si paga el 0,5 %, una tasa supuesta (cuenta propia).

## El detalle

Las fuentes son firmes para condiciones, comisiones y normas (contratos y páginas oficiales) y flojas para ingresos:
casi todas son de empresas que venden el servicio. Las cuentas propias están marcadas y usan IVA del 21 %.

### 1. Cobro directo

| Medio | Comisión | De $4.999 te quedan (cuenta propia) | Qué hay que saber |
|---|---|---|---|
| Mercado Pago, al instante | 6,29 % + IVA [1] | $4.619 | Puede variar según la provincia [1] |
| Mercado Pago, a 35 días | 1,49 % + IVA [1] | $4.909 | Hay plazos intermedios de 10 y 18 días [1] |
| Ualá Bis, link de pago | 4,9 % + IVA [6] | $4.703 | No dice cuándo acredita [6] |
| Talo, por transferencia | 1 % + IVA [7] | $4.939 | Pide ser monotributista o responsable inscripto [7] |

- **Servidor.** La orden de pago se crea con una clave privada que no puede estar en el navegador [3], y volver a la
  página de «pago aprobado» no prueba que pagó: hay que confirmarlo con Mercado Pago [4]. Son tres rutas (crear la
  orden, recibir el aviso, entregar el pase; inferencia) y entran en los 100.000 pedidos diarios gratis de
  Cloudflare [5]. El link de pago evita programar [2], pero el pase se mandaría a mano (inferencia).
- **Impuestos.** El monotributo A cuesta $49.527 por mes y admite hasta $12.009.410 por año [10]; si además trabajás en
  relación de dependencia, pagás solo $5.586 [10][11]. Los valores cambian en enero y julio [13]: releelos antes de
  cobrar. Se suman la factura C electrónica [12] e Ingresos Brutos, con retenciones de 0 a 5 % [14].
- **Arrepentimiento.** El comprador tiene 10 días corridos [16], más que un pase de 7. El sitio tiene que mostrar desde
  el primer acceso un «Botón de arrepentimiento» sin registro previo, un botón de baja y un canal de reclamos [15], y
  avisar de ese derecho justo antes del pago: si no, el plazo no vence [17]. La disposición exceptúa al que ya usó el
  servicio [15]; la ley y el Código no lo prevén [16][17]. Contá con devoluciones y consultalo con un abogado.
- **Otras.** Para vender afuera, Paddle cobra 5 % + US$0,50 por venta [8] y no excluye a la Argentina [9]. Por Cafecito,
  dos simuladores gratuitos muestran 7 aportes de $1.000 y 74 de $100 [22].

### 2. Portales grandes

| | CrazyGames | Poki |
|---|---|---|
| Exclusividad | No; si la das, 50 % más por 2 meses [23] | Sí, 5 años en la web, según contrato [29] |
| Lo que te queda | No dice el porcentaje; paga desde 100 euros [25] | 50 %; 100 % si llega directo o por redes [30] |
| Prueba de entrada | 7 días y 500 partidas, o 21 días [24] | 3 minutos de promedio; luego 5, o 10 en simulación [31] |
| Cobro propio adentro | Solo con aprobación [23] | No admite compras [32] |
| Promocionar tu sitio | Con permiso escrito [23] | Pide sacar los enlaces salientes [32] |
| Qué cambiar en el juego | Inglés [26] y su SDK [24] | Su SDK; PostHog, solo si lo aprueban [33] |

- La guía de CrazyGames admite un enlace en el menú, pero no a una versión jugable [26]: no podría ir a `/juego/`. Las
  actualizaciones no les pueden llegar más tarde que a otros sitios [23].
- Poki también paga una vez, sin exclusividad, por juegos ya publicados en otras webs o de nicho [29]; no dice cuánto.
- El techo es Drive Mad, de autos: más de US$1 millón en 12 meses en Poki, sin aclarar cuánto cobró su autor [35]. Más
  parecido al tuyo es BMG, de autos con física y hecho por una persona: según su distribuidora, en Yandex Games dejaba
  lo de un café por día con 500 a 1.000 jugadores diarios, y Poki lo rechazó con 4 minutos de promedio [37].

### 3. Distribuidores, vidrieras y licencias

| Sitio | Tu parte | Cobrás desde | Qué hay que saber |
|---|---|---|---|
| GameDistribution | 33 % del neto [38] | 100 euros [38] | Pide inglés y la misma versión que en otros sitios [38] |
| Y8 | 50 % [39] | US$100 [39] | No pide exclusividad [39] |
| GameMonetize | 45 % [41] | US$30 [41] | Trustpilot ocultó su puntaje y borró reseñas falsas [42] |
| Playgama | 70 a 90 % en sitios asociados [43] | US$100 [43] | En su propia red, 50 % [43] |
| itch.io | 90 % por defecto [46] | US$5 [46] | Solo donaciones en la web [45]; retendría 30 % (inferencia) [46] |

En Y8, el juego de estacionar mejor puntuado de la primera página suma unas 4.200 partidas desde febrero de 2026; en una
muestra de 13, los que pasan el millón son de 2016 o antes [40]. En licencias hay precios pedidos, no ventas: de US$20 a
US$550 entre desarrolladores chicos [49] y US$3.999 por uno de estacionar en MarketJS [50]. Coolmath Games, que pone de
ejemplo estacionar en un lugar angosto [48], licencia juegos y los deja en tu sitio; no dice cuánto paga [47].

### 4. Anuncios en el sitio propio

| Referencia | Cada mil | Qué mide |
|---|---|---|
| Calculadora de AdSense | US$1,21 en América; 1,80 en Europa, Medio Oriente y África [53] | Páginas de juegos |
| AppLixir | unos US$2,2 en noviembre de 2023, 2024 y 2025 [57] | Videos que el jugador elige ver, web |
| Tenjin | US$30,25 en Estados Unidos, 3,44 en México y 3,08 en Brasil [56] | Lo mismo, en apps de Android |
| Superads, sin decir la moneda | 7,49 en la Argentina y 19,49 en el mundo [60] | Lo que paga quien anuncia en Meta |

- Con 10.000 jugadores por día y un 5 % que mira un video, el ejemplo de AppLixir da US$225 por mes a US$15 el
  millar [58]. Con el valor que midió la misma empresa [57] serían unos US$33 (cuenta propia).
- El formato de Google para juegos exige una cuenta de AdSense aprobada y no garantiza el sí [51]; se puede pedir desde
  la Argentina [52]. AppLixir trabaja desde 5.000 usuarios por día [59].
- AdSense solo da soporte a una CSP con una clave nueva en cada visita [54]. La del sitio solo admite scripts propios:
  habría que aflojarla y que el Worker arme cada página. Además suma cookies, aun sin personalizar [55].

## Qué significa para el producto

Un pase de $4.999 deja unos US$2,70 (a $1.700 por dólar, el cambio que surge de examenes.com.ar [21]): lo mismo que unas
2.250 páginas vistas con anuncios, al valor de la calculadora de Google [53] (cuenta propia).

| Vía | Qué exige | Qué deja | Qué riesgo tiene | Qué cambia en el sitio |
|---|---|---|---|---|
| Pase propio | Monotributo [10], servidor [3] | 92 % del precio [1] | Que paguen pocos | 3 rutas y botones legales |
| CrazyGames | Inglés [26] y SDK [24] | No lo publica [25] | No pasar la prueba | Nada: versión aparte |
| Poki | Exclusividad web [29] | 50 % de los anuncios [30] | Quedar atado 5 años | El juego sale de `/juego/` |
| Distribuidores | Su SDK y anuncios [38] | 33 a 70 % de los anuncios [38][43] | Poco alcance | Nada: versión aparte |
| Anuncios propios | AdSense aprobado [51] | US$1,21 el millar [53] | Poca plata y cookies | CSP más floja [54] |
| Licencias | Adaptar el juego [47] | Se piden US$20 a 3.999 [49][50] | Que nadie compre | Nada |

En este orden las probaría:

1. **Un pase único del sitio entero, con Mercado Pago.** Es tu plan, tiene precios de referencia y no mete scripts
   ajenos: se paga en la página de Mercado Pago y la CSP puede quedar igual (inferencia). Tendría que incluir el
   teórico, porque esos precios son del teórico, y durar 90 días o más, como los de referencia [18][20]. Condiciones:
   - Que el teórico cubra varias jurisdicciones: el de $4.999 dice cubrir 24 provincias [18]; el tuyo, un municipio.
   - Unas 2.200 personas distintas por mes desde la Argentina, dos meses seguidos. La cuota completa del monotributo se
     cubre con 11 pases (cuenta propia [1][10], sin Ingresos Brutos ni devoluciones) y supuse que paga el 0,5 %; con el
     1 % alcanzan 1.100. No hay una tasa medida: Playgama dice que a menudo es menos del 2 %, en compras dentro del
     juego y sin publicar la muestra [44]. La primera tanda sirve para medirla, no para ganar plata.
2. **CrazyGames, si te interesa el público de afuera.** Depende del juego, no de tu tráfico: inglés, más de los 3
   niveles de hoy y partidas largas. Los mejores de conducir de ahí, de carreras y derrapes, promedian 8,7 minutos [27].
   Ya hay competencia: Realistic Car Parking, de octubre de 2026, tiene 15 exámenes de autoescuela, con estacionar en
   paralelo, y 13.174 votos [28]. Antes habría que medir cuánto juega el que se va sin ganar: hoy no se registra.
3. **Anuncios en el sitio propio**, recién con más de 5.000 jugadores por día [59] y mayoría de países como Estados
   Unidos [56]. Aun con 10.000 por día, el ejemplo publicado da US$225 por mes [58].
4. **Poki, no por ahora.** El juego es la puerta de entrada al sitio y el acuerdo por defecto lo saca de ahí [29].

Hoy no hay nada que contratar. En PostHog ya podés mirar personas por mes, cuántas vuelven y desde qué país llegan.

## Lo que no se pudo confirmar o no se encontró

- El cupo de búsquedas web se agotó: todo salió de abrir páginas conocidas y sus enlaces. Puede haber casos sin ver.
- Cuánto gana un juego chico en cualquiera de estos portales, y qué porcentaje reparte CrazyGames.
- Cuánto pagan los anuncios web en la Argentina. Dynamoi no la publica: el US$0,17 del brief quedó sin comprobar [61].
- Qué parte de la gente compra un pase así: los 12.400 alumnos que declara el sitio de $4.999 no tienen respaldo [18].
- Los costos de Mercado Pago por provincia (error 403) y si exige CUIT o monotributo para Checkout Pro.
- Si haber usado el pase quita el derecho a arrepentirse: la disposición [15] y la ley [16] no coinciden.
- Si Poki negociaría dejar el juego en tu sitio: al pie de la letra no [29], pero Obby Roads sigue en el suyo [34].
- Si tu sitio rompe la exclusiva de 2 meses de CrazyGames [23], y si paga a 30 o a 60 días: sus textos no coinciden.
- Las condiciones de Newgrounds, Kongregate, Game Jolt y Minijuegos: no se pudieron leer completas o son viejas.
- Cómo andan los anuncios de Google en el navegador de Instagram y cuánto se pierde al cobrar por PayPal o Payoneer.

## Preguntas para el dueño

1. ¿Ya sos monotributista o trabajás en relación de dependencia? Define si el empate son 11 pases por mes, 2 o ninguno.
2. ¿El pase incluiría el teórico y el juego, o el juego queda siempre gratis porque es lo que se difunde?
3. ¿Aceptás un botón de arrepentimiento visible en la portada? Hoy lo legal va plegado en «Información».
4. ¿Te interesa el público de otros países? Si es que sí, lo primero es el juego en inglés.
5. ¿Cuánto tendría que dejar por mes para que valga la pena? Con 2.200 personas y el 0,5 % apenas se empata.

## Fuentes

«s. f.»: sin fecha. Todas se leyeron el 2026-12-11; las marcadas con * las leyó un solo agente, sin segunda lectura.

1. Mercado Pago, Checkout: https://www.mercadopago.com.ar/herramientas-para-vender/check-out (s. f.)
2. Mercado Pago, link de pago: https://www.mercadopago.com.ar/herramientas-para-vender/link-de-pago (s. f.)
3. Mercado Pago, claves: https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/go-to-production (s. f.)
4. Mercado Pago, URL de retorno (s. f.):
    https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-orders/web-integration/configure-back-urls
5. Cloudflare, precios de Workers: https://developers.cloudflare.com/workers/platform/pricing/ (2026-12-08)
6. Ualá Bis, link de pago: https://www.ualabis.com.ar/link-de-pago (s. f.)
7. Talo, precios y portada: https://talo.com.ar/pricing.md (2026-05-18)
8. Paddle, precios: https://www.paddle.com/pricing (s. f.)
9. Paddle, países: https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle (s. f.)
10. ARCA, categorías del monotributo: https://www.arca.gob.ar/monotributo/categorias.asp (2026-08-01)
11. ARCA, tipos de monotributo: https://www.arca.gob.ar/monotributo/ayuda/tipos-de-monotributo.asp (s. f.)
12. ARCA, facturación*: https://www.arca.gob.ar/monotributo/ayuda/facturacion.asp (s. f.)
13. Ley 24.977, art. 52: https://www.argentina.gob.ar/normativa/nacional/ley-24977-51609/actualizacion (s. f.)
14. COMARB, SIRTAC: https://www.ca.gob.ar/preguntas-frecuentes/sistemas/sirtac (s. f.)
15. Disp. 954/2025: https://www.argentina.gob.ar/normativa/nacional/disposici%C3%B3n-954-2025-417152/texto (2025-09-04)
16. Ley 24.240, art. 34: https://www.argentina.gob.ar/normativa/nacional/ley-24240-638/actualizacion (s. f.)
17. Código Civil y Com.: https://servicios.infoleg.gob.ar/infolegInternet/anexos/235000-239999/235975/norma.htm (s. f.)
18. SimuladorExamenDeConducir, precios: https://simuladorexamendeconducir.com.ar/precios (2026-12)
19. ExamenDeManejo, simulador: https://examendemanejo.com.ar/simulador (s. f.)
20. ExamenDeManejo, términos: https://examendemanejo.com.ar/terminos (s. f.)
21. examenes.com.ar, planes*: https://examenes.com.ar/plans (s. f.)
22. Cafecito, perfiles testconducir y testedeconducir: https://cafecito.app/testconducir (s. f.)
23. CrazyGames, contrato: https://files.crazygames.com/documents/developer_terms_20250818.pdf (2025-08-18)
24. CrazyGames, etapas de publicación: https://docs.crazygames.com/ (2026-12-07)
25. CrazyGames, preguntas frecuentes: https://docs.crazygames.com/faq/ (2026-12-07)
26. CrazyGames, requisitos de jugabilidad: https://docs.crazygames.com/requirements/gameplay/ (2026-12-07)
27. CrazyGames, juegos de conducir: https://docs.crazygames.com/resources/monetizing-driving/ (2026-12-07)
28. CrazyGames, ficha de Realistic Car Parking: https://www.crazygames.com/game/realistic-car-parking (2026-12)
29. Poki, tipos de acuerdo: https://developers.poki.com/guide/revenue-deal-types (s. f.)
30. Poki, reparto: https://developers.poki.com/guide/working-with-poki (s. f.)
31. Poki, pruebas: https://developers.poki.com/guide/how-testing-works (s. f.)
32. Poki, requisitos: https://developers.poki.com/guide/requirements-quality (s. f.)
33. Poki, recursos externos*: https://developers.poki.com/guide/external-resources-policy (s. f.)
34. Blog de Poki, Obby Roads: https://poki.com/blog/tall-teams-launches-obby-roads-poki (2025-12-10)
35. Blog de Poki, juegos de autos: https://poki.com/blog/game-intelligence-car-games (2026-09-29)
36. Encuesta Gamedev.js 2025: https://gamedevjs.com/survey/2025/ (2025-12-24)
37. Blog de Playgama, caso BMG* (2026-09-23):
    https://playgama.com/blog/main/10m-gameplays-in-two-months-how-bmg-ragdoll-car-race-scaled-on-youtube-playables-with-playgama/
38. GameDistribution, contrato: https://static.gamedistribution.com/terms/developer.html (2025-06-19)
39. Y8, términos: https://developer.y8.com/terms (2026-12-09)
40. Y8, Steer Parking y otras 12 fichas*: https://www.y8.com/games/steer_parking (s. f.)
41. GameMonetize, preguntas frecuentes: https://gamemonetize.com/faq (s. f.)
42. Trustpilot, GameMonetize*: https://www.trustpilot.com/review/gamemonetize.com (2026-11-02)
43. Playgama, pagos: https://wiki.playgama.com/playgama/faq/payments-and-statistics.md (s. f.)
44. Playgama, guía de cobro: https://wiki.playgama.com/playgama/guides/monetization/best-practices.md (s. f.)
45. itch.io, juegos HTML5: https://itch.io/docs/creators/html5 (s. f.)
46. itch.io, pagos: https://itch.io/docs/creators/payments (s. f.)
47. Coolmath Games, desarrolladores: https://developers.coolmathgames.com/ (s. f.)
48. Coolmath Games, criterios: https://www.coolmathgames.com/game-review-guidelines (s. f.)
49. Foro HTML5GameDevs, licencias: https://www.html5gamedevs.com/topic/73335-paid-licensing/ (2026-02-23)
50. MarketJS, Valet Parking: https://www.marketjs.com/item/valet-parking/ (s. f.)
51. AdSense, H5 Games Ads: https://support.google.com/adsense/answer/1705831?hl=en (s. f.)
52. AdSense, formulario de H5 Games Ads: https://adsense.google.com/start/h5-game-ads-apply/ (2026-11-20)
53. AdSense, datos de la calculadora: https://adsense.google.com/start/calculator-data.json (2024-12-09)
54. AdSense, CSP: https://support.google.com/adsense/answer/16283098?hl=en (s. f.)
55. AdSense, anuncios sin personalizar*: https://support.google.com/adsense/answer/9007336?hl=en (s. f.)
56. Tenjin, anuncios en juegos (datos de 2024)*: https://tenjin.com/blog/ad-mon-gaming-2026/ (2026-10-29)
57. AppLixir, CPM: https://www.applixir.com/blog/november-cpm-and-fill-rate-trends-a-four-year-breakdown/ (2025-12-01)
58. AppLixir, ejemplo: https://www.applixir.com/blog/is-adding-rewarded-ads-worth-it-for-small-web-games/ (2026-03-12)
59. AppLixir, portada: https://www.applixir.com/ (2026-11-19)
60. Superads, Meta en la Argentina: https://www.superads.ai/facebook-ads-costs/cpm-cost-per-mille/argentina (s. f.)
61. Dynamoi, YouTube por país: https://dynamoi.com/data/youtube-adsense-rpm (2026-12-07)
