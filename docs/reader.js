// The reading view: scrolls down like a manhwa, or swipes a screen at a time.
import { pack } from './layout.js';
import { bounds } from './panels.js';
import { placeText, drawText } from './bigtext.js';
import { chapterAt, crossing } from './chapters.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const el = (cls, parent) => { const e = document.createElement('div'); e.className = cls; parent?.append(e); return e; };
const GAP = 8;

export const settings = { mode: 'scroll', max: 3, night: true, cutUp: false, cutSide: true, textUp: 'huge', textSide: 'normal', zoom: 80 };
try { Object.assign(settings, JSON.parse(localStorage.getItem('koma') || '{}')); } catch { /* storage blocked */ }
const saveSettings = () => { try { localStorage.setItem('koma', JSON.stringify(settings)); } catch { /* same */ } };

const LETTERS = { normal: 0, big: 9.5, huge: 12.5 }; // letter height on screen, in pixels
const upright = () => $('stage').clientWidth <= $('stage').clientHeight;
// Cutting and lettering are remembered separately for each way of holding the phone.
const own = name => name + (upright() ? 'Up' : 'Side');
const cutting = () => settings[own('cut')];
const zoomable = () => !upright() && settings.mode === 'scroll';
/** Zoomed-out pages sit on white, like the paper they came from. */
const dark = () => settings.night && !(zoomable() && settings.zoom < 100);

let book, meta, screens = [], at = 0, notch = 0, missing = 0, chapter = null, onClose, saveTimer;
let urls = new Map();

/* Pictures: a small cache of object URLs around the current page. */
function pageURL(i) {
  if (!urls.has(i)) {
    const id = book.id;
    urls.set(i, store.get('pages', [id, i]).then(p => URL.createObjectURL(new Blob([p.data], { type: p.type }))));
    if (urls.size > 14) {
      const here = screens[at]?.page ?? 0;
      for (const [k, u] of urls) {
        if (Math.abs(k - here) > 5 && k !== i) { urls.delete(k); u.then(URL.revokeObjectURL, () => {}); }
      }
    }
  }
  return urls.get(i);
}
const dropURLs = () => { for (const u of urls.values()) u.then(URL.revokeObjectURL, () => {}); urls = new Map(); };

/* Panels of a page in this book's reading direction. */
const WHOLE = { poly: [[0, 0], [1, 0], [1, 1], [0, 1]], tabs: [] };
function panelsOf(p) {
  if (!cutting() || (p.kind === 'strip' && settings.mode === 'scroll')) return [WHOLE];
  const list = book.ltr ? p.ltr.map(i => p.panels[i]) : p.panels;
  return settings.mode === 'scroll' ? joinBubbles(list) : list;
}

/**
 * While scrolling, two panels that share a bubble stay as they are on the page,
 * so the second one isn't left with an empty half of it.
 */
function joinBubbles(list) {
  const out = [];
  for (const p of list) {
    const last = out.at(-1);
    if (last && (shares(last, p) || shares(p, last))) out[out.length - 1] = { poly: last.poly, tabs: [...last.tabs, p.poly, ...p.tabs] };
    else out.push(p);
  }
  return out;
}
const shares = (a, b) => {
  const o = bounds(b.poly);
  return a.tabs.some(t => { const c = bounds(t); return Math.min(c.x1, o.x1) - Math.max(c.x0, o.x0) > 0.01 && Math.min(c.y1, o.y1) - Math.max(c.y0, o.y0) > 0.008; });
};
const boxOf = p => bounds([p.poly, ...p.tabs].flat());

function layout() {
  const vw = $('stage').clientWidth, vh = $('stage').clientHeight, scroll = settings.mode === 'scroll';
  // The strip runs behind the clock and camera, but a page never starts there.
  notch = $('notch').offsetHeight;
  screens = [];
  let top = scroll ? notch : 0;
  measure();
  const across = zoomable() ? vw * settings.zoom / 100 : vw;
  meta.forEach((m, page) => {
    const panels = panelsOf(m);
    const ratios = panels.map(p => { const b = boxOf(p); return (b.x1 - b.x0) * m.w / ((b.y1 - b.y0) * m.h); });
    for (const s of pack(ratios, { vw: across, vh, gap: GAP, max: settings.max, scroll })) {
      // A strip in scroll mode keeps its full width however the phone is held.
      if (scroll && m.kind === 'strip') { s.items = [{ i: 0, w: across, h: across / ratios[0] }]; s.height = across / ratios[0]; }
      const seam = m.kind === 'strip' && scroll && meta[page + 1]?.kind === 'strip' ? 0 : GAP;
      screens.push({ ...s, page, panels, top });
      top += s.height + seam;
    }
  });
  screens.total = top + missing;
}

