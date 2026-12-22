import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detect, bounds } from '../docs/panels.js';
import { Sheet } from './draw.mjs';

const run = s => detect(s.g, s.W, s.H);
/** Centre of each found panel, matched to the names of the expected boxes. */
function order(s, expected, res = run(s), idx = res.panels.map((_, i) => i)) {
  return idx.map(i => {
    const b = bounds(res.panels[i].poly), x = (b.x0 + b.x1) / 2 * s.W, y = (b.y0 + b.y1) / 2 * s.H;
    return Object.entries(expected).find(([, e]) => Math.abs(e[0] - x) < 15 && Math.abs(e[1] - y) < 15)?.[0] ?? `?${x | 0},${y | 0}`;
  }).join('');
}

test('six panels read right to left, top to bottom', () => {
  const s = new Sheet();
  s.box(30, 30, 290, 280); s.box(302, 30, 570, 280, 'blank');
  s.box(30, 296, 200, 560, 'blank'); s.box(212, 296, 570, 560);
  s.box(30, 576, 340, 820); s.box(352, 576, 570, 820);
  s.noise();
  const e = { a: [436, 155], b: [160, 155], c: [391, 428], d: [115, 428], e: [461, 698], f: [185, 698] };
  const r = run(s);
  assert.equal(order(s, e, r), 'abcdef');
  assert.equal(order(s, e, r, r.ltr), 'badcfe');
});

test('tall right panel is read before the stack beside it', () => {
  const s = new Sheet().box(30, 30, 330, 400).box(30, 414, 330, 820).box(342, 30, 570, 820).noise();
  assert.equal(order(s, { a: [456, 425], b: [180, 215], c: [180, 617] }), 'abc');
});

test('slanted gutters are followed', () => {
  const s = new Sheet();
  s.panel([[30, 30], [570, 30], [570, 230], [30, 330]]);
  s.panel([[30, 344], [250, 303], [310, 820], [30, 820]], 'blank');
  s.panel([[262, 301], [570, 244], [570, 820], [322, 820]]);
  s.noise();
  const r = run(s);
  assert.equal(r.panels.length, 3);
  assert.equal(order(s, { a: [300, 180], b: [416, 532], c: [170, 561] }, r), 'abc');
  // The cut really is slanted, not a bounding box.
  const low = side => Math.max(...r.panels[0].poly.filter(p => side(p[0] * s.W)).map(p => p[1] * s.H));
  assert.ok(Math.abs(low(x => x > 560) - 232) < 5);
  assert.ok(Math.abs(low(x => x < 60) - 330) < 5);
});

test('a bubble across the gutter goes whole to the panel holding most of it', () => {
  const s = new Sheet().box(30, 30, 570, 400).box(30, 414, 570, 820).bubble(200, 380, 70, 60).noise();
  const r = run(s);
  assert.equal(r.panels.length, 2);
  assert.equal(r.panels[0].tabs.length, 1);
  assert.equal(r.panels[1].tabs.length, 0);
  const b = bounds(r.panels[0].tabs[0]);
  assert.ok(b.y1 * s.H > 438 && b.y1 * s.H < 450);
});

test('art breaking through the gutter keeps the panels together', () => {
  const s = new Sheet().box(30, 30, 570, 400).box(30, 414, 570, 820);
  s.fill((x, y) => x > 220 && x < 380 && y > 330 && y < 500, () => 60 + s.rnd() * 60);
  assert.equal(run(s).panels.length, 1);
});

test('one big picture stays whole', () => {
  const s = new Sheet(); s.box(0, 0, 599, 859);
  assert.deepEqual(run(s).panels[0].poly, [[0, 0], [1, 0], [1, 1], [0, 1]]);
});

test('a mostly white panel is not cut inside', () => {
  const s = new Sheet().box(30, 30, 570, 820, 'blank').noise();
  assert.equal(run(s).panels.length, 1);
});

test('a real double spread stays whole', () => {
  const s = new Sheet(1100, 780); s.box(0, 0, 1099, 500).box(0, 514, 500, 779).box(514, 514, 1099, 779);
  const r = run(s);
  assert.equal(r.kind, 'spread'); assert.equal(r.panels.length, 1);
});

test('two pages scanned as one image are read right page first', () => {
  const s = new Sheet(1100, 780);
  for (const x of [0, 550]) s.box(x + 30, 30, x + 520, 380).box(x + 30, 394, x + 520, 750);
  s.noise();
  assert.equal(order(s, { a: [825, 205], b: [825, 572], c: [275, 205], d: [275, 572] }), 'abcd');
});

test('four-panel strips read down each column', () => {
  const s = new Sheet(), e = {};
  [[330, 'abcd'], [60, 'efgh']].forEach(([x, names]) => [...names].forEach((n, i) => {
    s.box(x, 40 + i * 198, x + 210, 40 + i * 198 + 186); e[n] = [x + 105, 133 + i * 198];
  }));
  assert.equal(order(s.noise(), e), 'abcdefgh');
});

test('black gutters work, and page numbers are ignored', () => {
  const dark = new Sheet().box(30, 30, 570, 400, 'blank').box(30, 414, 570, 820, 'blank');
  dark.g = dark.g.map(v => (v === 250 ? 0 : v)); // paper black, panels white
  assert.equal(run(dark).panels.length, 2);
  const s = new Sheet().box(30, 30, 570, 400).box(30, 414, 570, 810);
  s.fill((x, y) => x > 290 && x < 310 && y > 830 && y < 840, 0);
  assert.equal(run(s).panels.length, 2);
});

test('yellowed paper', () => {
  const s = new Sheet(600, 860, 205).box(30, 30, 570, 400).box(30, 414, 570, 820).noise();
  assert.equal(run(s).panels.length, 2);
});

test('blank and text-only pages stay whole', () => {
  assert.equal(run(new Sheet()).panels.length, 1);
  const s = new Sheet().fill((x, y) => x > 80 && x < 520 && y > 100 && y < 700 && y % 24 < 11 && x % 8 < 4, 10);
  assert.equal(run(s).panels.length, 1);
});

test('webtoon strips break only on flat rows', () => {
  const s = new Sheet(320, 3000);
  for (let y = 20; y < 2900; y += 600) s.box(10, y, 310, y + 540);
  const r = run(s);
  assert.equal(r.kind, 'strip');
  assert.equal(r.panels.length, 5);
});
