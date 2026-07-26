# Web de práctica — Examen teórico de conducir

Web estática para practicar el examen teórico municipal (Provincia de Buenos Aires) y las señales de tránsito.

## Correr en local

```bash
python3 -m http.server 8742 --directory web
```

y abrir <http://localhost:8742>. (Los JSON no cargan abriendo `index.html` por `file://`.)

Desde la carpeta `web/` también sirve cualquier otro servidor estático (`npx serve`, etc.).

## Publicar

Es 100% estática, sin build. Dos opciones gratuitas:

**Vercel** (CLI ya instalado en `~/.local/bin/vercel`):

```bash
~/.local/bin/vercel login
```

```bash
cd "/Users/santiago/Desktop/Examen de Conducir/web" && ~/.local/bin/vercel --prod
```

**Netlify (sin instalar nada)**: entrá a <https://app.netlify.com/drop> y arrastrá el archivo `web-examen-conducir.zip` (está en la carpeta del proyecto) o la carpeta `web/`.

## Estructura

- `data/preguntas.json` — banco de preguntas (fuente: *2024 MATERIAL DE ESTUDIO AUTO.docx*; correctas = texto rojo del original). Campos especiales: `sinRespuestaMarcada`, `correctaSugerida`, `duplicadaDe`.
- `data/senales.json` + `img/senales/` — 224 señales del *Manual Teórico de Vehículos Urbanos de Cuatro Ruedas 2023* (CABA), Anexo IV, págs. 184-192.
- `js/` — `app.js` (vistas/router), `quiz.js` (lógica pura), `data.js` (carga y filtros).
- `test/test.mjs` — pruebas: `node web/test/test.mjs`.

## Contenido y licencias

Las imágenes de señales son recortes del manual del GCBA (contenidos bajo CC BY 2.5 AR, atribución en el footer). Ver `../INFORME.md` para fuentes oficiales, discrepancias detectadas y pendientes.

