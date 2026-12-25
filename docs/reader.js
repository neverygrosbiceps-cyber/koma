// The reading view: scrolls down like a manhwa, or swipes a screen at a time.
import { pack } from './layout.js';
import { bounds } from './panels.js';
import { placeText, drawText } from './bigtext.js';
import { chapterAt, crossing } from './chapters.js';
import { Zoomer } from './zoom.js';
import * as hold from './hold.js';
import { settings, saveSettings, calm } from './settings.js';
import { pullable } from './sheet.js';
import { addFeel } from './feel.js';
import { t } from './i18n.js';
import * as store from './store.js';

const $ = id => document.getElementById(id);
const el = (cls, parent) => { const e = document.createElement('div'); e.className = cls; parent?.append(e); return e; };
const GAP = 8;
/** How far down the screen the reader's eye is taken to be, for keeping their place. */
const EYE = 0.35;
const LETTERS = { normal: 0, big: 9.5, huge: 12.5 }; // letter height on screen, in pixels

const upright = () => $('stage').clientWidth <= $('stage').clientHeight;
// Cutting and lettering are remembered separately for each way of holding the phone.
const own = name => name + (upright() ? 'Up' : 'Side');
const cutting = () => settings[own('cut')];
const scrolling = () => settings.mode === 'scroll';
const zoomable = () => !upright() && scrolling();

let book, meta, screens = [], at = 0, notch = 0, missing = 0, chapter = null, shownPage = -1, onClose, saveTimer;
let zoomer = null, urls = new Map();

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

/* Panels of a page. Always in manga order, upper right first: the reading direction only
   changes which way the screens are swiped. */
const WHOLE = { poly: [[0, 0], [1, 0], [1, 1], [0, 1]], tabs: [] };
function panelsOf(p) {
  if (!cutting() || (p.kind === 'strip' && settings.mode === 'scroll')) return [WHOLE];
  return settings.mode === 'scroll' ? joinBubbles(p.panels) : p.panels;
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
  const vw = $('stage').clientWidth, vh = $('stage').clientHeight, scroll = scrolling();
  // The strip runs behind the clock and camera, but a page never starts there.
  notch = $('notch').offsetHeight;
  screens = [];
  let top = scroll ? notch : 0;
  measure();
  const across = zoomable() ? vw * settings.zoom / 100 : vw;
  meta.forEach((m, page) => {
    const panels = panelsOf(m), boxes = panels.map(boxOf);
    const ratios = boxes.map(b => (b.x1 - b.x0) * m.w / ((b.y1 - b.y0) * m.h));
    for (const s of pack(ratios, { vw: across, vh, gap: GAP, max: settings.max, scroll })) {
      // A strip in scroll mode keeps its full width however the phone is held.
      if (scroll && m.kind === 'strip') { s.items = [{ i: 0, w: across, h: across / ratios[0] }]; s.height = across / ratios[0]; }
      const seam = m.kind === 'strip' && scroll && meta[page + 1]?.kind === 'strip' ? 0 : GAP;
      const { y0, y1 } = boxes[s.items[0].i];
      screens.push({ ...s, page, panels, top, y0, y1 });
      top += s.height + seam;
    }
  });
  screens.total = top + missing;
}

/** Resolves once the first picture is on screen, so views can open without a blank flash. */
let firstReady = () => {};

function crop(item, screen) {
  const p = screen.panels[item.i], b = boxOf(p), bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  const box = el('crop');
  box.style.cssText = `width:${item.w}px;height:${item.h}px`;
  const plain = !p.tabs.length && p.poly.every(([x, y]) =>
    (Math.abs(x - b.x0) < 1e-3 || Math.abs(x - b.x1) < 1e-3) && (Math.abs(y - b.y0) < 1e-3 || Math.abs(y - b.y1) < 1e-3));
  (plain ? [null] : [p.poly, ...p.tabs]).forEach((poly, n) => {
    const layer = el('layer', box);
    if (poly) layer.style.clipPath = `polygon(${poly.map(([x, y]) => `${(x - b.x0) / bw * 100}% ${(y - b.y0) / bh * 100}%`)})`;
    const img = new Image();
    img.alt = ''; img.draggable = false; img.decoding = settling ? 'sync' : 'async';
    img.style.cssText = `width:${item.w / bw}px;height:${item.h / bh}px;left:${-b.x0 / bw * item.w}px;top:${-b.y0 / bh * item.h}px`;
    if (!n) img.onload = () => { firstReady(); letter(img, box, screen, item, b); };
    pageURL(screen.page).then(u => { img.src = u; }, () => {});
    layer.append(img);
  });
  return box;
}

