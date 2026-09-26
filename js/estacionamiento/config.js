// Configuración central del simulador de estacionamiento.
// Todas las dimensiones están en metros y los ángulos en radianes.

export const CONFIG = {
  auto: {
    largo: 4.4,
    ancho: 1.8,
    distEjes: 2.6,      // distancia entre ejes
    voladizoTras: 0.8,  // del eje trasero a la cola
  },

  fisica: {
    acel: 1.7,               // m/s² al acelerar
    frenado: 3.6,            // m/s² al frenar
    rozamiento: 1.0,         // desaceleración al soltar todo
    vMaxAdelante: 2.8,       // ≈10 km/h: velocidad de maniobra
    vMaxAtras: 1.9,          // ≈7 km/h
    deltaMax: 0.61,          // ≈35° de giro máximo de las ruedas
    velVolante: 1.5,         // rad/s al girar el volante
    velVolanteCentrar: 2.0,  // rad/s al enderezar a pedido
    // Sin autocentrado: el volante queda donde se lo deja y se endereza a
    // pedido, que es justamente lo que enseñan los pasos "Enderezá".
    autocentrado: 0,         // rad/s de autocentrado en movimiento
    pasoDt: 1 / 120,         // paso fijo de integración
  },

  evaluacion: {
    margenObjetivo: 0.30,        // cuánto puede acercarse a los bordes del espacio
    tolAnguloParalelo: 8 * Math.PI / 180,
    tolAnguloBateria: 10 * Math.PI / 180,
    vDetenido: 0.06,             // por debajo de esto se considera detenido
    holguraIdeal: 0.35,          // distancia “cómoda” a los obstáculos
    msDetenidoParaCerrar: 700,   // tiempo quieto dentro del espacio para dar por terminada la maniobra
  },
};
