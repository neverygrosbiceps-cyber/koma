import * as store from './store.js';
import { importFiles, recut, rescue } from './import.js';
import { openBook, shutBook, setup, toast } from './reader.js';
import { chapterAt } from './chapters.js';
import { settings, saveSettings, applyLook, change } from './settings.js';
import { play } from './sound.js';
import { t, pages, translate } from './i18n.js';
import { VERSION } from './panels.js';
import * as drive from './drive.js';

const $ = id => document.getElementById(id);
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const icon = id => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#' + id); s.append(u); s.setAttribute('aria-hidden', 'true'); return s; };
let busy = false, stop = false, opening = false, updated = false, shelfY = 0;

/* Covers keep their picture address for the whole visit, so the shelf never flickers. */
const covers = new Map();
function cover(b) {
  const img = new Image();
  img.alt = ''; img.draggable = false;
  if (b.cover) {
    if (!covers.has(b.id)) covers.set(b.id, URL.createObjectURL(new Blob([b.cover], { type: 'image/jpeg' })));
    img.src = covers.get(b.id);
  }
  return img;
}

/** Where a book was left, in words. */
function place(b) {
  if (!b.chapters?.length) return t('pageOf', { n: b.pos.page + 1, of: b.count });
  const c = b.chapters[chapterAt(b.chapters, b.pos.page)];
  return t('chapterPage', { chapter: c.name, n: b.pos.page - c.start + 1 });
}
const begun = b => b.pos.page > 0 || b.pos.y > 0.5;

async function shelf() {
  const all = (await store.books()).filter(b => b.ready).sort((a, b) => b.opened - a.opened);
  document.body.classList.toggle('empty', !all.length);
  const last = all.find(begun);
  $('now').hidden = !last;
  if (last) {
    const words = make('span', 'words'), bar = make('span', 'progress');
    bar.style.setProperty('--v', (last.pos.page + 1) / last.count * 100 + '%');
    words.append(make('small', '', t('continue')), make('strong', '', last.title), make('span', '', place(last)), bar);
    $('now').replaceChildren(cover(last), words, icon('i-go'));
    $('now').onclick = () => read(last);
  }
  $('books').replaceChildren(...all.map(b => {
    const tile = make('article'), open = make('button', 'open'), more = make('button', 'more'), words = make('span', 'words');
    words.append(make('strong', '', b.title), make('span', '', b.chapters?.length ? t('chapters', { n: b.chapters.length }) : pages(b.count)));
    open.append(cover(b), words);
    open.onclick = () => (b.chapters?.length ? enter(b) : read(b));
    more.setAttribute('aria-label', t('options', { title: b.title }));
    more.append(icon('i-more'));
    more.onclick = () => options(b);
    tile.append(open, more);
    return tile;
  }));
}

/* Chapter list */
function contents(b) {
  const here = chapterAt(b.chapters, b.pos.page);
  $('contentstitle').textContent = b.title;
  $('resume').textContent = begun(b) ? `${t('continue')}: ${place(b)}` : t('start');
  $('resume').onclick = () => read(b);
  $('shelfback').onclick = () => change('back', async () => { await shelf(); show('library'); });
  $('chapterlist').replaceChildren(...b.chapters.map((c, i) => {
    const row = make('li'), go = make('button');
    const current = i === here && begun(b), done = !!b.seen?.[i] && !current;
    if (current) go.setAttribute('aria-current', 'true');
    go.append(make('strong', '', c.name), make('span', '', current ? t('reading') : done ? t('read') : pages((b.chapters[i + 1]?.start ?? b.count) - c.start)), icon(done ? 'i-check' : 'i-go'));
    go.onclick = () => { b.pos = { page: c.start, panel: 0 }; read(b); };
    row.append(go);
    return row;
  }));
}
/** Shows one of the two list views, back where it was scrolled to. */
function show(view) {
  if (!$('library').hidden) shelfY = scrollY;
  $('library').hidden = view !== 'library'; $('contents').hidden = view !== 'contents';
  if (view === 'library') scrollTo(0, shelfY);
  else {
    scrollTo(0, 0);
    const here = $('chapterlist').querySelector('[aria-current]');
    if (here && here.getBoundingClientRect().bottom > innerHeight) here.scrollIntoView({ block: 'center' });
  }
  if (updated && !busy && !document.querySelector('dialog[open]')) location.reload();
}
const enter = b => change('forward', () => { contents(b); show('contents'); });

function progress({ title, chapter, page, of }) {
  $('jobtitle').textContent = title;
  const text = t('preparing', { n: page, of });
  $('jobtext').textContent = chapter ? `${chapter}: ${text}` : text;
  $('jobbar').max = of; $('jobbar').value = page;
}

