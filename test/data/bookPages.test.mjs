/**
 * @file 扉・項目・絵・巻末のページの並びと、番号とページ番号の対応（js/data/bookPages.js）を確かめる。
 */

import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { bindBook, firstPage, numberOfItem, pageOfNumber, pageOfTarget } from '../../js/data/bookPages.js';
import { parseBook } from '../../js/data/bookFormat.js';
import { layoutEpilogue } from '../../js/data/itemLayout.js';
import { spreadOf } from '../../js/data/pageOrder.js';
import { toKanjiNumber } from '../../js/core/kanjiCount.js';

/**
 * 作り物の項目を持つ本を作る。
 * @param {number} count 項目の数
 * @param {object} [overrides] 本のデータに足す項目
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeBook(count, overrides = {}) {
  const items = Array.from({ length: count }, (_, i) => ({ id: `item${i}`, text: `本文${i}` }));
  const { book, problem } = parseBook({ id: 'test', title: '作り物', items, ...overrides });
  assert.equal(problem, null);
  return book;
}

/**
 * ページの種類の並びを返す。
 * @param {import('../../js/data/bookFormat.js').Book} book 本
 * @returns {string[]} 種類の並び
 */
function types(book) {
  return book.pages.map((page) => page.type);
}

/**
 * pages を持つ、作り物の本を作る。
 * @param {number} count ページの要素の数
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makePagesBook(count) {
  const pages = Array.from({ length: count }, (_, i) => ({ type: 'text', text: `本文${i}` }));
  const { book, problem } = parseBook({ id: 'test', pages });
  assert.equal(problem, null);
  return book;
}

/** 扉が付き、最後が巻末になる本のデータに足す項目 */
const OWNED = { ownerLabel: 'この本の持ち主' };

test('ownerLabel のある本は、扉、項目ごとの文と絵、巻末の1ページになる', () => {
  for (const count of [1, 2, 3]) {
    const pairs = Array(count).fill(['item', 'picture']).flat();
    assert.deepEqual(types(makeBook(count, OWNED)), ['title', ...pairs, 'blank']);
  }
  assert.equal(makeBook(40, OWNED).pages.length, 82);
});

test('項目が0個でも、扉のある本は、扉と巻末の2ページになる', () => {
  assert.deepEqual(types(makeBook(0, OWNED)), ['title', 'blank']);
});

test('ownerLabel のない本は、白、項目ごとの文と絵、白になり、項目が0個ならページがない', () => {
  for (const count of [1, 2, 3]) {
    const pairs = Array(count).fill(['item', 'picture']).flat();
    assert.deepEqual(types(makeBook(count)), ['blank', ...pairs, 'blank']);
  }
  assert.deepEqual(types(makeBook(0)), []);
});

test('pages の本は、白、要素ごとの中身と白、白になり、要素が0個ならページがない', () => {
  for (const count of [1, 2, 3]) {
    const pairs = Array(count).fill(['text', 'blank']).flat();
    assert.deepEqual(types(makePagesBook(count)), ['blank', ...pairs, 'blank']);
  }
  assert.deepEqual(types(makePagesBook(0)), []);
});

test('絵のページの ID は、前のページの項目の ID と同じになる', () => {
  for (const overrides of [{}, OWNED]) {
    const book = makeBook(5, overrides);
    for (const owner of ['', 'あかり']) {
      const { pages } = bindBook(book, owner);
      pages.forEach((page, i) => {
        if (page.type === 'picture') assert.equal(page.id, pages[i - 1].id);
      });
      assert.equal(pages.filter((page) => page.type === 'picture').length, 5);
    }
  }
});

test('扉のページに、題名、言葉、名前が入る', () => {
  const book = makeBook(2, OWNED);
  const expected = { type: 'title', title: '作り物', ownerLabel: 'この本の持ち主', owner: '' };
  assert.deepEqual(book.pages[0], expected);
  assert.deepEqual(bindBook(book, 'あかり').pages[0], { ...expected, owner: 'あかり' });
  assert.equal(makeBook(2, { ...OWNED, title: undefined }).pages[0].title, null);
});

test('名前を変えて作り直すと pages だけが変わり、元の本は変わらない', () => {
  const book = makeBook(12, OWNED);
  const before = structuredClone(book);
  const bound = bindBook(book, 'あかり');
  assert.deepEqual(book, before);
  assert.notDeepEqual(bound.pages, book.pages);
  assert.deepEqual({ ...bound, pages: book.pages }, book);
});

