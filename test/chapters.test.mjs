import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, crossing, chapterNumber, chapterAt } from '../docs/chapters.js';

const pages = names => names.map(name => ({ name }));
const flat = r => r.pages.map(p => p.name);

test('folders become chapters in number order, whatever wraps them', () => {
  const r = arrange(pages(['Blue Lock/Chapter 10/1.jpg', 'Blue Lock/Chapter 2/10.jpg', 'Blue Lock/Chapter 2/9.jpg', 'Blue Lock/Chapter 1.5/1.jpg', 'Blue Lock/Chapter 1/1.jpg']));
  assert.deepEqual(r.chapters, ['Chapter 1', 'Chapter 1.5', 'Chapter 2', 'Chapter 10']);
  assert.deepEqual(flat(r), ['Blue Lock/Chapter 1/1.jpg', 'Blue Lock/Chapter 1.5/1.jpg', 'Blue Lock/Chapter 2/9.jpg', 'Blue Lock/Chapter 2/10.jpg', 'Blue Lock/Chapter 10/1.jpg']);
  assert.deepEqual(r.pages.map(p => p.chapter), [0, 1, 2, 2, 3]);
});
test('one folder means no chapters', () => assert.deepEqual(arrange(pages(['a/2.jpg', 'a/1.jpg'])).chapters, []));
test('loose pages come first; names without numbers still work', () => {
  assert.deepEqual(arrange(pages(['The end/1.jpg', 'Beginning/1.jpg', 'cover.jpg'])).chapters, ['Opening pages', 'Beginning', 'The end']);
});
test('numbers beat messy names, and repeats are told apart by volume', () => {
  assert.deepEqual(arrange(pages(['[Zed] Vol.1 Ch.1/a.jpg', '[Abe] Vol.1 Ch.2/a.jpg'])).chapters, ['[Zed] Vol.1 Ch.1', '[Abe] Vol.1 Ch.2']);
  assert.deepEqual(arrange(pages(['Vol 2/Chapter 1/a.jpg', 'Vol 1/Chapter 1/a.jpg'])).chapters, ['Vol 1 / Chapter 1', 'Vol 2 / Chapter 1']);
});
test('chapter numbers and the crossing label', () => {
  assert.equal(chapterNumber('Vol.02 Ch.007 - 11 Players'), 7);
  assert.equal(chapterNumber('006'), 6);
  assert.equal(chapterNumber('Volume 3'), null);
  assert.equal(chapterNumber('第12話'), 12);
  assert.equal(crossing('Chapter 6', 'Ch_007'), 'Chapter 6 → 7');
  assert.equal(crossing('Chapter 6', 'Epilogue'), 'Chapter 6 → Epilogue');
});
test('finds the chapter of a page', () => {
  const c = [{ start: 0 }, { start: 5 }, { start: 9 }];
  assert.deepEqual([0, 4, 5, 8, 9, 40].map(p => chapterAt(c, p)), [0, 0, 1, 1, 2, 2]);
});