async function read(b) {
  if (busy || opening) return;
  opening = true;
  try {
    const meta = await store.get('meta', b.id);
    if (!meta?.length) return toast(t('damaged'));
    if (b.version !== VERSION) {
      busy = true; $('cancel').hidden = true; $('job').showModal();
      try { await recut(b, meta, progress); } catch { /* the old cuts still work */ }
      $('job').close(); $('cancel').hidden = false; busy = false;
    }
    play('open');
    if (!$('library').hidden) shelfY = scrollY;
    await change('open', () => {
      $('library').hidden = $('contents').hidden = true;
      return openBook(b, meta, () => leave(b));
    });
  } finally { opening = false; }
}
function leave(b) {
  if (opening) return;
  opening = true;
  play('shut');
  change('shut', async () => {
    await shutBook();
    await shelf();
    if (b.chapters?.length) { contents(b); show('contents'); } else show('library');
  }).finally(() => { opening = false; });
}

function options(b) {
  const d = $('options');
  $('rename').value = b.title;
  d.setAttribute('aria-label', t('options', { title: b.title }));
  $('save').onclick = async () => { b.title = $('rename').value.trim() || b.title; await store.saveBook(b); d.close(); shelf(); };
  $('rename').onkeydown = e => { if (e.key === 'Enter') $('save').click(); };
  let sure = false;
  $('remove').textContent = t('remove');
  $('remove').onclick = async () => {
    if (!sure) { sure = true; $('remove').textContent = t('sure'); return; }
    await store.removeBook(b.id);
    if (covers.has(b.id)) { URL.revokeObjectURL(covers.get(b.id)); covers.delete(b.id); }
    d.close(); await shelf(); toast(t('removed', { title: b.title }));
  };
  // Off for a moment, so opening the sheet doesn't bring up the keyboard.
  $('rename').disabled = true;
  d.showModal(); d.focus();
  $('rename').disabled = false;
}

async function preferences() {
  $('soundswitch').checked = settings.sound;
  for (const r of $('prefs').querySelectorAll('[name=look]')) r.checked = r.value === settings.look;
  $('prefs').showModal();
  const used = (await navigator.storage?.estimate?.().catch(() => null))?.usage;
  $('spacerow').hidden = used === undefined;
  if (used !== undefined) $('space').textContent = used > 1e9 ? (used / 1e9).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' GB' : Math.round(used / 1e6).toLocaleString() + ' MB';
}

function report(title, lines) {
  $('troubletitle').textContent = title;
  $('problems').replaceChildren(...lines.map(l => make('p', '', l)));
  $('trouble').showModal();
}

const add = input => bring(async () => [...input.files]).then(() => { input.value = ''; });
/** Adds whatever `gather` comes back with, showing progress. */
async function bring(gather, source) {
  if (busy) return;
  busy = true; stop = false;
  $('jobtitle').textContent = t('opening1'); $('jobtext').textContent = t('moment'); $('jobbar').removeAttribute('value');
  $('job').showModal();
  navigator.storage?.persist?.().catch(() => {});
  let lock;
  const awake = async () => { try { if (!document.hidden) lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim; fine */ } };
  await awake();
  document.addEventListener('visibilitychange', awake); // the lock is lost when the app is left
  let result;
  try {
    const files = await gather(() => stop);
    result = stop ? { added: 0, problems: [] } : await importFiles(files, { progress, cancelled: () => stop, source });
  } catch (e) { console.warn(e); result = { added: 0, problems: [e.drive ? troubleWith(e) : t('failed')] }; }
  document.removeEventListener('visibilitychange', awake);
  lock?.release?.().catch(() => {});
  await shelf();
  $('job').close(); busy = false;
  if (result.added) play('done');
  if (result.problems.length) report(t('problems'), result.problems);
  else if (result.added) toast(result.added === 1 ? t('addedOne', { title: result.title }) : t('addedMany', { n: result.added }));
}