function crop(item, screen) {
  const p = screen.panels[item.i], b = boxOf(p), bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  const box = el('crop');
  let first = true;
  box.style.cssText = `width:${item.w}px;height:${item.h}px`;
  const plain = !p.tabs.length && p.poly.every(([x, y]) =>
    (Math.abs(x - b.x0) < 1e-3 || Math.abs(x - b.x1) < 1e-3) && (Math.abs(y - b.y0) < 1e-3 || Math.abs(y - b.y1) < 1e-3));
  for (const poly of plain ? [null] : [p.poly, ...p.tabs]) {
    const layer = el('layer', box);
    if (poly) layer.style.clipPath = `polygon(${poly.map(([x, y]) => `${(x - b.x0) / bw * 100}% ${(y - b.y0) / bh * 100}%`)})`;
    const img = new Image();
    img.alt = ''; img.draggable = false; img.decoding = 'async';
    img.style.cssText = `width:${item.w / bw}px;height:${item.h / bh}px;left:${-b.x0 / bw * item.w}px;top:${-b.y0 / bh * item.h}px`;
    if (first) img.onload = () => letter(img, box, screen, item, b);
    first = false;
    pageURL(screen.page).then(u => { img.src = u; }, () => {});
    layer.append(img);
  }
  return box;
}

/** Lays the page's lettering over it again, larger. */
function letter(img, box, { page, panels }, { i, w, h }, view) {
  const cap = LETTERS[settings[own('text')]], bw = view.x1 - view.x0, bh = view.y1 - view.y0;
  if (!meta?.[page]?.text?.length || !cap || !box.isConnected) return;
  const mine = meta[page].text.filter(t => holder(t, panels) === i).map(t => ({
    ...t, cap: t.cap / bw,
    lines: t.lines.map(([x0, y0, x1, y1]) => [(x0 - view.x0) / bw, (y0 - view.y0) / bh, (x1 - view.x0) / bw, (y1 - view.y0) / bh]),
  }));
  const placed = placeText(mine, w, h, cap);
  if (placed.length) box.append(drawText(img, placed, w, h, view));
}

/** Which panel a block of lettering belongs to; a bubble's owner comes first. */
function holder(t, panels) {
  const x = (Math.min(...t.lines.map(l => l[0])) + Math.max(...t.lines.map(l => l[2]))) / 2;
  const y = (Math.min(...t.lines.map(l => l[1])) + Math.max(...t.lines.map(l => l[3]))) / 2;
  const i = panels.findIndex(p => p.tabs.some(q => contains(q, x, y)));
  return i >= 0 ? i : panels.findIndex(p => contains(p.poly, x, y));
}
function contains(poly, x, y) {
  let inside = false;
  poly.forEach(([x0, y0], i) => {
    const [x1, y1] = poly[(i + 1) % poly.length];
    if ((y0 > y) !== (y1 > y) && x < x0 + (y - y0) / (y1 - y0) * (x1 - x0)) inside = !inside;
  });
  return inside;
}

/**
 * On some iOS versions a Home Screen app is told its window is shorter than the
 * screen, leaving a bare strip at the bottom. Works out how tall that strip is.
 */
function measure() {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  const tall = upright() ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const gap = tall - innerHeight;
  missing = standalone && navigator.maxTouchPoints && gap > 0 && gap < 130 ? gap : 0;
  $('reader').style.setProperty('--missing', missing + 'px');
}

function draw(screen) {
  const s = el('screen' + (screen.row ? ' row' : '') + (book.ltr ? ' ltr' : ''));
  screen.items.forEach(i => s.append(crop(i, screen)));
  return s;
}

/* Scrolling */
const mounted = new Map();
function fillScroll() {
  const stage = $('stage'), h = stage.clientHeight, y = stage.scrollTop;
  for (const [i, n] of mounted) if (screens[i].top + screens[i].height < y - 2 * h || screens[i].top > y + 3 * h) { n.remove(); mounted.delete(i); }
  for (let i = find(y - h); i < screens.length && screens[i].top < y + 2 * h; i++) {
    if (mounted.has(i)) continue;
    const n = draw(screens[i]);
    n.style.top = screens[i].top + 'px';
    $('strip').append(n); mounted.set(i, n);
  }
}
function find(y) { // last screen starting at or above y
  let lo = 0, hi = screens.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (screens[m].top <= y) lo = m; else hi = m - 1; }
  return lo;
}
let settling = false;
function onScroll() {
  if (settings.mode !== 'scroll' || !book || settling) return;
  const stage = $('stage');
  const end = stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 4;
  at = end ? screens.length - 1 : find(stage.scrollTop + stage.clientHeight * 0.35);
  fillScroll(); moved();
}

