import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pack } from '../docs/layout.js';

const phone = { vw: 390, vh: 844 }, side = { vw: 844, vh: 390 };
const groups = s => s.map(g => g.items.map(x => x.i));

test('panels stay in order and fit the screen', () => {
  const ratios = [1.1, 0.9, 2.2, 0.6, 1.5, 0.3, 3];
  for (const v of [phone, side]) {
    const s = pack(ratios, v);
    assert.deepEqual(groups(s).flat(), [0, 1, 2, 3, 4, 5, 6]);
    for (const g of s) {
      const along = g.items.reduce((n, x) => n + (g.row ? x.w : x.h), 0) + 8 * (g.items.length - 1);
      assert.ok(along <= (g.row ? v.vw : v.vh) + 0.01);
      assert.ok(g.items.every(x => x.w <= v.vw + 0.01 && x.h <= v.vh + 0.01));
      g.items.forEach(x => assert.ok(Math.abs(x.w / x.h - ratios[x.i]) < 1e-6));
    }
  }
});
test('two squarish panels share an upright screen', () => assert.deepEqual(groups(pack([1, 1, 1, 1], phone)), [[0, 1], [2, 3]]));
test('the panel limit is respected', () => assert.ok(pack([3, 3, 3, 3], { ...phone, max: 1 }).every(g => g.items.length === 1)));
test('scrolling sideways fills the width with every row, short of three screens tall', () => {
  const s = pack([1, 0.5, 0.5, 3, 0.4], { ...side, scroll: true });
  assert.deepEqual(groups(s), [[0, 1, 2], [3], [4]]);
  assert.equal(s[2].height, 3 * side.vh);
  for (const g of s.slice(0, 2)) assert.ok(Math.abs(g.items.reduce((n, x) => n + x.w, 0) + 8 * (g.items.length - 1) - 844) < 0.01);
});
test('scrolling upright gives every panel the full width', () => assert.ok(pack([0.3, 2], { ...phone, scroll: true }).every(g => g.items[0].w === 390)));

test('sideways, a tall panel shares its row even when zoomed out, and is never endless alone', () => {
  const o = { vw: 700, vh: 400, gap: 8, scroll: true };
  assert.equal(pack([0.55, 1.4], o).length, 1);
  assert.ok(pack([0.3], o)[0].height <= 1200);
});
