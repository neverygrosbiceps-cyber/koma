// A small vibration when a setting is touched or a manga is opened.
// Android has an interface for this. iPhones don't: the only tick a web app gets is the one
// iOS plays when a real tap flips a system switch. So each control carries an invisible
// label tied to a hidden switch; the tap goes through to the control as usual and flips
// the switch on its way.
import { settings } from './settings.js';

/** Matches the hidden switches to the setting. */
export function applyFeel() { for (const s of document.querySelectorAll('.feel input')) s.toggleAttribute('switch', settings.vibrate); }

export function addFeel(controls) {
  for (const control of controls) {
    const cover = document.createElement('label'), toggle = document.createElement('input');
    const own = control.matches('label') ? control.querySelector('input') : null;
    cover.className = 'feel'; cover.setAttribute('aria-hidden', 'true');
    toggle.type = 'checkbox'; toggle.hidden = true;
    // The switch's own events are nobody else's business.
    for (const n of ['click', 'input', 'change']) toggle.addEventListener(n, e => e.stopPropagation());
    cover.addEventListener('click', e => {
      if (e.target !== cover) return;
      // The cover stands in the way of a label's own input, so pass the tap on.
      if (own && !(own.type === 'radio' && own.checked)) own.click();
      if (settings.vibrate) navigator.vibrate?.(10);
    });
    cover.append(toggle); control.append(cover);
    toggle.toggleAttribute('switch', settings.vibrate);
  }
}
