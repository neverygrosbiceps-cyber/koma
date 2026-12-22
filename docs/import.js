// Turns picked files into books: unpack, sort, cut into panels, store.
import { openZip } from './zip.js';
import { workingWidth, VERSION } from './panels.js';
import { TEXT_WIDTH } from './text.js';
import { arrange } from './chapters.js';
import { t } from './i18n.js';
import * as store from './store.js';

const IMAGE = /\.(jpe?g|png|webp|gif|avif|bmp|heic)$/i, ZIP = /\.(zip|cbz)$/i;
const TYPES = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif', avif: 'avif', bmp: 'bmp', heic: 'heic' };
const junk = n => /(^|\/)(__MACOSX\/|\.)/.test(n);
const base = n => n.split('/').pop();
const stem = n => base(n).replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim() || 'Manga';

/**
 * Groups files into books: one per archive picked, one per folder picked. Folders
 * inside, and archives inside archives, become that book's chapters.
 */
async function plan(files) {
  const books = new Map(), problems = [];
  const pagesOf = (key, title) => {
    if (!books.has(key)) books.set(key, { title, pages: [] });
    return books.get(key).pages;
  };
  const addZip = async (blob, name, prefix, into, depth = 0) => {
    let entries;
    try { entries = (await openZip(blob)).filter(e => !junk(e.name)); }
    catch (e) { if (e.drive) throw e; problems.push(t('notZip', { name: base(name) })); return; }
    const images = entries.filter(e => IMAGE.test(e.name)), inner = entries.filter(e => ZIP.test(e.name));
    for (const e of images) into.push({ name: prefix + e.name, read: () => e.read() });
    if (depth < 2) for (const z of inner) {
      try { await addZip(await z.blob(), z.name, prefix + z.name.replace(ZIP, '') + '/', into, depth + 1); }
      catch (e) { if (e.drive) throw e; problems.push(t('noUnpack', { name: base(z.name) })); }
    }
    if (!images.length && !inner.length) problems.push(t('noImages', { name: base(name) }));
  };
  for (const [i, f] of files.entries()) {
    const path = f.webkitRelativePath || f.name, folder = path.includes('/') ? path.split('/')[0] : '';
    if (junk(path)) continue;
    if (ZIP.test(f.name)) {
      if (folder) await addZip(f, f.name, path.replace(ZIP, '') + '/', pagesOf('/' + folder, folder));
      else await addZip(f, f.name, '', pagesOf(i, stem(f.name)));
    } else if (IMAGE.test(f.name) || f.type.startsWith('image/')) {
      pagesOf('/' + folder, folder || t('pagesFrom', { date: new Date().toLocaleDateString() })).push({ name: path, read: () => f.arrayBuffer() });
    } else if (/\.(cbr|rar|cb7|7z)$/i.test(f.name)) problems.push(t('isRar', { name: f.name }));
    else if (/\.pdf$/i.test(f.name)) problems.push(t('isPdf', { name: f.name }));
    else if (!f.webkitRelativePath) problems.push(t('notImage', { name: f.name }));
  }
  const jobs = [...books.values()].filter(b => b.pages.length).map(b => ({ title: b.title, ...arrange(b.pages, t('opening')) }));
  return { jobs, problems };
}

const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

async function loadImage(data, type) {
  const img = new Image(), url = URL.createObjectURL(new Blob([data], { type }));
  img.src = url;
  try { await img.decode(); } finally { URL.revokeObjectURL(url); }
  if (!img.naturalWidth) throw new Error('empty');
  return img;
}

/** Shrinks an image to width W and returns its brightness values. */
function grayscale(img, W) {
  const H = Math.max(1, Math.round(img.naturalHeight * W / img.naturalWidth));
  canvas.width = W; canvas.height = H;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data, gray = new Uint8Array(W * H);
  for (let i = 0; i < gray.length; i++) gray[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  return { gray, W, H };
}

/* A few workers share the pages between the phone's cores. */
const POOL = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
let workers = [], turn = 0, nextJob = 0;
const waiting = new Map();
function hire() {
  if (workers.length) return;
  for (let i = 0; i < POOL; i++) {
    const w = new Worker(new URL('cutter.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { const j = waiting.get(data.id); waiting.delete(data.id); if (data.error) j.no(new Error(data.error)); else j.ok(data.result); };
    w.onerror = () => { // Workers unavailable: fall back to doing it here.
      workers.forEach(x => x.terminate()); workers = [null];
      for (const j of waiting.values()) j.retry();
      waiting.clear();
    };
    workers.push(w);
  }
}
const dismiss = () => { workers.forEach(w => w?.terminate()); workers = []; };

async function analyse(img) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const job = { page: grayscale(img, Math.round(workingWidth(w, h))) };
  // Spreads are twice as wide, so their lettering needs twice the detail.
  if (h / w <= 2.4) job.letters = grayscale(img, Math.min(w, w / h > 1.15 ? TEXT_WIDTH * 2 : TEXT_WIDTH));
  const here = async () => (await import('./cutter.js')).analyse(job);
  try { hire(); } catch { workers = [null]; }
  const worker = workers[turn++ % workers.length];
  const result = worker ? await new Promise((ok, no) => {
    const id = nextJob++;
    waiting.set(id, { ok, no, retry: () => here().then(ok, no) });
    worker.postMessage({ id, ...job });
  }) : await here();
  return { w, h, ...result };
}

/** Runs analyse() on several pages at once, keeping them in order in `meta`. */
function analyser(meta) {
  const busy = new Set();
  return {
    async add(i, img) {
      while (busy.size > POOL) await Promise.race(busy);
      const p = analyse(img).then(r => { meta[i] = r; }).finally(() => busy.delete(p));
      busy.add(p);
    },
    flush: () => Promise.all(busy),
    async done() { try { await Promise.all(busy); } finally { dismiss(); } },
  };
}

async function makeCover(img) {
  const w = img.naturalWidth, h = Math.min(img.naturalHeight, w * 1.6), k = Math.min(1, 640 / w);
  canvas.width = w * k; canvas.height = h * k;
  ctx.drawImage(img, 0, 0, w, h, 0, 0, w * k, h * k);
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.82));
  return blob.arrayBuffer();
}

