// Tiny WebAudio synth: every sound is an oscillator blip, no audio files, no network.
// The context is created on the first user gesture so browsers allow it.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      context = new AC();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, when = 0) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Audio is decoration: a failure never stops the game.
    }
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() { return muted; },
    plant() { tone(420, 0.12, 'sine', 0.12); tone(640, 0.1, 'sine', 0.08, 0.06); },
    till() { tone(180, 0.09, 'triangle', 0.12); tone(140, 0.1, 'triangle', 0.1, 0.05); },
    water() { tone(880, 0.08, 'sine', 0.06); tone(720, 0.08, 'sine', 0.06, 0.07); tone(980, 0.1, 'sine', 0.05, 0.14); },
    harvest() { tone(523, 0.1, 'triangle', 0.12); tone(659, 0.1, 'triangle', 0.12, 0.08); tone(784, 0.16, 'triangle', 0.12, 0.16); },
    coin() { tone(1046, 0.08, 'square', 0.05); tone(1318, 0.14, 'square', 0.05, 0.07); },
    error() { tone(160, 0.16, 'sawtooth', 0.06); },
    day() { tone(392, 0.12, 'sine', 0.09); tone(523, 0.18, 'sine', 0.09, 0.1); },
    achievement() { tone(659, 0.1, 'triangle', 0.1); tone(784, 0.1, 'triangle', 0.1, 0.09); tone(1046, 0.2, 'triangle', 0.1, 0.18); },
    refill() { tone(300, 0.1, 'sine', 0.08); tone(500, 0.12, 'sine', 0.08, 0.08); },
  };
}
