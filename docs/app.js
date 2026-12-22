import * as store from './store.js';
import { importFiles, recut } from './import.js';
import { openBook, setup, toast } from './reader.js';
import { VERSION } from './panels.js';

const $ = id => document.getElementById(id);
let covers = [], busy = false, stop = false, lasting = true;

function progress({ title, page, of }) {
  $('jobtitle').textContent = title;
  $('jobtext').textContent = `Cutting page ${page} of ${of}`;
  $('jobbar').max = of; $('jobbar').value = page;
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
    where.textContent = b.pos.page ? `Page ${b.pos.page + 1} of ${b.count}` : `${b.count} ${b.count === 1 ? 'page' : 'pages'}`;
    caption.append(name, where);
    open.append(caption);
    open.onclick = () => read(b);
    more.className = 'more'; more.setAttribute('aria-label', `Options for ${b.title}`);
    more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></svg>';
    more.onclick = () => options(b);
    tile.append(open, more);
    return tile;
  }));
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
  $('library').hidden = true;
  openBook(b, meta, async () => { $('library').hidden = false; await shelf(); });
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
    $('problems').replaceChildren(...result.problems.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
    $('trouble').showModal();
  } else if (result.added) toast(result.added === 1 ? 'Added 1 book.' : `Added ${result.added} books.`);
}

setup();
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
for (const b of await store.books()) if (!b.ready) await store.removeBook(b.id);
await shelf();
if (!framed && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