const breathe = () => new Promise(ok => setTimeout(ok));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** @param source where the files came from, remembered when they make a single book
 * @returns {Promise<{added:number, problems:string[]}>} */
export async function importFiles(files, { progress, cancelled, source }) {
  const { jobs, problems } = await plan(files);
  let added = 0;
  // Pages that travel over the network are asked for a little ahead of time.
  const ahead = files.some(f => f.remote) ? 4 : 0;
  for (const job of jobs) {
    const id = newId(), meta = [];
    const book = { id, title: job.title, added: Date.now(), opened: Date.now(), count: 0, ready: false, chapters: [], seen: {}, pos: { page: 0, panel: 0 }, version: VERSION };
    if (source && jobs.length === 1) book.source = source;
    let unread = 0, chapter = -1;
    const coming = new Map();
    const fetchPage = i => {
      for (let k = i; k <= i + ahead && k < job.pages.length; k++) if (!coming.has(k)) {
        const p = job.pages[k].read();
        p.catch(() => {});
        coming.set(k, p);
      }
      const p = coming.get(i);
      coming.delete(i);
      return p;
    };
    const cutting = analyser(meta);
    /** Saves what is finished, so a long import cut short keeps its whole chapters. */
    const keep = async () => {
      await cutting.flush();
      await store.put('meta', id, meta);
      book.count = meta.length;
      await store.saveBook(book);
    };
    try {
      await store.saveBook(book);
      for (let i = 0; i < job.pages.length; i++) {
        if (cancelled()) { await cutting.done(); await store.removeBook(id); return { added, problems }; }
        const p = job.pages[i];
        progress({ title: job.title, chapter: job.chapters[p.chapter], page: i + 1, of: job.pages.length });
        await breathe();
        let data, img;
        const type = 'image/' + (TYPES[(p.name.match(IMAGE) || [])[1]?.toLowerCase()] || 'jpeg');
        try { data = await fetchPage(i); img = await loadImage(data, type); } catch (e) { if (e?.drive) throw e; unread++; continue; }
        await store.put('pages', [id, meta.length], { data, type });
        if (!meta.length) book.cover = await makeCover(img);
        if (job.chapters.length && p.chapter !== chapter) {
          chapter = p.chapter;
          book.next = job.chapters[chapter];
          if (meta.length) await keep();
          book.chapters.push({ name: job.chapters[chapter], start: meta.length });
        }
        meta.push(null);
        await cutting.add(meta.length - 1, img);
      }
      await cutting.done();
      if (!meta.length) throw new Error('no-pages');
      book.ready = true; delete book.next;
      await keep();
      added++;
      if (unread) problems.push(t('leftOut', { title: job.title, n: unread }));
    } catch (e) {
      await cutting.done().catch(() => {});
      const full = e?.name === 'QuotaExceededError', kept = await rescue(id).catch(() => null);
      if (e?.drive) problems.push(t(e.drive === 'expired' ? 'driveExpired' : 'driveTrouble'));
      if (kept) { added++; problems.push(t('stopped', { title: job.title, chapter: kept })); if (full) break; continue; }
      if (full) { problems.push(t('noSpace', { title: job.title })); break; }
      if (e?.drive) break;
      problems.push(e?.message === 'no-pages' ? t('noPages', { title: job.title }) : t('noSave', { title: job.title }));
    }
  }
  return { added, problems, title: jobs[0]?.title };
}

/**
 * Tidies a book whose import never finished: keeps its complete chapters, or removes
 * it if there are none. Returns the name of the first missing chapter, if any were kept.
 */
export async function rescue(id) {
  const book = await store.get('books', id);
  if (!book?.count || !book.chapters?.length) { await store.removeBook(id); return null; }
  const missing = book.next;
  book.ready = true; delete book.next;
  await store.saveBook(book);
  return missing;
}

/** Cuts an existing book again after the panel finder has improved. */
export async function recut(book, meta, progress) {
  const cutting = analyser(meta);
  for (let i = 0; i < meta.length; i++) {
    progress({ title: book.title, page: i + 1, of: meta.length });
    await breathe();
    const p = await store.get('pages', [book.id, i]);
    await cutting.add(i, await loadImage(p.data, p.type));
  }
  await cutting.done();
  await store.put('meta', book.id, meta);
  book.version = VERSION; book.pos.panel = 0;
  await store.saveBook(book);
}
