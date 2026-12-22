// Decides which panels share a phone screen, and how big each one is.

/**
 * @param ratios width/height of each panel, in reading order
 * @param o {vw, vh, gap, max, scroll} viewport, spacing, most panels per screen,
 *   and whether the reader scrolls vertically (heights may then run long)
 * @returns {{row:boolean, height:number, items:{i:number,w:number,h:number}[]}[]}
 *   Upright phones stack panels; sideways phones put them side by side. When
 *   scrolling, every row fills the full width.
 */
export function pack(ratios, { vw, vh, gap = 8, max = 3, scroll = false }) {
  const row = vw > vh;
  if (scroll && !row) {
    return ratios.map((r, i) => ({ row, height: vw / r, items: [{ i, w: vw, h: vw / r }] }));
  }
  if (scroll) return fullRows(ratios, vw, vh, gap);
  const room = row ? vw : vh;
  // Length each panel takes along the packing direction when it fills the other one.
  const full = ratios.map(r => (row ? vh * r : vw / r));
  const n = ratios.length, best = new Array(n + 1).fill(Infinity), from = new Array(n + 1).fill(0);
  best[0] = 0;
  for (let end = 1; end <= n; end++) {
    let sum = 0;
    for (let start = end - 1; start >= 0 && end - start <= max; start--) {
      sum += full[start];
      const free = room - gap * (end - start - 1), scale = free / sum;
      // Shrinking a group a little to fit is fine; shrinking it a lot defeats the point.
      if (end - start > 1 && scale < 0.85) break;
      const waste = scale >= 1 ? 1 - 1 / scale : (end - start > 1 ? 1 - scale : 0);
      const cost = best[start] + 0.25 + waste * waste;
      if (cost < best[end]) { best[end] = cost; from[end] = start; }
    }
  }
  const screens = [];
  for (let end = n; end > 0; end = from[end]) {
    const idx = [];
    for (let i = from[end]; i < end; i++) idx.push(i);
    const sum = idx.reduce((s, i) => s + full[i], 0);
    const scale = Math.min(1, (room - gap * (idx.length - 1)) / sum);
    const items = idx.map(i => {
      const along = full[i] * scale, across = (row ? vh : vw) * scale;
      return row ? { i, w: along, h: across } : { i, w: across, h: along };
    });
    screens.unshift({ row, items, height: Math.max(...items.map(x => x.h)) });
  }
  return screens;
}

/** Sideways scrolling: a panel fills the width. One too tall for that shares it with
    its neighbour, as long as the pair stays close to the screen's height; with no
    neighbour to share with, it is narrowed so it never runs past three screens. */
function fullRows(ratios, vw, vh, gap) {
  const rows = [], tall = 2.3 * vh;
  for (let i = 0; i < ratios.length;) {
    const idx = [i];
    let sum = ratios[i++];
    while (i < ratios.length && vw / Math.min(sum, ratios[i]) > tall && vw / (sum + ratios[i]) >= 0.75 * vh) { sum += ratios[i]; idx.push(i++); }
    const h = Math.min((vw - gap * (idx.length - 1)) / sum, 3 * vh);
    rows.push({ row: true, height: h, items: idx.map(k => ({ i: k, w: h * ratios[k], h })) });
  }
  return rows;
}