test('名前が空の作り直しは、読み込んだときのページと同じになる', () => {
  for (const overrides of [{}, OWNED]) {
    const book = makeBook(5, overrides);
    assert.deepEqual(bindBook(book, '').pages, book.pages);
  }
});

test('項目を持たない本は、同じ本をそのまま返す', () => {
  const { book } = parseBook({ id: 'test', pages: [{ type: 'text', text: 'a' }] });
  assert.equal(bindBook(book, 'あかり'), book);
});

test('番号に当たるページは、その番号の文で、見開きの右に来て、左がその絵になる', () => {
  for (const overrides of [{}, OWNED]) {
    const bound = bindBook(makeBook(12, overrides), 'あかり');
    for (let number = 1; number <= 12; number += 1) {
      const page = pageOfNumber(bound, number);
      const { right, left } = spreadOf(page);
      assert.equal(right, page);
      assert.equal(bound.pages[right - 1].lines[0].join('').trim(), toKanjiNumber(number));
      assert.equal(bound.pages[left - 1].type, 'picture');
      assert.equal(bound.pages[left - 1].id, bound.pages[right - 1].id);
    }
  }
});

test('範囲の外の番号は、最初か最後の項目に丸める', () => {
  const book = makeBook(3, OWNED);
  for (const number of [0, -5]) assert.equal(pageOfNumber(book, number), pageOfNumber(book, 1));
  for (const number of [4, 1000]) assert.equal(pageOfNumber(book, number), pageOfNumber(book, 3));
});

test('整数でない番号と、項目が0個の本は null になる', () => {
  for (const number of [1.5, Number.NaN, Number.POSITIVE_INFINITY, '1', undefined, null]) {
    assert.equal(pageOfNumber(makeBook(3, OWNED), number), null);
  }
  assert.equal(pageOfNumber(makeBook(0, OWNED), 1), null);
  assert.equal(pageOfNumber(makeBook(0), 1), null);
});

test('項目を持たない本でも、番号は丸めて中身のページになり、整数でないときは null になる', () => {
  const book = makePagesBook(3);
  for (const number of [1, 2, 3]) {
    assert.deepEqual(book.pages[pageOfNumber(book, number) - 1], { type: 'text', text: `本文${number - 1}` });
  }
  for (const number of [0, -5]) assert.equal(pageOfNumber(book, number), pageOfNumber(book, 1));
  for (const number of [4, 1000]) assert.equal(pageOfNumber(book, number), pageOfNumber(book, 3));
  for (const number of [1.5, Number.NaN, '1', undefined, null]) assert.equal(pageOfNumber(book, number), null);
  assert.equal(pageOfNumber(makePagesBook(0), 1), null);
});

test('初めて開くページは、扉のある本では 1、扉のない本では最初の中身、ページのない本では 1', () => {
  for (const count of [0, 3]) assert.equal(firstPage(makeBook(count, OWNED)), 1);
  for (const book of [makeBook(3), makePagesBook(3)]) {
    assert.equal(firstPage(book), pageOfNumber(book, 1));
    assert.notEqual(book.pages[firstPage(book) - 1].type, 'blank');
  }
  for (const book of [makeBook(0), makePagesBook(0)]) assert.equal(firstPage(book), 1);
});

test('『消えない火の洞窟』は82ページで、1ページ目が扉、項目の文と絵が40組続き、最後が一言のページになる', () => {
  const url = new URL('../../books/kienai-hi/book.json', import.meta.url);
  const { book, problem } = parseBook(JSON.parse(readFileSync(url, 'utf8')));
  assert.equal(problem, null);
  for (const owner of ['', 'あかり', '山田太郎', 'Alice', '\u{20BB7}野家']) {
    const pages = types(bindBook(book, owner));
    assert.equal(pages.length, 82, `名前: ${owner}`);
    assert.equal(pages[0], 'title');
    assert.equal(pages.at(-1), 'epilogue');
    assert.deepEqual(pages.slice(1, -1), Array(40).fill(['item', 'picture']).flat());
  }
});

