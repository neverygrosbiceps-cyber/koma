// Works out chapters from the folders pages came in.

const compare = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;

/** Compares paths folder by folder, so "Chapter 1.5" comes after "Chapter 1". */
export function comparePaths(a, b) {
  const x = a.split('/'), y = b.split('/');
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    // Pages sitting beside folders (a cover, say) come before them.
    const file = (x.length === i + 1) - (y.length === i + 1);
    if (file) return -file;
    const c = compare(x[i], y[i]);
    if (c) return c;
  }
  return x.length - y.length;
}

/** The chapter number in a folder name, or null: "Vol.02 Ch.007 - Title" is 7. */
export function chapterNumber(name) {
  const m = name.match(/(?:^|[^a-z])(?:chapter|chap|ch|c|episode|ep|#)[\s._#-]*(\d+(?:\.\d+)?)(?!\d)/i) || name.match(/第\s*(\d+(?:\.\d+)?)\s*[話话]/);
  if (m) return parseFloat(m[1]);
  const all = name.match(/\d+(?:\.\d+)?/g);
  return all?.length === 1 && !/vol|season|part|extra|special|omake|bonus/i.test(name) ? parseFloat(all[0]) : null;
}

/**
 * @param pages [{name}] with full paths, in any order
 * @returns {{pages:object[], chapters:string[]}} pages in reading order, each given a
 *   `chapter` index; `chapters` is empty when everything sits in one folder.
 */
export function arrange(pages, opening = 'Opening pages') {
  const groups = new Map();
  for (const p of [...pages].sort((a, b) => comparePaths(a.name, b.name))) {
    const dir = p.name.split('/').slice(0, -1).join('/');
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(p);
  }
  if (groups.size < 2) return { pages: [...groups.values()].flat(), chapters: [] };

  // Drop the folders every page shares, such as the series name.
  const dirs = [...groups.keys()].map(d => (d ? d.split('/') : []));
  let shared = 0;
  while (dirs.every(d => d.length > shared && d[shared] === dirs[0][shared])) shared++;
  let list = [...groups.values()].map((pages, i) => {
    const own = dirs[i].slice(shared);
    return { pages, own, number: own.length ? chapterNumber(own.at(-1)) : null };
  });

  // Folder names from mixed sources sort badly; trust the numbers when they're all there.
  const real = list.filter(c => c.own.length), numbers = real.map(c => c.number);
  if (numbers.every(n => n !== null) && new Set(numbers).size === numbers.length) {
    list = [...list.filter(c => !c.own.length), ...real.sort((a, b) => a.number - b.number)];
  }
  const last = list.map(c => c.own.at(-1)), twice = new Set(last.filter((n, i) => last.indexOf(n) !== i));
  return {
    pages: list.flatMap((c, chapter) => c.pages.map(p => ({ ...p, chapter }))),
    chapters: list.map(c => (!c.own.length ? opening : (twice.has(c.own.at(-1)) ? c.own.join(' / ') : c.own.at(-1)).replace(/_/g, ' ').trim())),
  };
}

/** "Chapter 6 → 7" when both have numbers, otherwise the two names. */
export function crossing(from, to, word = 'Chapter') {
  const a = chapterNumber(from), b = chapterNumber(to);
  return a !== null && b !== null && a !== b ? `${word} ${a} → ${b}` : `${from} → ${to}`;
}

/** Index of the chapter holding a page. */
export function chapterAt(chapters, page) {
  let i = 0;
  while (i + 1 < chapters.length && chapters[i + 1].start <= page) i++;
  return i;
}
