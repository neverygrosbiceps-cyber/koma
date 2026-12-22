// Holding a finger on the page: either everything grows under the finger, or a round
// magnifier floats beside it. Both follow the finger and leave when it lifts.
import { calm } from './settings.js';

const EDGE = 8, FINGER = 34, TIME = 220;
const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Where the magnifier's middle goes for a finger at x, y, so the finger never covers it:
 * above if there is room, else beside, else below. It stays put on a side while it can.
 */
export function perch(x, y, r, w, h, was = '') {
  const far = r + FINGER, inX = v => within(v, r + EDGE, w - r - EDGE), inY = v => within(v, r + EDGE, h - r - EDGE);
  const at = {
    above: [inX(x), y - far], below: [inX(x), y + far],
    left: [x - far, inY(y)], right: [x + far, inY(y)],
  };
  const slack = side => {
    const [cx, cy] = at[side];
    return Math.min(cx - r, cy - r, w - r - cx, h - r - cy) - EDGE;
  };
  const sides = ['above', ...(x > w / 2 ? ['left', 'right'] : ['right', 'left']), 'below'];
  // Going back above needs some spare room, so it doesn't flicker at the limit.
  const good = sides.find(s => slack(s) >= (s === 'above' && was && was !== 'above' ? 24 : 0));
  const side = good === 'above' ? 'above' : was && slack(was) >= 0 ? was : good || sides.reduce((a, b) => (slack(b) > slack(a) ? b : a));
  return { side, x: inX(at[side][0]), y: inY(at[side][1]) };
}

let current = null, leaving = null;
const finish = () => { leaving?.(); leaving = null; };
export const holding = () => !!current;

/** Starts a hold at a point on the screen. `view` tells what is showing: { stage, box, content, z, seen }. */
export function begin(kind, power, x, y, root, view) {
  finish(); drop(true);
  current = kind === 'lens' ? lens(power, root, view) : whole(power, view);
  current.move(x, y);
  current.show();
}
export const follow = (x, y) => current?.move(x, y);
export function drop(now = false) {
  if (now) finish();
  if (!current) return;
  const { hide, clear } = current; current = null;
  if (now || calm()) return clear();
  hide();
  const timer = setTimeout(finish, TIME + 30);
  leaving = () => { clearTimeout(timer); clear(); };
}

function whole(power, { stage }) {
  const box = stage.getBoundingClientRect(), s = stage.style;
  return {
    // The spot under the finger stays under it, so crossing the screen crosses the page.
    move(x, y) { s.transformOrigin = `${within(x - box.left, 0, box.width)}px ${within(y - box.top, 0, box.height)}px`; },
    show() { stage.getBoundingClientRect(); s.transition = `transform ${calm() ? 0 : TIME}ms cubic-bezier(.2,.8,.2,1)`; s.transform = `scale(${power})`; },
    hide() { s.transform = 'scale(1)'; },
    clear() { s.transform = s.transition = s.transformOrigin = ''; },
  };
}

function lens(power, root, { box, content, z, seen }) {
  const w = root.clientWidth, h = root.clientHeight, r = Math.round(Math.min(220, Math.min(w, h) * 0.37));
  const area = box.getBoundingClientRect(), home = root.getBoundingClientRect();
  const glass = document.createElement('div'), sheet = document.createElement('div');
  glass.id = 'lens'; glass.style.width = glass.style.height = r * 2 + 'px';
  sheet.style.cssText = `position:absolute;left:0;top:0;width:${box.clientWidth}px;height:${box.clientHeight}px;transform-origin:0 0`;
  // A copy of just what is on screen.
  const copy = content.cloneNode(!seen), kids = seen || [content];
  if (seen) {
    copy.style.height = '0';
    for (const n of seen) { const k = n.cloneNode(true); k.style.top = parseFloat(n.style.top) - box.scrollTop / z + 'px'; copy.append(k); }
    copy.style.left = -box.scrollLeft + 'px';
  } else { copy.style.left = -box.scrollLeft + 'px'; copy.style.top = -box.scrollTop + 'px'; }
  for (const i of copy.querySelectorAll('img')) i.decoding = 'sync';
  // Cloning leaves canvases empty, so their pictures are carried over.
  const from = kids.flatMap(n => [...n.querySelectorAll('canvas')]), to = [...copy.querySelectorAll('canvas')];
  to.forEach((c, i) => { c.className = ''; if (c.width && c.height) c.getContext('2d').drawImage(from[i], 0, 0); });
  sheet.append(copy); glass.append(sheet);
  let side = '', timer = 0;
  return {
    move(x, y) {
      const p = perch(x - home.left, y - home.top, r, w, h, side);
      if (side && p.side !== side) {
        glass.classList.add('hop'); clearTimeout(timer);
        timer = setTimeout(() => glass.classList.remove('hop'), TIME);
      }
      side = p.side;
      glass.style.translate = `${p.x - r}px ${p.y - r}px`;
      const px = within(x - area.left, 0, area.width), py = within(y - area.top, 0, area.height);
      sheet.style.transform = `translate3d(${r - px * power}px,${r - py * power}px,0) scale(${power})`;
    },
    show() { root.append(glass); if (!calm()) glass.animate([{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1 }], { duration: TIME, easing: 'cubic-bezier(.22,1.18,.36,1)' }); },
    hide() { glass.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.5 }], { duration: TIME - 60, easing: 'ease-in', fill: 'forwards' }); },
    clear() { clearTimeout(timer); glass.remove(); for (const c of to) c.width = c.height = 0; }, // iPhones are slow to free canvases
  };
}
