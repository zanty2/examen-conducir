// Generado por herramientas/resolver.mjs: no editar a mano.
// Una maniobra por nivel con el mínimo de movimientos y, entre esas, la de
// menos cambios de volante: la muestra «Ver cómo se hace» y la suite la
// repite con el motor del juego.
export const SOLUCIONES = {
  "diagonal": {
    "movimientos": 2,
    "margen": 0.03,
    "tramos": [
      {"dir":1,"delta":0.61,"s":3.16},
      {"dir":1,"delta":-0.61,"s":6.1},
      {"dir":-1,"delta":0,"s":6.7}
    ]
  },
  "bateria": {
    "movimientos": 2,
    "margen": 0.03,
    "tramos": [
      {"dir":1,"delta":0,"s":10.68},
      {"dir":-1,"delta":0.61,"s":6},
      {"dir":-1,"delta":0,"s":3.2}
    ]
  },
  "cuadra": {
    "movimientos": 2,
    "margen": 0.03,
    "tramos": [
      {"dir":1,"delta":0,"s":8.08},
      {"dir":-1,"delta":0.61,"s":3},
      {"dir":-1,"delta":-0.61,"s":3.2}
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
