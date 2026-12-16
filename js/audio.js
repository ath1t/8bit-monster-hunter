// Small original WebAudio cues. No samples, no borrowed melodies.

const NOTES = {
  swing: [180, 0.06, 'triangle', 0.05],
  hit: [320, 0.07, 'square', 0.04],
  hurt: [110, 0.14, 'sawtooth', 0.06],
  roar: [70, 0.35, 'sawtooth', 0.05],
  silk: [520, 0.12, 'sine', 0.05],
  item: [440, 0.08, 'sine', 0.04],
  gather: [660, 0.09, 'triangle', 0.04],
  ui: [540, 0.05, 'sine', 0.03],
  ride: [200, 0.2, 'triangle', 0.05],
  break: [240, 0.16, 'square', 0.05],
  win: [523, 0.18, 'triangle', 0.06],
  capture: [392, 0.2, 'sine', 0.06],
  lose: [90, 0.3, 'sine', 0.05],
  cart: [80, 0.22, 'sawtooth', 0.05],
};

const SCALE = [196, 220, 247, 294, 330, 392];

export function createAudio() {
  let ctx = null;
  let muted = false;
  let volume = 0.7;
  let nextNote = 0;
  let step = 0;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function blip(freq, dur, type, gain) {
    const c = ensure();
    if (!c || muted || volume <= 0) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.7), t + dur);
    g.gain.setValueAtTime(gain * volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function play(id) {
    const spec = NOTES[id];
    if (!spec) return;
    if (id === 'win' || id === 'capture') {
      blip(spec[0], spec[1], spec[2], spec[3]);
      setTimeout(() => blip(spec[0] * 1.25, 0.22, 'triangle', 0.05), 140);
      setTimeout(() => blip(spec[0] * 1.5, 0.28, 'sine', 0.05), 300);
      return;
    }
    blip(...spec);
  }

  function tick(now, mode) {
    if (muted || volume <= 0 || !ctx) return;
    if (now < nextNote) return;
    nextNote = now + (mode === 'hunt' ? 0.62 : 0.78);
    const freq = SCALE[step % SCALE.length];
    step += mode === 'hunt' ? 2 : 1;
    blip(freq, 0.18, 'sine', mode === 'hunt' ? 0.012 : 0.018);
  }

  return {
    unlock: ensure,
    play,
    tick,
    setMuted(v) { muted = !!v; },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); },
  };
}