/* Swiping: previous, current and next screens sit side by side. */
const slides = new Map();
const forward = () => (book.ltr ? 1 : -1); // where the next screen sits
function fillSwipe(offset = 0, glide = false) {
  for (const [i, n] of slides) if (Math.abs(i - at) > 1) { n.remove(); slides.delete(i); }
  for (let i = Math.max(0, at - 1); i <= Math.min(screens.length - 1, at + 1); i++) {
    if (!slides.has(i)) {
      const n = el('slide', $('stage')); n.append(draw(screens[i])); slides.set(i, n);
      n.style.transform = `translateX(${(i - at) * forward() * 100}%)`;
      n.getBoundingClientRect();
    }
    const n = slides.get(i);
    n.style.transition = glide ? '' : 'none';
    n.style.transform = `translateX(calc(${(i - at) * forward() * 100}% + ${offset}px))`;
    n.inert = i !== at;
  }
}
export function step(d) {
  if (settings.mode === 'scroll') {
    $('stage').scrollBy({ top: d * $('stage').clientHeight * 0.85, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  const to = at + d;
  if (to < 0 || to >= screens.length) { fillSwipe(0, true); return; }
  at = to; fillSwipe(0, true); moved();
}

/** The chapter around a page, or the whole book if it has none. */
function section(page) {
  const list = book.chapters;
  if (!list?.length) return { i: null, start: 0, count: meta.length };
  const i = chapterAt(list, page), start = list[i].start;
  return { i, start, name: list[i].name, count: (list[i + 1]?.start ?? meta.length) - start };
}

function moved(quiet = false) {
  const s = screens[at];
  if (!s) return;
  book.pos = { page: s.page, panel: s.items[0].i };
  const c = section(s.page);
  if (c.i !== chapter) {
    if (!quiet && chapter !== null) {
      toast(crossing(book.chapters[chapter].name, book.chapters[c.i].name), true);
      if (c.i > chapter) (book.seen ||= {})[chapter] = true;
    }
    chapter = c.i;
  }
  $('slider').max = c.count - 1; $('slider').value = s.page - c.start;
  $('where').textContent = `${c.name ? c.name + ', page' : 'Page'} ${s.page - c.start + 1} of ${c.count}`;
  $('prev').disabled = !(c.i > 0); $('next').disabled = c.i === null || c.i >= book.chapters.length - 1;
  if (at === screens.length - 1 && c.i !== null) (book.seen ||= {})[c.i] = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
}
const save = () => { clearTimeout(saveTimer); return book ? store.saveBook(book).catch(() => {}) : null; };

function goTo(page, panel = 0) {
  let i = screens.findIndex(s => s.page === page && s.items.some(x => x.i === panel));
  if (i < 0) i = Math.max(0, screens.findIndex(s => s.page === page));
  at = i;
  if (settings.mode === 'scroll') { $('stage').scrollTop = screens[i].top - notch; fillScroll(); } else fillSwipe();
  moved(true);
}

function rebuild() {
  if (!book) return;
  const { page, panel } = book.pos;
  settling = true;
  mounted.clear(); slides.clear();
  const stage = $('stage'), scroll = settings.mode === 'scroll';
  stage.replaceChildren();
  stage.className = settings.mode;
  $('reader').classList.toggle('night', dark());
  layout();
  if (scroll) { const strip = el('', stage); strip.id = 'strip'; strip.style.height = screens.total + 'px'; }
  goTo(page, panel);
  requestAnimationFrame(() => requestAnimationFrame(() => { settling = false; }));
  syncControls();
}

/* Controls */
export function toast(text, small = false) {
  const t = $('toast');
  t.className = small ? 'small' : '';
  t.textContent = text; t.hidden = false;
  clearTimeout(t.timer); t.timer = setTimeout(() => { t.hidden = true; }, small ? 2200 : 3500);
}
function showMenu(on) { $('reader').classList.toggle('menu', on); $('bar').inert = $('panel').inert = !on; }
function syncControls() {
  for (const r of document.querySelectorAll('#panel input[type=radio]')) {
    r.checked = r.value === { mode: settings.mode, dir: book.ltr ? 'ltr' : 'rtl', max: String(settings.max), text: settings[own('text')], night: settings.night ? 'night' : 'day' }[r.name];
  }
  const cut = cutting();
  $('cut').checked = cut;
  $('zoomrow').hidden = !zoomable();
  $('size').value = settings.zoom; $('sizetext').textContent = `${settings.zoom}%`;
  $('prev').hidden = $('next').hidden = !book.chapters?.length;
  $('maxrow').hidden = !cut || settings.mode === 'scroll';
  $('slider').dir = book.ltr ? 'ltr' : 'rtl';
  $('slider').parentElement.classList.toggle('ltr', !!book.ltr);
}

/** Colours the browser's own bars to match the page while reading. */
function tint(reading) {
  const colour = reading ? (dark() ? '#000000' : '#ffffff') : '#f6b9c4';
  document.querySelector('meta[name=theme-color]').content = colour;
  document.documentElement.style.background = document.body.style.background = reading ? colour : '';
}

export async function openBook(b, m, closed) {
  book = b; meta = m; onClose = closed; chapter = null;
  book.opened = Date.now();
  $('title').textContent = book.title;
  // Hides the clock and battery where the browser allows it; iPhones don't.
  if (navigator.maxTouchPoints) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  $('reader').hidden = false; $('toast').hidden = true;
  showMenu(false);
  tint(true);
  rebuild();
  if (!settings.hinted) { toast('Double-tap the middle for settings.'); settings.hinted = true; saveSettings(); }
}
async function closeBook() {
  await save();
  tint(false);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  closeZoom();
  $('reader').hidden = true;
  $('stage').replaceChildren(); mounted.clear(); slides.clear(); dropURLs();
  book = null;
  onClose();
}

/* Full page, with pinch and drag */
const zoom = { on: false, k: 1, x: 0, y: 0 };
async function openZoom() {
  const page = screens[at].page, m = meta[page], img = $('zoomimg'), W = $('reader').clientWidth, H = $('reader').clientHeight;
  const fit = Math.min(W / m.w, H / m.h);
  Object.assign(zoom, { on: true, k: 1, w: m.w * fit, h: m.h * fit, W, H, page });
  zoom.x = (W - zoom.w) / 2; zoom.y = (H - zoom.h) / 2;
  img.style.width = zoom.w + 'px'; img.style.height = zoom.h + 'px';
  img.removeAttribute('src');
  $('zoom').hidden = false; showMenu(false); place();
  const url = await pageURL(page);
  if (zoom.on && zoom.page === page) img.src = url;
}
function closeZoom() { zoom.on = false; $('zoom').hidden = true; }
function place() { $('zoomimg').style.transform = `translate(${zoom.x}px,${zoom.y}px) scale(${zoom.k})`; }
function zoomAt(k, x, y) {
  k = Math.min(8, Math.max(0.6, k));
  zoom.x = x - (x - zoom.x) * k / zoom.k; zoom.y = y - (y - zoom.y) * k / zoom.k; zoom.k = k;
}
function settle() {
  if (zoom.k < 0.85) return closeZoom();
  if (zoom.k < 1) zoomAt(1, zoom.W / 2, zoom.H / 2);
  const hold = (v, size, room) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, v)));
  zoom.x = hold(zoom.x, zoom.w * zoom.k, zoom.W); zoom.y = hold(zoom.y, zoom.h * zoom.k, zoom.H);
  place();
}
function doubleTap(x, y) {
  // Up to filling the screen, which for a double spread means its full height.
  const fill = Math.max(2.2, zoom.H / zoom.h, zoom.W / zoom.w);
  zoomAt(zoom.k > 1.05 ? 1 : fill, x, y); settle();
}

