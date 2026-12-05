# Rediseño UX integral y sección de estacionamiento

> **Nota de promoción (2026-08-27).** Este registro describe el rediseño mientras vivía en `boceto-ux/`.
> La candidata fue promovida a `web/` (este repositorio) y publicada en producción; las rutas `boceto-ux/...`
> que aparecen abajo son históricas y hoy corresponden a los mismos archivos dentro de `web/`.
> Las marcas de prototipo, el cache-buster `boceto-9` y las claves `boceto-ux:*` fueron reemplazados
> durante la promoción (claves nuevas `examen-conducir:*`, con migración automática).
> Lo que cambió después de la promoción (modo juego, variante de sentido, poda de la portada y la
> etapa 1 del plan de mejoras del 26-09) está en la [sección 13](#13-cambios-posteriores-al-27-08).
> Donde el registro de abajo describe algo que después se retiró, se marca con **[retirado]**.

## Registro del 25 al 27 de agosto de 2026

**Estado:** implementación terminada y aprobada por el usuario como candidata a versión oficial.  
**Candidata:** `boceto-ux/`.  
**Producción anterior:** `web/`, repositorio Git conectado a Vercel, conservado sin cambios durante el boceto.  
**Publicación:** realizada el 2026-08-27 al promover la candidata a `web/`.  
**Última verificación documental:** 27 de agosto de 2026.

Documentos relacionados: [guía operativa para Claude Code](../CLAUDE.md) e [informe histórico y de fuentes](INFORME.md).

## 1. Propósito de este documento

Este documento reconstruye el trabajo completo desde el pedido inicial de analizar la página publicada hasta el último ajuste visual. Su objetivo es que una futura sesión de Claude Code pueda entender:

- qué problema se intentó resolver;
- cómo era la versión anterior;
- qué se cambió;
- cuándo se tomó cada decisión;
- por qué se eligió esa solución;
- qué archivos y contratos están relacionados;
- qué se verificó;
- qué sigue pendiente antes de publicar.

Las fechas se reconstruyeron a partir de la conversación, las capturas y los archivos del proyecto. Los horarios no son necesarios para operar el código y se omiten salvo cuando ayudan a ordenar cambios del mismo día.

## 2. Separación de versiones

El usuario pidió expresamente probar la implementación completa “en un boceto aparte” antes de tocar la web oficial. Esa decisión se mantuvo durante todo el proceso.

| Versión | Situación al comenzar | Situación al cerrar este registro |
|---|---|---|
| `web/` | Página oficial publicada en `https://examen-conducir.vercel.app`. | Sigue siendo la versión publicada. Su Git está limpio en el snapshot `990d47a`. |
| `boceto-ux/` | No existía como experiencia terminada. | Contiene el rediseño aprobado, probado y todavía no desplegado. |

La raíz del proyecto no es un repositorio Git. El repositorio y el vínculo de Vercel viven dentro de `web/`. Por eso la promoción futura debe hacerse dentro de ese repositorio y no sustituyendo carpetas a ciegas.

## 3. Elementos base que se preservaron

El rediseño cambió experiencia, navegación y presentación, pero no rehízo el material de estudio.

- Se conservaron 135 registros crudos de preguntas; 133 quedan utilizables tras los filtros de duplicados/respuesta.
- Se conservaron 321 registros e imágenes de señales; la interfaz expone las 137 pertenecientes al material de la app.
- Se conservaron las tres maniobras de estacionamiento.
- Se conservaron `js/data.js`, `js/dom.js`, `js/tema.js`, `config.js`, `dibujo.js` y `fisica.js` sin cambios estructurales entre la base y la candidata.
- La única corrección ajena al rediseño visual fue la explicación de “Ceda el paso”, reemplazada por una definición más precisa.
- La procedencia y las limitaciones del material siguen documentadas en `INFORME.md`.

## 4. Cronología completa

### 4.1 Auditoría inicial de toda la página — 25 de agosto

#### Pedido

Analizar la página publicada, proponer mejoras para que fuera más cómoda y prestar especial atención a Estacionamiento.

#### Antes

- La portada funcionaba principalmente como un menú de cinco tarjetas equivalentes.
- Estacionamiento era una página larga: ilustraciones, textos, referencias, errores y seguridad aparecían en bloques extensos.
- La teoría y el simulador se sentían como experiencias separadas.
- El simulador no hacía evidentes todos los criterios usados para evaluar.
- Reiniciar implicaba volver al comienzo.
- En móvil, el lienzo y los controles competían por poco espacio.
- Las prácticas y el examen perdían el progreso al salir o recargar.
- El examen era lineal: no se podía volver, marcar ni revisar antes de entregar.
- El catálogo cargaba 137 tarjetas visibles a la vez y mostraba textos largos.
- “Saltar al contenido” modificaba el hash e interfería con el router.
- El simulador capturaba el teclado globalmente.
- El resultado del simulador no se comportaba como un diálogo modal completo.

#### Dirección propuesta

- Convertir Estacionamiento en un recorrido claro: **Aprender → Practicar → Corregir**.
- Mostrar una acción, una escena y una referencia por paso.
- Llevar “Practicar ahora” directamente a la maniobra elegida.
- Incorporar checklist, ayuda contextual, evaluación provisional y repetición de fase.
- Hacer más cómoda la práctica móvil.
- Guardar progreso y permitir retomar.
- Mejorar examen, catálogo, navegación, footer y accesibilidad.

#### Motivo

Reducir carga cognitiva, dar continuidad entre sesiones y hacer visible qué debe aprender o corregir el usuario.

En esta etapa se realizó el análisis; todavía no se tocaron archivos.

### 4.2 Implementación del boceto completo y separado — 25 de agosto

#### Separación segura

**Antes:** solo `web/` funcionaba como versión oficial.  
**Después:** se creó `boceto-ux/` como copia funcional independiente y se le añadieron marcas explícitas de “Boceto”. `web/` quedó intacta.

**Motivo:** permitir pruebas iterativas sin arriesgar producción ni el historial de Vercel.

#### Portada y recorrido

**Antes**

- Encabezado “¿Qué querés practicar hoy?”.
- Cinco actividades con peso visual parecido.
- No existía continuación de sesión.

**Después**

- Estacionamiento pasó a ser la actividad destacada.
- Se incorporó el recorrido “1 · Aprender / 2 · Practicar / 3 · Corregir”. **[retirado el 30-08: ver §13]**
- Las otras actividades se agruparon bajo “Más formas de practicar”.
- La portada puede ofrecer continuar o descartar una sesión guardada.
- Puede mostrar intentos completados y mejores resultados de estacionamiento. **[el conteo de sesiones completadas (`textoSesiones`) se retiró en la simplificación de la portada]**

**Motivo:** transformar la portada en una guía de decisión y continuidad, no solo en un menú.

#### Teoría de estacionamiento

**Antes**

- Una página extensa por maniobra.
- Todos los pasos, ilustraciones, referencias, errores y seguridad estaban visibles a la vez.
- La cantidad de dibujos no coincidía necesariamente con la cantidad de pasos.
- El usuario debía asociar manualmente cada texto con una escena.

**Después**

- Pestañas para paralelo, oblicuo y perpendicular.
- Un solo paso visible por vez.
- Secuencias de 6, 4 y 4 pasos.
- Indicadores numerados con estado actual.
- Botones “Anterior”, “Practicar ahora” y “Siguiente”. **[desde el 30-08, Anterior y Siguiente son solo flechas con `aria-label`]**
- Cada paso reúne título, marcha, volante, instrucción y “Qué mirar”.
- Maniobra y paso se reflejan en la URL.
- Se recuerda localmente el último paso visto.
- “Practicar ahora” abre esa maniobra en modo guiado.

**Motivo:** relacionar una instrucción con una sola escena y permitir pasar inmediatamente de comprender a practicar.

#### Simulador

**Antes**

- HUD y acciones distribuidos alrededor del lienzo.
- Mensaje de guía separado.
- No había checklist persistente.
- No era posible repetir solo la fase actual.
- La evaluación se concentraba al final.

**Después**

- Vista de práctica inmersiva sin header ni footer.
- Canvas y controles a la izquierda; coach a la derecha en escritorio.
- HUD con velocidad, marcha y volante.
- Checklist en vivo conectado con los criterios reales.
- Evaluación provisional durante el intento.
- Snapshots para repetir únicamente el paso actual.
- Diagnósticos y mensajes de choque concretos.
- Modos guiado y libre.
- Controles táctiles 3 × 2, con símbolo y texto.
- Teclado activo únicamente si la escena tiene foco.
- Liberación de entradas al perder foco, ocultarse la pestaña o interrumpirse un puntero.
- Diálogo de resultado con `aria-modal`, fondo inerte, trampa y restauración de foco.
- Persistencia de intentos y mejor puntuación.
- Deep links para ejercicio, modo e inicio.

**Motivo:** mantener contexto, facilitar recuperación ante errores y mostrar exactamente qué falta para completar una maniobra.

#### Prácticas, preguntas y examen

**Antes**

- El progreso desaparecía al salir.
- El examen era secuencial y no permitía revisión.
- El feedback se centraba en correcto/incorrecto.

**Después**

- Autoguardado local de práctica y examen.
- Posibilidad de volver y cambiar una respuesta antes de entregar.
- Mapa de preguntas.
- Marcado para revisar.
- Contadores de respondidas, pendientes y marcadas.
- Revisión explícita previa a la entrega.
- Advertencia si quedan preguntas pendientes.
- Explicaciones, notas y fuente cuando existen. **[retirado: por la decisión del commit `bab1066` la interfaz no muestra fuentes ni notas internas; la etapa 1 del 26-09 terminó de sacarlas de la corrección. Queda solo la explicación]**
- Registro de intentos y mejores porcentajes.

**Motivo:** evitar pérdida de trabajo y dar una experiencia más cercana a un examen revisable.

#### Catálogo de señales

**Antes**

- 137 tarjetas se renderizaban juntas.
- La búsqueda se limitaba principalmente al nombre.
- Las descripciones largas estaban abiertas.

**Después**

- Paginación de 24 señales. **[desde el 30-08, con flechas sin texto y `aria-label`]**
- Filtros y conteo accesibles.
- Búsqueda por nombre, categoría, subcategoría y descripción.
- Explicaciones plegadas bajo “Ver explicación”.
- Acción “Practicar estos resultados”.
- Filtros adaptables y fijos durante el desplazamiento. **[retirado el 30-08: los filtros ya no son pegajosos]**

**Motivo:** reducir longitud y coste visual, encontrar señales por significado y convertir una búsqueda en una práctica.

#### Navegación, responsive y accesibilidad

- Navegación inferior fija con cinco destinos en móvil.
- Controles principales con áreas táctiles cómodas; en móvil los indicadores de paso alcanzan 44 px.
- Foco visible más contrastante.
- Se quitó `aria-live` del contenedor completo de la aplicación para evitar que un lector de pantalla releyera toda la vista; los anuncios quedaron limitados a regiones específicas.
- El enlace “Saltar al contenido” lleva foco al `main` sin cambiar la ruta.
- Título de documento y foco del encabezado se actualizan al navegar.
- Pestañas compatibles con flechas, Home y End.
- Paso actual marcado con `aria-current="step"`.
- Chips de marcha traducidos a nombres accesibles.
- Se corrigió la clase del rótulo oculto del catálogo: `visually-hidden` no existía y pasó a `visualmente-oculto`.
- Las opciones de examen exponen `aria-pressed` y el mapa distingue respondida, pendiente y marcada.
- Compatibilidad con `prefers-reduced-motion`.
- Footer resumido mediante un desplegable.
- Limpieza de listeners, observers, animación y fullscreen al abandonar una vista.

#### Archivos principales

- `boceto-ux/index.html`
- `boceto-ux/css/styles.css`
- `boceto-ux/js/app.js`
- `boceto-ux/js/quiz.js`
- `boceto-ux/js/progreso.js` — nuevo
- `boceto-ux/js/ruta.js` — nuevo
- `boceto-ux/data/senales.json`
- `boceto-ux/data/estacionamiento.json`
- `boceto-ux/js/estacionamiento/`
- `boceto-ux/test/`

### 4.3 Alineación del recorrido de portada — 26 de agosto

#### Pedido

Las tres casillas “Aprender / Practicar / Corregir” debían quedar alineadas verticalmente y no en forma de escalera.

#### Antes

La segunda y la tercera tarjeta tenían desplazamientos laterales distintos.

#### Después

- Las tres usan el mismo ancho.
- Comparten el mismo eje vertical.
- Se eliminaron los desplazamientos decorativos.

#### Motivo

La escalera llamaba más la atención que el contenido. La columna recta mejora orden, comparación y lectura rápida.

**Archivo:** `boceto-ux/css/styles.css`.

### 4.4 Ejemplos tomados del mismo simulador — 26 y 27 de agosto

#### Pedido

Revisar todos los bocetos paso a paso. El usuario observó que las imágenes parecían de otro simulador, que las distancias entre vehículos no coincidían y que algunos espacios se veían físicamente imposibles. También señaló textos, cotas y autos demasiado juntos.

#### Problema comprobado

- La teoría usaba SVG dibujados manualmente.
- La práctica usaba escenarios, geometría y Canvas diferentes.
- Existían dos fuentes visuales que podían desincronizarse.
- En un caso paralelo, una referencia decía 0,7 m mientras la condición anterior toleraba hasta ±0,9 m de desviación lateral; por eso la fase podía avanzar aun cuando la escena visible rondaba 0,4 m.
- Las etiquetas dentro de los dibujos competían con los vehículos.

#### Después

- Se eliminó la biblioteca independiente de SVG teóricos.
- Se creó `js/estacionamiento/fotogramas-guia.js`.
- Los 14 ejemplos se generan con los mismos:
  - escenarios;
  - tamaños y escala;
  - vehículos;
  - estados físicos;
  - recetas de la guía;
  - renderer Canvas.
- Cada imagen usa un estado físicamente válido del mismo escenario. Los hitos intermedios se capturan al cumplirse el predicado de la fase; la imagen final se normaliza a una pose objetivo centrada y vuelve a validarse como maniobra completa.
- Las explicaciones y referencias salen del lienzo y tienen espacio propio.
- Se añadió una leyenda global, en lugar de repetir metatexto en cada paso.
- Se mejoraron padding, separación entre columnas y longitud de línea.
- Los estados físicos se cachean; al cambiar tamaño, pestaña o tema los fotogramas se reajustan y redibujan sin alterar la pose validada.
- La primera fase del paralelo dejó de aceptar una alineación aproximada demasiado permisiva: el margen longitudinal pasó de 0,35 m a 0,08 m y la tolerancia lateral de 0,90 m a 0,20 m respecto del objetivo.

#### Comprobaciones añadidas

- Exactamente 14 fotogramas, uno por fase.
- Resultado determinista.
- Coordenadas finitas y dentro del mundo.
- Sin superposición con vehículos, obstáculos ni cordón.
- Holgura física mínima.
- Objetivo de fase alcanzado.
- Pose final válida.
- En paralelo:
  - separación inicial realista;
  - colas alineadas;
  - eje trasero junto a la referencia;
  - diagonal de 35° a 55°;
  - distancia final próxima a 30 cm del cordón;
  - espacio final equilibrado adelante y atrás.
- Oblicuo y perpendicular terminan con la orientación real usada por el simulador.

#### Motivo

Una única fuente geométrica evita enseñar algo que el usuario no puede reproducir después. El dibujo deja de ser una aproximación editorial y pasa a ser evidencia validada del propio ejercicio. El endurecimiento del primer paso también impide que el coach confirme una alineación que visualmente contradice la referencia.

#### Archivos

- `boceto-ux/js/estacionamiento/fotogramas-guia.js` — nuevo
- `boceto-ux/js/estacionamiento/teoria.js`
- `boceto-ux/js/estacionamiento/escenarios.js`
- `boceto-ux/data/estacionamiento.json`
- `boceto-ux/css/styles.css`
- `boceto-ux/test/test-estacionamiento.mjs`
- `boceto-ux/test/test.mjs`

### 4.5 Tamaño de botones y “Antes de empezar” — 27 de agosto

#### Pedidos

1. Hacer que “Anterior” tuviera el mismo tamaño que “Siguiente”.
2. Corregir el problema observado en video: al abrir “Antes de empezar”, el texto vecino quedaba comprimido casi palabra por palabra.

#### Antes

- “Anterior” ocupaba mucho más ancho.
- El desplegable abierto seguía compitiendo dentro de una columna flexible.
- La segunda columna podía reducirse por debajo de una medida legible.

#### Después

- “Anterior” y “Siguiente” comparten el mismo ancho y comportamiento responsive.
- Al abrirse, “Antes de empezar” ocupa una fila completa.
- Cerrado conserva su presentación compacta.
- El bloque de texto tiene un ancho mínimo útil y ya no forma una escalera de palabras.

#### Motivo

Equilibrar la navegación y mantener una medida de lectura estable durante la expansión de contenido.

**Archivo:** `boceto-ux/css/styles.css`.

### 4.6 Poda de textos de toda la sección — 27 de agosto

#### Pedido

Eliminar duplicaciones y textos que no aportaran valor necesario, especialmente la instrucción repetida dos veces en el coach del simulador.

#### Simulador: antes

- La instrucción aparecía como título y volvía a aparecer como párrafo.
- Había cinco ítems visibles en el checklist, aunque “Sin contactos” no determina el cierre actual.
- Demasiadas acciones competían simultáneamente.
- Evaluaciones y avisos repetían datos.
- El recordatorio del teclado estaba siempre visible.
- El selector repetía estados vacíos como “Sin intentos todavía”.

#### Simulador: después

- Una sola instrucción visible y reactiva por paso.
- Cuatro criterios necesarios:
  - Dentro del espacio.
  - Auto alineado.
  - Distancia segura.
  - Vehículo detenido.
- Los contactos se registran durante el intento y reducen el puntaje o generan recomendaciones, pero no se muestran como quinto requisito de cierre.
- En guiado, la acción primaria es “Repetir paso”.
- En libre, las acciones primarias son pedir una pista y evaluar.
- Evaluación, referencias y cambio de práctica se agrupan en “Más opciones”.
- La evaluación provisional muestra una sola corrección prioritaria.
- La evaluación final muestra nota y recomendación principal; el desglose queda plegado.
- El aviso visible de teclado se eliminó; la instrucción accesible permanece disponible para lectores de pantalla.
- Se quitaron decoraciones y estados vacíos repetidos.
- Las 14 instrucciones activas se condensaron a menos de 90 caracteres.
- Topbar, maniobra y modo se agruparon para evitar repetir contexto.

#### Teoría: antes

- Introducciones extensas.
- Preparación, seguridad y referencias repetían conceptos.
- Cada paso tenía texto largo y luego existía otro acordeón con todas las referencias.
- Cada imagen repetía “Resultado real del paso en el mismo simulador”.

#### Teoría: después

- Descripción de uso más breve.
- “Antes de empezar” y “Seguridad” se unificaron en tres puntos por maniobra.
- Cada paso tiene una acción breve y una referencia específica “Qué mirar”.
- Se eliminó el acordeón global “Referencias visuales”.
- Se eliminó el metatexto repetido debajo de cada fotograma.
- Se conservaron errores frecuentes, variantes, instrucciones críticas y el aviso de que las referencias varían por vehículo.

#### Accesibilidad preservada

- Región textual oculta con el estado y diagnóstico del simulador.
- Instrucciones de teclado para tecnología asistiva.
- Etiquetas completas para marcha, volante y botones táctiles.
- Modal con foco controlado.
- Navegación accesible entre maniobras y pasos.

#### Motivo

Cada texto visible debe ayudar a decidir, ejecutar o corregir. La reducción no debía eliminar instrucciones de seguridad ni contexto accesible.

#### Archivos

- `boceto-ux/data/estacionamiento.json` — versión de contenido `2026-08-27`
- `boceto-ux/js/estacionamiento/escenarios.js`
- `boceto-ux/js/estacionamiento/simulador.js`
- `boceto-ux/js/estacionamiento/teoria.js`
- `boceto-ux/css/styles.css`
- pruebas de regresión

### 4.7 Alineación del coach con el canvas — 27 de agosto

#### Pedido

Bajar la tarjeta derecha hasta que comenzara a la misma altura que la tarjeta del simulador.

#### Antes

- El coach empezaba en la fila del HUD.
- El canvas comenzaba en una fila inferior.
- Las dos tarjetas principales quedaban desalineadas.

#### Después

- El HUD ocupa una fila propia.
- Canvas y coach comparten la siguiente fila del grid.
- Ambos bordes superiores quedan en la misma línea.
- Se mantienen variantes específicas para móvil y paisaje de poca altura.

#### Motivo

Canvas y coach forman una sola unidad de práctica. Su alineación refuerza esa relación y elimina espacio visual arbitrario.

**Archivo:** `boceto-ux/css/styles.css`.

### 4.8 Eliminación de “Nueva experiencia” — 27 de agosto

#### Pedido

Quitar la etiqueta “Nueva experiencia” de la tarjeta destacada.

#### Antes

- La tarjeta mostraba esa etiqueta.
- El subtítulo también decía “empezá por la nueva experiencia”.
- Ambos textos competían con el título sin agregar una decisión útil.

#### Después

- Se eliminó la etiqueta.
- El subtítulo ahora remite directamente a la guía de estacionamiento.
- Se reajustó el margen superior del título.

#### Motivo

Eliminar lenguaje promocional redundante y priorizar la tarea concreta.

#### Archivos

- `boceto-ux/js/app.js`
- `boceto-ux/css/styles.css`
- `boceto-ux/index.html` para la versión del recurso

## 5. Arquitectura resultante

### 5.1 Enrutamiento

`js/ruta.js` centraliza el parsing y la construcción de rutas hash. Permite conservar estados compartibles:

- `#/estacionamiento?tipo=paralelo&paso=5`
- `#/simulador?ejercicio=perpendicular&modo=guiado&iniciar=1`

Al abandonar teoría o simulador, `app.js` ejecuta sus funciones de limpieza para evitar observers, listeners, RAF o fullscreen residuales.

### 5.2 Persistencia

`js/progreso.js` usa estructuras versionadas para:

- sesión activa de preguntas;
- resumen de intentos y mejores resultados;
- último paso e intentos de estacionamiento.

Las claves actuales son deliberadamente de prototipo:

- `boceto-ux:sesion-activa`
- `boceto-ux:resumen`
- `boceto-ux:estacionamiento`

La estrategia de nombre/migración debe decidirse antes del corte.

### 5.3 Contrato teoría–simulador

`fotogramas-guia.js` toma escenarios y recetas reales. `teoria.js` solo organiza, presenta y dibuja esos estados. La teoría no mantiene otra geometría.

Este contrato evita la causa principal del problema visual detectado:

```text
escenario + física + receta de fase
                │
                ├── simulador interactivo
                └── fotograma teórico Canvas
```

### 5.4 Criterios compartidos

`criteriosManiobra` alimenta el checklist y el cierre automático de la maniobra. `evaluar()` reutiliza el mismo estado geométrico y el mismo umbral de holgura, pero conserva su propio cálculo de puntaje. El avance de las fases intermedias depende de `esc.guia[fase].hecho()` en escenarios/guía. Si cambia una tolerancia, hay que revisar las tres superficies y volver a ejecutar el autopiloto.

### 5.5 Estado del CSS

La candidata añade componentes, responsive y overrides nuevos, pero conserva reglas antiguas debajo de algunas capas nuevas. Funciona y pasa la suite. Consolidarlo puede reducir deuda, aunque no es requisito funcional para publicar.

## 6. Inventario de cambios respecto de `web/`

### Archivos nuevos

- `boceto-ux/js/ruta.js`
- `boceto-ux/js/progreso.js`
- `boceto-ux/js/estacionamiento/fotogramas-guia.js`

### Archivos con cambios principales

- `boceto-ux/index.html`
- `boceto-ux/css/styles.css`
- `boceto-ux/js/app.js`
- `boceto-ux/js/quiz.js`
- `boceto-ux/data/estacionamiento.json`
- `boceto-ux/data/senales.json`
- `boceto-ux/js/estacionamiento/escenarios.js`
- `boceto-ux/js/estacionamiento/evaluacion.js`
- `boceto-ux/js/estacionamiento/guia.js`
- `boceto-ux/js/estacionamiento/simulador.js`
- `boceto-ux/js/estacionamiento/teoria.js`
- `boceto-ux/test/test.mjs`
- `boceto-ux/test/test-estacionamiento.mjs`

### Archivos base equivalentes

- `data/preguntas.json`
- las 321 imágenes de señales;
- `js/data.js`
- `js/dom.js`
- `js/tema.js`
- `js/estacionamiento/config.js`
- `js/estacionamiento/dibujo.js`
- `js/estacionamiento/fisica.js`
- `img/volante.png`

## 7. Invariantes que una futura edición debe respetar

1. Tres maniobras y 14 fases: paralelo 6, oblicuo 4, perpendicular 4.
2. Un paso teórico por cada fase de simulación.
3. Una referencia “Qué mirar” propia por paso.
4. Tres puntos combinados de preparación/seguridad por maniobra.
5. Fotogramas creados por el simulador real; no volver a SVG artesanales.
6. Una sola instrucción visible en el coach.
7. Checklist de cuatro objetivos de cierre.
8. Evaluación y checklist basados en el mismo contrato físico.
9. Autopiloto válido a dos velocidades y sin colisiones.
10. Navegación por URL y limpieza completa al salir.
11. Teclado limitado al simulador enfocado; controles táctiles y ARIA equivalentes.
12. Tema claro/oscuro y layouts desktop, móvil y paisaje corto.
13. Fuentes, licencias y avisos educativos preservados.

## 8. Verificación

### Comando

```bash
node boceto-ux/test/test.mjs
```

### Estado al documentar

`Todo OK`.

### Cobertura relevante

- Integridad de preguntas y señales.
- Sesiones, navegación, marcados y resumen del examen.
- Parsing y armado de rutas.
- Contrato entre los 14 pasos y las 14 fases.
- Referencia específica en cada paso.
- Tres puntos de preparación/seguridad por maniobra.
- Ausencia de instrucción duplicada.
- Ausencia de estados vacíos repetidos.
- Ausencia del acordeón y del metatexto eliminados.
- Física, colisiones y construcción de escenarios.
- Autopiloto de las tres maniobras a dos velocidades.
- Fotogramas reales, deterministas, dentro del escenario y sin colisiones.
- Geometría específica del paralelo y orientaciones finales.
- Checklist y evaluación coherentes.
- Navegación y acotación del índice de fase mediante `guia.irAFase()`.

La restauración completa del snapshot de UI —estado físico, estadísticas, tiempo e inputs— existe en el simulador y se revisó funcionalmente, pero todavía no tiene una prueba DOM/integración automatizada.

La suite de la base `web/` también se comprobó y continúa en `Todo OK`.

## 9. Mejoras propuestas que no se implementaron

No deben interpretarse como trabajo terminado:

- Vista desde el asiento o miniaturas reales de espejos.
- Escenarios aleatorios, tamaños de vehículo variables o niveles de dificultad.
- Retroceso automático de fase al deshacer una maniobra.
- Auditoría oficial completa de todas las descripciones de señales; solo se corrigió “Ceda el paso”.
- Promoción a `web/`.
- Commit del rediseño dentro del repositorio oficial.
- Vista previa o publicación en Vercel.

## 10. Pendientes antes de publicar

### Marcas de prototipo

Todavía deben quitarse o renombrarse:

- título HTML “Boceto UX”;
- badge de marca “Boceto”;
- “Boceto navegable · CABA”;
- “Boceto de prueba”;
- sufijo dinámico “— Boceto UX”;
- cache-buster `boceto-9`;
- prefijo `boceto-ux:*` de almacenamiento.

### Atribución

El footer condensado de la candidata no debe perder la atribución completa de la producción anterior. En particular, hay que mantener visibles o accesibles:

- origen del banco de preguntas;
- Manual CABA;
- licencia aplicable;
- señales complementarias procedentes de la app;
- aclaración de no afiliación;
- carácter educativo y dependencia de la jurisdicción.

### Integración técnica

- `boceto-ux/` no tiene Git ni vínculo propio con Vercel.
- `web/.git/` y `web/.vercel/` no deben sustituirse.
- `.claude/launch.json` todavía apunta a `web/`.
- Debe actualizarse el cache-busting de producción.
- `web-examen-conducir.zip` es un paquete antiguo y no representa ni la candidata ni el estado actual completo de producción; debe regenerarse o retirarse.
- `web/README.md` conserva un conteo histórico y todavía recomienda ese ZIP.
- La documentación nueva vive fuera del único repo Git; debe copiarse/adaptarse dentro de `web/` y versionarse durante la promoción.
- Conviene crear una rama y revisar el diff antes de cualquier deploy.

## 11. Plan recomendado para el corte

Este plan queda documentado, pero no debe ejecutarse sin un nuevo pedido del usuario.

1. Verificar que `web/` siga limpio.
2. Crear una rama de integración dentro de `web/`.
3. Integrar los archivos funcionales de `boceto-ux/` preservando `.git/` y `.vercel/`.
4. Reemplazar marcas de prototipo por nombres de producción.
5. Resolver y probar la migración o renombre de `localStorage`.
6. Restaurar la atribución completa del footer.
7. Regenerar o retirar el ZIP de distribución obsoleto.
8. Copiar o adaptar `CLAUDE.md`, este documento e `INFORME.md` dentro del repositorio final y corregir sus enlaces.
9. Actualizar parámetros de caché, `web/README.md` y configuración local.
10. Ejecutar la suite completa.
11. Probar manualmente portada, práctica, examen, señales, teoría y las tres maniobras.
12. Revisar desktop, móvil, paisaje corto y temas claro/oscuro.
13. Revisar el diff y confirmar que no se perdieron datos ni recursos.
14. Hacer commit incluyendo código y documentación.
15. Crear un preview de Vercel.
16. Publicar en producción solo después de aprobar el preview.

## 12. Criterio de cierre de este trabajo

La documentación se considera completa cuando:

- Claude Code puede distinguir sin ambigüedad `web/` de `boceto-ux/`;
- todos los pedidos del chat aparecen con antes, después y motivo;
- los cambios no realizados están separados de los realizados;
- los contratos y pruebas están descritos;
- la promoción futura tiene un procedimiento seguro;
- no se ha modificado ni desplegado la producción como parte de esta tarea.

## 13. Cambios posteriores al 27-08

Resumen de lo que cambió en `web/` después de la promoción. El detalle está en `git log`; las
decisiones que el dueño pidió no revertir están en [`CLAUDE.md`](../CLAUDE.md).

### 13.1 Portada — 28 y 30 de agosto

- Se quitó el rótulo “Práctica para el examen · CABA” (`0922d60`) y el conteo “133 preguntas y
  137 señales disponibles” (`2a6caa2`).
- Se eliminó el recorrido Aprender / Practicar / Corregir; la tarjeta destacada pasó a ancho completo (`aaac444`).

### 13.2 Interfaz más compacta — 30 de agosto (`aaac444`)

- Catálogo: los filtros dejaron de acompañar el scroll (no pegajosos).
- Paginación del catálogo y stepper de la teoría: solo la flecha, con nombre accesible, para que
  los tres botones del stepper entren en una fila con “Practicar ahora”.

### 13.3 Modo juego en pantalla completa — 29 de agosto al 1 de septiembre

- La pantalla completa del simulador pasó a ser un modo juego minimalista (`bee8bca`): la escena
  llena la pantalla, los controles se parten en las esquinas (volante a la izquierda, marcha y freno
  a la derecha) y se ocultan topbar, HUD y coach. Se bloquea la orientación horizontal donde el
  navegador lo permite.
- Cartel del paso arriba del lienzo al entrar y en cada cambio de paso (`4909cc8`); el aviso de
  choques baja para no pisarlo.
- Botón **↺ Reiniciar** flotante junto a ✕, solo en el modo juego, y corrección de un ✕ que había
  quedado oculto (`8841ded`). Los seis botones entran en pantallas angostas (`b0d2fe6`).

### 13.4 Variante de sentido y botón ⇄ — 1 de septiembre

- Cada maniobra se puede practicar hacia el otro lado: selector “¿Hacia qué lado?” y parámetro
  `sentido=der|izq` (`1871d16`). La escena se dibuja espejada y se intercambian izquierda y derecha
  en teclado, botones e indicador del volante. Física, escenarios, guía y evaluación no cambian.
- Botón **⇄** en la barra del juego para cambiar de lado en vivo, sin reiniciar el intento
  (`32c3b72`). Por decisión del dueño, ⇄ no aparece en pantalla completa.

### 13.5 Etapa 1 del plan de mejoras — 26 de septiembre (rama `etapa-1`)

**Simulador**

- Variante espejada coherente: botones táctiles, teclado e indicador del volante se resuelven con
  `crearMandos(espejo)`; los enlaces entre guía, selector y práctica conservan el sentido.
- Los contactos vuelven a contar después de reiniciar (`crearRegistroContactos`, que además cuenta
  una sola vez un contacto sostenido).
- Las fases de 45° y 90° comparan el ángulo en valor absoluto (`Math.abs`).
- Volante sin autocentrado (`CONFIG.fisica.autocentrado = 0`): queda donde se lo deja.
- El borde de la zona de práctica detiene el auto pero no cuenta como choque (`detectarContacto`).
- Carteles de pantalla completa con duración proporcional al texto (`duracionCartel`, 5 a 12 s);
  el cartel del paso reaparece si el auto queda quieto fuera del espacio y se puede fijar tocándolo.
  El cartel y el aviso de choques ya no se pisan; al esconderse, el foco vuelve a la escena.

**Escena y accesibilidad**

- Escena visible en tema claro: tokens `--sim-ribete`, `--sim-ajeno-borde`, `--sim-objetivo`,
  `--sim-cordon` y `--sim-ok`, con un test de contraste (mínimo 3:1) en los dos temas.
- Anillo de foco `--foco: #1657a0` en claro, definido en un solo lugar; foco visible sobre la barra
  del quiz y desplegables con marcador.

**Teoría**

- Al cambiar de paso se ve el fotograma nuevo.
- Si falla la carga, mensaje claro y Reintentar sin recargar; tras un reintento exitoso el foco va a
  la pestaña activa.

**Preguntas, señales y examen**

- Corrección sin notas internas ni fuentes.
- Opciones barajadas, con las referenciales (“Ambas…”, “Ninguna…”) fijas en su lugar, y puntuación
  uniforme al mostrarlas (`presentarOpcion()`), sin tocar el JSON.
- Distractores de señales de la misma categoría y subcategoría.
- “Tipo por forma” en blanco y negro sin las transitorias con rombo.
- Resultado con errores primero y desglose por tipo; botones “Nuevo examen”, “Otra tanda” y
  “Repetir estas”. Repetir y repasar errores funcionan también sin conexión, y el repaso recuerda su tanda.
- Aviso antes de empezar otra sesión cuando hay una a medias.
- Grupos de preguntas repetidas (`GRUPOS_PREGUNTAS`): el examen toma como máximo una de cada grupo.

**Catálogo**

- Búsqueda también por el nombre que usa la app (`nombreApp`), sin mostrarlo.
- Filtros en el hash (`cat`, `q`, `bn`, `pag`) y estado vacío con “Limpiar filtros”.

**Carga y celular**

- Errores de carga pensados para el estudiante, con Reintentar, y vigilancia de 12 s en
  `index.html` por si la app no arranca.
- Quiz en celular: barra de acción fija, pastillas ✓/✗ en las opciones y caja de alto fijo para la
  imagen de la señal (sin saltos).

**Mantenimiento**

- La suite prohíbe `??=`, `||=` y `&&=` (techo ES2020) y verifica una huella del contenido.
- `vercel.json` corre la suite antes de publicar.
- Caché `?v=35`.

### 13.6 Etapa 2 del plan de mejoras — 26 de septiembre (rama `etapa-2`)

Se trabajó en dos ramas paralelas, `etapa2-practica` y `etapa2-simulador`, integradas en `etapa-2`
con merges `--no-ff`. Ningún cambio toca `data/*.json` ni la huella del contenido.

**Historial y qué practicar**

- Nuevo `js/repaso.js` (lógica pura) con la clave `examen-conducir:historial`: por ítem (`q001`,
  `senal:<id>`, `forma:<id>`) guarda vistas, fallos, último fallo y última vista. Las preguntas
  equivalentes de `GRUPOS_PREGUNTAS` comparten estado y cuentan una vez.
- En Preguntas y Señales, con algo ya practicado, el fieldset “Qué practicar”: Recomendado, Solo las
  que fallé (N), Nunca vistas (N) y Al azar. Botón “Repasar mis errores (N)”. Sin almacenamiento se
  practica al azar, como antes.
- En la práctica, lo fallado vuelve una vez al final de la tanda con las opciones en otro orden
  (`relanzarFallado`); el resultado agrega “Recuperaste X de Y”. El porcentaje mide el primer intento
  y ese reintento no borra el fallo del historial. El examen nunca relanza.

**Rutas y sesión**

- El quiz tiene ruta propia, `#/continuar`, que abre la sesión guardada aunque venga de otra pestaña:
  recargar la retoma y Atrás vuelve a la configuración.
- El resultado vive en `#/resultado` (clave `examen-conducir:ultimo-resultado`) y reemplaza al quiz
  en el historial del navegador. Sin almacenamiento, sesión y resultado quedan en memoria durante la visita.
- La sesión guarda la versión del contenido (`version` de los JSON); al continuar con otra versión se
  pone al día (`actualizarSesion`): los ítems corregidos se rearman sin respuesta y los que ya no están se quitan.

**Portada y examen**

- Una sola línea de progreso propio, solo con datos: mejor examen, cuánto queda para repasar y “Ver tu
  último resultado”. Nunca totales del banco; el h1 no cambia.
- La configuración del Examen muestra la tendencia de los últimos simulacros (“62 → 70 → 78 %”).
- El simulacro dice “Tardaste X min” (tiempo activo, sin límite ni cuenta regresiva) y el porcentaje va
  en color neutro: no hay umbral oficial confirmado.

**Accesibilidad del quiz y del encabezado**

- `#feedback` es una región viva desde que se dibuja el ítem; opción elegida con `aria-pressed`; barra
  de progreso con “Ítem n de N”; “Marcar para revisar” con nombre estable; atajos opcionales (1-4/A-D,
  Enter, ←/→, M) que ignoran la repetición de tecla.
- `lang="es-AR"`, logo nombrado por su texto visible, botón “Modo oscuro” con `aria-pressed`, etiquetas
  de la barra inferior a .75rem y 🅿 con U+FE0F. Los emoji de la barra siguen siendo emoji.

**Simulador de estacionamiento**

- Checklist: mientras el auto no está dentro del espacio muestra 0 de 4 (“se evalúa dentro del
  espacio”). Es solo presentación (`presentarChecklist`): siguen siendo cuatro criterios.
- Resultado: “N movimientos · T s · K contactos” debajo de la nota; con contactos, “Completada, con K
  contacto(s)”. Los movimientos se cuentan con `contarSentido`, la misma función que usa el autopiloto.
- Guía que retrocede: si el alumno sale a realinearse (`deVueltaAlCarril` en cada escenario), el coach
  vuelve al paso que corresponde. Los snapshots de “Repetir paso” posteriores se descartan y se toman
  de nuevo al llegar.
- Paralelo en calle de una mano: sin línea central, así el auto no invade un carril contrario y las dos
  variantes de sentido son correctas. Los fotogramas de la teoría se regeneran solos.
- Evaluación: el aspecto “Distancia a los otros autos” usa `holguraAutos` (no el cordón); el criterio
  “Distancia segura” sigue exigiendo 0,10 m contra todo.
- Mejores por modo: `mejoresPorModo[tipo] = { guiado, libre, libreConAyudas }` junto a `mejores`; lo
  guardado antes se lee como guiado. El selector dice “Mejor intento: Guiado · Libre” y con 80 o más en
  guiado el resultado ofrece “Probalo sin ayuda”.
- Rendimiento: HUD, coach y checklist se refrescan cada 125 ms y solo escriben lo que cambió;
  `devicePixelRatio` con tope 2.
- Accesibilidad: nombres accesibles iguales a lo visible en los controles táctiles, Ampliar/Reducir y
  ↺ Reiniciar; un solo anuncio por cambio de paso en el stepper; etiquetas de al menos .75rem.

**Mantenimiento**

- Caché `?v=36`.
- Pruebas nuevas en `test/test.mjs` (historial, enfoques, rutas, versión de sesión) y
  `test/test-estacionamiento.mjs` (checklist, resultado, guía que retrocede, mejores por modo, tamaño
  de etiquetas). Falta la revisión manual en navegador y en un teléfono real.

### 13.7 Etapa 4 del plan de mejoras — 26 de septiembre (rama `etapa-4`)

Se trabajó en tres ramas paralelas, `etapa4-practica`, `etapa4-simulador` y `etapa4-offline`, integradas
en `etapa-4` con merges `--no-ff` y en ese orden. Ningún cambio toca `data/*.json`, la huella del contenido
ni los textos de la teoría; no se agregó analítica.

**Sin conexión y app instalable** (`etapa4-offline`)

- Service worker propio, `sw.js` (`9e9aec9`): red primero para la página, JS, CSS y JSON (con copia de
  respaldo ante un fallo o un 5xx), caché primero para `img/`. Solo la página tiene tope de red (3,5 s) y,
  si sale de la copia, el resto de esa carga también, para no mezclar módulos de dos versiones (`a282516`,
  `b8ef8da`). Lo registra `registrarServiceWorker()` en `js/app.js`.
- `PRECACHE` se compara en la suite con `index.html`, el grafo real de imports desde `js/app.js`, los JSON
  y los íconos del manifest: si se agrega o quita un módulo, la suite falla hasta actualizar la lista.
- Interruptor de apagado de emergencia (`4c88e5d`): un `sw.js` que borra las cachés del sitio y se
  desregistra, más quitar `registrarServiceWorker();`. El paso a paso está en [`CLAUDE.md`](../CLAUDE.md),
  "Interruptor de apagado"; la suite lo reconoce y solo verifica el apagado.
- `manifest.webmanifest` con íconos 192/512 y uno maskable en `img/iconos/`, accesos directos a Examen y
  Estacionamiento y `theme-color` claro y oscuro (`1a92938`). En la app instalada en iOS el encabezado
  deja lugar a la barra de estado (`88d4fdf`).
- La portada no espera el banco: se dibuja enseguida y lo baja en segundo plano (`4a1f153`, `aea2702`).
- Con progreso guardado se pide almacenamiento persistente (`a55ae3c`). El pie ofrece "Guardar las señales
  para estudiar sin conexión" y el mensaje cuenta lo que de verdad quedó en la caché (`cd57b79`, `79360b1`).
  Sin conexión aparece un aviso discreto arriba del contenido (`532bb50`).

**Imágenes livianas** (`etapa4-practica`)

- Señales en WebP (`240abf1`): 1943 → 609 KB en las 137 visibles. Contrato: cada `img/senales/X.png`
  visible tiene al lado `X.webp`; la interfaz pinta `<picture>` con el PNG de respaldo y
  `data/senales.json` sigue apuntando a los PNG. Se regeneran con `node herramientas/convertir_senales_webp.mjs`.
- Imagen de la señal (`acc9199`, `1195856`): alto reservado en el quiz y en la revisión, `decoding="async"`,
  precarga de toda la sesión al empezar o retomar y, si una imagen no carga, el PNG y después un aviso del
  mismo tamaño con Reintentar.
- Volante de 96 px (`img/volante-96.png`, 4 KB en lugar de 16) en el encabezado y el HUD, conectado al integrar.

**Repetición espaciada** (`etapa4-practica`)

- Fase 2 del historial (`7139e0c`, `a02bac8`, `6aa4e3d`): cajas de Leitner con repasos a 0/1/2/4/7 días de
  calendario; al acertar sube de caja y al fallar vuelve a la 1. "Recomendado" trae primero lo fallado,
  después uno y uno lo vencido y lo nunca visto, y al final lo que todavía no toca. Migración suave: misma
  clave y versión, campos nuevos, y una entrada sin caja la deduce sin perder datos. El examen sigue al azar.

**Simulador y teoría** (`etapa4-simulador`)

- Practicar un paso (`59c703a`, `b3236ab`): parámetro `paso=N` en `#/simulador` (solo guiado). "Practicar
  este paso" en la teoría y "Ver este paso en la guía" en el simulador. El intento arranca de la pose del
  paso anterior ya frenada (`poseInicialPaso`) y no cuenta como mejor nota. En el celular, "Practicar este
  paso" baja a una segunda fila del stepper. Al hacerlo apareció que, arrancando quieto en los pasos 4 a 6
  del paralelo, el autopiloto de pruebas no terminaba: su último paso ahora endereza antes de centrar; las
  notas y movimientos de la maniobra completa no cambiaron.
- Trazo (`420bab9`, `87ec8e0`, `7ee50f4`, `5de911d`): cada fotograma de la teoría dibuja el recorrido del
  eje trasero hasta ese paso, y el resultado del simulador muestra tu recorrido contra el ideal, con una
  cruz en cada contacto y un texto equivalente para el lector de pantalla.
- Simulador en vertical (`9c5a2f2`, `7b7d4c0`, `2e8b701`): a 700 px o menos en vertical, coach compacto,
  checklist en una fila de cuatro marcas, cámara recortada y el HUD en una franja libre arriba del dibujo.
  La pantalla completa no cambia. Pendiente medir en un teléfono real a 360 × 640.
- Avisos y resultado (`9238054`, `44eb5a0`, `fa77547`): los avisos se anuncian por una región viva y dos en
  la misma vuelta se leen los dos; el Espacio sostenido ya no reinicia el resultado.

**Accesibilidad y CSS**

- Bordes de controles con `--borde-control` a 3:1 y, en pantallas de hasta 500 px de alto, encabezado,
  pestañas y barra inferior que se van con el scroll, con `scroll-padding` para no tapar el foco
  (`79ee4ea`, `edaa1a6`, `0050f02`). No alcanza a la práctica del simulador.
- CSS muerto (`49db285`): 28 clases del esquema SVG retirado y reglas pisadas. Los dos bloques oscuros siguen
  separados y la suite exige que definan las mismas variables.

**Publicación y buscadores**

- `vercel.json` (`9ed5d7a`): `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `no-cache` para `sw.js`
  y el manifest y un día de caché (más una semana de `stale-while-revalidate`) para `img/`.
- Open Graph con `img/compartir.png`, `canonical`, favicon y `apple-touch-icon`, `robots.txt` y `sitemap.xml`
  (`0e01299`). El `<title>` fijo de `index.html` (el que ven buscadores y vistas previas antes de que corra
  la app) pasa a ser el de la portada, "Prepará tu examen de conducir", que es también el `name` del manifest.

**Mantenimiento**

- Caché `?v=38`.
- Al integrar se quitó una `soportaWebp` declarada dos veces en `app.js` (un SyntaxError que dejaba sin
  cargar la app) y la suite compila cada módulo con `node --check` (`068ff64`).
- Falta la revisión manual en navegador y en un teléfono real (sin conexión, vertical y WebP).

### 13.8 Pasada de simplificación — 27 de septiembre (rama `simplificacion`)

Pedido del dueño: página lo más simple posible, poco texto y más íconos que se entiendan solos, pensando
en el celular Android. Se trabajó en dos ramas paralelas, `simp-marco` y `simp-parking`, integradas en
`simplificacion` con merges `--no-ff` (`fb643d6` y `916d365`), un commit que empareja el vocabulario entre
las dos (`82d6a91`) y la caché `?v=40`.

- **Marco, portada, configuraciones, quiz, resultado y catálogo** (`simp-marco`): marca corta, emoji de la
  barra también en escritorio, avisos de una línea, tarjetas de ícono y una palabra, «▶︎ Empezar»,
  contador corto, ✓/✗ en la revisión y el resultado (también con texto oculto), ⏱ y 📈, «🚸 Practicar» e
  «ⓘ Explicación» en el catálogo.
- **Teoría y simulador de estacionamiento** (`simp-parking`): «▶︎ Practicar» y «▶︎ Paso N» juntos entre
  las flechas, chip del volante con la imagen del HUD, «⚠️ Errores frecuentes», selector con «🏆 Guiado ·
  Libre», «← Guía» como única puerta a la teoría desde el juego (cae en el paso actual), «↺ Repetir
  paso», «💡 Pista», «⋯ Más» y resultado con «▶︎ Seguir», «↺ Repetir» y «↔︎» para el recorrido. El aviso
  de referencias aproximadas ya no se repite en la teoría (vive en «ⓘ Información»).
- **Vocabulario**: un concepto, un ícono en todo el sitio; la tabla está en [`CLAUDE.md`](../CLAUDE.md),
  en «Página simple». Todo control que queda solo con ícono lleva nombre accesible y los glifos van con
  `aria-hidden`.
- **Sin cambios**: enunciados, opciones, respuestas, explicaciones, señales, instrucción del coach, «Qué
  mirar», la checklist de cuatro criterios, los textos de los pasos, los toasts de choque y `data/*.json`.
  La introducción de cada maniobra sigue visible (TE-9 descartado: enseña).
- La segunda frase del aviso de la teoría («En la vía pública, seguí la señalización y las indicaciones
  del examinador.») pasó al párrafo de «ⓘ Información», para que la indicación de seguridad no se pierda.
- Falta la revisión manual en un teléfono Android real (barra entre 701 y 780 px, glifos ✓ ✗ ▶︎).

### 13.9 Rediseño «que no parezca hecha por IA» — 4 de diciembre (rama `claude/project-thread-5toqq9`)

Pedido del dueño: que la página se vea más trabajada y profesional, menos «hecha por IA», y que sea más
sencilla de usar. Referencia: el video «Unslopping a vibecoded website» (@koppkev, 17-11-2026), que
aplica diez pasos sobre una portada: *Declutter, Spacing, Copy, Alignment, Font, Font size, Imagery,
Navigation dropdown, Arrow shift button, Reveal hero*. Cómo se tradujo acá:

- **Despejar**: la portada deja la tarjeta con degradé «Aprendé a estacionar» (con dos botones) y la
  grilla de cuatro tarjetas iguales; queda una sola lista de cinco filas, una por sección. En señales y
  examen, lo que casi nadie cambia (tipo de pregunta, colores, categorías, orden) se pliega en «⋯ Más»;
  arriba queda la cantidad y «▶︎ Empezar».
- **Aire y alineación**: una columna alineada a la izquierda, líneas finas en lugar de cajas con sombra,
  fieldsets sin recuadro y opciones como fichas en una fila.
- **Texto concreto**: cada fila dice qué hay adentro («De a diez, con la corrección al toque», «50
  preguntas y 20 señales, corregido al final»…). El título de la portada no cambia.
- **Tipografía**: Bricolage Grotesque (SIL OFL, servida desde `fuentes/`, nada de terceros) solo en
  títulos; el texto corrido sigue con la fuente del sistema. Títulos más medidos y con interletra ajustada.
- **Imagen**: cuatro señales reales arriba del título (decorativas) y, en lugar de emoji de color, íconos
  de línea propios (`js/iconos.js`) con el mismo vocabulario de siempre: un concepto, un ícono.
- **Color**: papel cálido (`--fondo` #f3f1ec), tinta casi negra y botón principal oscuro en píldora; el
  azul queda para enlaces y foco. El oscuro, con los mismos criterios, igual en los dos bloques.
- **Movimiento**: la flecha de cada fila se corre al pasar o enfocar, y la lista aparece una vez de abajo
  hacia arriba (nada con `prefers-reduced-motion`).
- **Catálogo**: el nombre de la señal es el que abre la explicación (se va el «ⓘ Explicación» repetido en
  cada tarjeta) y la categoría solo se muestra con «Todas las categorías».
- **Sin cambios**: datos, rutas, lógica de práctica, examen y repaso, simulador y teoría (salvo el ícono
  de «Errores frecuentes»). El simulador conserva 🏆 y 💡 (los cubre su suite). Capturas antes/después en
  [`rediseno-2026-12/`](rediseno-2026-12/).

## Propuesta de Juice-1 (05-12-2026)

El dueño pidió que Juice-1 (modelo de diseño de MagicPath) propusiera un rediseño de todo el sitio, partiendo
del rediseño "hecho a mano" ya publicado. Se generaron 3 portadas (eligió la v3, "aireada, tipo libreta") y,
con esa de referencia, quiz, resultado, catálogo y guía de estacionar. Los HTML de Juice no se copiaron: el bloque
"DIRECCIÓN JUICE-1" de `css/styles.css` traslada su sistema a mano (papel #f1f0ec, superficies blancas, tinta
#171717, fuente del sistema en vez de Bricolage Grotesque, íconos en recuadros de 64 px, quiz sin tarjeta,
corrección con color y glifo, resultado sin tarjeta con botones apilados, control segmentado en la teoría y la
barra de abajo blanca). Se dejó afuera lo que chocaba con las reglas: los textos y datos que Juice inventó
(errores del resultado, nombres de señales, textos de la guía), el filtro "Todas" y el "1 / 3" del catálogo, y
los bordes demasiado claros de las opciones (`--borde-control` pasó a #80807a para seguir en 3:1).
