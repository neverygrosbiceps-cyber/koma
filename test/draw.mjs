// A tiny rasteriser for drawing pretend manga pages in tests.
export class Sheet {
  constructor(W = 600, H = 860, paper = 250) {
    this.W = W; this.H = H; this.g = new Uint8Array(W * H).fill(paper); this.seed = 7;
  }
  rnd() { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return this.seed / 0x7fffffff; }
  fill(test, colour) {
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (test(x, y)) this.g[y * this.W + x] = typeof colour === 'function' ? colour(x, y) : colour;
    return this;
  }
  static edgeDist(p, x, y) { // >0 inside a clockwise convex polygon
    let d = Infinity;
    for (let i = 0; i < p.length; i++) {
      const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length];
      d = Math.min(d, ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / Math.hypot(x1 - x0, y1 - y0));
    }
    return d;
  }
  /** Bordered panel; art: 'tone' (busy) or 'blank' (white with a figure). */
  panel(p, art = 'tone', border = 3) {
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length;
    return this.fill((x, y) => Sheet.edgeDist(p, x, y) >= 0, (x, y) => {
      if (Sheet.edgeDist(p, x, y) < border) return 15;
      if (Math.hypot(x - cx, y - cy) < 28) return 30;
      return art === 'tone' ? 120 + this.rnd() * 120 : 252;
    });
  }
  box(x0, y0, x1, y1, art) { return this.panel([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], art); }
  bubble(cx, cy, rx, ry) {
    const r = (x, y) => Math.hypot((x - cx) / rx, (y - cy) / ry);
    this.fill((x, y) => r(x, y) <= 1, 252);
    this.fill((x, y) => { const v = r(x, y); return v <= 1 && v > 1 - 3 / Math.min(rx, ry); }, 10);
    return this.fill((x, y) => r(x, y) < 0.55 && x % 9 < 4 && y % 7 < 5, 20); // lettering
  }
  noise(n = 8) { for (let i = 0; i < this.g.length; i++) this.g[i] = Math.max(0, Math.min(255, this.g[i] + (this.rnd() - 0.5) * 2 * n)); return this; }
  invert() { this.g = this.g.map(v => 255 - v); return this; }
}