/* Bigger lettering. Finished sheets are kept, so scrolling back costs nothing, and new
   ones are drawn one block at a time so they never hold up a scroll. */
const sheets = new Map();
let queue = Promise.resolve();
const pause = () => new Promise(ok => setTimeout(ok, 4));

function letter(img, box, { page, panels }, { i, w, h }, view) {
  const cap = LETTERS[settings[own('text')]], bw = view.x1 - view.x0, bh = view.y1 - view.y0;
  if (!meta?.[page]?.text?.length || !cap || !box.isConnected) return;
  const key = [book.id, page, i, panels.length, Math.round(w), Math.round(h), cap].join();
  const saved = sheets.get(key);
  if (saved) { sheets.delete(key); sheets.set(key, saved); saved.className = ''; box.append(saved); return; }
  const mine = meta[page].text.filter(x => holder(x, panels) === i).map(x => ({
    ...x, cap: x.cap / bw,
    lines: x.lines.map(([x0, y0, x1, y1]) => [(x0 - view.x0) / bw, (y0 - view.y0) / bh, (x1 - view.x0) / bw, (y1 - view.y0) / bh]),
  }));
  const placed = placeText(mine, w, h, cap);
  if (!placed.length) return;
  queue = queue.then(async () => {
    if (!box.isConnected) return;
    const sheet = await drawText(img, placed, w, h, view, pause);
    sheets.set(key, sheet);
    if (sheets.size > 12) sheets.delete(sheets.keys().next().value);
    if (box.isConnected) { sheet.className = 'fresh'; box.append(sheet); }
  }).catch(() => {});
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
export function measure() {
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  const tallways = innerWidth <= innerHeight;
  const gap = (tallways ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height)) - innerHeight;
  // Upright with nothing behind the clock, the difference is just the clock's own strip.
  const behind = !tallways || $('clock').offsetHeight > 0;
  missing = behind && standalone && navigator.maxTouchPoints && gap > 0 && gap < 130 ? gap : 0;
  document.documentElement.style.setProperty('--missing', missing + 'px');
}

function draw(screen) {
  const s = el('screen' + (screen.row ? ' row' : ''));
  screen.items.forEach(i => s.append(crop(i, screen)));
  return s;
}

/* Scrolling */
const mounted = new Map();
let settling = false, strip = null;
function fillScroll() {
  const z = zoomer.z, h = $('stage').clientHeight / z, y = $('stage').scrollTop / z;
  for (const [i, n] of mounted) if (screens[i].top + screens[i].height < y - 2.5 * h || screens[i].top > y + 3.5 * h) { n.remove(); mounted.delete(i); }
  for (let i = find(y - 1.2 * h); i < screens.length && screens[i].top < y + 2.5 * h; i++) {
    if (mounted.has(i)) continue;
    const n = draw(screens[i]);
    n.style.top = screens[i].top + 'px';
    strip.append(n); mounted.set(i, n);
  }
}
function find(y) { // last screen starting at or above y
  let lo = 0, hi = screens.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (screens[m].top <= y) lo = m; else hi = m - 1; }
  return lo;
}
let landed = -1; // where goTo() last scrolled to
function onScroll() {
  if (!scrolling() || !book || settling || !zoomer || zoomer.now) return;
  const stage = $('stage');
  // Until the reader scrolls, the place is exactly the one that was asked for.
  if (Math.abs(stage.scrollTop - landed) < 1) {
    if (stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 4) { at = screens.length - 1; moved(); }
    return fillScroll();
  }
  landed = -1;
  const z = zoomer.z, y = (stage.scrollTop + stage.clientHeight * EYE) / z;
  at = find(y);
  const s = screens[at];
  book.pos = { page: s.page, panel: s.items[0].i, y: s.y0 + (s.y1 - s.y0) * Math.min(1, Math.max(0, (y - s.top) / s.height)) };
  if (stage.scrollTop < 2) {
    at = 0;
    book.pos = startOf(screens[0]);
  } else if (stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 4) {
    at = screens.length - 1;
    book.pos = { page: meta.length - 1, panel: 0, y: 1 };
  }
  fillScroll(); moved();
}

