// Sonido con Web Audio, sin archivos: el pitido del sensor de estacionamiento
// (más rápido cuanto más cerca), el golpe al tocar y un acorde al ganar.
// El contexto se crea con el primer toque del usuario (los navegadores no
// dejan sonar nada antes).

export function crearSonido() {
  let ctx = null;
  let activo = true;
  let proximoBip = 0;

  function asegurar() {
    if (ctx || !activo) return ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { ctx = new Ctx(); } catch (e) { ctx = null; }
    return ctx;
  }

  function tono(frec, inicio, dur, vol, tipo = 'sine') {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.value = frec;
    g.gain.setValueAtTime(0, inicio);
    g.gain.linearRampToValueAtTime(vol, inicio + 0.008);
    g.gain.setValueAtTime(vol, inicio + Math.max(0.01, dur - 0.02));
    g.gain.linearRampToValueAtTime(0, inicio + dur);
    o.connect(g).connect(ctx.destination);
    o.start(inicio);
    o.stop(inicio + dur + 0.02);
  }

  return {
    get activo() { return activo; },
    fijarActivo(v) {
      activo = !!v;
      if (!activo && ctx && ctx.state === 'running') ctx.suspend();
      if (activo && ctx && ctx.state === 'suspended') ctx.resume();
    },
    // Llamar desde un gesto del usuario.
    desbloquear() {
      const c = asegurar();
      if (c && c.state === 'suspended' && activo) c.resume();
    },
    // distancia libre en metros; `moviendo` habilita el sensor.
    sensor(distancia, moviendo) {
      if (!activo || !ctx || ctx.state !== 'running') return;
      if (!moviendo || !(distancia < 0.9)) return;
      const ahora = ctx.currentTime;
      if (ahora < proximoBip) return;
      const periodo = distancia < 0.15 ? 0.075 : 0.1 + distancia * 0.55;
      tono(1480, ahora + 0.005, Math.min(0.07, periodo * 0.6), 0.05, 'triangle');
      proximoBip = ahora + periodo;
    },
    toque() {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + 0.005;
      tono(95, t, 0.16, 0.22, 'square');
      tono(62, t, 0.22, 0.25, 'sine');
    },
    gano() {
      if (!activo || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + 0.01;
      tono(659.3, t, 0.14, 0.07, 'triangle');
      tono(830.6, t + 0.1, 0.14, 0.07, 'triangle');
      tono(987.8, t + 0.2, 0.3, 0.07, 'triangle');
    },
  };
}