test('選択肢の行き先の項目の ID は、どの名前の並びでも、その項目のページ番号になる', () => {
  for (const overrides of [{}, OWNED]) {
    const book = makeBook(12, overrides);
    for (const owner of ['', 'あかり', '山田太郎', 'Alice']) {
      const bound = bindBook(book, owner);
      for (const { id } of book.items) {
        assert.equal(bound.pages[pageOfTarget(bound, id) - 1].id, id, `名前: ${owner}`);
      }
    }
  }
});

test('巻末への行き先は、扉のある本でもない本でも、最後のページになる', () => {
  const owned = bindBook(makeBook(3, OWNED), 'あかり');
  assert.equal(pageOfTarget(owned, '巻末'), owned.pages.length);
  assert.equal(owned.pages.at(-1).type, 'blank');
  for (const count of [2, 3]) {
    const bound = bindBook(makeBook(count), '');
    assert.equal(pageOfTarget(bound, '巻末'), bound.pages.length);
  }
});

test('知らない ID と、項目が0個の本の項目の ID は null になる', () => {
  for (const overrides of [{}, OWNED]) {
    assert.equal(pageOfTarget(makeBook(3, overrides), 'unknown'), null);
    assert.equal(pageOfTarget(makeBook(0, overrides), 'item0'), null);
  }
});

test('項目が0個でも扉のある本では、巻末は最後のページになる', () => {
  assert.equal(pageOfTarget(makeBook(0, OWNED), '巻末'), 2);
});

test('ページのない本は、項目の ID でも巻末でも null になる', () => {
  const { book } = parseBook({ id: 'test', pages: [] });
  for (const empty of [makeBook(0), book]) {
    for (const to of ['item0', '巻末']) assert.equal(pageOfTarget(empty, to), null);
  }
});

test('『消えない火の洞窟』は、選択肢だけをたどって、結末と巻末へ進め、死亡から戻れる', () => {
  const url = new URL('../../books/kienai-hi/book.json', import.meta.url);
  const { book, problem } = parseBook(JSON.parse(readFileSync(url, 'utf8')));
  assert.equal(problem, null);
  for (const owner of ['', 'あかり', '山田太郎', 'Alice', '\u{20BB7}野家']) {
    const bound = bindBook(book, owner);
    /**
     * ページの選択肢を1回選んで着くページ番号を返す。
     * @param {number} page ページ番号
     * @returns {number[]} 行き先のページ番号の並び（選択肢のないページは空）
     */
    const nextPages = (page) =>
      (bound.pages[page - 1].choices ?? []).map((choice) => pageOfTarget(bound, choice.to));
    const reached = new Set([pageOfTarget(bound, 'start')]);
    // Set は、たどっている間に足した値も順に回る。
    for (const page of reached) {
      for (const next of nextPages(page)) reached.add(next);
    }
    for (const id of ['endA', 'endB']) {
      const page = pageOfTarget(bound, id);
      assert.ok(reached.has(page), `${id} に着かない（名前: ${owner}）`);
      assert.ok(nextPages(page).includes(bound.pages.length), `${id} から巻末へ行けない（名前: ${owner}）`);
    }
    const death = pageOfTarget(bound, 'death');
    assert.ok(reached.has(death), `death に着かない（名前: ${owner}）`);
    assert.ok(nextPages(death).includes(pageOfTarget(bound, 'start')), `death から戻れない（名前: ${owner}）`);
  }
});

/** 作り物の巻末の一言 */
const EPILOGUES = { kept: '守った人への一言', broken: '破った人への\n一言' };

test('一言のある本の最後のページは、一言の行を持つページになる', () => {
  const book = makeBook(3, { ...OWNED, epilogue: EPILOGUES });
  assert.deepEqual(types(book).slice(-2), ['picture', 'epilogue']);
  const expected = { kept: layoutEpilogue(EPILOGUES.kept), broken: layoutEpilogue(EPILOGUES.broken) };
  assert.deepEqual(book.pages.at(-1).epilogue, expected);
  assert.deepEqual(bindBook(book, 'あかり').pages.at(-1).epilogue, expected);
  assert.equal(pageOfTarget(book, '巻末'), book.pages.length);
});

test('一言が片方だけの本は、書いた種類の行だけを持つ', () => {
  for (const [kind, text] of Object.entries(EPILOGUES)) {
    const book = makeBook(2, { ...OWNED, epilogue: { [kind]: text } });
    assert.deepEqual(book.pages.at(-1), { type: 'epilogue', epilogue: { [kind]: layoutEpilogue(text) } });
  }
});