function gestures(root) {
  let drag = null, pinch = null, lastTap = 0, lastMiddle = 0, swallow = 0;
  const mid = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) });
  const onControls = e => e.target.closest('#bar,#panel,#zoomclose');
  root.addEventListener('touchstart', e => {
    if (onControls(e)) return;
    if (e.touches.length === 2) {
      e.preventDefault();
      if (!zoom.on) { if (settings.mode === 'swipe') fillSwipe(0, true); openZoom(); }
      pinch = mid(e.touches); drag = null;
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      drag = { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, time: e.timeStamp, moved: false };
    }
  }, { passive: false });
  root.addEventListener('touchmove', e => {
    if (onControls(e)) return;
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      const m = mid(e.touches);
      zoomAt(zoom.k * m.d / pinch.d, m.x, m.y);
      zoom.x += m.x - pinch.x; zoom.y += m.y - pinch.y; pinch = m; place();
      return;
    }
    if (!drag || e.touches.length !== 1) return;
    const t = e.touches[0], dx = t.clientX - drag.x0;
    if (Math.hypot(dx, t.clientY - drag.y0) > 8) { drag.moved = true; if (settings.mode === 'scroll') showMenu(false); }
    if (zoom.on) {
      e.preventDefault();
      if (zoom.k > 1.01) { zoom.x += t.clientX - drag.x; zoom.y += t.clientY - drag.y; place(); }
    } else if (settings.mode === 'swipe') {
      e.preventDefault();
      if (drag.moved) {
        const atEdge = (at === 0 && dx * forward() > 0) || (at === screens.length - 1 && dx * forward() < 0);
        fillSwipe(atEdge ? dx / 3 : dx);
      }
    }
    drag.x = t.clientX; drag.y = t.clientY;
  }, { passive: false });
  const end = e => {
    if (e.touches.length) {
      if (pinch) { const t = e.touches[0]; pinch = null; drag = { x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, time: 0, moved: true }; }
      return;
    }
    if (zoom.on) {
      swallow = Date.now();
      if (drag && !drag.moved && e.type === 'touchend' && !pinch && !onControls(e)) {
        if (e.timeStamp - lastTap < 320) { doubleTap(drag.x, drag.y); lastTap = 0; } else lastTap = e.timeStamp;
      }
      settle();
    } else if (drag?.moved && settings.mode === 'swipe') {
      swallow = Date.now();
      const dx = drag.x - drag.x0, quick = e.timeStamp - drag.time < 300;
      if (e.type === 'touchend' && Math.abs(dx) > (quick ? 30 : root.clientWidth * 0.3)) step(dx * forward() < 0 ? 1 : -1);
      else fillSwipe(0, true);
    }
    drag = pinch = null;
  };
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);
  for (const n of ['gesturestart', 'gesturechange']) root.addEventListener(n, e => e.preventDefault());

  $('stage').addEventListener('click', e => {
    if (Date.now() - swallow < 400) return;
    if (root.classList.contains('menu')) { lastMiddle = 0; return showMenu(false); }
    const x = e.clientX / root.clientWidth, y = e.clientY / root.clientHeight;
    if (x > 0.3 && x < 0.7) {
      // Only a double tap in the middle brings up the controls.
      if (y < 0.2 || y > 0.8) return;
      if (e.timeStamp - lastMiddle < 400) { lastMiddle = 0; showMenu(true); } else lastMiddle = e.timeStamp;
      return;
    }
    lastMiddle = 0;
    if (settings.mode === 'swipe') step((x >= 0.7) === !!book.ltr ? 1 : -1);
  });
  $('zoom').addEventListener('dblclick', e => { if (Date.now() - swallow > 600) doubleTap(e.clientX, e.clientY); });
}

