/**
 * @file 折り目とシワの、折る・戻すの規則（js/book/bookFolds.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookFolds } from '../../js/book/bookFolds.js';

/**
 * 6ページ（紙3枚）の本の、折り目の状態を作り、onChange の回数を数える。
 * @param {import('../../js/book/bookFolds.js').SavedFolds} [saved] 保存してあった状態
 * @returns {{folds: import('../../js/book/bookFolds.js').BookFolds, calls: () => number}}
 *   状態と、onChange が呼ばれた回数を返す関数
 */
function make(saved = { folds: [], creases: [], explained: false }) {
  let count = 0;
  /**
   * 状態が変わったときに呼ばれ、回数を1つ数える。
   * @returns {void}
   */
  const onChange = () => {
    count += 1;
  };
  const folds = createBookFolds(6, saved, onChange);
  /**
   * onChange が呼ばれた回数。
   * @returns {number} 回数
   */
  const calls = () => count;
  return { folds, calls };
}

test('表のページで折った紙は、裏のページから戻せて、シワが残る', () => {
  const { folds, calls } = make();
  assert.deepStrictEqual(folds.toggle(3), { page: 3, folded: true });
  assert.deepStrictEqual(folds.pages, [3]);
  assert.deepStrictEqual(folds.creases, [1]);
  assert.equal(folds.count, 1);
  assert.equal(folds.pageOn(1), 3);
  assert.equal(folds.isCreased(1), true);
  assert.equal(calls(), 1);

  assert.deepStrictEqual(folds.toggle(4), { page: 3, folded: false });
  assert.deepStrictEqual(folds.pages, []);
  assert.deepStrictEqual(folds.creases, [1]);
  assert.equal(folds.count, 0);
  assert.equal(folds.pageOn(1), null);
  assert.equal(folds.isCreased(1), true);
  assert.equal(folds.isCreased(0), false);
  assert.equal(calls(), 2);
});

test('最初と最後のページは折れて、ページと紙の番号は小さい順の凍結した写しになる', () => {
  const { folds } = make();
  assert.deepStrictEqual(folds.toggle(6), { page: 6, folded: true });
  assert.deepStrictEqual(folds.toggle(1), { page: 1, folded: true });
  assert.deepStrictEqual(folds.pages, [1, 6]);
  assert.deepStrictEqual(folds.creases, [0, 2]);
  assert.equal(folds.count, 2);
  assert.ok(Object.isFrozen(folds.pages));
  assert.ok(Object.isFrozen(folds.creases));
});

test('範囲の外のページでは null を返し、何も変わらない', () => {
  const { folds, calls } = make();
  for (const page of [-1, 0, 7, 8, 2.5, Number.NaN]) {
    assert.equal(folds.toggle(page), null, `${page}`);
  }
  assert.deepStrictEqual(folds.pages, []);
  assert.deepStrictEqual(folds.creases, []);
  assert.equal(folds.count, 0);
  assert.equal(calls(), 0);
});

test('explain が true を返すのは1回だけで、onChange もそのときだけ呼ばれる', () => {
  const { folds, calls } = make();
  assert.equal(folds.explained, false);
  assert.equal(folds.explain(), true);
  assert.equal(folds.explained, true);
  assert.equal(calls(), 1);
  assert.equal(folds.explain(), false);
  assert.equal(folds.explained, true);
  assert.equal(calls(), 1);
});

test('保存してあった状態から作れて、作るときは onChange が呼ばれない', () => {
  const { folds, calls } = make({ folds: [5, 2], creases: [2, 0, 1], explained: true });
  assert.equal(calls(), 0);
  assert.deepStrictEqual(folds.pages, [2, 5]);
  assert.deepStrictEqual(folds.creases, [0, 1, 2]);
  assert.equal(folds.count, 2);
  assert.equal(folds.pageOn(0), 2);
  assert.equal(folds.pageOn(1), null);
  assert.equal(folds.pageOn(2), 5);
  assert.equal(folds.explained, true);
  assert.equal(folds.explain(), false);
  assert.equal(calls(), 0);
});

test('渡した保存値は、操作をしても書き換わらない', () => {
  const saved = { folds: [1], creases: [0], explained: false };
  const { folds } = make(saved);
  folds.toggle(2);
  folds.toggle(5);
  folds.explain();
  assert.deepStrictEqual(saved, { folds: [1], creases: [0], explained: false });
});
