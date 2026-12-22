// Reads .zip / .cbz files a piece at a time, so a big volume never sits in memory.

const EOCD = 0x06054b50, EOCD64 = 0x06064b50, LOCATOR64 = 0x07064b50, ENTRY = 0x02014b50, LOCAL = 0x04034b50;

const view = async (blob, from, to) => new DataView(await blob.slice(from, to).arrayBuffer());

/** @returns {Promise<{name:string, read:() => Promise<ArrayBuffer>, blob:() => Promise<Blob>}[]>} */
export async function openZip(blob) {
  const tailAt = Math.max(0, blob.size - 65557);
  const tail = await view(blob, tailAt, blob.size);
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== EOCD) e--;
  if (e < 0) throw new Error('not-a-zip');
  let count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true);
  if (at === 0xffffffff || size === 0xffffffff || count === 0xffff) {
    const loc = await view(blob, tailAt + e - 20, tailAt + e);
    if (loc.byteLength === 20 && loc.getUint32(0, true) === LOCATOR64) {
      const p = Number(loc.getBigUint64(8, true)), z = await view(blob, p, p + 56);
      if (z.getUint32(0, true) === EOCD64) {
        count = Number(z.getBigUint64(32, true));
        size = Number(z.getBigUint64(40, true));
        at = Number(z.getBigUint64(48, true));
      }
    }
  }
  const dir = await view(blob, at, at + size), out = [];
  for (let p = 0, k = 0; k < count && p + 46 <= dir.byteLength && dir.getUint32(p, true) === ENTRY; k++) {
    const flags = dir.getUint16(p + 8, true), method = dir.getUint16(p + 10, true);
    let packed = dir.getUint32(p + 20, true), raw = dir.getUint32(p + 24, true), offset = dir.getUint32(p + 42, true);
    const nameLen = dir.getUint16(p + 28, true), extraLen = dir.getUint16(p + 30, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen)).replace(/\\/g, '/');
    for (let x = p + 46 + nameLen, stop = x + extraLen; x + 4 <= stop;) {
      const id = dir.getUint16(x, true), len = dir.getUint16(x + 2, true);
      if (id === 1) {
        let q = x + 4;
        if (raw === 0xffffffff) { raw = Number(dir.getBigUint64(q, true)); q += 8; }
        if (packed === 0xffffffff) { packed = Number(dir.getBigUint64(q, true)); q += 8; }
        if (offset === 0xffffffff) offset = Number(dir.getBigUint64(q, true));
      }
      x += 4 + len;
    }
    p += 46 + nameLen + extraLen + dir.getUint16(p + 32, true);
    if (name.endsWith('/')) continue;
    out.push({
      name,
      async read() { return (await this.blob()).arrayBuffer(); },
      /** Files stored without compression come back as a slice, using no memory. */
      async blob() {
        if (flags & 1) throw new Error('locked');
        const h = await view(blob, offset, offset + 30);
        if (h.byteLength < 30 || h.getUint32(0, true) !== LOCAL) throw new Error('damaged');
        const start = offset + 30 + h.getUint16(26, true) + h.getUint16(28, true);
        const body = blob.slice(start, start + packed);
        if (method === 0) return body;
        if (method === 8) return new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
        throw new Error('unsupported-compression');
      },
    });
  }
  return out;
}