/* Google Drive: a sheet for looking through folders */
const troubleWith = e => t(e.drive === 'expired' ? 'driveExpired' : 'driveTrouble');
const DRIVE_HOME = { id: 'root', name: 'Google Drive', folder: true };
let trail = [DRIVE_HOME], look = 0;
function openDrive() {
  if (busy || opening) return;
  if (!drive.connected()) { if (navigator.onLine) drive.connect(); else toast(t('driveTrouble')); return; }
  $('drive').showModal(); $('drive').focus();
  browse();
}
async function browse() {
  const here = trail.at(-1), mine = ++look, list = $('drivelist');
  $('drivetitle').textContent = here.name; $('driveback').hidden = trail.length < 2;
  $('driveadd').hidden = true; $('drivenote').textContent = t('moment'); list.classList.add('waiting');
  let items, books;
  try { [items, books] = await Promise.all([drive.list(here.id), store.books()]); } catch (e) {
    if (mine !== look) return;
    list.classList.remove('waiting'); list.replaceChildren(); $('drivenote').textContent = troubleWith(e);
    return;
  }
  if (mine !== look) return;
  const owned = new Map(books.filter(b => b.ready && b.source).map(b => [b.source, b]));
  const images = items.filter(f => !f.folder && f.type.startsWith('image/')).length;
  const shown = items.filter(f => f.folder || /\.(zip|cbz)$/i.test(f.name));
  list.replaceChildren(...shown.map(f => {
    const row = make('li'), go = make('button'), have = owned.get(f.id);
    go.append(icon(f.folder ? 'i-folder' : 'i-book'), make('strong', '', f.folder ? f.name : f.name.replace(/\.(zip|cbz)$/i, '')));
    if (!f.folder && f.size) go.append(make('span', '', Math.max(1, Math.round(f.size / 1e6)).toLocaleString() + ' MB'));
    if (have || f.folder) go.append(icon(have ? 'i-check' : 'i-go'));
    go.onclick = () => {
      if (f.folder) { trail.push(f); browse(); }
      else if (have) { $('drive').close(); have.chapters?.length ? enter(have) : read(have); }
      else fromDrive(f);
    };
    row.append(go);
    return row;
  }));
  list.classList.remove('waiting'); list.scrollTop = 0;
  $('drivenote').textContent = images ? t('driveImages', { n: images }) : t(shown.length ? 'driveHint' : 'driveEmpty');
  $('driveadd').hidden = trail.length < 2 || !(shown.length || images);
}
function fromDrive(item) {
  $('drive').close();
  bring(stopped => drive.gather(item, stopped), item.id);
}

/* Start up */
translate(document.documentElement);
applyLook();
setup();
$('files').onchange = e => add(e.target);
$('folder').onchange = e => add(e.target);
$('folderbutton').hidden = !('webkitdirectory' in $('folder'));
$('gear').onclick = preferences;
$('drivebutton').hidden = !drive.available;
$('drivebutton').onclick = openDrive;
$('driveback').onclick = () => { trail.pop(); browse(); };
$('driveadd').onclick = () => fromDrive(trail.at(-1));
$('driveoff').onclick = () => { drive.disconnect(); trail = [DRIVE_HOME]; $('drivelist').replaceChildren(); $('drive').close(); };
$('cancel').onclick = () => { stop = true; };
$('job').addEventListener('cancel', e => e.preventDefault());
$('soundswitch').onchange = e => { settings.sound = e.target.checked; saveSettings(); };
$('prefs').addEventListener('change', e => { if (e.target.name === 'look') { settings.look = e.target.value; saveSettings(); applyLook(); } });
for (const d of document.querySelectorAll('dialog')) {
  // Tapping outside a sheet closes it, as on the rest of the phone.
  if (d.id !== 'job') d.addEventListener('click', e => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) d.close();
  });
  for (const b of d.querySelectorAll('[data-close]')) b.addEventListener('click', () => d.close());
}
document.addEventListener('click', e => {
  if (e.target.closest('#shelfback,#books .open,#now,#back,#resume,#chapterlist')) return; // these have their own
  if (e.target.closest('button,label.pill,label.link')) play('tap');
}, true);
document.addEventListener('change', e => { if (e.target.role === 'switch' || e.target.getAttribute('role') === 'switch') play(e.target.checked ? 'on' : 'off'); else if (e.target.type === 'radio') play('tap'); });
// An app, not a web page: no pinching the interface, and presses light up at once.
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('contextmenu', e => { if (!e.target.matches('input')) e.preventDefault(); });

const framed = window.top !== window, standalone = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
$('install').hidden = framed || standalone || !apple;

const { lasting } = await store.init();
$('unsaved').hidden = lasting;
// An import cut short by closing the app leaves a half-saved book behind.
const cutShort = [];
for (const b of await store.books()) if (!b.ready) {
  const missing = await rescue(b.id);
  if (missing) cutShort.push(t('stopped', { title: b.title, chapter: missing }));
}
await shelf();
document.body.classList.remove('loading');
if (cutShort.length) report(t('incomplete'), cutShort);
const answer = drive.available && drive.finish();
if (answer === 'refused') toast(t('driveRefused'));
else if (answer && !cutShort.length) openDrive();
if (!framed && 'serviceWorker' in navigator) {
  // A new version is picked up as soon as nothing would be interrupted.
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data !== 'updated') return;
    updated = true;
    if (!busy && !opening && $('reader').hidden && !document.querySelector('dialog[open]')) location.reload();
  });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
