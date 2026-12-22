// Finds the panels on a manga page.
//
// A page is cut recursively along its gutters: straight, possibly slanted, lines
// that cross a region without touching any ink and that have a panel border next
// to them. Horizontal cuts are tried first and read top to bottom; vertical cuts
// read right to left (or left to right). When no trustworthy gutter exists the
// region is left whole, so art is never sliced on a guess.
//
// Bump VERSION when results change, so saved books get cut again.
export const VERSION = 2;

const MAX_SLANT = 0.42;

/** Width to scale an image to before calling detect(). */
export function workingWidth(w, h) {
  if (h / w > 2.4) return Math.min(w, 320);
  return Math.min(w, w / h > 1.15 ? 1500 : 840);
}

/**
 * @param gray Uint8Array of W*H luminance values
 * @returns {{kind:'page'|'spread'|'strip', panels:{poly:number[][], tabs:number[][][]}[], ltr:number[]}}
 *   Panels in right-to-left reading order, coordinates 0..1. `ltr` lists the same
 *   panels' indexes in left-to-right order. `tabs` are speech bubbles that stick
 *   out of the panel and belong with it.
 */
export function detect(gray, W, H) {
  if (H / W > 2.4) return whole('strip', cutStrip(gray, W, H));
  const wide = W / H > 1.15;
  let page = new Page(gray, W, H);
  let tree = wide ? page.cutSpread() : page.cutPage(page.full());
  if (!wide && !tree.kids && page.darkEdges()) {
    page = new Page(gray.map(v => 255 - v), W, H);
    tree = page.cutPage(page.full());
  }
  if (!tree || !tree.kids) {
    // One picture: show the original, margins and all.
    return whole(wide ? 'spread' : 'page', [rect(0, 0, 1, 1)]);
  }
  const rtl = flatten(tree, true), ltr = flatten(tree, false);
  page.giveBubbles(rtl);
  const norm = poly => poly.map(([x, y]) => [clamp01(x / W), clamp01(y / H)]);
  return {
    kind: 'page',
    panels: rtl.map(l => ({ poly: norm(inset(l.poly, 1)), tabs: l.tabs.map(norm) })),
    ltr: ltr.map(l => rtl.indexOf(l)),
  };
}

const whole = (kind, polys) => ({
  kind, panels: polys.map(poly => ({ poly, tabs: [] })), ltr: polys.map((_, i) => i),
});
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const clamp01 = v => Math.max(0, Math.min(1, v));

function flatten(node, rtl) {
  if (!node.kids) return [node];
  const kids = node.vertical && rtl ? [...node.kids].reverse() : node.kids;
  return kids.flatMap(k => flatten(k, rtl));
}

function area(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return Math.abs(a) / 2;
}

export function bounds(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

/** Part of convex polygon p where f(point) <= 0; f must be linear. */
function clip(p, f) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], fa = f(a), fb = f(b);
    if (fa <= 0) out.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) {
      const k = fa / (fa - fb);
      out.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]);
    }
  }
  return out;
}

/** Shrinks a convex polygon a touch, so no sliver of gutter shows at its edges. */
function inset(p, by) {
  const c = bounds(p), cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
  let out = p;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length], len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.5) continue;
    const side = q => ((x1 - x0) * (q[1] - y0) - (y1 - y0) * (q[0] - x0)) / len;
    const inward = Math.sign(side([cx, cy]));
    out = clip(out, q => by - inward * side(q));
  }
  return out.length > 2 ? out : p;
}

function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const h = [];
    for (const p of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...half(pts), ...half([...pts].reverse())];
}

/** x range of a convex polygon at height y, or null. */
function span(p, y) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length];
    if ((y < y0 && y < y1) || (y > y0 && y > y1)) continue;
    if (y0 === y1) { lo = Math.min(lo, x0, x1); hi = Math.max(hi, x0, x1); continue; }
    const x = x0 + (y - y0) / (y1 - y0) * (x1 - x0);
    if (x < lo) lo = x; if (x > hi) hi = x;
  }
  return hi >= lo ? [lo, hi] : null;
}

