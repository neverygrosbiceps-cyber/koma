import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.localStorage = { getItem: () => null };
const { perch } = await import('../docs/hold.js');

for (const [w, h] of [[402, 874], [874, 402], [375, 667], [320, 568]]) test(`the magnifier stays on a ${w} by ${h} screen and clear of the finger`, () => {
  const r = Math.min(w, h) * 0.37;
  let hidden = 0, spots = 0;
  for (let x = 0; x <= w; x += 10) for (let y = 0; y <= h; y += 10) {
    const p = perch(x, y, r, w, h);
    assert.ok(p.x - r >= 7.9 && p.x + r <= w - 7.9 && p.y - r >= 7.9 && p.y + r <= h - 7.9);
    spots++; if (Math.hypot(p.x - x, p.y - y) < r) hidden++;
  }
  assert.equal(hidden, 0, `${hidden} of ${spots}`);
});
test('the magnifier does not flicker between sides', () => {
  let p = perch(200, 500, 148, 402, 874), hops = 0;
  assert.equal(p.side, 'above');
  for (let i = 0; i < 100; i++) { const q = perch(200, 338 + (i % 2), 148, 402, 874, p.side); if (q.side !== p.side) hops++; p = q; }
  assert.ok(hops <= 1);
});