export function setup() {
  gestures($('reader'));
  $('stage').addEventListener('scroll', onScroll, { passive: true });
  $('back').onclick = closeBook;
  $('zoomclose').onclick = closeZoom;
  $('fullpage').onclick = openZoom;
  $('slider').oninput = e => goTo(section(book.pos.page).start + +e.target.value);
  for (const [id, d] of [['prev', -1], ['next', 1]]) $(id).onclick = () => goTo(book.chapters[section(book.pos.page).i + d].start);
  // The controls clear out of the way while the size is being dragged.
  let queued = 0;
  $('size').oninput = e => {
    settings.zoom = +e.target.value; $('sizetext').textContent = `${settings.zoom}%`;
    $('reader').classList.add('peek');
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(() => { tint(true); rebuild(); });
  };
  $('size').onchange = () => { $('reader').classList.remove('peek'); saveSettings(); };
  $('cut').onchange = e => { settings[own('cut')] = e.target.checked; book.pos.panel = 0; saveSettings(); rebuild(); };
  $('panel').addEventListener('change', e => {
    const { name, value } = e.target;
    if (name === 'mode') settings.mode = value;
    else if (name === 'dir') { book.ltr = value === 'ltr'; book.pos.panel = 0; }
    else if (name === 'max') settings.max = +value;
    else if (name === 'text') settings[own('text')] = value;
    else if (name === 'night') settings.night = value === 'night';
    else return;
    saveSettings(); tint(true); rebuild();
  });
  let size = '';
  new ResizeObserver(() => {
    const now = $('stage').clientWidth + 'x' + $('stage').clientHeight;
    if (!book || now === size || !$('stage').clientWidth) return;
    size = now; closeZoom(); tint(true); rebuild();
  }).observe($('stage'));
  addEventListener('keydown', e => {
    if (!book || e.target.matches('input')) return;
    const f = book.ltr ? 1 : -1;
    if (e.key === 'ArrowRight') step(f); else if (e.key === 'ArrowLeft') step(-f);
    else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); step(1); }
    else if (e.key === 'Escape') { if (zoom.on) closeZoom(); else closeBook(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
}