test('持ち主の欄のない本の並びは、一言があっても変わらない', () => {
  for (const count of [0, 2, 3]) {
    assert.deepEqual(makeBook(count, { epilogue: EPILOGUES }).pages, makeBook(count).pages);
  }
});

test('ページ数と、最後より前の並びは、一言の有無で変わらない', () => {
  for (const count of [0, 2, 3, 12]) {
    for (const owner of ['', 'あかり']) {
      const plain = bindBook(makeBook(count, OWNED), owner);
      const written = bindBook(makeBook(count, { ...OWNED, epilogue: EPILOGUES }), owner);
      assert.equal(written.pages.length, plain.pages.length);
      assert.deepEqual(written.pages.slice(0, -1), plain.pages.slice(0, -1));
    }
  }
});

test('項目の番号は、どの名前の並びでも、その番号のページの項目と合う', () => {
  for (const overrides of [{}, OWNED]) {
    const book = makeBook(12, overrides);
    for (const owner of ['', 'あかり', '山田太郎', 'Alice']) {
      const bound = bindBook(book, owner);
      for (const { id } of book.items) {
        const page = pageOfNumber(bound, numberOfItem(bound, id));
        assert.equal(bound.pages[page - 1].id, id, `名前: ${owner}`);
      }
    }
  }
});

test('ない ID と、項目のない本の項目の番号は null になる', () => {
  assert.equal(numberOfItem(makeBook(3, OWNED), 'unknown'), null);
  assert.equal(numberOfItem(makeBook(0, OWNED), 'item0'), null);
  const { book } = parseBook({ id: 'test', pages: [] });
  assert.equal(numberOfItem(book, 'item0'), null);
});

test('絵は、文と絵の両方のページに付く。名前を引けない項目は、絵のない項目になる', () => {
  const picture = { seed: 1, strokes: [{ kind: 'line', points: [0, 0, 1, 1] }] };
  const items = [
    { id: 'a', text: '本文', page: 1, picture: 'village' },
    { id: 'b', text: '本文', picture: 'toString' },
    { id: 'c', text: '本文' },
  ];
  const book = makeBook(0, { ...OWNED, items, pictures: { village: picture } });
  for (const bound of [book, bindBook(book, 'たろう')]) {
    const pages = bound.pages.filter((page) => page.id !== undefined);
    assert.equal(pages.length, 6);
    for (const page of pages) {
      if (page.id === 'a') assert.deepEqual(page.picture, picture);
      else assert.equal(Object.hasOwn(page, 'picture'), false);
    }
  }
});

test('アイテムは、引いた絵を付けて文と絵の両方のページに付く。絵を引けないアイテムは入らない', () => {
  const picture = { seed: 1, strokes: [{ kind: 'line', points: [0, 0, 1, 1] }] };
  const items = [
    { id: 'a', text: '本文', things: [{ name: '鍵', picture: 'key' }, { name: '石', picture: 'none' }, { name: '縄', picture: 'key' }] },
    { id: 'b', text: '本文', things: [{ name: '石', picture: 'toString' }] },
    { id: 'c', text: '本文' },
  ];
  const sheet = { belongings: ['袋'] };
  const book = makeBook(0, { ...OWNED, items, sheet, pictures: { key: picture } });
  const expected = [{ name: '鍵', picture }, { name: '縄', picture }];
  for (const bound of [book, bindBook(book, 'たろう')]) {
    const pages = bound.pages.filter((page) => page.id !== undefined);
    assert.equal(pages.length, 6);
    for (const page of pages) {
      if (page.id === 'a') assert.deepStrictEqual(page.things, expected);
      else assert.equal(Object.hasOwn(page, 'things'), false);
      assert.equal(Object.hasOwn(page, 'picture'), false);
    }
  }
});

test('絵が1つもない本では、アイテムはページに付かない', () => {
  const items = [{ id: 'a', text: '本文', things: [{ name: '鍵', picture: 'key' }] }];
  const book = makeBook(0, { items, sheet: { belongings: ['袋'] } });
  assert.equal(book.pages.some((page) => Object.hasOwn(page, 'things')), false);
});
