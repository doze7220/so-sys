/**
 * @file 項目の並びをページの並びにする規則（js/data/itemPages.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { toItemPages } from '../../js/data/itemPages.js';

/** 文のある選択肢で b へ行く項目 */
const FIRST = { id: 'a', text: 'あ', choices: [{ to: 'b', text: 'いく' }], marks: [] };

/** 文を省いた選択肢で a へ行く項目 */
const SECOND = { id: 'b', text: '', choices: [{ to: 'a', text: null }], marks: [] };

/**
 * ページの行を、行ごとの文字列にする。
 * @param {{lines: string[][]}} page ページ
 * @returns {string[]} 行の文字列の並び
 */
function textLines(page) {
  return page.lines.map((line) => line.join(''));
}

/**
 * 先頭の項目だけが、指定の字数の文で自分へ戻る選択肢を持つ、項目の並びを作る。
 * @param {number} count 項目の数
 * @param {number} length 選択肢の文の字数
 * @returns {object[]} 項目の並び
 */
function makeItems(count, length) {
  return Array.from({ length: count }, (_, i) => ({
    id: `item${i}`,
    text: '',
    choices: i === 0 ? [{ to: 'item0', text: 'あ'.repeat(length) }] : [],
    marks: [],
  }));
}

test('並びの順にページになり、番号が 1 から付き、選択肢に行き先の番号が出る', () => {
  const pages = toItemPages([FIRST, SECOND]);
  assert.deepEqual(pages.map((page) => page.type), ['item', 'item']);
  assert.deepEqual(textLines(pages[0]), ['　　一', 'あ', '', `　　いく${'　'.repeat(25)}二へ`]);
  assert.deepEqual(textLines(pages[1]), ['　　二', '', `${'　'.repeat(27)}一へ進め`]);
});

test('並びを変えると番号が変わり、行の数は変わらない', () => {
  const pages = toItemPages([SECOND, FIRST]);
  assert.deepEqual(textLines(pages[0]), ['　　一', '', `${'　'.repeat(27)}二へ進め`]);
  assert.deepEqual(textLines(pages[1]), ['　　二', 'あ', '', `　　いく${'　'.repeat(25)}一へ`]);
});

test('最後の項目にも、並びの位置の番号が付く', () => {
  const pages = toItemPages(makeItems(11, 1));
  assert.equal(pages.length, 11);
  assert.deepEqual(textLines(pages[9]), ['　　十']);
  assert.deepEqual(textLines(pages[10]), ['　　十一']);
});

test('行き先の番号が1行に入るかは、本の番号の最も長い字数で決まる', () => {
  const oneLine = `　　${'あ'.repeat(26)}　一へ`;
  assert.deepEqual(textLines(toItemPages(makeItems(10, 26))[0]), ['　　一', '', oneLine]);
  assert.deepEqual(
    textLines(toItemPages(makeItems(11, 26))[0]),
    ['　　一', '', `　　${'あ'.repeat(26)}`, `${'　'.repeat(29)}一へ`],
  );
  assert.deepEqual(
    textLines(toItemPages(makeItems(11, 25))[0]),
    ['　　一', '', `　　${'あ'.repeat(25)}　　一へ`],
  );
});

test('ページは項目の ID と、選択肢の行き先と行の範囲を持つ', () => {
  const pages = toItemPages([SECOND, FIRST]);
  assert.deepEqual(pages.map((page) => page.id), ['b', 'a']);
  assert.deepEqual(pages.map((page) => page.choices), [
    [{ to: 'a', first: 2, end: 3 }],
    [{ to: 'b', first: 3, end: 4 }],
  ]);
});

test('ページは見出しを番号の行に持ち、見出しの行の数を持つ', () => {
  const pages = toItemPages([{ ...FIRST, heading: '門の前' }, SECOND]);
  assert.equal(textLines(pages[0])[0], '　　一　門の前');
  assert.deepEqual(pages.map((page) => page.headingLines), [1, 1]);
});

test('空の並びは、ページがない', () => {
  assert.deepEqual(toItemPages([]), []);
});

test('要る持ち物は、ある選択肢の行の範囲にだけ付き、行は変わらない', () => {
  const choices = [{ to: 'a', text: 'いく', uses: ['鍵', '縄'] }, { to: 'a', text: 'もどる' }];
  const plain = choices.map(({ to, text }) => ({ to, text }));
  const [page] = toItemPages([{ ...FIRST, choices }]);
  const [before] = toItemPages([{ ...FIRST, choices: plain }]);
  assert.deepEqual(page.lines, before.lines);
  assert.deepStrictEqual(page.choices, [{ ...before.choices[0], uses: ['鍵', '縄'] }, before.choices[1]]);
  assert.deepEqual(Object.keys(before.choices[1]).sort(), ['end', 'first', 'to']);
});

test('得な道の印は、ある選択肢の行の範囲にだけ付き、行は変わらない', () => {
  const choices = [{ to: 'a', text: 'いく', uses: ['鍵'], good: true }, { to: 'a', text: 'もどる' }];
  const plain = choices.map(({ to, text }) => ({ to, text }));
  const [page] = toItemPages([{ ...FIRST, choices }]);
  const [before] = toItemPages([{ ...FIRST, choices: plain }]);
  assert.deepEqual(page.lines, before.lines);
  assert.deepStrictEqual(page.choices, [{ ...before.choices[0], uses: ['鍵'], good: true }, before.choices[1]]);
});
