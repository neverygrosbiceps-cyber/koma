// Reads manga from the user's own Google Drive. Access is read-only, goes straight from
// the phone to Google, and lasts about an hour before Google is asked again.
import { GOOGLE_CLIENT_ID } from './config.js';

const API = 'https://www.googleapis.com/drive/v3/files', SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
const FOLDER = 'application/vnd.google-apps.folder', SHORTCUT = 'application/vnd.google-apps.shortcut';
const BLOCK = 4 << 20, KEEP = 6;
const keep = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage blocked */ } };
const recall = k => { try { return localStorage.getItem(k); } catch { return null; } };

export const available = !!GOOGLE_CLIENT_ID;

/** Marks failures that come from the connection, not from the file itself. */
export class DriveError extends Error {
  constructor(reason) { super('drive-' + reason); this.drive = reason; }
}

let access = null;
try { access = JSON.parse(recall('koma-drive')); } catch { /* none saved */ }
export const connected = () => !!access && access.until > Date.now() + 60000;
function forget() { access = null; keep('koma-drive', null); }

/** Leaves for Google's sign-in page, which comes back to this address. */
export function connect() {
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  keep('koma-drive-state', state);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID, redirect_uri: new URL('./', location.href.split(/[?#]/)[0]).href, response_type: 'token', scope: SCOPE, state,
  }));
}
/** Picks up Google's answer, if this visit is one: 'connected', 'refused' or null. */
export function finish() {
  const answer = new URLSearchParams(location.hash.slice(1));
  if (!answer.has('state')) return null;
  history.replaceState(null, '', location.pathname);
  const expected = recall('koma-drive-state');
  keep('koma-drive-state', null);
  if (!expected || answer.get('state') !== expected || !answer.get('access_token') || !(answer.get('scope') || '').split(' ').includes(SCOPE)) return 'refused';
  access = { token: answer.get('access_token'), until: Date.now() + (+answer.get('expires_in') || 3600) * 1000 };
  keep('koma-drive', JSON.stringify(access));
  return 'connected';
}
export function disconnect() {
  if (access) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: access.token }) }).catch(() => {});
  forget();
}

const wait = ms => new Promise(ok => setTimeout(ok, ms));
/** Fetches from Drive and reads the whole answer, trying again through brief trouble. */
async function ask(url, how, headers = {}) {
  for (let go = 0; ; go++) {
    if (!access) throw new DriveError('expired');
    let r, text = '';
    try {
      r = await fetch(url, { headers: { ...headers, Authorization: 'Bearer ' + access.token } });
      if (r.ok) return { status: r.status, body: await r[how]() };
      text = await r.text();
    } catch { r = null; }
    if (r?.status === 401) { forget(); throw new DriveError('expired'); }
    const passing = !r || r.status === 429 || r.status >= 500 || (r.status === 403 && /rateLimitExceeded/i.test(text));
    if (!passing || go === 4) throw new DriveError(r ? 'refused' : 'offline');
    await wait(500 * 2 ** go + Math.random() * 300);
  }
}

/** Everything in a folder: [{ id, name, folder, size, type }], folders first. */
export async function list(id) {
  const found = [];
  let page = '';
  do {
    const { body } = await ask(API + '?' + new URLSearchParams({
      q: `'${id}' in parents and trashed = false`, pageSize: 1000, orderBy: 'folder,name_natural', supportsAllDrives: true, includeItemsFromAllDrives: true,
      fields: 'nextPageToken,files(id,name,mimeType,size,shortcutDetails)', ...(page && { pageToken: page }),
    }), 'json');
    for (const f of body.files || []) {
      const link = f.mimeType === SHORTCUT ? f.shortcutDetails : null, type = link ? link.targetMimeType : f.mimeType;
      found.push({ id: link ? link.targetId : f.id, name: f.name, folder: type === FOLDER, size: link ? undefined : +f.size || 0, type });
    }
    page = body.nextPageToken;
  } while (page);
  return found;
}

/** Part of a Drive file, with just enough of Blob's shape for the zip reader. */
class Piece {
  constructor(source, from, to) { this.source = source; this.from = from; this.size = Math.max(0, to - from); }
  slice(a = 0, b = this.size) {
    const at = v => Math.min(this.size, Math.max(0, v < 0 ? this.size + v : v));
    return new Piece(this.source, this.from + at(a), this.from + Math.max(at(a), at(b)));
  }
  async arrayBuffer() {
    const out = new Uint8Array(this.size), end = this.from + this.size, first = Math.floor(this.from / BLOCK), blocks = [];
    for (let i = first; i * BLOCK < end; i++) blocks.push(i);
    await Promise.all(blocks.map(async i => {
      const block = new Uint8Array(await this.source.block(i)), start = i * BLOCK;
      const a = Math.max(this.from, start), b = Math.min(end, start + block.length);
      if (b < Math.min(end, start + BLOCK)) throw new DriveError('refused');
      out.set(block.subarray(a - start, b - start), a - this.from);
    }));
    return out.buffer;
  }
  stream() {
    return new ReadableStream({ start: async c => { try { c.enqueue(new Uint8Array(await this.arrayBuffer())); c.close(); } catch (e) { c.error(e); } } });
  }
}
/** A file on Drive that looks like a picked one. Archives are fetched a few blocks at a time. */
class DriveFile extends Piece {
  constructor({ id, name, size, type }, path) {
    super(null, 0, size);
    Object.assign(this, { id, name, type, webkitRelativePath: path, remote: true, source: this, blocks: new Map() });
  }
  block(i) {
    let b = this.blocks.get(i);
    if (b) this.blocks.delete(i);
    else {
      const from = i * BLOCK, to = Math.min(this.size, from + BLOCK);
      b = ask(`${API}/${this.id}?alt=media&supportsAllDrives=true`, 'arrayBuffer', { Range: `bytes=${from}-${to - 1}` })
        .then(r => (r.status === 206 ? r.body : r.body.slice(from, to)));
      b.catch(() => this.blocks.delete(i));
    }
    this.blocks.set(i, b);
    if (this.blocks.size > KEEP) this.blocks.delete(this.blocks.keys().next().value);
    return b;
  }
}

const sized = async f => (f.size === undefined ? { ...f, size: +(await ask(`${API}/${f.id}?fields=size&supportsAllDrives=true`, 'json')).body.size || 0 } : f);

/** The picked item as a list of files: itself, or everything inside it. */
export async function gather(item, cancelled = () => false) {
  if (!item.folder) return [new DriveFile(await sized(item), '')];
  const files = [], seen = new Set();
  let level = [{ id: item.id, path: item.name.replace(/\//g, '-') }];
  for (let depth = 0; level.length && depth < 6; depth++) {
    const next = [];
    while (level.length && !cancelled()) {
      await Promise.all(level.splice(0, 5).map(async ({ id, path }) => {
        if (seen.has(id)) return;
        seen.add(id);
        for (const f of await list(id)) {
          const inside = `${path}/${f.name.replace(/\//g, '-')}`;
          if (f.folder) next.push({ id: f.id, path: inside });
          else if (!f.type.startsWith('application/vnd.google-apps')) files.push(new DriveFile(await sized(f), inside));
        }
      }));
    }
    level = next;
  }
  return files;
}
