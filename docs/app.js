import * as store from './store.js';
import { importFiles, recut, rescue } from './import.js';
import { openBook, setup, toast } from './reader.js';
import { chapterAt } from './chapters.js';
import { VERSION } from './panels.js';

const $ = id => document.getElementById(id);
let covers = [], busy = false, stop = false, lasting = true;

function progress({ title, chapter, page, of }) {
  $('jobtitle').textContent = title;
  $('jobtext').textContent = `${chapter ? chapter + ': cutting' : 'Cutting'} page ${page} of ${of}`;
  $('jobbar').max = of; $('jobbar').value = page;
}

/** Where a book was left, in words. */
function place(b) {
  if (!b.chapters?.length) return `Page ${b.pos.page + 1} of ${b.count}`;
  const c = b.chapters[chapterAt(b.chapters, b.pos.page)];
  return `${c.name}, page ${b.pos.page - c.start + 1}`;
}

async function shelf() {
  const all = (await store.books()).filter(b => b.ready).sort((a, b) => b.opened - a.opened);
  covers.forEach(URL.revokeObjectURL); covers = [];
  document.body.classList.toggle('empty', !all.length);
  $('books').replaceChildren(...all.map(b => {
    const tile = document.createElement('article'), open = document.createElement('button'), more = document.createElement('button');
    const caption = document.createElement('span'), name = document.createElement('strong'), where = document.createElement('span');
    open.className = 'open';
    if (b.cover) {
      const u = URL.createObjectURL(new Blob([b.cover], { type: 'image/jpeg' })), img = new Image();
      covers.push(u); img.src = u; img.alt = ''; open.append(img);
    }
    caption.className = 'caption';
    name.textContent = b.title;
    where.textContent = b.pos.page ? place(b) : b.chapters?.length ? `${b.chapters.length} chapters` : `${b.count} ${b.count === 1 ? 'page' : 'pages'}`;
    caption.append(name, where);
    open.append(caption);
    open.onclick = () => (b.chapters?.length ? contents(b) : read(b));
    more.className = 'more'; more.setAttribute('aria-label', `Options for ${b.title}`);
    more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>';
    more.onclick = () => options(b);
    tile.append(open, more);
    return tile;
  }));
}

function contents(b) {
  const here = chapterAt(b.chapters, b.pos.page);
  $('library').hidden = true; $('contents').hidden = false;
  $('contentstitle').textContent = b.title;
  $('resume').textContent = b.pos.page ? `Continue ${place(b)}` : 'Start reading';
  $('resume').onclick = () => read(b);
  $('chapterlist').replaceChildren(...b.chapters.map((c, i) => {
    const row = document.createElement('li'), go = document.createElement('button');
    const name = document.createElement('strong'), note = document.createElement('span');
    const pages = (b.chapters[i + 1]?.start ?? b.count) - c.start, current = i === here && b.pos.page > 0;
    name.textContent = c.name;
    note.textContent = current ? 'Reading' : b.seen?.[i] ? 'Read' : `${pages} ${pages === 1 ? 'page' : 'pages'}`;
    if (current) go.setAttribute('aria-current', 'true');
    go.classList.toggle('done', !!b.seen?.[i] && !current);
    go.append(name, note);
    go.onclick = () => { b.pos = { page: c.start, panel: 0 }; read(b); };
    row.append(go);
    return row;
  }));
  scrollTo(0, 0);
  $('chapterlist').querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
}
async function leaveContents() {
  $('contents').hidden = true; $('library').hidden = false;
  await shelf(); scrollTo(0, 0);
}

async function read(b) {
  if (busy) return;
  const meta = await store.get('meta', b.id);
  if (!meta) return toast('This book is damaged. Remove it and add it again.');
  if (b.version !== VERSION) {
    busy = true; $('cancel').hidden = true; $('job').showModal();
    try { await recut(b, meta, progress); } catch { /* the old cuts still work */ }
    $('job').close(); $('cancel').hidden = false; busy = false;
  }
  $('library').hidden = $('contents').hidden = true;
  openBook(b, meta, async () => { if (b.chapters?.length) contents(b); else { $('library').hidden = false; await shelf(); } });
}

function options(b) {
  const d = $('options');
  $('rename').value = b.title;
  $('save').onclick = async () => { b.title = $('rename').value.trim() || b.title; await store.saveBook(b); d.close(); shelf(); };
  let sure = false;
  $('remove').textContent = 'Remove from phone';
  $('remove').onclick = async () => {
    if (!sure) { sure = true; $('remove').textContent = 'Tap again to remove'; return; }
    await store.removeBook(b.id); d.close(); await shelf(); toast(`Removed ${b.title}.`);
  };
  d.showModal();
}

function report(title, lines) {
  $('troubletitle').textContent = title;
  $('problems').replaceChildren(...lines.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
  $('trouble').showModal();
}

async function add(input) {
  const files = [...input.files];
  if (!files.length || busy) return;
  busy = true; stop = false;
  $('jobtitle').textContent = 'Opening files'; $('jobtext').textContent = 'This can take a moment.'; $('jobbar').removeAttribute('value');
  $('job').showModal();
  navigator.storage?.persist?.().catch(() => {});
  let lock;
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may dim; fine */ }
  let result = { added: 0, problems: ['Something went wrong while adding those files. Try again.'] };
  try { result = await importFiles(files, { progress, cancelled: () => stop }); } catch (e) { console.error(e); }
  lock?.release?.();
  input.value = '';
  $('job').close(); busy = false;
  await shelf();
  if (result.problems.length) {
    report('Some files had problems', result.problems);
  } else if (result.added) toast(result.added === 1 ? 'Added 1 book.' : `Added ${result.added} books.`);
}

setup();
$('shelfback').onclick = leaveContents;
$('files').onchange = e => add(e.target);
$('folder').onchange = e => add(e.target);
if (!('webkitdirectory' in $('folder'))) $('folderbutton').hidden = true;
$('cancel').onclick = () => { stop = true; };
$('job').addEventListener('cancel', e => e.preventDefault());
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();

const framed = window.top !== window, standalone = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
$('install').hidden = framed || standalone || !apple;

({ lasting } = await store.init());
$('unsaved').hidden = lasting;
// An import cut short by closing the app leaves a half-saved book behind.
const cutShort = [];
for (const b of await store.books()) if (!b.ready) {
  const missing = await rescue(b.id);
  if (missing) cutShort.push(`Adding ${b.title} was interrupted. Koma kept everything before ${missing}. To get the rest, remove the book and add it again.`);
}
await shelf();
if (cutShort.length) report('A book is incomplete', cutShort);
if (!framed && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
