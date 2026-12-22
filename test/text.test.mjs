import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findText } from '../docs/text.js';
import { placeText } from '../docs/bigtext.js';
import { Sheet } from './draw.mjs';

/** Rows of separate upright marks, all one height, like capitals. */
function write(s, x, y, letters, rows, ink = 15) {
  return s.fill((px, py) => {
    const cx = (px - x) % 14, row = Math.floor((py - y) / 26), cy = (py - y) % 26;
    if (px < x || py < y || row >= rows || (px - x) / 14 >= letters || cy >= 17) return false;
    return cx < 3 || (cx < 10 && (cy < 3 || (cy > 7 && cy < 11)));
  }, ink);
}

test('finds dark and light lettering, and nothing in busy art', () => {
  const s = new Sheet(1000, 1400).box(30, 700, 970, 1370);
  write(s, 200, 200, 8, 3);
  s.fill((x, y) => x > 500 && x < 900 && y > 100 && y < 500, 5);
  write(s, 600, 200, 9, 4, 250);
  const t = findText(s.noise(4).g, 1000, 1400);
  assert.deepEqual(t.map(b => [b.inv, b.lines.length]).sort(), [[false, 3], [true, 4]]);
  assert.ok(Math.abs(t.find(b => !b.inv).lines[0][0] - 0.2) < 0.005);
});

test('enlarged lettering stays on the page and never overlaps', () => {
  const block = (x, y, w, h) => ({ inv: false, cap: 0.015, lines: [[x, y, x + w, y + h]] });
  const blocks = [block(0.02, 0.02, 0.2, 0.1), block(0.25, 0.03, 0.2, 0.1), block(0.8, 0.5, 0.18, 0.2), block(0.82, 0.72, 0.1, 0.05)];
  const p = placeText(blocks, 390, 560, 12.5);
  assert.equal(p.length, 4);
  p.forEach((a, i) => {
    assert.ok(a.box.x >= 0 && a.box.y >= 0 && a.box.x + a.box.w <= 390 && a.box.y + a.box.h <= 560);
    assert.ok(a.scale > 1.4);
    p.slice(i + 1).forEach(({ box: b }) => assert.ok(a.box.x + a.box.w <= b.x || b.x + b.w <= a.box.x || a.box.y + a.box.h <= b.y || b.y + b.h <= a.box.y));
  });
});