class Page {
  constructor(gray, W, H) {
    this.W = W; this.H = H; this.gray = gray;
    // Paper colour: the commonest bright shade (old scans are often yellowed).
    const hist = new Uint32Array(256);
    for (const v of gray) hist[v]++;
    let paper = 255, best = -1;
    for (let v = 170; v < 256; v++) {
      const n = hist[v - 1] + hist[v] + (hist[v + 1] || 0);
      if (n >= best) { best = n; paper = v; }
    }
    const limit = paper - 42;
    this.ink = new Uint8Array(W * H);
    for (let i = 0; i < gray.length; i++) this.ink[i] = gray[i] < limit ? 1 : 0;
    this.bubbles = [];
    this.minGutter = Math.max(2, Math.round(0.0028 * Math.min(W, H)));
  }

  full() { return rect(0, 0, this.W - 1, this.H - 1); }

  darkEdges() {
    const { W, H, gray } = this, m = Math.max(2, Math.round(W * 0.012));
    let dark = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (y >= m && y < H - m && x >= m && x < W - m) { x = W - m - 1; continue; }
      n++; if (gray[y * W + x] < 70) dark++;
    }
    return dark / n > 0.6;
  }

  /**
   * A family of parallel lines over a region. `vertical` lines run top to bottom.
   * Works in (a, t): a runs along the line, t across; t = b - slant * (a - mid).
   */
  lines(poly, vertical, slant) {
    const { W, H } = this;
    const mid = (vertical ? H : W) / 2;
    const sheared = poly.map(([x, y]) => {
      const a = vertical ? y : x, b = vertical ? x : y;
      return [a, b - slant * (a - mid)];
    });
    const bb = bounds(sheared);
    // Where each line enters and leaves the region.
    const t0 = Math.ceil(bb.y0), t1 = Math.floor(bb.y1), lo = new Float32Array(Math.max(0, t1 - t0 + 1)).fill(1e9), hi = new Float32Array(lo.length).fill(-1e9);
    sheared.forEach(([a0, b0], i) => {
      const [a1, b1] = sheared[(i + 1) % sheared.length], top = Math.min(b0, b1), bottom = Math.max(b0, b1);
      for (let t = Math.max(t0, Math.ceil(top)); t <= Math.min(t1, bottom); t++) {
        const k = t - t0, a = b0 === b1 ? a0 : a0 + (t - b0) / (b1 - b0) * (a1 - a0), z = b0 === b1 ? a1 : a;
        if (a < lo[k]) lo[k] = a; if (z < lo[k]) lo[k] = z;
        if (a > hi[k]) hi[k] = a; if (z > hi[k]) hi[k] = z;
      }
    });
    for (let i = 0; i < lo.length; i++) { lo[i] = Math.ceil(lo[i] - 1e-3); hi[i] = Math.floor(hi[i] + 1e-3); }
    return {
      vertical, slant, mid, lo, hi,
      sa: vertical ? W : 1, sb: vertical ? 1 : W, B: vertical ? W : H,
      t0, t1,
      offset: p => (vertical ? p[0] - slant * (p[1] - mid) : p[1] - slant * (p[0] - mid)),
    };
  }

  range(L, t) {
    const k = t - L.t0;
    return k < 0 || k >= L.lo.length || L.hi[k] < L.lo[k] ? null : [L.lo[k], L.hi[k]];
  }

  inkAt(L, a, t) {
    const b = Math.round(t + L.slant * (a - L.mid));
    return b < 0 || b >= L.B ? 0 : this.ink[a * L.sa + b * L.sb];
  }

  /**
   * For every pixel, how far the nearest ink is (counting diagonals as one).
   * A line can jump that far without looking, which makes blank paper cheap.
   */
  get clear() {
    if (this.clearMap) return this.clearMap;
    const { W, H, ink } = this, d = new Uint8Array(W * H);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      if (ink[i]) continue;
      let v = 254;
      if (x) v = Math.min(v, d[i - 1]);
      if (y) { v = Math.min(v, d[i - W]); if (x) v = Math.min(v, d[i - W - 1]); if (x < W - 1) v = Math.min(v, d[i - W + 1]); }
      d[i] = v + 1;
    }
    for (let y = H - 1, i = W * H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--, i--) {
      let v = d[i] - 1;
      if (v <= 0) continue;
      if (x < W - 1) v = Math.min(v, d[i + 1]);
      if (y < H - 1) { v = Math.min(v, d[i + W]); if (x) v = Math.min(v, d[i + W - 1]); if (x < W - 1) v = Math.min(v, d[i + W + 1]); }
      d[i] = v + 1;
    }
    return (this.clearMap = d);
  }

  /**
   * No ink, apart from the odd speck away from the ends. `core` checks only the
   * middle half, which stays clean even when the slant is slightly off.
   */
  isClean(L, t, core = false) {
    const k = t - L.t0;
    if (k < 0 || k >= L.lo.length || L.hi[k] < L.lo[k]) return true;
    let a0 = L.lo[k], a1 = L.hi[k];
    if (core) { const q = (a1 - a0) >> 2; a0 += q; a1 -= q; }
    const n = a1 - a0 + 1, allowed = Math.floor(n * 0.003), end = core ? 0 : Math.ceil(n * 0.015);
    const clear = this.clear, { sa, sb, B, slant } = L, base = t - slant * L.mid + 0.5;
    let dirty = 0;
    for (let a = a0; a <= a1;) {
      const b = Math.floor(base + slant * a);
      if (b < 0 || b >= B) { a++; continue; }
      const free = clear[a * sa + b * sb];
      if (free) { a += free; continue; }
      if (++dirty > allowed || a - a0 < end || a1 - a < end) return false;
      a++;
    }
    return true;
  }

  /** Share of the line covered by unbroken strokes; lettering is too choppy to count. */
  strokeShare(L, t) {
    const r = this.range(L, t);
    if (!r || r[1] <= r[0]) return 0;
    let n = 0, run = 0;
    for (let a = r[0]; a <= r[1] + 1; a++) {
      if (a <= r[1] && this.inkAt(L, a, t)) { run++; continue; }
      if (run >= 12) n += run;
      run = 0;
    }
    return n / (r[1] - r[0] + 1);
  }

  /** How strongly the line's neighbours look like a panel border. */
  borderBeside(L, t, dir) {
    let best = 0;
    for (let d = 1; d <= 5; d++) best = Math.max(best, this.strokeShare(L, t + d * dir));
    return best;
  }

  bigEnough(poly) {
    if (poly.length < 3) return false;
    const b = bounds(poly);
    return area(poly) > 0.012 * this.W * this.H
      && b.x1 - b.x0 > 0.06 * this.W && b.y1 - b.y0 > 0.04 * this.H;
  }

  split(poly, L, t0, t1) {
    return [clip(poly, p => L.offset(p) - t0), clip(poly, p => t1 - L.offset(p))];
  }

  /** Slant spacing that moves a line's ends by about `px`; short lines need fewer. */
  slantStep(poly, vertical, px, least) {
    const b = bounds(poly), length = vertical ? b.y1 - b.y0 : b.x1 - b.x0;
    return Math.min(0.04, Math.max(least, px / length));
  }

  /**
   * Best clean gutter across the region in one direction, or null. Coarse slants
   * find where a gutter might be; fine ones then thread it, however thin.
   */
  findCut(poly, vertical) {
    let best = null;
    const step = this.slantStep(poly, vertical, 4, 0.004), k = Math.ceil(MAX_SLANT / step);
    for (let i = -k; i <= k; i++) {
      const L = this.lines(poly, vertical, i * step);
      let fine = null;
      for (let t = L.t0; t <= L.t1; t++) {
        if (!this.isClean(L, t, true)) continue;
        const from = t;
        while (t < L.t1 && this.isClean(L, t + 1, true)) t++;
        fine ||= [L, ...[-0.4, -0.2, 0.2, 0.4].map(f => this.lines(poly, vertical, L.slant + f * step))];
        best = this.thread(poly, vertical, fine, from - 3, t + 3, best);
      }
    }
    return best;
  }

  /** Looks for true gutters at a few close slants, between two line positions. */
  thread(poly, vertical, fine, from, to, best) {
    for (const L of fine) {
      const lo = Math.max(L.t0, from), hi = Math.min(L.t1, to);
      for (let t = lo; t <= hi; t++) {
        if (!this.isClean(L, t)) continue;
        const t0 = t;
        while (t < L.t1 && this.isClean(L, t + 1)) t++;
        const t1 = t, width = t1 - t0 + 1;
        if (t0 <= L.t0 || t1 >= L.t1 || width < this.minGutter) continue;
        const score = Math.min(width, 24) - Math.abs(L.slant) * 15;
        if (best && score <= best.score) continue;
        const a = this.borderBeside(L, t0, -1), b = this.borderBeside(L, t1, 1);
        // A hairline gap needs a clear border on both sides to count.
        const sure = width < this.minGutter + 2 ? Math.min(a, b) >= 0.55 : Math.max(a, b) >= 0.5 || Math.min(a, b) >= 0.33;
        if (!sure) continue;
        const kids = this.split(poly, L, t0, t1).map(p => this.trim(p));
        if (kids.every(p => this.bigEnough(p))) best = { score, kids, vertical };
      }
    }
    return best;
  }

  /** Shaves blank margins off all four sides. */
  trim(poly) {
    for (const vertical of [false, true]) {
      for (const dir of [1, -1]) {
        if (poly.length < 3) return poly;
        const L = this.lines(poly, vertical, 0);
        let t = dir > 0 ? L.t0 : L.t1;
        const from = t;
        while (t >= L.t0 && t <= L.t1 && this.isClean(L, t)) t += dir;
        if (t !== from) poly = clip(poly, dir > 0 ? p => t - L.offset(p) : p => L.offset(p) - t);
      }
    }
    return poly;
  }

  /** Drops a page number or running title sitting in the top or bottom margin. */
  dropPageNumber(poly) {
    for (const dir of [1, -1]) {
      const L = this.lines(poly, false, 0), from = dir > 0 ? L.t0 : L.t1;
      let lo = Infinity, hi = -Infinity;
      for (let d = 0; d < 0.04 * this.H; d++) {
        const t = from + d * dir;
        if (d > 2 && this.isClean(L, t)) {
          if (hi - lo < 0.25 * this.W) {
            poly = this.trim(clip(poly, dir > 0 ? p => t - L.offset(p) : p => L.offset(p) - t));
          }
          break;
        }
        const r = this.range(L, t);
        if (!r) continue;
        for (let a = r[0]; a <= r[1]; a++) if (this.inkAt(L, a, t)) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
      }
    }
    return poly;
  }

  cutPage(poly) {
    poly = this.trim(poly);
    if (poly.length < 3 || area(poly) < 0.05 * this.W * this.H) return { poly, tabs: [] };
    poly = this.dropPageNumber(poly);
    return this.fourKoma(poly) || this.cut(poly, 0);
  }

  /** Two columns of four or more equal strips read down each column, not across. */
  fourKoma(poly) {
    const v = this.findCut(poly, true);
    if (!v || !this.findCut(poly, false)) return null;
    const kids = v.kids.map(k => this.cut(k, 1));
    const ok = kids.every((k, i) => {
      const leaves = flatten(k, true), col = bounds(v.kids[i]);
      const hs = leaves.map(l => bounds(l.poly)).filter(b => b.x1 - b.x0 > 0.85 * (col.x1 - col.x0)).map(b => b.y1 - b.y0);
      return hs.length === leaves.length && hs.length >= 4 && Math.min(...hs) > 0.6 * Math.max(...hs);
    });
    if (!ok) { this.bubbles = []; return null; }
    return { vertical: true, kids };
  }

  /** A wide image is two pages if a blank strip runs down its middle; else a real spread. */
  cutSpread() {
    const { W, H } = this, L = this.lines(this.full(), true, 0);
    let run = 0, best = null;
    for (let t = Math.round(W * 0.45); t <= W * 0.55; t++) {
      run = this.isClean(L, t) ? run + 1 : 0;
      if (run >= this.minGutter && (!best || run > best.run)) best = { run, t: t - (run >> 1) };
    }
    if (!best) return null;
    const kids = [rect(0, 0, best.t, H - 1), rect(best.t, 0, W - 1, H - 1)].map(p => this.cutPage(p));
    return { vertical: true, kids: kids.filter(k => k.kids || area(k.poly) > 0.02 * W * H) };
  }

  cut(poly, depth) {
    const leaf = { poly, tabs: [] };
    if (depth > 12) return leaf;
    const c = this.findCut(poly, false) || this.findCut(poly, true)
      || this.cutPastBubbles(poly, false) || this.cutPastBubbles(poly, true);
    if (!c) return leaf;
    return { vertical: c.vertical, kids: c.kids.map(k => this.cut(k, depth + 1)) };
  }

  /**
   * A gutter blocked only by closed speech bubbles still counts. The bubbles are
   * lifted off the page, the gutter is cut, and each bubble is later handed whole
   * to the panel that holds most of it.
   */
  cutPastBubbles(poly, vertical) {
    const found = [], step = this.slantStep(poly, vertical, 9, 0.02), k = Math.round(MAX_SLANT / step);
    for (let i = -k; i <= k; i++) {
      const L = this.lines(poly, vertical, i * step);
      for (let t = L.t0 + 8; t < L.t1 - 8; t += 2) {
        const s = this.blockage(L, t);
        if (s) found.push({ ...s, L, t, score: s.score - Math.abs(L.slant) * 0.2 });
      }
    }
    found.sort((a, b) => b.score - a.score);
    const tried = [];
    for (const c of found) {
      if (tried.length >= 5) break;
      if (tried.some(o => Math.abs(o.t - c.t) < 6 && Math.abs(o.L.slant - c.L.slant) < 0.06)) continue;
      tried.push(c);
      const bubbles = this.closedBubbles(c);
      if (!bubbles.length) continue;
      const saved = this.ink.slice(), savedClear = this.clear.slice();
      bubbles.forEach(b => this.erase(b));
      const cut = this.findCut(poly, vertical);
      if (cut) { this.bubbles.push(...bubbles); return cut; }
      this.ink = saved; this.clearMap = savedClear;
    }
    return null;
  }

  /** Is this line a bordered gutter except for one stretch in the way? */
  blockage(L, t) {
    const r = this.range(L, t);
    if (!r) return null;
    const [a0, a1] = r, n = a1 - a0 + 1, end = Math.ceil(n * 0.04), most = n * 0.14;
    if (n < 0.15 * (L.vertical ? this.H : this.W)) return null;
    let first = -1, last = -1, dirty = 0;
    const clear = this.clear;
    for (let a = a0; a <= a1; a++) {
      const b = Math.round(t + L.slant * (a - L.mid));
      if (b < 0 || b >= L.B) continue;
      const free = clear[a * L.sa + b * L.sb];
      if (free) { a += free - 1; continue; }
      if (a - a0 < end || a1 - a < end || ++dirty > most) return null;
      if (first < 0) first = a;
      last = a;
    }
    if (dirty < 2 || last - first > 0.6 * n) return null;
    const side = dir => {
      let best = 0;
      for (let d = 1; d <= 14; d++) {
        let hit = 0, all = 0;
        for (let a = a0; a <= a1; a += 5) {
          if (a >= first - 4 && a <= last + 4) continue;
          all++; hit += this.inkAt(L, a, t + d * dir);
        }
        best = Math.max(best, hit / all);
      }
      return best;
    };
    const up = side(-1);
    if (up < 0.6) return null;
    const down = side(1);
    if (down < 0.6) return null;
    return { first, last, score: Math.min(up, down) - (last - first) / n * 0.3 };
  }

  /** White areas crossing the line that are sealed off by their own outline. */
  closedBubbles({ L, t, first, last }) {
    const { W, H, ink } = this, seen = new Uint8Array(W * H), out = [];
    const at = a => a * L.sa + Math.round(t + L.slant * (a - L.mid)) * L.sb;
    const outside = new Set();
    for (let a = first - 8; a <= last + 8; a++) if (a < first || a > last) outside.add(at(a));
    const limit = 0.1 * W * H;
    for (let a = first; a <= last; a++) {
      const seed = at(a);
      if (ink[seed] || seen[seed]) continue;
      const stack = [seed], pts = [];
      let sealed = true;
      seen[seed] = 1;
      while (stack.length) {
        const i = stack.pop(), x = i % W, y = (i - x) / W;
        pts.push(i);
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || outside.has(i) || pts.length > limit) { sealed = false; break; }
        for (const j of [i - 1, i + 1, i - W, i + W]) if (!ink[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
      if (!sealed) continue;
      const h = hull(pts.map(i => [i % W, Math.floor(i / W)]));
      if (h.length < 3) continue;
      const b = bounds(h);
      if (Math.min(b.x1 - b.x0, b.y1 - b.y0) < 0.025 * H) continue;
      // Take in the outline too.
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      out.push(h.map(([x, y]) => {
        const d = Math.hypot(x - cx, y - cy) || 1;
        return [x + (x - cx) / d * 4, y + (y - cy) / d * 4];
      }));
    }
    return out;
  }

  eachRow(poly, fn) {
    const b = bounds(poly);
    for (let y = Math.max(0, Math.ceil(b.y0)); y <= Math.min(this.H - 1, b.y1); y++) {
      const s = span(poly, y);
      if (s) fn(y, Math.max(0, Math.ceil(s[0])), Math.min(this.W - 1, Math.floor(s[1])));
    }
  }

  erase(poly) {
    this.eachRow(poly, (y, x0, x1) => {
      this.ink.fill(0, y * this.W + x0, y * this.W + x1 + 1);
      // Distances may now be too short, which is safe; only the ink itself must go.
      for (let i = y * this.W + x0; i <= y * this.W + x1; i++) this.clear[i] ||= 1;
    });
  }

  giveBubbles(leaves) {
    for (const b of this.bubbles) {
      let owner = null, most = 0, total = 0;
      this.eachRow(b, (_, x0, x1) => { total += Math.max(0, x1 - x0 + 1); });
      for (const leaf of leaves) {
        let n = 0;
        this.eachRow(b, (y, x0, x1) => {
          const s = span(leaf.poly, y);
          if (s) n += Math.max(0, Math.min(x1, s[1]) - Math.max(x0, s[0]) + 1);
        });
        if (n > most) { most = n; owner = leaf; }
      }
      if (owner && most < 0.98 * total) owner.tabs.push(b);
    }
  }
}

/** Long webtoon strips: break only at rows of a single flat colour. */
function cutStrip(gray, W, H) {
  const out = [];
  let top = 0, run = 0;
  for (let y = 0; y < H; y++) {
    let lo = 255, hi = 0;
    for (let i = y * W; i < (y + 1) * W; i++) { if (gray[i] < lo) lo = gray[i]; if (gray[i] > hi) hi = gray[i]; }
    run = hi - lo < 14 ? run + 1 : 0;
    if (run >= 6 && y - top > W * 0.6 && H - y > W * 0.3) {
      out.push(rect(0, top / H, 1, (y - 3) / H));
      top = y - 3; run = 0;
    }
  }
  out.push(rect(0, top / H, 1, 1));
  return out;
}
