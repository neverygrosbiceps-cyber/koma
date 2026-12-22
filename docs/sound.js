// Interface sounds, made on the spot so there is nothing to download: soft, short, bell-like
// notes with a trace of room around them.
import { settings } from './settings.js';

/** Notes per sound: [pitch, start, length, loudness, pitch to slide from]. Seconds and Hz.
    Only settings and opening a manga make a sound; reading is always quiet. */
export const SOUNDS = {
  tap: [[1480, 0, 0.05, 0.3, 1900]],
  on: [[1175, 0, 0.09, 0.3], [1760, 0.065, 0.2, 0.34]],
  off: [[1760, 0, 0.09, 0.26], [1175, 0.065, 0.2, 0.3]],
  open: [[784, 0, 0.16, 0.24, 700], [1175, 0.07, 0.3, 0.26]],
};

/** Builds the way out: a gentle top-end cut, and a short, quiet room. */
export function room(ctx) {
  const into = ctx.createGain(), soft = ctx.createBiquadFilter(), space = ctx.createConvolver(), wet = ctx.createGain();
  soft.type = 'lowpass'; soft.frequency.value = 7000;
  const size = Math.round(ctx.sampleRate * 0.5), echo = ctx.createBuffer(2, size, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = echo.getChannelData(c);
    for (let i = 0; i < size; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 4;
  }
  space.buffer = echo; wet.gain.value = 0.14;
  into.connect(soft); soft.connect(ctx.destination); soft.connect(space).connect(wet).connect(ctx.destination);
  return into;
}
export function strike(ctx, out, notes, now = ctx.currentTime) {
  for (const [pitch, at, long, loud, from] of notes) {
    // A clean tone, plus a faint higher one that dies at once and gives the note its touch.
    for (const [times, part, share] of [[1, 1, 1], [2, 0.18, 0.6], [3.98, 0.1, 0.16]]) {
      const t = now + at, end = t + Math.max(0.03, long * share), o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime((from || pitch) * times, t);
      if (from) o.frequency.exponentialRampToValueAtTime(pitch * times, t + Math.min(0.06, long / 2));
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * part, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0002, end); g.gain.linearRampToValueAtTime(0, end + 0.01);
      o.connect(g).connect(out); o.start(t); o.stop(end + 0.02);
    }
  }
}

let ctx = null, out;
/** Gets sound going. Phones only allow that during a tap. */
function wake() {
  // "ambient" plays along with music but keeps quiet in silent mode; "playback" is the reverse.
  try { if (navigator.audioSession) navigator.audioSession.type = settings.loud ? 'playback' : 'ambient'; } catch { /* older iOS */ }
  if (!ctx || ctx.state === 'closed') {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    out = room(ctx);
  }
  return ctx.state === 'running' ? null : ctx.resume();
}
export function play(name) {
  if (!settings.sound) return;
  try {
    const waiting = wake(), mine = ctx, asked = performance.now();
    const go = () => { if (mine === ctx && performance.now() - asked < 600) strike(ctx, out, SOUNDS[name], ctx.currentTime + 0.005); };
    if (waiting) waiting.then(go, () => {}); else go();
  } catch { /* never let a sound break the app */ }
}
/** Starts afresh next time: iOS can leave sound stuck after a call or a trip to another app. */
export function rest() { const old = ctx; ctx = null; old?.close().catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
// Warming up on the first tap means the first sound isn't late.
document.addEventListener('touchend', () => { if (settings.sound) try { wake()?.catch(() => {}); } catch { /* no sound here */ } }, { passive: true });
