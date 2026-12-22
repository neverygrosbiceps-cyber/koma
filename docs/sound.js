// Small interface sounds, made on the spot so there is nothing to download.
import { settings } from './settings.js';

let ctx, out, noise;
function ready() {
  if (!settings.sound) return false;
  try {
    if (!ctx) {
      // Plays alongside music, and obeys the phone's silent switch.
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return true;
  } catch { return false; }
}

function tone(freq, { at = 0, long = 0.08, loud = 0.12, to = freq, type = 'sine' } = {}) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(out); o.start(t); o.stop(t + long + 0.02);
}
function swish({ long = 0.2, loud = 0.1, low = 900, high = 3200 } = {}) {
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.8;
  f.frequency.setValueAtTime(high, t); f.frequency.exponentialRampToValueAtTime(low, t + long);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + long * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.2, long + 0.02);
}

const SOUNDS = {
  tap: () => tone(900, { to: 620, long: 0.045, loud: 0.07 }),
  on: () => { tone(620, { long: 0.05, loud: 0.09 }); tone(930, { at: 0.05, long: 0.08, loud: 0.09 }); },
  off: () => { tone(760, { long: 0.05, loud: 0.08 }); tone(500, { at: 0.05, long: 0.08, loud: 0.08 }); },
  turn: () => swish(),
  open: () => swish({ long: 0.32, loud: 0.08, low: 2600, high: 600 }),
  shut: () => swish({ long: 0.28, loud: 0.07, low: 500, high: 2200 }),
  chapter: () => { tone(659, { long: 0.35, loud: 0.09 }); tone(988, { at: 0.09, long: 0.5, loud: 0.08 }); },
  done: () => [523, 659, 784].forEach((f, i) => tone(f, { at: i * 0.08, long: 0.35, loud: 0.09 })),
};
export function play(name) { if (ready()) try { SOUNDS[name](); } catch { /* never let a sound break the app */ } }
