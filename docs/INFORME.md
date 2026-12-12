# Informe del proyecto — Web para practicar el examen de conducir

Fecha: 2026-07-25. Cubre el análisis, la investigación de fuentes, la extracción de contenido, la implementación y la verificación, según los requisitos de la página de Notion *"Web para practicar el examen de conducir (multiple choice + señales)"*.

> **Actualización (misma fecha, tarde):** se integró el contenido de la app "Examen de reglas de tránsito" a partir de los 7 videos grabados por el usuario. Ver sección 12.

> **Revisión del 2026-09-26.** Las secciones 1 a 17 son un registro histórico: describen el estado de cada fecha. Donde algo quedó desactualizado o contradecía el estado real se agregó una nota **[Estado actual]**. El resumen vigente, con los pendientes del dueño, está en la [sección 20](#20-estado-vigente-y-pendientes-del-dueño-2026-09-26).

---

## 1. Resumen de lo implementado

Web estática (HTML + CSS + JS vanilla, sin dependencias ni build) en la carpeta `web/`, con el contenido separado de la lógica en `web/data/*.json`:

- **Práctica de preguntas**: multiple choice con corrección inmediata, cantidad configurable (10/25/50/todas), fuente citada en cada corrección. **[Estado actual: desde el commit `bab1066` la interfaz no cita fuentes; solo el pie de página. La corrección muestra la explicación, sin notas internas.]**
- **Práctica de señales**: dos tipos de pregunta — *"¿Qué indica esta señal?"* (nombre) y *"¿Qué tipo de señal es?"* (categoría, pensado para el modo por forma) — con filtro por categorías y modo **a color o blanco y negro** (requisito de Notion).
- **Examen completo**: 50 ítems sin corrección hasta el final, mixto (40 preguntas + 10 señales) o solo preguntas. Solo usa preguntas con respuesta confirmada en el material. Al final: porcentaje, revisión ítem por ítem y "repasar solo mis errores". **[Estado actual: desde `bab1066` el examen es de 50 preguntas + 20 señales, como el real.]**
- **Catálogo de señales**: las 263 señales (manual CABA + app), con búsqueda, filtro por categoría y toggle blanco y negro. **[Estado actual: muestra solo las 137 de la app; ver secciones 15 y 20.]**
- Responsive (verificado en 375px y desktop), accesibilidad básica (navegación por teclado, foco gestionado, `aria-current`, `role=progressbar`, `alt`, contraste), estados de carga, error (con instrucción de servidor local) y vacío.

## 2. Archivos principales

| Archivo | Qué es |
|---|---|
| [web/index.html](../index.html) | Página única (SPA por hash) |
| [web/css/styles.css](../css/styles.css) | Estilos (responsive, B/N vía `filter: grayscale`) |
| [web/js/app.js](../js/app.js) | Router y vistas |
| [web/js/quiz.js](../js/quiz.js) | Lógica de ítems, sesión, examen (módulo puro, testeable) |
| [web/js/data.js](../js/data.js) | Carga/caché de JSON y filtros de banco |
| [web/data/preguntas.json](../data/preguntas.json) | 135 preguntas con trazabilidad al DOCX |
| [web/data/senales.json](../data/senales.json) | 263 señales con categoría, subcategoría y fuente (manual CABA o app) **[Estado actual: 321 registros; la interfaz muestra las 137 de la app.]** |
| web/img/senales/*.png | 263 recortes (224 del PDF oficial a 220 dpi + 39 de los videos de la app) **[Estado actual: 321; ver § 13.]** |
| web/img/senales/*.webp | Desde el 2026-09-26: copia WebP de cada una de las 137 visibles, la que se muestra (el PNG queda de respaldo) |
| [web/test/test.mjs](../test/test.mjs) | Pruebas de integridad de datos y lógica |

Para correrla: `python3 -m http.server 8742 --directory web` y abrir `http://localhost:8742` (los JSON no cargan por `file://`).

## 3. Resultados de pruebas y verificaciones

- `node web/test/test.mjs` → **Todo OK**: integridad de los 2 JSON (índices de respuesta en rango, imágenes existentes, ids únicos, categorías válidas), generación de ítems de señal (4 opciones únicas, correcta apuntando al nombre), examen (50 ítems exactos, 40+10, sin repetidos, sin preguntas de respuesta sugerida), sesión (100% / 0% / respuesta inmutable).
- Flujos probados en navegador (desktop y móvil 375px): práctica de señales con feedback correcto, práctica de preguntas, examen completo de 50 ítems hasta el resultado (revisión completa renderizada), catálogo con filtros y B/N.
- Bugs encontrados y corregidos durante la verificación: botón "Siguiente" visible aunque `hidden` (CSS pisaba el
  atributo), y respuesta fantasma cuando el click que inicia el quiz caía sobre una opción tras el re-render (guarda
  de 300 ms; desde el 11-12-2026 es de 500 ms y vale para los toques en todo el ítem nuevo, también «Siguiente», «←» y
  «Salir», porque en el examen la barra no se mueve al pasar de ítem, pero no para los atajos del teclado; y para
  «Siguiente» recién aparecido).

## 4. Jurisdicción del examen (hallazgo importante)

El DOCX **no es de CABA**: cita Ley 24.449, "corralón municipal", Tribunal de Faltas y VTV. La investigación encontró que el banco **coincide textualmente con el "Listado de preguntas del examen – Categoría B" de la Municipalidad de Campana** (transito.campana.gov.ar, 155 preguntas) y que el mismo banco circula en autoescuelas de Lomas de Zamora, Lanús y Almirante Brown. Es un **banco compartido entre municipios de la Provincia de Buenos Aires** (que adhiere a la Ley 24.449 por Ley provincial 13.927; las licencias las otorga cada municipio). **No se pudo confirmar tu municipio exacto** — ver sección 9.

El PDF de señales, en cambio, es de **CABA** (Manual Teórico de Vehículos Urbanos de Cuatro Ruedas 2023, GCBA). Las señales en sí son en su gran mayoría las del sistema nacional (Anexo L), así que sirven igual, pero la *clasificación* del Anexo IV de CABA es didáctica propia.

## 5. Fuentes oficiales consultadas (verificadas con acceso directo)

1. **Ley 24.449 (texto actualizado)** — InfoLeg: <https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/818/texact.htm> — art. 22: sistema uniforme de señalamiento. Vigente.
2. **Decreto 779/95, índice de modificatorias** — <https://www.argentina.gob.ar/normativa/nacional/decreto-779-1995-30389/actualizacion>
3. **Anexo L vigente (texto sustituido por Decreto 196/2025)** — <https://www.argentina.gob.ar/normativa/recurso/30389/texactdto779-1995-anexoL/htm> — catálogo normativo completo: R.1–R.32, P.1–P.34, I.1–I.22, H.1–H.18. **Es la referencia normativa vigente en 2026.**
4. **Decreto 196/2025** — B.O. 18/3/2025: <https://www.boletinoficial.gob.ar/detalleAviso/primera/322652/20250318> — sustituyó íntegramente el Anexo L (vigencia 19/3/2025); incorpora señales ferroviarias nuevas.
5. **Anexo L en láminas (cuadernillo ANSV, 2022, 27 págs.)** — <https://www.argentina.gob.ar/sites/default/files/2022/02/ansv_licencias_manual_senales_viales.pdf> — catálogo visual completo de señales verticales (anterior al Decreto 196/2025).
6. **Manual de Señalamiento Vertical DNV, ed. 2017** — <https://www.argentina.gob.ar/sites/default/files/manual_sv.pdf> (las señales ferroviarias nuevas se anexarán a este manual según la propia DNV).
7. **Página de manuales DNV** — <https://www.argentina.gob.ar/transporte/vialidad-nacional/institucional/normativa/manuales>
8. **Manual del Conductor ANSV** (cap. 7 señales) y **Curso Nacional de Educación Vial Digital** — argentina.gob.ar/seguridadvial; sin ediciones posteriores a las relevadas (2020-2021), siguen vigentes por remisión de las Disposiciones ANSV 54/2025 y 219/2025.
9. **GCBA — material de estudio licencias**: la página oficial sigue enlazando el mismo `MANUAL_Vehiculo_4Ruedas_2023 SA.pdf` al 25/07/2026 → **el manual 2023 sigue siendo el material vigente en CABA**; no existe edición 2024/2025/2026.
10. **Ley 2148 CABA (art. 2.3.1)**: CABA no define catálogo propio; remite al sistema nacional.

Nota: la "Disposición 382/2022 DNV" que se mencionó como hipótesis inicial **no pudo confirmarse** — no existe en las páginas oficiales relevadas.

## 6. Comparación PDF 2023 vs. fuentes vigentes

- El Anexo IV del manual CABA 2023 refleja el **Anexo L anterior** (1995 y actualizaciones hasta 2023). El Anexo L fue **sustituido por el Decreto 196/2025**.
- **Diferencia concreta detectada**: el nuevo Anexo L incorpora señales de advertencia ferroviaria — p. ej. **P.1-1 "Cruce ferroviario en giro"** y **P.24-1 "Encrucijada con paso a nivel en giro"** — que **no están** en el manual 2023 ni, por lo tanto, en la web. El reemplazo físico de cartelería es progresivo.
- El resto del catálogo del manual (reglamentarias, preventivas, informativas, transitorias) coincide en sustancia con el sistema nacional; no se detectaron señales del manual que hayan sido eliminadas por la norma nueva.
- **Pendiente recomendado**: auditoría señal por señal contra las láminas del anexo IF-2025-26417111-APN-SSTF#MEC (Decreto 196/2025) para confirmar que no haya rediseños menores. No la hice porque el documento gráfico oficial no estaba accesible como texto; lo señalo como tarea abierta.

## 7. Señales faltantes, desactualizadas o a confirmar

- **Faltan (confirmado)**: P.1-1 "Cruce ferroviario en giro" y P.24-1 "Encrucijada con paso a nivel en giro" (Decreto 196/2025). No las agregué porque no dispongo de una lámina oficial reutilizable verificada; agregarlas requiere descargar el anexo gráfico del decreto.
- **A confirmar**: posibles ajustes de diseño del nuevo Anexo L sobre señales existentes (ver sección 6).
- **Cobertura de la app "Examen de reglas de tránsito"**: ver sección 9.

## 8. Contradicciones y errores detectados en los materiales

**En el DOCX (todo señalizado en `preguntas.json`):**
- 4 preguntas **sin respuesta marcada en rojo**: 69 (responsable civil por menor), 89 (auriculares), 92 (factor de lesiones más graves), 118 (retención de licencia). En la web aparecen solo en práctica, con aviso "Respuesta sugerida — no marcada en el material original" y justificación (Ley 24.449 art. 11 y 48 inc. x; coherencia interna del propio banco). **Excluidas del examen.** Convendría confirmarlas con tu municipio.
  **[Estado actual: son `q071`, `q091`, `q094` y `q120` en `preguntas.json`. El usuario confirmó sus respuestas el 2026-07-26 (sección 14): hoy tienen `correcta` definida, no queda ninguna pregunta con respuesta sugerida y las cuatro entran al examen. La nota de cada una registra que en el DOCX no estaban marcadas.]**
- 2 preguntas numeradas "21" (impericia / cordón rojo) — ambas se conservan.
- 2 preguntas sin número (la de balizas portátiles tras la 68, y la 87 de cinturón) — numeradas 68b y 87 por posición.
- Duplicados exactos: 62=33 y 85=8 (marcados `duplicadaDe`, excluidos de los quizzes). Casi-duplicados con redacción distinta: 79≈28, 104≈102, 113≈37, más las variantes 118/119/120 — se conservan como en la fuente.
  **[Estado actual: los dos marcados con `duplicadaDe` son 62=33 (`q063`→`q034`) y 83=41 (`q085`→`q042`), no 85=8. El par 85≈8 (`q087`/`q008`) y los casi-duplicados siguen sin marcar y ahora están agrupados en `GRUPOS_PREGUNTAS` (`js/quiz.js`) para que un examen tome como máximo uno por grupo. Detalle en la sección 20.]**
- Respuestas del material que conviene revisar con el municipio: la 37/113 marca "Ante el Tribunal de Faltas" aunque existe la opción "Ambas son correctas"; la 96 marca 130 km/h como máxima para adelantar en autopista (coincide con Ley 24.449 art. 51 para autos, pero la redacción es ambigua). Mantengo fidelidad a la fuente.
- El banco de Campana publicado tiene Last-Modified de 2022: ninguna pregunta del DOCX contradice la Ley de Alcohol Cero (27.714/2023), pero ninguna la menciona; si tu municipio la incluye, faltarían preguntas nuevas.

**Entre fuentes:**
- Clasificación **Anexo IV (CABA) vs. Anexo L (nacional)**: no mapean 1:1 (las "transitorias peatonales y de ciclovías" y la Estrella Amarilla son del manual CABA; la Estrella Amarilla se exige en exámenes por decisión ANSV desde 2020 pero no figura en el Anexo L). La web usa la clasificación del manual (tu fuente), documentado aquí.

## 9. App "Examen de reglas de tránsito" y condición especial (sección 9 de tu pedido)

Lo verificable públicamente: existe en Play Store (paquete `com.transito.senales`), desarrollador independiente **"Faddel"**, última actualización 23/4/2026, +100.000 descargas, 4,5★. Su descripción declara 4 clases de señales (informativas, preventivas, reglamentarias, transitorias), cita como fuentes a la ANSV y al Curso Nacional, e incluye el descargo de que **"no está asociada, respaldada ni certificada por ninguna institución gubernamental"**. **No encontré evidencia pública** de que municipios la recomienden (la recomendación que vos tenés es válida como dato local, pero no pude corroborarla en la web). Por eso la mantuve **por debajo** del manual CABA en la jerarquía de fuentes, y **no** incorporé contenido suyo.

**[Estado actual: esto dejó de ser cierto el mismo día. A partir de los videos del usuario (sección 12) se incorporaron **39 señales con imagen recortada de la app** (`verificacion: "app-examen-de-reglas"`, imágenes `img/senales/app-*.png`), y desde la sección 15 la web muestra solo las 137 señales de la app. Los **textos explicativos** (campo `descripcion`) de esas 137 señales se transcribieron de la app; las otras 98 conservan la imagen del manual CABA. El pie de página todavía atribuye las imágenes solo al GCBA: la redacción legal sobre las 39 imágenes y los textos de la app queda pendiente del dueño (sección 20).]**

**No existe una única fuente oficial con láminas completas y verificadamente vigente a 2026**: el cuadernillo ANSV (2022) y el manual CABA (2023) son anteriores al Decreto 196/2025, y el texto vigente del Anexo L es normativo (HTML sin láminas de calidad). Por lo tanto, según tu condición especial:

- Usé **solo material confirmado** (manual CABA 2023) y documenté los huecos.
- **Qué falta exactamente**: (a) las 2 señales ferroviarias nuevas del Decreto 196/2025; (b) confirmación de que la app no incluya señales adicionales que tu municipio evalúe.
- **Qué necesitaría de la app**: sus secciones de señales por categoría (nombres + imágenes) y, si tiene, su banco de test.
- **Método propuesto**: grabá la pantalla del teléfono recorriendo la app **categoría por categoría, desplazándote lento** (1-2 segundos por señal visible), en este orden: Reglamentarias → Preventivas → Informativas → Transitorias → sección de test (si la tiene, unas 20-30 preguntas de muestra). Con ese video extraigo y contrasto cada señal contra el catálogo actual. Un video por categoría es aún mejor que uno solo.
- Mientras tanto, **la sección de señales queda completa respecto del manual CABA 2023, pero no cerrada** respecto de 2026.

## 10. Decisiones técnicas y de contenido

- **Stack**: HTML+CSS+JS estático sin build (lo que sugería tu Notion); publicable en cualquier hosting estático (GitHub Pages, Netlify) tal cual.
- **Respuestas correctas**: extraídas del formato del DOCX (enunciados en negrita, correctas en rojo `FF0000`), no de interpretación mía. Parser en scratchpad (`parse_docx.py`).
- **Imágenes de señales**: recortadas automáticamente del PDF oficial a 220 dpi (detección por color/contornos + verificación visual de las 9 láminas; 6 señales de trazo gris claro recuperadas a mano). **Legal**: buenosaires.gob.ar publica sus contenidos bajo **CC BY 2.5 AR** (verificado 25/07/2026) → uso lícito con atribución, ya incluida en el footer, con la aclaración de no-patrocinio que exige la licencia. Alternativa de más calidad a futuro: SVG de Wikimedia Commons (~270 señales argentinas, CC BY 4.0/dominio público), pendientes de cotejo con el Anexo L nuevo.
- **Blanco y negro**: `filter: grayscale()` por CSS — sin duplicar assets.
- **Preguntas sin respuesta confirmada**: visibles solo en práctica, con aviso; nunca en examen. **[Estado actual: no queda ninguna; las 4 fueron confirmadas el 2026-07-26 y entran al examen.]**
- **Sin umbral de aprobación inventado**: el resultado muestra porcentaje y aclara que el criterio depende del municipio (no encontré el umbral oficial en fuente municipal).

## 11. Pendientes que necesitan información tuya

1. **¿De qué municipio es tu examen?** Con eso confirmo el banco (si es Campana, puedo contrastar contra su listado oficial de 155 preguntas y completar las que falten) y busco el umbral de aprobación y la cantidad real de preguntas del examen.
2. **Confirmación de las 4 respuestas sugeridas** (preguntas 69, 89, 92, 118) con tu material o tu municipio. **[Resuelto el 2026-07-26 por el usuario.]**
3. **Video de la app "Examen de reglas de tránsito"** (método en sección 9) si querés que contraste/complete señales con ella.
4. ¿Querés que agregue las **2 señales ferroviarias nuevas** del Decreto 196/2025 recreándolas como SVG fieles a la lámina oficial del decreto? (Las dejo fuera hasta tener tu OK porque implican recrear el gráfico desde el anexo normativo.)
5. ¿Publicación? La web está lista para subir a un hosting estático; decime dónde querés publicarla.

---

## 12. Integración de la app "Examen de reglas de tránsito" (videos del usuario)

**Método**: 7 grabaciones de pantalla (carpeta `VIDEOS APP SEÑALES`, sin audio) → extracción a 1 fps → 475 frames únicos tras deduplicación → catalogación visual frame por frame (workflow de 7 agentes) → comparación semántica contra la web → recorte de imágenes con verificación visual doble (asignación por título leído + contraste con el frame original).

**Contenido de los videos**:
| Video | Sección de la app | Contenido |
|---|---|---|
| v1 | Informativas | 33 señales |
| v2 | Preventivas | 56 señales |
| v3 | Reglamentarias | 40 señales |
| v4 | Transitorias | 15 señales |
| v5-v6 | Preguntas y respuestas | 88 preguntas del banco propio de la app |
| v7 | Examen | 16 preguntas de un examen de prueba |

**Resultado sobre las 144 señales de la app**:
- **105 ya estaban** en la web (mismas señales; la app usa otra nomenclatura, p. ej. "Prohibido girar a la izquierda" = "No girar (Izquierda)", "Hombres trabajando" = "Personas trabajando", "Pare o Alto" = "Pare"). El nombre de la app quedó guardado como alias (`nombreApp`) en `senales.json` para trazabilidad.
- **39 señales NO estaban y se agregaron** (total web: 224 → **263**), con imagen recortada de los videos, categoría de la app y procedencia marcada ("App Examen de reglas — no está en el manual CABA 2023"): Acantilados, Fuertes vientos laterales, Ráfagas de viento, Camino en Zig Zag, Camino delineado, Curva peligrosa hacia la derecha, variantes de estrechamiento/incorporación/empalmes (7), Exclusivo discapacitados (preventiva), Semáforo de ferrocarril, Vías de tren, Fin calzada resbaladiza, Fin de zona de derrumbe, Peatones por izquierda, Comienzo doble mano, Paso obligado, Transporte pesado por la derecha, Puesto de control, Hotel, Bar, Balneario, Camping, Iglesia, Discapacitados (informativa), y las transitorias Fin de construcción, Conos, Delineadores, Vallas, Banderillero, Equipo pesado, Material radioactivo, Zonas explosivos, Trabajo en banquina, Longitud de construcción, Estrechamiento mano izquierda.
- Verificación: los 39 recortes se cotejaron uno a uno contra su tarjeta original; `node web/test/test.mjs` en verde con 263 señales.

**Discrepancias documentadas**:
- La app dibuja "Empalmes laterales de derecha" con el ramal a la IZQUIERDA (posible error interno de la app; se conservó fiel a la app).
- Dibujos que difieren del manual CABA en señales equivalentes (se mantuvo la imagen del manual, fuente de mayor jerarquía): Cruce ferroviario (la app usa rombo amarillo con cruz; el manual, triángulo con locomotora), Escolares, Sentido de circulación (flecha vertical vs. horizontal), Preferencia de avance ("Avance" en la app).
- La cobertura de la app NO incluye varias señales del manual CABA (p. ej. estacionamiento ordenado y variantes, nomenclatura urbana, educativas, Estrella Amarilla): la web queda como superconjunto de ambas fuentes.
- Las 2 señales ferroviarias nuevas del Decreto 196/2025 (P.1-1 y P.24-1) tampoco están en la app: siguen pendientes (ver §7).

**Material adicional capturado (sin integrar aún)**: las 88 preguntas del banco de la app y las 16 del examen de prueba (con sus opciones y, en su mayoría, la respuesta marcada) quedaron transcriptas en el archivo de trabajo. Si querés, las contrasto contra el banco del DOCX y te informo diferencias — son la fuente nº 3 de tu jerarquía, útil como verificación cruzada de respuestas dudosas (p. ej. las 4 sin marcar).

### 12.1 Contraste del banco de preguntas de la app vs. el DOCX municipal

Se compararon las 104 preguntas transcriptas de la app (88 de "Preguntas y respuestas" + 16 del examen de prueba) contra las 135 del DOCX:

- **Son bancos distintos**: el de la app es casi exclusivamente de identificación de señales y demarcación horizontal con imagen; el del DOCX es de normas de circulación. Solo ~8 preguntas se solapan conceptualmente.
- **En todos los solapamientos las respuestas COINCIDEN**: doble línea amarilla (DOCX 9 = app v6#78), semáforo peatonal intermitente (DOCX 20 = app v6#76), cordón amarillo (DOCX 22 = app v6#82), cordón rojo (DOCX 21b ≈ app v6#80), Pare/Ceda y prioridad (DOCX 58/116 = app v5#10/37/45). Ninguna contradicción de fondo.
- **Las 4 preguntas sin respuesta marcada del DOCX (69, 89, 92, 118) NO tienen equivalente en la app** — la app no las resuelve; siguen pendientes de confirmación municipal. **[Estado actual: confirmadas por el usuario el 2026-07-26; ver sección 14.]**
- **Dato de jurisdicción**: tres preguntas de la app citan expresamente la **Ley 2148 (CABA)** (v6 #80-82) → el banco de test de la app apunta a CABA/nacional, no al examen municipal bonaerense. Refuerza usarla como material de señales, no como banco de examen para tu municipio.
- **Inconsistencia interna de la app**: su catálogo lista "Peatones por izquierda" pero su quiz (v5#46) responde que los peatones deben circular "obligatoriamente por la derecha" — variantes espejo de la misma señal; sin impacto en nuestra web (tenemos la imagen del catálogo con su nombre).
- **Hueco detectado en nuestra web**: la app evalúa también **demarcación horizontal** (líneas amarillas, cordones pintados, zona de detención de motos). Nuestra web no la cubre porque limitaste el PDF a las págs. 184-192; el manual CABA la trae justo después (págs. 193-195, "Marcas longitudinales/transversales/especiales"). Si querés, la agrego como categoría nueva con el mismo pipeline.

---

## 13. Demarcación horizontal y transitorias completas (autorizado 2026-07-25, noche)

Con tu OK se incorporaron las págs. impresas **193-195** del manual CABA:
- **Pág. 193 — Transitorias que faltaban** (26): Peatonales (8: anuncio/comienzo de obra, desvío, anulación de paradas, acérquese a la parada, prohibido el paso, senda deshabilitada), De ciclovías (3) y Otros dispositivos (15: vallas, conos, tambores, delineadores, barandas —común y hormigón—, reflector, balizas, flecha vial, semáforo, paneles).
- **Págs. 194-195 — categoría nueva "Demarcación horizontal"** (32): marcas longitudinales (9), transversales (6) y especiales (17: canalizadoras, PARE, cordones, tachas, sendas, símbolos sobre calzada, niebla, etc.). Donde el manual da el significado entre paréntesis, quedó guardado en el campo `significado`.
- **Total web: 321 señales.** El quiz "¿qué tipo de señal es?" ahora deriva las categorías de los datos (5 en total). Tests en verde; verificado en navegador.
- Recortes con el mismo pipeline + verificación visual; 5 dibujos grises (reflector, barandas de hormigón, etc.) recuperados con cajas manuales.

**Publicación**: Vercel CLI instalado (`~/.local/bin/vercel`, v57). El login y el alta de cuenta los tenés que hacer vos (no puedo autenticarme en tu nombre). Pasos exactos en `web/README.md`; alternativa sin instalar nada: arrastrar `web-examen-conducir.zip` a <https://app.netlify.com/drop>.

---

## 14. Cierre (2026-07-26)

- Las 4 respuestas sugeridas (69, 89, 92, 118) fueron **confirmadas por el usuario** y promovidas a definitivas: el examen sortea ahora entre 133 preguntas.
- Práctica de señales ganó filtro por **fuente**: todas (321) / solo las que evalúa la app (137) / solo manual oficial (282). **[Estado actual: el filtro se retiró con la sección 15; la web muestra solo las 137 de la app.]**
- **Publicada en producción: <https://examen-conducir.vercel.app>** (proyecto `examen-conducir`, cuenta del usuario). Verificado en vivo: datos completos y flujos funcionando.

## 15. Ajuste final: solo el material de estudio oficial (2026-07-26)

- Por pedido del usuario (la municipalidad entrega la app como único material de señales), la web muestra **solo las 137 señales que aparecen en la app**. Las 184 restantes del manual CABA (incl. demarcación horizontal) **siguen en `senales.json` con su procedencia, ocultas** — para reactivarlas basta quitar el filtro `esDeLaApp` en `web/js/data.js`.
- El catálogo ahora muestra también el nombre que usa la app ("En la app: …") para estudiar con ambas fuentes a la vista. **[Estado actual: ese rótulo se quitó con el commit `bab1066` (sin fuentes en la interfaz). Desde la etapa 1 (2026-09-26) el nombre de la app se usa en la búsqueda del catálogo sin mostrarse; mostrarlo como alias es un pendiente del dueño.]**
- Corregido el layout de las tarjetas del catálogo (el `<figure>` tenía margen de navegador sin resetear + celdas muy angostas).
- Redeploy verificado en <https://examen-conducir.vercel.app>.

---

## 15.1 Sección de estacionamiento (2026-07-29)

Nueva sección con dos partes, integrada al diseño existente (rutas `#/estacionamiento` y `#/simulador`, ítem "Estacionar" en el nav y tarjeta en el inicio):

- **Teoría ilustrada** de las tres maniobras (paralelo, oblicuo 45°, perpendicular 90°): cuándo se usa, preparación, paso a paso con marcha/volante, referencias visuales, errores frecuentes y seguridad. Contenido en `web/data/estacionamiento.json`; ilustraciones SVG en vista aérea generadas en código (12 paneles), coherentes entre sí y con el modo oscuro. Sin afirmaciones normativas: técnica general con aviso explícito.
- **Simulador 2D** (Canvas, cámara aérea fija): modelo bicicleta sobre el eje trasero (radio de giro real ≈3,7 m, volante progresivo con autocentrado **[Estado actual: sin autocentrado desde el 2026-09-26, `CONFIG.fisica.autocentrado = 0`; el volante queda donde se lo deja y se endereza con E / "Recto"]**, reversa que invierte el giro, inercia y frenado graduales), colisiones SAT (no se atraviesa nada), tres escenarios, modo guiado por fases con avisos de giro temprano/tardío y modo libre, ayudas visuales (trayectoria prevista de las ruedas, distancias a obstáculos, marca de giro, pose fantasma), HUD (velocidad, marcha, volante), teclado + botones táctiles (debajo del lienzo en pantallas chicas) y evaluación con nota, desglose por aspecto y recomendaciones.
- **Arquitectura**: `web/js/estacionamiento/` con módulos separados (config con todas las dimensiones/tolerancias, física, escenarios, guía, evaluación, dibujo, simulador, teoría). Los módulos de lógica son puros y corren en Node.
- **Verificación clave**: los tests incluyen un **autopiloto que maneja siguiendo las instrucciones literales del modo guiado** y estaciona en los tres escenarios a dos velocidades sin colisiones — la guía queda validada geométricamente, no solo a ojo. Además: pruebas de física (radio de giro, reversa, SAT), buena formación de escenarios y evaluación. Verificado en navegador: desktop/móvil, tema claro/oscuro, teclado y táctil, overlay de evaluación, sin regresiones en las vistas previas.
- **Limitación conocida**: las marcas de giro asumen el auto del simulador (4,4 m, ~35° de giro); son referencias didácticas, no medidas reglamentarias.

## 16. Corrección con videos + pantalla completa móvil (2026-08-21)

**Corrección de paneles**: la teoría ilustrada tenía superposiciones (el hueco del paralelo era más corto que el auto; en 45° un gris estaba dentro de la bahía objetivo; en 90° los autos pisaban el cordón). Las tres escenas se rediseñaron y ahora un verificador SAT (con `chocanOBB` de `fisica.js`) comprueba cada pose de cada panel.

**Aprendizaje de 14 videos de YouTube** (elegidos por el usuario; vistos frame a frame + transcript con el skill /watch; los 5 bloqueados por YouTube se recuperaron con `player_client=android`):
- **Paralelo**: la técnica de la web ya coincidía. Se enriquecieron referencias: espejo-con-espejo como alineación alternativa, "la patente del de atrás en el espejo" como momento de enderezar, ~30 cm del cordón al final, hueco = auto + 1 m adelante y atrás.
- **Perpendicular 90°**: las 7 fuentes enseñan la entrada MARCHA ATRÁS. Se reescribió la teoría (método "pasar de largo + espejo en la segunda línea + volante a fondo + reversa"), los 4 paneles SVG, y el escenario guiado del simulador: marca = cx + R_GIRO − 0,3 (arco de 90° en reversa termina con el eje trasero en el centro de la bahía), pose final cola adentro / trompa al pasillo, `apuntar()` en reversa (ganancia −2,5: el signo del volante se invierte marchando atrás). El autopiloto estaciona en ambas velocidades y un test nuevo asegura rumbo final ≈ −90°. Variante angulada (45° y entrar de cola) documentada en la teoría.
- **Oblicuo 45°**: dos modalidades según las fuentes (de frente: España/playas — lo que practica el simulador; en reversa: examen ACU Uruguay con conos, 50 cm, 1 m tras el segundo cono). La teoría explica ambas (campo nuevo `variante` en el JSON) + errores de salida (ruedas dobladas, girar antes de superar al vecino).
- guia.js: el aviso "giraste demasiado pronto" ahora exige venir acercándose a la marca (guardia de sentido), para no dispararse durante el arco en reversa del 90°.

**Pantalla completa móvil**: botón "⛶ Pantalla completa" en el HUD del simulador. Fullscreen API + `screen.orientation.lock('landscape')` con reserva CSS pura para iPhone; canvas letterboxed al alto (`pintor.ajustarAlto`); HUD compacto; controles táctiles en las esquinas inferiores (pulgares); aviso "girá el teléfono" solo en vertical; salir con ✕/Esc/gesto del sistema, siempre sincronizado.

**Nota de deploy**: Vercel dejó deployments en cola con estado UNKNOWN (el fix de paneles tardó en salir); `vercel redeploy` rechaza deployments UNKNOWN — se destrabó con push nuevo / deploy directo.

## 17. Las tres maniobras, todas marcha atrás (2026-08-21, noche)

Por pedido del usuario, el **oblicuo a 45° pasó a enseñarse marcha atrás**, igual que el paralelo y el 90°.

- **Geometría**: para poder entrar de cola con un solo giro de 45°, las bahías se dibujan ahora **en contra del sentido de circulación** (`u = (−cos45, sin45)`), que es como se pinta el *back-in angle parking* real; los autos quedan de cola, con la trompa hacia el carril.
- **Marca de giro**: `marcaX = rearFinal.x + R·sin45 + s·cos45 − 0,4`, donde `s` es el tramo recto por el eje de la bahía y `R` el radio de giro real. Coincide con una referencia enseñable: el eje trasero llega a la boca de la bahía siguiente.
- **`apuntar()` en reversa**: normal de la bahía `n = (u.y, −u.x)`, `rumboObj = −45° + k·errLat`, ganancia **−2,5** (marcha atrás invierte el signo del volante).
- **Verificación**: el autopiloto que sigue las instrucciones literales estaciona a las dos velocidades con **0 choques y nota 100/100** (holgura 0,66 m, error de ángulo 0,6°). Test nuevo: las maniobras de 45° y 90° deben terminar con la trompa hacia el carril (rumbo −45° / −90°).
- **Teoría**: pasos, referencias, errores y seguridad reescritos para la entrada de cola; la entrada **de frente** (bahías a favor de la marcha, típica de playas) queda documentada como *variante*. Los 4 paneles SVG rehechos (viewBox 190×100) y verificados con el chequeo SAT de superposiciones.

---

## 18. Rediseño UX integral en boceto separado (2026-08-25 al 2026-08-27)

Por pedido del usuario se auditó toda la experiencia publicada, con prioridad en Estacionamiento, y se implementó una candidata completa en `boceto-ux/`. La versión `web/` permaneció como producción anterior y no fue sustituida ni desplegada durante esta etapa.

Cambios principales de la candidata:

- portada reorganizada alrededor del recorrido **Aprender → Practicar → Corregir**, progreso persistente y continuación de sesiones;
- examen revisable, preguntas marcables y resumen previo a la entrega;
- catálogo de señales paginado, búsqueda ampliada y explicaciones plegables;
- teoría de estacionamiento por maniobra y por paso, enlazada directamente con la práctica;
- simulador con coach, checklist y evaluación basados en la misma geometría, repetición de fase, modo libre/guiado y mejor accesibilidad;
- reemplazo de los dibujos teóricos independientes por **14 fotogramas deterministas generados con los mismos escenarios, física y Canvas del simulador**;
- poda de textos repetidos, correcciones de espaciado, botones equivalentes, alineación del coach y eliminación de etiquetas decorativas solicitadas por el usuario.

La historia completa con cada pedido, el antes, el después, los motivos, los archivos y las pruebas está en:

- [`REDISENO_UX_2026-08-25_AL_27.md`](REDISENO_UX_2026-08-25_AL_27.md)
- [`CLAUDE.md`](../CLAUDE.md)

Verificación al cierre:

```bash
node boceto-ux/test/test.mjs
```

Resultado: **Todo OK**. La candidata fue aprobada por el usuario como futura versión oficial, pero su promoción a `web/`, el commit y el despliegue en Vercel quedaron deliberadamente pendientes para una tarea posterior.

## 19. Promoción de la candidata y publicación (2026-08-27)

La candidata `boceto-ux/` fue integrada archivo por archivo dentro del repositorio oficial `web/`
(preservando `.git/` y `.vercel/`), se quitaron todas las marcas de prototipo, se migraron las claves
de progreso a `examen-conducir:*` (con migración automática desde `boceto-ux:*`), se restauró la
atribución completa en el footer (banco de preguntas, Manual CABA, licencia CC BY 2.5 AR, app
complementaria, no afiliación y carácter educativo del simulador) y se publicó en
<https://examen-conducir.vercel.app>. Ambas suites (`boceto-ux` y `web`) cerraron en `Todo OK`.
`boceto-ux/` queda como referencia local histórica; la fuente oficial es este repositorio.

---

## 20. Estado vigente y pendientes del dueño (2026-09-26)

Estado comprobado contra `data/*.json` y el código de la rama `etapa-1`; la etapa 2 (rama `etapa-2`) no tocó los datos. Nada de lo que sigue cambió los datos.

**Preguntas** (`data/preguntas.json`)

- 135 registros; 2 marcados con `duplicadaDe`: 62=33 (`q063`→`q034`) y 83=41 (`q085`→`q042`).
  Quedan **133** para práctica y examen.
- Ninguna pregunta tiene respuesta sugerida: las 4 que el DOCX no marcaba (`q071`, `q091`, `q094`, `q120`,
  números 69, 89, 92 y 118 de la fuente) tienen respuesta confirmada por el usuario el 2026-07-26 y entran al examen.
- El examen es de 50 preguntas + 20 señales. La interfaz no muestra fuentes ni notas internas (decisión `bab1066`).

**Preguntas repetidas sin marcar** (`GRUPOS_PREGUNTAS` en `js/quiz.js`)

En la práctica aparecen todas; un examen toma como máximo una de cada grupo.

Todas vienen así del DOCX oficial, cotejado el 26-09-2026: las repetidas tienen la misma respuesta en rojo, y en
las de mismo enunciado la respuesta de una no figura entre las opciones de la otra, así que no se contradicen.
El dueño decidió conservarlas tal cual y no marcar ninguna como duplicada (el banco sigue en 133).

| Grupo | Ids (nº en la fuente) | Tipo |
|---|---|---|
| Túneles o puentes: ¿se puede adelantar? | `q008` (8), `q087` (85) | misma pregunta y respuesta |
| Vehículo sin condiciones de seguridad | `q104` (102), `q106` (104) | misma pregunta y respuesta |
| Peatón en bocacalle sin semáforo | `q029` (28), `q081` (79) | misma pregunta y respuesta |
| Control de tránsito en la vía pública | `q038` (37), `q115` (113) | misma pregunta y respuesta |
| ¿Qué factor provoca más accidentes? | `q088` (86), `q095` (93) | mismo enunciado, opciones distintas; cada una con su respuesta |
| ¿Cuándo puede retenerse la licencia? | `q120` (118), `q121` (119), `q122` (120) | mismo enunciado, opciones distintas; cada una con su respuesta |

**Señales** (`data/senales.json`)

- 321 registros; la web muestra las **137** de la app "Examen de reglas de tránsito" (`esDeLaApp`).
- De esas 137, **98** usan la imagen recortada del manual CABA 2023 y **39** la imagen recortada de los
  videos de la app (`img/senales/app-*.png`). Los **textos explicativos** (`descripcion`) de las 137
  se transcribieron de la app. 123 registros guardan además el nombre que usa la app (`nombreApp`), que
  el catálogo usa para buscar pero no muestra.
- Desde la etapa 4, la interfaz muestra cada una de esas imágenes en WebP (`X.webp` junto a `X.png`, generado
  con `herramientas/convertir_senales_webp.mjs`): es solo un cambio de formato de la misma imagen, con la misma
  procedencia y atribución. `data/senales.json` sigue apuntando a los PNG.

**Simulador**

- Volante sin autocentrado (`CONFIG.fisica.autocentrado = 0`); el borde de la zona de práctica no cuenta como choque;
  cada maniobra se puede practicar espejada (`sentido=izq`).
- Desde la etapa 2, el paralelo es una calle de una mano (sin línea central), el aspecto de distancia de la
  evaluación mide contra los otros autos y no contra el cordón, y el progreso guarda el mejor intento guiado y
  libre por separado. Detalle en `docs/REDISENO_UX_2026-08-25_AL_27.md` §13.6.

**Publicación**

- Desde la etapa 6 de la integración con el juego (publicada el 2026-12-10): el sitio entero se publica
  en `sacaelregistro.com.ar` (Cloudflare) con una CSP estricta (sin código ni estilos en línea) y
  `examen-conducir.vercel.app` queda como mudanza, que lleva el progreso guardado al dominio nuevo y apaga la
  copia sin conexión vieja. Detalle en `PUBLICAR.md` y en `juego/docs/plan-integracion.md`.
- `vercel.json` corre `node test/test.mjs` en el build: si la suite falla, el deploy no sale.
- La suite incluye una huella del contenido visible (`test/huella-contenido.json`: respuestas correctas y
  nombres de las señales visibles) para detectar cambios accidentales; se regenera solo con aprobación del dueño.
- Desde la etapa 4 la web es instalable y funciona sin conexión (service worker propio, `sw.js`, que solo pide
  al mismo origen). Hasta el 10-12-2026 no hubo analítica; desde la integración con el juego (etapa 5) el sitio
  se mide de forma anónima con PostHog, con aviso y con apagado (`CLAUDE.md`, «Medición anónima»). Detalle en `docs/REDISENO_UX_2026-08-25_AL_27.md` §13.7.

### Pendientes del dueño

1. Explicaciones de las preguntas (etapa 3): el dueño aporta el contenido y se cargan en `data/explicaciones.json`.
2. Si el catálogo muestra el nombre de la app como alias visible.

En espera hasta que haya algo oficial del municipio (decisión del 27-09-2026): municipio exacto, umbral y tiempo
del examen, medidas del práctico, las 2 señales ferroviarias del Decreto 196/2025 y la redacción legal detallada
del pie. Mientras tanto, lo legal queda al mínimo y plegado en "ⓘ Información" del pie.

---

## 21. El juego de estacionar y la integración (desde el 2026-12-01)

El 1 de diciembre de 2026 el dueño cambió el orden del producto (brief en `juego/docs/contexto-producto.md`):
primero un juego web de estacionar, difundido con reels propios; el teórico pasa a ser el segundo módulo y el cobro
viene cuando haya gente. El juego se hizo en `../juego/`, un repositorio aparte, y el 10 de diciembre se integró a
este sitio en siete etapas (`juego/docs/plan-integracion.md`).

Lo que sigue es el registro de estado del juego, tal como se llevó en su `CLAUDE.md` hasta la etapa 7, que lo
unificó con la guía del sitio. Las rutas son las de cada momento: hasta la integración, relativas a `../juego/`
(archivada el 2026-12-10). Las decisiones del juego están en `CLAUDE.md` («Decisiones del dueño», «Del juego»).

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
  dominios libres consultados ese día, en `juego/docs/opciones-publicacion.md`.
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
  `https://sacaelregistro.sacaelregistro.workers.dev` (ya no responde: desde la etapa 6, `workers_dev: false`).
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
  escena en los dos temas).
- 2026-12-10: **el juego con el estilo del sitio** (pedido del dueño): encabezado y barra de secciones,
  colores de los dos temas, tipografía, botones y tarjetas del sitio, e íconos de línea en vez de emojis.
  Suite base 222/222 y navegador 75/75; peso 49,8 KB propio y 116,3 KB con lo que toma del sitio. Capturas
  en celular parado y acostado y en la compu, revisadas contra las de Vercel.
- 2026-12-10: **etapa 5, la medición en todo el sitio.** `js/medicion.js` pasó a ser la del sitio: el teórico y
  el juego comparten el identificador y una sola elección para apagarla (la casilla del pie o la de Ajustes), y
  solo se mide el sitio publicado. Los eventos del juego suman `seccion: 'juego'`. Suite base del juego 219/219
  (3 pruebas menos: el módulo ya no está en `juego/js/`; las nuevas están en `test/test-medicion.mjs`) y navegador
  75/75; peso 46,4 KB propio y 117,7 KB con lo que toma del sitio.
- 2026-12-10: **etapa 6, seguridad y publicación.** El sitio entero se publica con
  `herramientas/preparar-publicacion.mjs` y `wrangler.jsonc` (paso a paso en `PUBLICAR.md`), con la CSP del juego
  para todo el sitio. `js/tema-inicial.js` y `herramientas/encabezados.mjs` pasaron del juego al sitio; el
  `preparar-publicacion.mjs` y el `robots.txt` propios del juego se borraron. La portada del sitio manda a
  `/juego/` también los links por número (`#/3`, `?n=3`). Suite base del juego 215/215 (4 pruebas menos: las de
  `tema-inicial.js`, que ahora cubre la suite del sitio) y navegador 75/75 con la CSP puesta por `servir.mjs`;
  peso 46,1 KB propio y 117,8 KB con lo que toma del sitio.
- 2026-12-10, tarde: **etapa 6 publicada, con el OK del dueño.** Primero Cloudflare (`npx wrangler@4 deploy`
  desde `web/`: versión `b4fd4e72`, que reemplazó a la `32a31418` del juego solo) y después el push a `main`
  (`4d149d6..b630d20`), que dejó `examen-conducir.vercel.app` como mudanza. `test/test-publicado.mjs` lo
  comprueba en producción con `?medicion=prueba`: 40 de 40 (CSP sin violaciones, links de los reels, 404, service
  worker, medición marcada como prueba y la mudanza de punta a punta).
- 2026-12-10, tarde: **etapa 7, documentación unificada.** Un solo `CLAUDE.md` (el del sitio, con el juego en
  «Juego de estacionar»), un solo `PUBLICAR.md` y la referencia técnica del juego en `juego/README.md`; este
  registro pasó acá desde el `CLAUDE.md` del juego. `../juego/` quedó archivado: su `wrangler.jsonc` pasó a llamarse
  `wrangler.jsonc.archivado` (commit `bd7b0ba` de esa carpeta), así un `npx wrangler deploy` desde ahí ya no puede
  pisar el sitio publicado. `../Probar juego.command` sirve ahora `web/`.
- 2026-12-10, 18:02: con el OK del dueño, push a `main` (`b630d20..ecdfd84`), que subió el registro de la etapa 6
  (`28d80d0`) y la etapa 7 (`ecdfd84`). Vercel armó el deploy de producción `1p2imgupc` con la misma mudanza;
  Cloudflare no se tocó. `test/test-publicado.mjs`: 40 de 40.
- 2026-12-11: la vista previa «juego» de `../.claude/launch.json` dejó de apuntar a la carpeta archivada: ahora
  corre `web/juego/herramientas/servir.mjs` en el 8743, igual que `../Probar juego.command`. El cambio lo aplicó
  el dueño (esa carpeta `.claude/` es de la sesión principal). Comprobado levantándola: sirve el sitio entero con
  sus encabezados, el juego abre en `/juego/` sin errores en la consola y sin pedidos a otro servidor.