/* Swiping: previous, current and next screens sit side by side. */
const slides = new Map();
const forward = () => (book.ltr ? 1 : -1); // where the next screen sits
function fillSwipe(offset = 0, glide = false) {
  for (const [i, n] of slides) if (Math.abs(i - at) > 1) { n.remove(); slides.delete(i); }
  for (let i = Math.max(0, at - 1); i <= Math.min(screens.length - 1, at + 1); i++) {
    if (!slides.has(i)) {
      const n = el('slide', $('stage')), sheet = el('sheet', n);
      sheet.append(draw(screens[i])); slides.set(i, n);
      n.style.transition = 'none';
      n.style.transform = `translateX(${(i - at) * forward() * 100}%)`;
      n.getBoundingClientRect();
    }
    const n = slides.get(i);
    n.style.transition = glide ? '' : 'none';
    n.style.transform = `translateX(calc(${(i - at) * forward() * 100}% + ${offset}px))`;
    n.inert = i !== at;
  }
}
/** The zoomer for the screen being swiped, made when it is first pinched. */
function slideZoomer() {
  const n = slides.get(at);
  return (n.zoomer ||= new Zoomer(n, n.firstChild, n.clientWidth, n.clientHeight));
}
function unzoomSlide() {
  const z = slides.get(at)?.zoomer;
  if (z?.z !== 1) { z?.stop(); z?.commit({ z: 1, left: 0, top: 0 }); }
}
function step(d) {
  if (scrolling()) {
    $('stage').scrollBy({ top: d * $('stage').clientHeight * 0.85, behavior: calm() ? 'auto' : 'smooth' });
    return;
  }
  const to = at + d;
  if (to < 0 || to >= screens.length) {
    // Nothing further: a small nudge says so.
    if (!calm()) { fillSwipe(-d * forward() * 28, true); setTimeout(() => book && !scrolling() && fillSwipe(0, true), 140); } else fillSwipe();
    return;
  }
  unzoomSlide();
  at = to; fillSwipe(0, true);
  const s = screens[at];
  book.pos = startOf(s);
  moved();
}

/** The chapter around a page, or the whole book if it has none. */
function section(page) {
  const list = book.chapters;
  if (!list?.length) return { i: null, start: 0, count: meta.length };
  const i = chapterAt(list, page), start = list[i].start;
  return { i, start, name: list[i].name, count: (list[i + 1]?.start ?? meta.length) - start };
}

/** Updates everything that depends on the page being read. `quiet` skips the chapter note. */
function moved(quiet = false) {
  const { page } = book.pos;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 500);
  if (at === screens.length - 1 && book.chapters?.length) (book.seen ||= {})[book.chapters.length - 1] = true;
  if (page === shownPage && !quiet) return;
  shownPage = page;
  const c = section(page);
  if (c.i !== chapter) {
    if (!quiet && chapter !== null) {
      toast(crossing(book.chapters[chapter].name, book.chapters[c.i].name, t('chapter')), 'chapter');
      if (c.i > chapter) (book.seen ||= {})[chapter] = true;
    }
    chapter = c.i;
  }
  $('slider').max = c.count - 1; $('slider').value = page - c.start; $('slider').disabled = c.count < 2;
  paint($('slider'));
  const where = t('pageOf', { n: page - c.start + 1, of: c.count });
  $('where').textContent = c.name ? `${c.name}, ${where[0].toLowerCase()}${where.slice(1)}` : where;
  $('prev').disabled = !(c.i > 0); $('next').disabled = c.i === null || c.i >= book.chapters.length - 1;
}
const save = () => { clearTimeout(saveTimer); return book ? store.saveBook(book).catch(() => {}) : null; };

/** The place at the very start of a screen. `x` tells apart panels standing side by side. */
function startOf(s) {
  const b = boxOf(s.panels[s.items[0].i]);
  return { page: s.page, panel: s.items[0].i, x: (b.x0 + b.x1) / 2, y: b.y0, start: true };
}

