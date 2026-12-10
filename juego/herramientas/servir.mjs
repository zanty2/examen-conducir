// Servidor local para probar el juego en la compu y en el celular.
//
//   node herramientas/servir.mjs [puerto]     (por defecto 8743)
//
// Desde la integración (2026-12-10) el juego usa archivos del sitio
// (../css/styles.css, ../js/iconos.js, ../js/tema.js, ../img/…): ya no se puede
// servir solo. Este atajo levanta el servidor del sitio entero
// (../../herramientas/servir.mjs) en el puerto del juego; el juego queda en
// http://localhost:8743/juego/.

if (!process.argv[2] && !process.env.PORT) process.env.PORT = '8743';
await import('../../herramientas/servir.mjs');
