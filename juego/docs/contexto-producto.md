# Contexto del producto (brief del dueño)

Copia textual del brief con el que arrancó el juego, el **1 de diciembre de 2026**. Resume un
análisis hecho a fines de noviembre de 2026 en otra conversación. **Los números son hipótesis de
trabajo**, salidos de pocas búsquedas web: verificarlos antes de apoyar una decisión en ellos.

Nota agregada al guardarlo: el brief no menciona `../web/`, que ya es un sitio publicado
(<https://examen-conducir.vercel.app>) con el banco de 133 preguntas, 137 señales, repaso espaciado
y un simulador de estacionamiento guiado. El HTML original (`simulador_examen_conducir.html`) no está
en esta carpeta sino en `~/Downloads/`. Así era el 1 de diciembre; desde el 10 de diciembre de 2026 el teórico y
el juego son un solo sitio en `web/`, con una sola guía: [`../../CLAUDE.md`](../../CLAUDE.md).

---

Quiero armar un producto web para aprender a manejar y sacar la licencia en Argentina, y que con el tiempo me genere ingresos. Lo vas a construir conmigo a lo largo de varias sesiones. A fines de noviembre de 2026 lo analicé a fondo en otra conversación con Claude, y te dejo todo ese contexto porque cambió bastante la idea original. Lo primero que necesito es un prototipo jugable, no un plan.

## De dónde viene

Hace unos meses hice `simulador_examen_conducir.html` (está en esta carpeta) para estudiar mi propio examen teórico, que aprobé. Es un solo HTML autocontenido con 133 preguntas multiple choice en un array `{q, opts, ans}`, sacadas del material de estudio que me dieron para rendir. Leelo antes de asumir qué hace.

Mi idea original era publicarlo con un buen dominio, ponerle anuncios y promocionarlo por Instagram. Se me ocurrió porque en Instagram me aparece el anuncio de alguien que vende un PDF con las preguntas y "trampas" del examen, y es solo un PDF, no una simulación. También quiero sumar minijuegos de estacionamiento por niveles: vista aérea, el auto lo manejás vos, situaciones complicadas de la vida real (meterte en un lugar muy justo o salir de uno), cada nivel más difícil y con maniobras más precisas. Es el formato de los reels de "¿cómo salís de esta situación?", pero jugable en vez de un video editado. Más adelante podría ser una app que junte juego, teórico y práctico.

## Lo que salió del análisis

Fueron unas pocas búsquedas web, no un estudio de mercado. Tomalo como hipótesis de trabajo y volvé a verificar cualquier número antes de apoyar una decisión en él.

**El teórico solo no alcanza.** Ya hay simuladores gratis y buenos. servidos.ar (https://servidos.ar/examenes-gratis/licencia-de-conducir/auto-clase-b) sortea 40 preguntas de un banco oficial de 378 de la Provincia de Buenos Aires, con el mismo tiempo, la misma nota de aprobación y las preguntas eliminatorias del examen real. La app "Examen de manejo" tiene más de 61.000 descargas. Los bancos oficiales son públicos (PBA: https://www.gba.gob.ar/static/seguridadvial/docs/cuestionario.pdf) y cambian según la jurisdicción, así que mis 133 preguntas cubren una sola.

**Anuncios más publicidad paga no cierra.** El tráfico argentino paga muy poco. La única referencia que encontramos es de YouTube, no de display web: US$0,17 cada 1.000 vistas argentinas contra US$1,12 de promedio entre mercados (Dynamoi). Un clic de Meta Ads en Argentina tuvo una mediana mensual de entre US$0,03 y US$0,63 en el último año, con promedio cercano a US$0,19 y en suba (Superads). Con esa referencia, un clic pago cuesta lo que dejan cientos o miles de visitas con anuncios. El del PDF puede pagar publicidad porque vende algo, y eso es una señal de que parte de este público paga por preparar el examen.

**Juegos de estacionar hay muchos, pero queda un hueco.**
- Dr. Parking 4: unos 195 millones de instalaciones y más de US$500.000 por mes estimados, 73% por compras y 27% por anuncios (AppGoblin). Tiene 80 niveles y las reseñas piden más niveles y más dificultad.
- Parking Mania: vista aérea, 160 niveles, los últimos 50 pagos.
- Parking Pro: Top-Down Challenge (PS4/PS5), Parking Simulator y Try Hard Parking (Steam): precisión con vista aérea, pero en consola y PC.
- Car Parking Multiplayer 1 y 2, Real Car Parking 2: simuladores 3D con mundo abierto, tuneo y multijugador. Es otra propuesta.
- Parking Jam 3D, Car Out!, Bus Jam: puzzles de deslizar autos, no se maneja.

Lo que no encontramos en ninguno es la combinación de situaciones reales al estilo de los reels con algo que además sirva para preparar el examen práctico. Esa es la apuesta.

## La dirección

Este es el orden, y cada paso se justifica solo si el anterior funcionó:

1. **El juego primero, en web.** Es lo que me diferencia y lo que se puede compartir. Web y no app porque quien ve un reel tiene que estar jugando a los pocos segundos de tocar el link, y una app son meses de trabajo antes de saber si a alguien le interesa.
2. **Distribución con mis propios reels.** Soy editor de video y motion designer, así que los reels de "¿cómo salís de esta?" los hago yo con capturas del juego y los cierro con "probalo vos" y el link. Es gratis y es mi ventaja real. La publicidad paga queda afuera mientras no haya algo que vender.
3. **El teórico como segundo módulo**, para Argentina, mejorando el simulador que ya tengo.
4. **Monetización cuando haya gente usándolo.** Si cobro, cobro directo (por ejemplo, un pase por unos días con Mercado Pago) en vez de depender de anuncios. Los anuncios tienen sentido si el juego trae tráfico de países donde pagan más, porque el juego no depende de Argentina.
5. **App** recién cuando la web tenga gente que vuelve.

Desde la primera versión pública quiero medir cuánta gente llega, cuántos niveles juega y si vuelve, porque sin eso no hay forma de decidir si pasar al paso siguiente.

El camino obvio, que es pulir el quiz, ponerle AdSense y lanzarlo, es justo el que el análisis descartó. Tampoco quiero cuentas de usuario, backend ni decenas de niveles antes de saber si manejar el auto se siente bien.

## Primer entregable: prototipo de 3 niveles

Tiene que responder una sola pregunta: ¿se siente bien manejar y estacionar este auto en un celular? Todo lo demás depende de eso.

- La gente va a llegar desde Instagram: celular, navegador interno de la app, pantalla vertical, datos móviles y muchos Android de gama media. Tiene que cargar rápido y jugarse con los pulgares, sin instalar nada ni registrarse.
- El auto tiene que doblar como un auto de verdad: giran las ruedas de adelante, el radio de giro es realista y en un lugar justo hay que ir y volver varias veces. Si rota sobre su centro como en un arcade, los niveles dejan de ser un problema de maniobra y el juego no sirve para practicar.
- Las colisiones tienen que ser exactas, porque los niveles difíciles se definen por centímetros.
- Tres situaciones reconocibles de la vida real y de dificultad creciente (por ejemplo, salir de un lugar donde te dejaron encerrado o meterte en un hueco donde entrás justo). La tercera tiene que exigir maniobras muy precisas. Reintentar tiene que ser instantáneo.
- Cada nivel con su propia URL, para que un reel pueda mandar directo al nivel que muestra.
- El arte puede ser simple por ahora, pero la composición tiene que funcionar en vertical, porque de las capturas del juego salen los reels.

La tecnología elegila vos con esas restricciones. El control táctil es lo más difícil de acertar: si dudás entre dos esquemas, dejame alternar entre ellos para compararlos. Verificá por tu cuenta todo lo que puedas (que corre, que las colisiones y la condición de victoria funcionan) y dejame una forma simple de probarlo en mi celular, porque la sensación de manejo solo la puedo juzgar yo jugando.

## Cómo trabajamos

Hablame en español rioplatense y sin vueltas: si algo que propongo es mala idea o los números no dan, decímelo. También programo, así que podés ser técnico.

Avanzá sin consultarme en todo lo reversible (código, estructura, librerías). Frená y preguntame antes de gastar plata, crear cuentas, tocar pagos, hacer público el sitio o definir nombre y dominio. Para esas cosas traeme opciones y decido yo.

Como esto va a llevar varias sesiones, guardá este contexto en el repo (en `CLAUDE.md` o similar) y mantené ahí un registro corto de decisiones y estado, así la próxima sesión no arranca de cero.

Al terminar cada etapa decime qué hiciste, cómo lo pruebo, qué verificaste y qué estás suponiendo, y qué decisión necesitás de mí.

## Lo que todavía no se investigó

- Qué maniobras toma el examen práctico en las principales jurisdicciones, para diseñar niveles que lo preparen.
- Cómo se monetiza hoy un juego web (anuncios dentro del juego, portales como CrazyGames o Poki) y qué requisitos tiene cada opción.
- Qué tendría que ofrecer el teórico para que valga pagar habiendo opciones gratis. Una posibilidad es explicar las preguntas trampa, que es lo que vende el del PDF.
- Con qué bancos oficiales conviene ampliar mis 133 preguntas. Preguntame en qué jurisdicción rendí cuando lleguemos a esa parte.

Empezá por guardar este contexto y mirar el HTML para saber qué hay, y después armá el prototipo.
