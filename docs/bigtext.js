// Redraws a page's lettering larger, over the page, with an outline so it stays
// readable on any art.

const hits = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/**
 * Grows every block together, a little at a time, until it reaches the wanted
 * letter height or runs out of room. Blocks stay on the page and never overlap,
 * and may shift slightly to make space.
 * @param blocks from findText()  @param w,h page size on screen
 * @param cap wanted letter height in screen pixels
 */
export function placeText(blocks, w, h, cap, maxScale = 3) {
  const items = blocks.map(b => {
    const x0 = Math.min(...b.lines.map(l => l[0])) * w, x1 = Math.max(...b.lines.map(l => l[2])) * w;
    const y0 = Math.min(...b.lines.map(l => l[1])) * h, y1 = Math.max(...b.lines.map(l => l[3])) * h;
    const from = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    return { block: b, from, box: { ...from }, scale: 1, want: Math.min(maxScale, cap / (b.cap * w)), stuck: false };
  });
  const nudges = [], steps = [0, -0.12, 0.12, -0.25, 0.25, -0.4, 0.4];
  for (const dx of steps) for (const dy of steps) if (Math.hypot(dx, dy) < 0.45) nudges.push([dx, dy]);
  nudges.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const margin = 3;
  /** Every spot a block may take at a scale, nearest to where it belongs first. */
  const spots = (it, scale) => {
    const bw = it.from.w * scale, bh = it.from.h * scale;
    if (bw > w - 2 * margin || bh > h - 2 * margin) return [];
    const cx = it.from.x + it.from.w / 2, cy = it.from.y + it.from.h / 2;
    return nudges.map(([dx, dy]) => ({
      x: Math.min(w - margin - bw, Math.max(margin, cx - bw / 2 + dx * bw)),
      y: Math.min(h - margin - bh, Math.max(margin, cy - bh / 2 + dy * bh)), w: bw, h: bh,
    }));
  };
  const blockers = (box, ...skip) => items.filter(o => !skip.includes(o) && hits(box, o.box, 4));
  const grow = (it, scale) => {
    const all = spots(it, scale), free = all.find(b => !blockers(b, it).length);
    if (free) { it.box = free; it.scale = scale; return true; }
    // Boxed in: ask one neighbour to shift over.
    for (const box of all) {
      const [o, ...more] = blockers(box, it);
      if (more.length) continue;
      const aside = spots(o, o.scale).find(b => !hits(b, box, 4) && !blockers(b, it, o).length);
      if (aside) { o.box = aside; it.box = box; it.scale = scale; return true; }
    }
    return false;
  };
  for (let grown = true; grown;) {
    grown = false;
    // Smallest lettering goes first, so nothing is left behind unreadable.
    for (const it of [...items].sort((a, b) => a.block.cap * a.scale - b.block.cap * b.scale)) {
      if (it.stuck || it.scale + 0.05 > it.want) continue;
      if (grow(it, it.scale + 0.05)) grown = true; else it.stuck = true;
    }
  }
  return items.filter(it => it.scale >= 1.15);
}

/**
 * Draws the placed blocks on a transparent canvas of w by h.
 * @param pause awaited between blocks, so other work can run
 * @param view the part of the page being shown: {x0, y0, x1, y1}, 0..1
 */
export async function drawText(img, placed, w, h, view, pause) {
  // Sharp, but within what a phone can hold for a very tall panel.
  const k = Math.min(2.5, devicePixelRatio || 1, Math.sqrt(7e6 / (w * h))), canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d'), ox = view.x0 * img.naturalWidth, oy = view.y0 * img.naturalHeight;
  const sx = (view.x1 - view.x0) * img.naturalWidth / w, sy = (view.y1 - view.y0) * img.naturalHeight / h;
  const work = document.createElement('canvas'), wc = work.getContext('2d', { willReadFrequently: true });

  // Rub out all the small lettering first, then letter over it.
  for (const { block, from } of placed) {
    const pad = block.cap * w * 0.16;
    ctx.fillStyle = paper(wc, work, img, from, ox, oy, sx, sy, block.inv);
    for (const [x0, y0, x1, y1] of block.lines) {
      ctx.fillRect((x0 * w - pad) * k, (y0 * h - pad) * k, ((x1 - x0) * w + 2 * pad) * k, ((y1 - y0) * h + 2 * pad) * k);
    }
  }
  for (const { block, from, box, scale } of placed) {
    await pause();
    const outline = Math.max(1.5, block.cap * w * scale * 0.2) * k, m = Math.ceil(outline) + 1;
    work.width = Math.ceil(box.w * k) + 2 * m; work.height = Math.ceil(box.h * k) + 2 * m;
    wc.imageSmoothingQuality = 'high';
    const pad = 1 / sx;
    for (const [x0, y0, x1, y1] of block.lines) {
      const X = x0 * w - pad, Y = y0 * h - pad, LW = (x1 - x0) * w + 2 * pad, LH = (y1 - y0) * h + 2 * pad;
      wc.drawImage(img, ox + X * sx, oy + Y * sy, LW * sx, LH * sy, m + (X - from.x) * scale * k, m + (Y - from.y) * scale * k, LW * scale * k, LH * scale * k);
    }
    // Turn the picture into a crisp stencil: enlarging it first keeps edges smooth.
    const d = wc.getImageData(0, 0, work.width, work.height), p = d.data, tone = block.inv ? 255 : 0;
    for (let i = 0; i < p.length; i += 4) {
      let v = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;
      if (block.inv) v = 255 - v;
      p[i + 3] = Math.round(p[i + 3] * Math.max(0, Math.min(1, (172 - v) / 80)));
      p[i] = p[i + 1] = p[i + 2] = tone;
    }
    wc.putImageData(d, 0, 0);
    const halo = document.createElement('canvas');
    halo.width = work.width; halo.height = work.height;
    const hc = halo.getContext('2d');
    hc.drawImage(work, 0, 0);
    hc.globalCompositeOperation = 'source-in';
    hc.fillStyle = block.inv ? '#000' : '#fff';
    hc.fillRect(0, 0, halo.width, halo.height);
    const X = box.x * k - m, Y = box.y * k - m;
    for (const r of [outline, outline * 0.5]) for (let a = 0; a < 16; a++) {
      ctx.drawImage(halo, X + Math.cos(a * Math.PI / 8) * r, Y + Math.sin(a * Math.PI / 8) * r);
    }
    ctx.drawImage(work, X, Y);
  }
  return canvas;
}

/** The colour behind a block: the average of its lightest (or darkest) pixels. */
function paper(wc, work, img, from, ox, oy, sx, sy, inv) {
  work.width = 48; work.height = 48;
  wc.imageSmoothingEnabled = false;
  wc.drawImage(img, ox + from.x * sx, oy + from.y * sy, from.w * sx, from.h * sy, 0, 0, 48, 48);
  const p = wc.getImageData(0, 0, 48, 48).data, sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < p.length; i += 4) {
    const v = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;
    if (inv ? v > 60 : v < 215) continue;
    n++; for (let c = 0; c < 3; c++) sum[c] += p[i + c];
  }
  return n ? `rgb(${sum.map(s => Math.round(s / n)).join()})` : inv ? '#000' : '#fff';
}
