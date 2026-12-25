/**
 * @file 扉・項目・巻末の紙の並びと、番号とページ番号の対応（js/data/bookPages.js）を確かめる。
 */

import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { bindBook, pageOfNumber } from '../../js/data/bookPages.js';
import { parseBook } from '../../js/data/bookFormat.js';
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

/** 扉と巻末の紙が付く本のデータに足す項目 */
const OWNED = { ownerLabel: 'この本の持ち主' };

test('ownerLabel のある本は、扉、白、項目、巻末の白2ページになる', () => {
  assert.deepEqual(types(makeBook(2, OWNED)), ['title', 'blank', 'item', 'item', 'blank', 'blank']);
});

test('項目が奇数なら、巻末の紙の前に白が入る', () => {
  assert.deepEqual(
    types(makeBook(3, OWNED)),
    ['title', 'blank', 'item', 'item', 'item', 'blank', 'blank', 'blank'],
  );
});

test('項目が0個でも、扉と巻末の紙は付く', () => {
  assert.deepEqual(types(makeBook(0, OWNED)), ['title', 'blank', 'blank', 'blank']);
});

test('ownerLabel のない本は、項目（奇数なら白）だけになる', () => {
  assert.deepEqual(types(makeBook(2)), ['item', 'item']);
  assert.deepEqual(types(makeBook(3)), ['item', 'item', 'item', 'blank']);
  assert.deepEqual(types(makeBook(0)), []);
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

test('番号に当たるページの1行目はその番号で、偶数・奇数は番号と同じになる', () => {
  for (const overrides of [{}, OWNED]) {
    const bound = bindBook(makeBook(12, overrides), 'あかり');
    for (let number = 1; number <= 12; number += 1) {
      const page = pageOfNumber(bound, number);
      assert.equal(bound.pages[page - 1].lines[0].join('').trim(), toKanjiNumber(number));
      assert.equal(page % 2, number % 2);
      assert.equal(spreadOf(page).right - spreadOf(number).right, page - number);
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

test('項目を持たない本では、番号は渡したまま返る', () => {
  const { book } = parseBook({ id: 'test', pages: [] });
  for (const number of [0, 1, 99, 1.5]) assert.equal(pageOfNumber(book, number), number);
});

test('『消えない火の洞窟』は44ページで、1ページ目が扉、2ページ目と最後の2ページが白になる', () => {
  const url = new URL('../../books/kienai-hi/book.json', import.meta.url);
  const { book, problem } = parseBook(JSON.parse(readFileSync(url, 'utf8')));
  assert.equal(problem, null);
  for (const owner of ['', 'あかり', '山田太郎', 'Alice', '\u{20BB7}野家']) {
    const pages = types(bindBook(book, owner));
    assert.equal(pages.length, 44, `名前: ${owner}`);
    assert.equal(pages[0], 'title');
    assert.equal(pages[1], 'blank');
    assert.deepEqual(pages.slice(-2), ['blank', 'blank']);
    assert.deepEqual(pages.slice(2, -2), Array(40).fill('item'));
  }
});
