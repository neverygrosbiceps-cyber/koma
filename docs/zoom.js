// Pinch to zoom the live page. Once zoomed, the browser's own scrolling takes over,
// so panning has the usual momentum and the page simply carries on.
import { calm } from './settings.js';

export const MAX_ZOOM = 5;

/** Nearest allowed scroll offsets for content of a given size at a zoom level. */
export function settle({ z, left, top }, { w, h, vw, vh }) {
  const to = Math.min(MAX_ZOOM, Math.max(1, z));
  // Keep the middle of the screen where it is while the zoom level is corrected.
  const cx = (left + vw / 2) / z, cy = (top + vh / 2) / z;
  const hold = (v, size, room) => Math.max(0, Math.min(Math.max(0, size - room), v));
  return { z: to, left: hold(cx * to - vw / 2, w * to, vw), top: hold(cy * to - vh / 2, h * to, vh) };
}

/** Eases off past the limits, like stretching a rubber band. */
const stretch = z => (z < 1 ? 1 - (1 - z) * 0.45 : z > MAX_ZOOM ? MAX_ZOOM + (z - MAX_ZOOM) * 0.25 : z);

export class Zoomer {
  /** @param box scrolling element  @param content positioned at its top left, w by h */
  constructor(box, content, w, h, onChange = () => {}) {
    Object.assign(this, { box, content, w, h, onChange, z: 1, frame: 0 });
    this.sizer = document.createElement('i');
    this.sizer.className = 'sizer';
    box.prepend(this.sizer);
    content.style.transformOrigin = '0 0';
    this.commit({ z: 1, left: box.scrollLeft, top: box.scrollTop });
  }
  get zoomed() { return this.z > 1.01; }
  get view() { return this.now || { z: this.z, left: this.box.scrollLeft, top: this.box.scrollTop }; }

  /** Shows a view without scrolling, by moving the content. */
  show(v) {
    this.now = v;
    this.content.classList.add('pinching');
    this.content.style.transform = `translate(${this.box.scrollLeft - v.left}px,${this.box.scrollTop - v.top}px) scale(${v.z})`;
  }
  /** Makes a view real: sizes the scrolling area and scrolls there. */
  commit(v) {
    this.now = null; this.z = v.z;
    this.content.classList.remove('pinching');
    this.sizer.style.cssText = `width:${this.w * v.z}px;height:${this.h * v.z}px`;
    this.box.classList.toggle('zoomed', this.zoomed);
    this.content.style.transform = v.z === 1 ? '' : `scale(${v.z})`;
    this.box.scrollLeft = v.left; this.box.scrollTop = v.top;
    this.onChange();
  }
  start(x, y, d) {
    cancelAnimationFrame(this.frame);
    const v = this.view;
    this.grip = { d, z: v.z, px: (v.left + x) / v.z, py: (v.top + y) / v.z };
  }
  move(x, y, d) {
    const g = this.grip, z = stretch(g.z * d / g.d);
    this.show({ z, left: g.px * z - x, top: g.py * z - y });
  }
  end() {
    const from = this.view, to = settle(from, { w: this.w, h: this.h, vw: this.box.clientWidth, vh: this.box.clientHeight });
    this.grip = null;
    const off = Math.abs(from.z - to.z) * 200 + Math.hypot(from.left - to.left, from.top - to.top);
    if (off < 1 || calm()) return this.commit(to);
    const begun = performance.now();
    const tick = now => {
      const k = Math.min(1, Math.max(0, (now - begun) / 280)), e = 1 - (1 - k) ** 4;
      if (k === 1) return this.commit(to);
      this.show({ z: from.z + (to.z - from.z) * e, left: from.left + (to.left - from.left) * e, top: from.top + (to.top - from.top) * e });
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.frame); }
}
