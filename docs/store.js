// Books live in IndexedDB on the phone. If the browser refuses storage, they
// are held in memory until the page closes.
let db, memory;

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('koma', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('books', { keyPath: 'id' });
    r.result.createObjectStore('meta');   // book id -> [page info]
    r.result.createObjectStore('pages');  // [book id, page] -> {data, type}
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

export async function init() {
  try {
    db = await open();
    db.onversionchange = () => db.close();
  } catch { memory = { books: new Map(), meta: new Map(), pages: new Map() }; }
  return { lasting: !memory };
}

function tx(store, mode, fn) {
  return new Promise((ok, no) => {
    const t = db.transaction(store, mode), r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r?.result);
    t.onabort = t.onerror = () => no(t.error || r?.error);
  });
}
const key = k => (Array.isArray(k) ? k.join('/') : k);

export const get = (store, k) => memory ? Promise.resolve(memory[store].get(key(k))) : tx(store, 'readonly', s => s.get(k));
export const books = () => memory ? Promise.resolve([...memory.books.values()]) : tx('books', 'readonly', s => s.getAll());
export const saveBook = b => memory ? Promise.resolve(memory.books.set(b.id, b)) : tx('books', 'readwrite', s => s.put(b));
export const put = (store, k, v) => memory ? Promise.resolve(memory[store].set(key(k), v)) : tx(store, 'readwrite', s => s.put(v, k));

export async function removeBook(id) {
  if (memory) {
    memory.books.delete(id); memory.meta.delete(id);
    for (const k of [...memory.pages.keys()]) if (k.startsWith(id + '/')) memory.pages.delete(k);
    return;
  }
  await tx('books', 'readwrite', s => s.delete(id));
  await tx('meta', 'readwrite', s => s.delete(id));
  await tx('pages', 'readwrite', s => s.delete(IDBKeyRange.bound([id, 0], [id, Infinity])));
}