/**
 * Goes to a page, or to an exact place on it: `y` is 0..1 down the page. With `start` that is
 * the top of a panel and goes to the top of the screen; otherwise it is what the eye was on.
 */
function goTo(page, { panel = 0, x = null, y = null, start = false } = {}) {
  let best = Math.max(0, screens.findIndex(s => s.page === page)), miss = Infinity;
  if (y !== null) for (let i = best; i < screens.length && screens[i].page === page; i++) {
    for (const item of screens[i].items) {
      // Panels are numbered differently once some are joined, so the place itself decides.
      const b = boxOf(screens[i].panels[item.i]), beside = x === null ? item.i !== panel : x < b.x0 || x > b.x1;
      const d = Math.max(b.y0 - y, y - b.y1, 0) + (beside ? 1e-3 : 0) + (start ? Math.abs(b.y0 - y) * 1e-4 : 0);
      if (d < miss) { miss = d; best = i; }
    }
  }
  at = best;
  const s = screens[at];
  book.pos = y === null ? startOf(s) : { page: s.page, panel, x, y, start };
  if (scrolling()) {
    const inside = y === null ? 0 : Math.min(1, Math.max(0, (y - s.y0) / (s.y1 - s.y0 || 1)));
    $('stage').scrollTop = (s.top + inside * s.height) * zoomer.z - (y === null || start ? notch * zoomer.z : $('stage').clientHeight * EYE);
    landed = $('stage').scrollTop;
    fillScroll();
  } else fillSwipe();
  moved(true);
}

/** Lays everything out afresh for new settings or a new screen shape, keeping the place. */
function rebuild() {
  if (!book) return;
  const { page, ...spot } = book.pos;
  settling = true;
  hold.drop(true);
  zoomer?.stop(); zoomer = null;
  mounted.clear(); slides.clear();
  const stage = $('stage');
  stage.replaceChildren();
  stage.className = settings.mode;
  $('reader').classList.toggle('night', settings.night);
  layout();
  if (scrolling()) {
    strip = el('strip', stage);
    strip.style.height = screens.total + 'px';
    zoomer = new Zoomer(stage, strip, stage.clientWidth, screens.total, () => { if (!settling && book) { fillScroll(); onScroll(); } });
  }
  goTo(Math.min(page, meta.length - 1), spot);
  requestAnimationFrame(() => requestAnimationFrame(() => { settling = false; }));
  syncControls();
}

