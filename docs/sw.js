// Keeps the app working offline. Serves the saved copy at once, then looks for a newer
// one in the background and tells open pages when there is.
const CACHE = 'koma-app';
const FILES = ['./', 'app.css', 'app.js', 'reader.js', 'zoom.js', 'hold.js', 'sheet.js', 'settings.js', 'sound.js', 'feel.js', 'i18n.js', 'import.js', 'store.js', 'zip.js',
  'panels.js', 'layout.js', 'chapters.js', 'text.js', 'bigtext.js', 'cutter.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'fonts/dela.woff2'];

function same(a, b) {
  const x = new Uint8Array(a), y = new Uint8Array(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}
// All files are swapped together, so an update never mixes old and new code.
async function refresh() {
  const got = await Promise.all(FILES.map(async f => [f, await fetch(f, { cache: 'no-cache' })]));
  if (got.some(([, r]) => !r.ok)) throw new Error('incomplete');
  const c = await caches.open(CACHE);
  let changed = false;
  for (const [f, r] of got) {
    const old = await c.match(f), fresh = await r.clone().arrayBuffer();
    if (!old || !same(await old.arrayBuffer(), fresh)) changed = true;
  }
  await Promise.all(got.map(([f, r]) => c.put(f, r)));
  return changed;
}
const announce = async () => { for (const p of await self.clients.matchAll({ type: 'window' })) p.postMessage('updated'); };

self.addEventListener('install', e => e.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(c => c.match(page ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
  if (page) e.waitUntil(refresh().then(changed => changed && announce()).catch(() => {}));
});
