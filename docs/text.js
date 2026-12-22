// Finds lettering on a page, so it can be drawn bigger when the whole page is shown.
//
// No reading happens here. Letters are small separate marks of much the same
// height, sitting in rows on a flat background; art rarely manages all of that.

export const TEXT_WIDTH = 1000; // width to scale a page to before calling findText()

/**
 * @returns {{inv:boolean, cap:number, lines:number[][]}[]} blocks of lettering.
 *   `inv` is light lettering on dark. `cap` is the letter height as a share of the
 *   page width; `lines` are [x0,y0,x1,y1] boxes, 0..1.
 */
export function findText(gray, W, H) {
  const out = [...scan(gray, W, H, false), ...scan(gray.map(v => 255 - v), W, H, true)];
  return out.map(b => ({
    inv: b.inv, cap: b.cap / W,
    lines: b.lines.map(l => [l.x0 / W, l.y0 / H, (l.x1 + 1) / W, (l.y1 + 1) / H]),
  }));
}

function marks(gray, W, H, max) {
  const seen = new Uint8Array(W * H), out = [], stack = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || gray[s] >= 128) continue;
    let x0 = W, x1 = 0, y0 = H, y1 = 0, n = 0;
    seen[s] = 1; stack.push(s);
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i - x) / W;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = i + dx + dy * W;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[j] || gray[j] >= 128) continue;
        seen[j] = 1; stack.push(j);
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w <= max * 3 && h <= max) out.push({ x0, y0, x1, y1, w, h, n });
  }
  return out;
}

const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

function scan(gray, W, H, inv) {
  const lo = Math.max(6, W * 0.0085), hi = W * 0.042;
  const all = marks(gray, W, H, hi);
  // Letters: tall enough, not a sliver lying down, neither hairline nor blob.
  const letters = all.filter(m => m.h >= lo && m.w <= m.h * 2.6 && m.n / (m.w * m.h) > 0.16 && m.n > m.h * 1.2);

  // Rows: neighbours of like height and level with each other.
  letters.sort((a, b) => a.x0 - b.x0);
  const rows = [];
  for (const m of letters) {
    let best = null, gap = Infinity;
    for (const r of rows) {
      const p = r.at(-1), d = m.x0 - p.x1;
      const over = Math.min(m.y1, p.y1) - Math.max(m.y0, p.y0);
      if (d > Math.max(m.h, p.h) * 1.05 || d < -p.w * 0.5 || over < Math.min(m.h, p.h) * 0.6) continue;
      if (Math.max(m.h, p.h) > Math.min(m.h, p.h) * 1.45) continue;
      if (Math.abs(d) < gap) { gap = Math.abs(d); best = r; }
    }
    if (best) best.push(m); else rows.push([m]);
  }
  const lines = rows.map(r => {
    const cap = median(r.map(m => m.h));
    return {
      r, cap, n: r.length,
      x0: Math.min(...r.map(m => m.x0)), x1: Math.max(...r.map(m => m.x1)),
      y0: Math.min(...r.map(m => m.y0)), y1: Math.max(...r.map(m => m.y1)),
    };
  });

  // Blocks: rows stacked closely, same size, overlapping sideways.
  const parent = lines.map((_, i) => i);
  const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  lines.forEach((a, i) => lines.forEach((b, j) => {
    if (j <= i || Math.max(a.cap, b.cap) > Math.min(a.cap, b.cap) * 1.35) return;
    const c = Math.max(a.cap, b.cap), dy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1), dx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
    if ((dy < c * 0.95 && dx < 0) || (dy < -c * 0.5 && dx < c * 1.3)) parent[root(i)] = root(j);
  }));
  const groups = new Map();
  lines.forEach((l, i) => { const k = root(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l); });

  const out = [];
  for (const g of groups.values()) {
    const ms = g.flatMap(l => l.r), cap = median(ms.map(m => m.h));
    if (ms.length < 4 || !g.some(l => l.n >= 2)) continue;
    const even = ms.filter(m => Math.abs(m.h - cap) <= cap * 0.2).length / ms.length;
    if (even < 0.62) continue;
    // Loose strays (art beside a bubble) don't belong to the block.
    const keep = g.filter(l => l.n >= 2 || g.some(o => o !== l && o.n >= 2 && l.x0 >= o.x0 - cap && l.x1 <= o.x1 + cap));
    for (const l of keep) grow(l, all, cap);
    if (!flat(gray, W, H, keep, cap)) continue;
    keep.sort((a, b) => a.y0 - b.y0);
    out.push({ inv, cap, lines: keep });
  }
  return out;
}

/** Takes in full stops, commas, accents and apostrophes around a row. */
function grow(l, all, cap) {
  for (let pass = 0; pass < 3; pass++) {
    for (const m of all) {
      if (m.h > cap * 1.5 || m.w > cap * 1.6 || m.n < 3) continue;
      if (m.x1 < l.x0 - cap * 0.7 || m.x0 > l.x1 + cap * 0.7) continue;
      if (m.y0 < l.y0 - cap * 0.25 || m.y1 > l.y1 + cap * 0.35) continue;
      l.x0 = Math.min(l.x0, m.x0); l.x1 = Math.max(l.x1, m.x1);
      l.y0 = Math.min(l.y0, m.y0); l.y1 = Math.max(l.y1, m.y1);
    }
  }
}

/** Is the space in and around the rows blank, and are the rows inked like lettering? */
function flat(gray, W, H, lines, cap) {
  let ink = 0, blank = 0, inside = 0, edge = 0, dirty = 0;
  const pad = Math.max(2, Math.round(cap * 0.22));
  for (const l of lines) {
    for (let y = l.y0 - pad; y <= l.y1 + pad; y++) {
      for (let x = l.x0 - pad; x <= l.x1 + pad; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const v = gray[y * W + x];
        if (x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1) {
          inside++;
          if (v < 128) ink++; else if (v > 222) blank++;
        } else if (!lines.some(o => o !== l && x >= o.x0 && x <= o.x1 && y >= o.y0 && y <= o.y1)) {
          edge++;
          if (v < 200) dirty++;
        }
      }
    }
  }
  const share = ink / inside;
  return share > 0.23 && share < 0.62 && blank / (inside - ink) > 0.5 && dirty / edge < 0.09;
}
