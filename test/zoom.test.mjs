import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.localStorage = { getItem: () => null };
const { settle } = await import('../docs/zoom.js');
const { _words } = await import('../docs/i18n.js');

const size = { w: 390, h: 5000, vw: 390, vh: 844 };
test('letting go of a zoom stays inside the page', () => {
  assert.deepEqual(settle({ z: 0.7, left: -50, top: 100 }, size).z, 1);
  assert.equal(settle({ z: 0.7, left: -50, top: 100 }, size).left, 0);
  const far = settle({ z: 2, left: 900, top: 99999 }, size);
  assert.equal(far.left, 390); assert.equal(far.top, 10000 - 844);
  assert.deepEqual(settle({ z: 2, left: 100, top: 700 }, size), { z: 2, left: 100, top: 700 });
  assert.equal(settle({ z: 9, left: 0, top: 0 }, size).z, 5);
});
test('every phrase exists in every language with the same blanks', () => {
  for (const [key, row] of Object.entries(_words)) {
    assert.equal(row.length, 6, key);
    const blanks = s => (s.match(/\{\w+\}/g) || []).sort().join();
    row.forEach(s => { assert.ok(s, key); assert.equal(blanks(s), blanks(row[0]), key); });
  }
});