/* Controls */
export function toast(text, kind = '') {
  const n = $('toast');
  n.textContent = text; n.className = kind; n.hidden = false;
  n.getAnimations().forEach(a => a.cancel());
  if (!calm()) n.animate([{ opacity: 0, filter: 'blur(10px)', transform: 'translate(-50%,-24px) scale(.7)' }, { opacity: 1, filter: 'blur(0)', transform: 'translate(-50%,0) scale(1)' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.4,1)' });
  clearTimeout(n.timer);
  n.timer = setTimeout(async () => {
    if (!calm()) await n.animate([{ opacity: 1 }, { opacity: 0, filter: 'blur(8px)', transform: 'translate(-50%,-14px) scale(.85)' }], { duration: 220, easing: 'ease-in' }).finished.catch(() => {});
    if (n.textContent === text) n.hidden = true;
  }, kind === 'chapter' ? 2200 : 3200);
}
/** Fills a slider's track up to its knob. */
export function paint(input) {
  const span = input.max - input.min;
  input.style.setProperty('--v', (span ? (input.value - input.min) / span * 100 : 100) + '%');
}
function showMenu(on) {
  $('reader').classList.remove('peek');
  if (on) { $('toast').hidden = true; if (!$('reader').classList.contains('menu')) pane('settings'); }
  $('reader').classList.toggle('menu', on); $('panel').inert = !on;
}
/** Shows one page of the settings sheet. `from` is 1 when going in and -1 when coming back. */
function pane(name, from = 0) {
  const panel = $('panel'), before = panel.offsetHeight;
  if (name === 'chapterList') listChapters();
  let now;
  for (const p of panel.querySelectorAll('.pane')) { p.hidden = p.dataset.pane !== name; if (!p.hidden) now = p; }
  $('paneltitle').textContent = t(name);
  $('paneback').hidden = name === 'settings'; $('home').hidden = name !== 'settings';
  now.scrollTop = 0;
  const here = now.querySelector('[aria-current]');
  if (here) now.scrollTop = here.offsetTop - now.offsetTop - now.clientHeight / 2 + 28;
  if (!from || calm()) return;
  panel.animate([{ height: before + 'px' }, { height: panel.offsetHeight + 'px' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  now.animate([{ opacity: 0, transform: `translateX(${from * 40}px)` }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'ease-out' });
}
function listChapters() {
  const here = section(book.pos.page).i, icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  const rows = (book.chapters || []).map((c, i) => {
    const row = document.createElement('button'), name = document.createElement('span');
    row.type = 'button'; row.className = 'item'; name.textContent = c.name;
    row.append(name);
    if (i === here) { row.setAttribute('aria-current', 'true'); const s = document.createElement('small'); s.textContent = t('reading'); row.append(s); }
    row.insertAdjacentHTML('beforeend', icon(book.seen?.[i] && i !== here ? 'i-check' : 'i-go'));
    row.onclick = () => { goTo(c.start); showMenu(false); };
    return row;
  });
  addFeel(rows);
  $('panel').querySelector('[data-pane=chapterList]').replaceChildren(...rows);
}
function syncControls() {
  const now = { way: scrolling() ? 'scroll' : book.ltr ? 'ltr' : 'rtl', cut: cutting() ? 'on' : 'off', max: String(settings.max), text: settings[own('text')], night: settings.night ? 'night' : 'day', hold: settings.hold, power: String(settings.power) };
  for (const r of $('panel').querySelectorAll('input[type=radio]')) if (r.name in now) r.checked = r.value === now[r.name];
  $('zoomrow').hidden = !zoomable();
  $('size').value = settings.zoom; $('sizetext').textContent = `${settings.zoom}%`; paint($('size'));
  $('prev').hidden = $('next').hidden = $('panel').querySelector('[data-go=chapterList]').hidden = !book.chapters?.length;
  $('powerrow').hidden = settings.hold === 'off';
  $('maxrow').hidden = !cutting() || scrolling();
  const track = $('slider').parentElement;
  const ltr = !scrolling() && !!book.ltr;
  $('slider').dir = ltr ? 'ltr' : 'rtl'; track.classList.toggle('ltr', ltr);
  paint($('slider'));
}

/** Colours the browser's own bars to match the page while reading. */
function tint(reading) {
  const colour = settings.night ? '#000000' : '#ffffff';
  document.querySelector('meta[name=theme-color]').content = reading ? colour : '#221a52';
  document.documentElement.style.colorScheme = reading ? (settings.night ? 'dark' : 'light') : '';
  document.documentElement.style.background = document.body.style.background = reading ? colour : '';
}

/** Opens a book; resolves when its first page is showing (or after a moment). */
export function openBook(b, m, closed) {
  book = b; meta = m; onClose = closed; chapter = null; shownPage = -1;
  book.opened = Date.now();
  $('reader').hidden = false; $('toast').hidden = true;
  showMenu(false); tint(true);
  const shown = new Promise(ok => { firstReady = ok; setTimeout(ok, 500); });
  rebuild();
  // Hides the clock and battery where the browser allows it; iPhones don't.
  if (navigator.maxTouchPoints) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  if (!settings.hinted) { settings.hinted = true; saveSettings(); setTimeout(() => book && toast(t('hint')), 700); }
  return shown;
}
/** Puts the reader away. The caller shows whatever comes next. */
export async function shutBook() {
  await save();
  tint(false);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('reader').hidden = true; hold.drop(true);
  zoomer?.stop(); zoomer = strip = null;
  $('stage').replaceChildren(); mounted.clear(); slides.clear(); sheets.clear(); dropURLs();
  book = meta = null; $('toast').hidden = true;
}

function gestures(root) {
  let drag = null, pinching = null, lastMiddle = 0, swallow = 0;
  const mid = p => {
    const r = $('stage').getBoundingClientRect();
    return [(p[0].clientX + p[1].clientX) / 2 - r.left, (p[0].clientY + p[1].clientY) / 2 - r.top, Math.hypot(p[0].clientX - p[1].clientX, p[0].clientY - p[1].clientY) || 1];
  };
  const onControls = e => e.target.closest('#panel');
  const zoomedIn = () => (scrolling() ? zoomer : slides.get(at)?.zoomer)?.zoomed;

  // Resting a finger on the page for a moment zooms in there until it lifts.
  let press = 0;
  const holdOn = () => {
    const box = scrolling() ? $('stage') : slides.get(at), zoom = scrolling() ? zoomer : box?.zoomer;
    // Not while the page is still moving under the finger.
    if (!drag || drag.moved || !book || !box || zoom?.now || Math.hypot(box.scrollTop - drag.top, box.scrollLeft - drag.left) > 2) return;
    const seen = scrolling() ? [...mounted.values()].filter(n => { const r = n.getBoundingClientRect(); return r.bottom > 0 && r.top < root.clientHeight; }) : null;
    showMenu(false); lastMiddle = 0;
    hold.begin(settings.hold, settings.power, drag.x, drag.y, root, { stage: $('stage'), box, content: seen ? strip : box.querySelector('.sheet'), z: zoom?.z || 1, seen });
  };
  const letGo = () => { clearTimeout(press); if (hold.holding()) { hold.drop(); swallow = Date.now(); drag = null; } };
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', letGo);

  root.addEventListener('touchstart', e => {
    clearTimeout(press); hold.drop(true);
    if (onControls(e)) return;
    if (e.touches.length === 2) {
      e.preventDefault();
      if (!scrolling() && !pinching) fillSwipe(0, true);
      pinching ||= scrolling() ? zoomer : slideZoomer();
      pinching.start(...mid(e.touches)); drag = null; showMenu(false);
    } else if (e.touches.length === 1) {
      const p = e.touches[0];
      const box = scrolling() ? $('stage') : slides.get(at);
      drag = { x: p.clientX, y: p.clientY, top: box?.scrollTop, left: box?.scrollLeft, x0: p.clientX, y0: p.clientY, time: e.timeStamp, moved: false, pan: zoomedIn() };
      if (settings.hold !== 'off') press = setTimeout(holdOn, 350);
    }
  }, { passive: false });
  root.addEventListener('touchmove', e => {
    if (pinching) {
      e.preventDefault();
      if (e.touches.length === 2 && pinching.grip) pinching.move(...mid(e.touches));
      return;
    }
    if (!drag || e.touches.length !== 1) return;
    const p = e.touches[0], dx = p.clientX - drag.x0;
    if (hold.holding()) { e.preventDefault(); return hold.follow(p.clientX, p.clientY); }
    if (!drag.moved && Math.hypot(dx, p.clientY - drag.y0) > 8) { drag.moved = true; clearTimeout(press); showMenu(false); }
    drag.x = p.clientX; drag.y = p.clientY;
    if (scrolling() || drag.pan) return;
    e.preventDefault();
    if (drag.moved) {
      const edge = (at === 0 && dx * forward() > 0) || (at === screens.length - 1 && dx * forward() < 0);
      fillSwipe(edge ? dx / 3 : dx);
    }
  }, { passive: false });
  const end = e => {
    letGo();
    if (pinching) {
      if (pinching.grip) { pinching.end(); swallow = Date.now(); }
      if (!e.touches.length) pinching = null;
      return;
    }
    if (e.touches.length) return;
    if (drag?.moved) {
      swallow = Date.now();
      if (!scrolling() && !drag.pan) {
        const dx = drag.x - drag.x0, quick = e.timeStamp - drag.time < 300;
        if (e.type === 'touchend' && Math.abs(dx) > (quick ? 30 : root.clientWidth * 0.3)) step(dx * forward() < 0 ? 1 : -1);
        else fillSwipe(0, true);
      }
    }
    drag = null;
  };
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', end);

  $('stage').addEventListener('click', e => {
    if (Date.now() - swallow < 350) return;
    if (root.classList.contains('menu')) { lastMiddle = 0; return showMenu(false); }
    const x = e.clientX / root.clientWidth, y = e.clientY / root.clientHeight;
    if (x > 0.3 && x < 0.7) {
      // Only a double tap in the middle brings up the controls.
      if (y < 0.15 || y > 0.85) return;
      if (e.timeStamp - lastMiddle < 400) { lastMiddle = 0; showMenu(true); } else lastMiddle = e.timeStamp;
      return;
    }
    lastMiddle = 0;
    if (!scrolling() && !zoomedIn()) step((x >= 0.7) === !!book.ltr ? 1 : -1);
  });
}

export function setup() {
  gestures($('reader'));
  $('stage').addEventListener('scroll', onScroll, { passive: true });
  $('home').onclick = () => onClose(true);
  $('shut').onclick = () => showMenu(false);
  $('paneback').onclick = () => pane('settings', -1);
  for (const b of $('panel').querySelectorAll('[data-go]')) b.onclick = () => pane(b.dataset.go, 1);
  pullable($('panel'), $('panel').querySelector('.head'), () => showMenu(false));
  $('slider').oninput = e => goTo(section(book.pos.page).start + +e.target.value);
  for (const [id, d] of [['prev', -1], ['next', 1]]) $(id).onclick = () => goTo(book.chapters[section(book.pos.page).i + d].start);
  // The controls clear out of the way while the size is being dragged.
  let queued = 0;
  let held = false;
  $('size').oninput = e => {
    settings.zoom = +e.target.value; $('sizetext').textContent = `${settings.zoom}%`; paint(e.target);
    if (held) $('reader').classList.add('peek'); else saveSettings();
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(rebuild);
  };
  // Only the size slider shows while a finger is on it. The finger lifting ends that, not the
  // slider's "change" event: iOS skips it when the page is redrawn during the drag.
  const letGo = () => { if (held) { held = false; $('reader').classList.remove('peek'); saveSettings(); } };
  $('size').addEventListener('touchstart', () => { held = true; }, { passive: true });
  $('size').addEventListener('mousedown', () => { held = true; });
  for (const n of ['touchend', 'touchcancel', 'mouseup', 'blur', 'pagehide']) addEventListener(n, letGo, true);
  document.addEventListener('visibilitychange', letGo);
  $('size').onchange = letGo;
  $('panel').onsubmit = e => e.preventDefault();
  $('panel').addEventListener('change', e => {
    const { name, value } = e.target;
    if (name === 'cut') settings[own('cut')] = value === 'on';
    else if (name === 'way') { settings.mode = value === 'scroll' ? 'scroll' : 'swipe'; if (value !== 'scroll') book.ltr = value === 'ltr'; }
    else if (name === 'max') settings.max = +value;
    else if (name === 'text') settings[own('text')] = value;
    else if (name === 'night') settings.night = value === 'night';
    else if (name === 'hold' || name === 'power') { settings[name] = name === 'power' ? +value : value; saveSettings(); return syncControls(); }
    else return;
    saveSettings(); tint(true); rebuild();
    if (!calm()) $('stage').animate([{ filter: 'blur(9px)', opacity: 0.6 }, { filter: 'blur(0)', opacity: 1 }], { duration: 300, easing: 'ease-out' });
  });
  let size = '';
  new ResizeObserver(() => {
    const now = $('stage').clientWidth + 'x' + $('stage').clientHeight;
    if (!book || now === size || !$('stage').clientWidth) return;
    const turned = size !== ''; size = now;
    rebuild();
    if (turned && !calm()) $('stage').animate([{ filter: 'blur(14px)', opacity: 0 }, { filter: 'blur(0)', opacity: 1 }], { duration: 360, easing: 'ease-out' });
  }).observe($('stage'));
  addEventListener('keydown', e => {
    if (!book || e.target.matches?.('input')) return;
    const f = book.ltr ? 1 : -1;
    if (e.key === 'ArrowRight') step(f); else if (e.key === 'ArrowLeft') step(-f);
    else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); step(1); }
    else if (e.key === 'Escape') { if ($('reader').classList.contains('menu')) showMenu(false); else onClose(); }
    else if (e.key === 'Enter' && e.target === document.body) showMenu(!$('reader').classList.contains('menu'));
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('pagehide', save);
}
