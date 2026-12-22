// Keeps the app working offline. Serves the saved copy, refreshes it in the background.
const CACHE = 'koma-app';
const FILES = ['./', 'app.css', 'app.js', 'reader.js', 'import.js', 'store.js', 'zip.js', 'panels.js', 'layout.js', 'chapters.js', 'text.js', 'bigtext.js', 'cutter.js',
  'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'fonts/dela.woff2', 'fonts/zen-500.woff2', 'fonts/zen-900.woff2'];

// All files are swapped together, so an update never mixes old and new code.
async function refresh() {
  const got = await Promise.all(FILES.map(async f => [f, await fetch(f, { cache: 'no-cache' })]));
  if (got.some(([, r]) => !r.ok)) throw new Error('incomplete');
  const c = await caches.open(CACHE);
  await Promise.all(got.map(([f, r]) => c.put(f, r)));
}
self.addEventListener('install', e => e.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(c => c.match(page ? './' : e.request)).then(r => r || fetch(e.request)));
  if (page) e.waitUntil(refresh().catch(() => {}));
});
