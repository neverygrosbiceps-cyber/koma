// Choices that stick between visits.
export const settings = {
  mode: 'scroll', max: 3, night: true, cutUp: false, cutSide: true,
  textUp: 'huge', textSide: 'normal', zoom: 80, sound: true, loud: false, vibrate: true, hold: 'page', power: 2, look: 'auto',
};
try { Object.assign(settings, JSON.parse(localStorage.getItem('koma') || '{}')); } catch { /* storage blocked */ }
export const saveSettings = () => { try { localStorage.setItem('koma', JSON.stringify(settings)); } catch { /* same */ } };

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const system = matchMedia('(prefers-color-scheme: dark)');
export const isDark = () => (settings.look === 'auto' ? system.matches : settings.look === 'dark');
export function applyLook() { document.documentElement.dataset.look = settings.look === 'black' ? 'black' : isDark() ? 'dark' : 'light'; }
system.addEventListener('change', applyLook);

/** Swaps one view for another with a short move, where supported. */
export async function change(kind, swap) {
  if (!document.startViewTransition || calm() || document.hidden) return swap();
  document.documentElement.dataset.move = kind;
  const v = document.startViewTransition(swap);
  v.ready.catch(() => {});
  try { await v.updateCallbackDone; } finally { v.finished.catch(() => {}).then(() => { delete document.documentElement.dataset.move; }); }
}
