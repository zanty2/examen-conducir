# Cómo contribuir

¡Gracias por querer ayudar! «Sacá el registro» es un proyecto chico que mantiene una sola persona, así que lo más
útil es:

- **Reportar un error** en [Issues](https://github.com/zanty2/examen-conducir/issues): qué hiciste, qué esperabas,
  qué pasó, y en qué celular o navegador.
- **Proponer una idea** (una pantalla, un nivel del juego, una mejora de accesibilidad) también en Issues, antes de
  escribir código, para charlarla.

## Antes de mandar un pull request

1. No hace falta instalar nada: el sitio es HTML, CSS y módulos de JavaScript, sin dependencias ni compilación.
   Lo levantás con `node herramientas/servir.mjs 8744` (Node.js 20 o más).
2. Corré las suites y que pasen: `node test/test.mjs` (→ `Todo OK ✔`) y `node juego/test/test.mjs`.
3. Leé [`CLAUDE.md`](CLAUDE.md): tiene las decisiones del proyecto y las reglas que la suite hace cumplir. Las
   principales:
   - **No se cambian** las preguntas, las respuestas ni las señales (son del material oficial; la suite lo controla
     con `test/huella-contenido.json`).
   - Nada de código ni estilos en línea en el HTML (lo bloquea la CSP) y sintaxis de JavaScript hasta ES2020.
   - Nada que mande datos a otros servidores: lo único permitido es la medición anónima de `js/medicion.js`.
   - Íconos de línea de `js/iconos.js`, nunca emoji de color.
4. Si cambiás el CSS o un JS de entrada, subí el `?v=N` de `index.html`, `juego/index.html` y `404.html`.

Los textos y la interfaz están en español rioplatense; los issues y pull requests pueden ser en español o en
inglés.

Al contribuir aceptás que tu código se publique bajo la [licencia MIT](LICENSE).
