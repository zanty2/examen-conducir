// Generado por herramientas/resolver.mjs: no editar a mano.
// Una maniobra por nivel con el mínimo de movimientos y, entre esas, la de
// menos cambios de volante: la muestra «Ver cómo se hace» y la suite la
// repite con el motor del juego.
export const SOLUCIONES = {
  "cuadra": {
    "movimientos": 2,
    "margen": 0.03,
    "tramos": [
      {"dir":1,"delta":0,"s":8.08},
      {"dir":-1,"delta":0.61,"s":3},
      {"dir":-1,"delta":-0.61,"s":3.2}
    ]
  },
  "vuelta": {
    "movimientos": 3,
    "margen": 0.16,
    "tramos": [
      {"dir":1,"delta":0,"s":1.5},
      {"dir":1,"delta":-0.61,"s":2.7912},
      {"dir":-1,"delta":0.61,"s":4.1217},
      {"dir":1,"delta":-0.61,"s":4.4}
    ]
  },
  "justo": {
    "movimientos": 4,
    "margen": 0.09,
    "tramos": [
      {"dir":1,"delta":0,"s":4.3},
      {"dir":-1,"delta":0.61,"s":3},
      {"dir":-1,"delta":-0.61,"s":2.029},
      {"dir":1,"delta":0.61,"s":0.4},
      {"dir":-1,"delta":-0.61,"s":0.5317}
    ]
  },
  "porton": {
    "movimientos": 4,
    "margen": 0.11,
    "tramos": [
      {"dir":1,"delta":0,"s":8.7},
      {"dir":-1,"delta":0.61,"s":3.3},
      {"dir":1,"delta":-0.61,"s":0.9},
      {"dir":-1,"delta":0.61,"s":1.6},
      {"dir":-1,"delta":0,"s":3.944}
    ]
  },
  "doble-fila": {
    "movimientos": 4,
    "margen": 0.12,
    "tramos": [
      {"dir":-1,"delta":0.61,"s":0.48},
      {"dir":1,"delta":-0.61,"s":0.6366},
      {"dir":-1,"delta":0.61,"s":2.823},
      {"dir":-1,"delta":0,"s":2.68},
      {"dir":-1,"delta":0.61,"s":2.78},
      {"dir":1,"delta":0,"s":6.705}
    ]
  },
  "encerrado": {
    "movimientos": 4,
    "margen": 0.03,
    "tramos": [
      {"dir":-1,"delta":0.61,"s":0.3064},
      {"dir":1,"delta":-0.61,"s":0.4},
      {"dir":-1,"delta":0,"s":0.08},
      {"dir":-1,"delta":0.61,"s":0.225},
      {"dir":1,"delta":-0.61,"s":1.6},
      {"dir":1,"delta":0.305,"s":3.4649}
    ]
  },
  "cochera": {
    "movimientos": 6,
    "margen": 0.03,
    "tramos": [
      {"dir":1,"delta":0,"s":6.88},
      {"dir":-1,"delta":0.61,"s":4.3562},
      {"dir":1,"delta":-0.61,"s":1.4095},
      {"dir":-1,"delta":0.61,"s":1.4123},
      {"dir":1,"delta":-0.61,"s":2.5},
      {"dir":-1,"delta":0.61,"s":4.1},
      {"dir":-1,"delta":-0.61,"s":8.1698},
      {"dir":-1,"delta":0,"s":2.3}
    ]
  }
};
