/**
 * @file 折り目とシワの、折る・戻すの規則（js/book/bookFolds.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookFolds } from '../../js/book/bookFolds.js';

/** 紙の見せ方 */
const MODES = ['spread', 'single'];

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
  assert.deepStrictEqual(folds.toggle('spread', 3), { page: 3, folded: true });
  assert.deepStrictEqual(folds.pages, [3]);
  assert.deepStrictEqual(folds.creases, [1]);
  assert.equal(folds.count, 1);
  assert.equal(calls(), 1);

  assert.deepStrictEqual(folds.toggle('spread', 4), { page: 3, folded: false });
  assert.deepStrictEqual(folds.pages, []);
  assert.deepStrictEqual(folds.creases, [1]);
  assert.equal(folds.count, 0);
  assert.equal(calls(), 2);
});

test('最初と最後のページは折れて、ページと紙の番号は小さい順の凍結した写しになる', () => {
  const { folds } = make();
  assert.deepStrictEqual(folds.toggle('spread', 6), { page: 6, folded: true });
  assert.deepStrictEqual(folds.toggle('spread', 1), { page: 1, folded: true });
  assert.deepStrictEqual(folds.pages, [1, 6]);
  assert.deepStrictEqual(folds.creases, [0, 2]);
  assert.equal(folds.count, 2);
  assert.ok(Object.isFrozen(folds.pages));
  assert.ok(Object.isFrozen(folds.creases));
});

test('範囲の外のページでは null を返し、何も変わらない', () => {
  const { folds, calls } = make();
  for (const page of [-1, 0, 7, 8, 2.5, Number.NaN]) {
    for (const mode of MODES) {
      assert.equal(folds.toggle(mode, page), null, `${mode} ${page}`);
      assert.equal(folds.faceOf(mode, page), null, `${mode} ${page}`);
    }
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
  assert.equal(folds.explained, true);
  assert.equal(folds.explain(), false);
  assert.equal(calls(), 0);
});

test('渡した保存値は、操作をしても書き換わらない', () => {
  const saved = { folds: [1], creases: [0], explained: false };
  const { folds } = make(saved);
  folds.toggle('spread', 2);
  folds.toggle('spread', 5);
  folds.explain();
  assert.deepStrictEqual(saved, { folds: [1], creases: [0], explained: false });
});

/**
 * 10ページ（扉、項目 1〜4、巻末）の本の折り目の状態を作り、onChange の回数を数える。
 * 片面の項目 2 は、文が 4、絵が 5。前の項目の絵が 3、次の項目の文が 6。
 * @param {number[]} folded 折ってあるページ
 * @param {number[]} [creases] シワのある紙の番号（省くと、折ってあるページの紙）
 * @returns {ReturnType<typeof make>} 状態と、onChange の回数を返す関数
 */
function makeItems(folded, creases = folded.map((page) => Math.floor((page - 1) / 2))) {
  let count = 0;
  const folds = createBookFolds(10, { folds: folded, creases, explained: false }, () => {
    count += 1;
  });
  return { folds, calls: () => count };
}

/** 片面の項目 2 の見え方。toggled は触れた結果、rest は触れたあとの折ったページ */
const SINGLE_CASES = [
  { name: '文', folded: [4], page: 4, flap: true, toggled: [4, false], rest: [] },
  { name: '絵', folded: [5], page: 5, flap: true, toggled: [5, false], rest: [] },
  { name: '文と絵', folded: [4, 5], page: 4, flap: true, toggled: [4, false], rest: [] },
  { name: '前の項目の絵', folded: [3], page: 3, flap: false, toggled: [3, false], rest: [] },
  { name: '前の項目の絵と、この項目の絵', folded: [3, 5], page: 5, flap: true, toggled: [5, false], rest: [] },
  { name: '次の項目の文だけ', folded: [6], page: null, flap: false, toggled: [4, true], rest: [4, 6] },
  { name: 'なし', folded: [], page: null, flap: false, toggled: [4, true], rest: [4] },
];

for (const { name, folded, page, flap, toggled, rest } of SINGLE_CASES) {
  test(`片面の項目で、折ってあるページが「${name}」のときの見え方と、触れたあと`, () => {
    const { folds, calls } = makeItems(folded);
    const face = folds.faceOf('single', 4);
    assert.equal(face.page, page);
    assert.equal(face.flap, flap);
    assert.equal(face.moving, false);
    if (page === null) assert.equal(face.crease, null);
    assert.deepStrictEqual(folds.toggle('single', 4), { page: toggled[0], folded: toggled[1] });
    assert.deepStrictEqual(folds.pages, rest);
    assert.equal(calls(), 1);
  });
}

test('片面のシワは、文の紙を先にし、絵の紙は次の項目の文の側で折られていない間だけ出る', () => {
  // 文の紙は 1、絵の紙は 2
  assert.equal(makeItems([], [1]).folds.faceOf('single', 4).crease, 1);
  assert.equal(makeItems([], [2]).folds.faceOf('single', 4).crease, 2);
  assert.equal(makeItems([], [1, 2]).folds.faceOf('single', 4).crease, 1);
  assert.equal(makeItems([5]).folds.faceOf('single', 4).crease, 2);

  const { folds } = makeItems([6]);
  assert.equal(folds.faceOf('single', 4).crease, null);
  folds.toggle('single', 6);
  assert.equal(folds.faceOf('single', 4).crease, 2);
});

test('片面の扉は、最初の項目の文の側の折り目が欠けて見え、巻末は自分の紙だけが見える', () => {
  const cover = makeItems([2]);
  assert.deepStrictEqual(cover.folds.faceOf('single', 1), { page: 2, flap: false, crease: 0, moving: false });
  assert.deepStrictEqual(cover.folds.toggle('single', 1), { page: 2, folded: false });
  assert.deepStrictEqual(cover.folds.toggle('single', 1), { page: 1, folded: true });

  const end = makeItems([9]);
  assert.deepStrictEqual(end.folds.faceOf('single', 10), { page: 9, flap: false, crease: 4, moving: false });
  assert.deepStrictEqual(end.folds.toggle('single', 10), { page: 9, folded: false });
  assert.deepStrictEqual(end.folds.toggle('single', 10), { page: 10, folded: true });
});

test('見開きは、紙の表と裏のどちらからも戻せて、裏の面は欠けて見える', () => {
  for (const [touched, flap] of [[3, true], [4, false]]) {
    const { folds, calls } = makeItems([3]);
    assert.deepStrictEqual(folds.faceOf('spread', touched), { page: 3, flap, crease: 1, moving: false });
    assert.deepStrictEqual(folds.toggle('spread', touched), { page: 3, folded: false });
    assert.deepStrictEqual(folds.pages, []);
    assert.equal(calls(), 1);
  }
  assert.equal(makeItems([3]).folds.faceOf('spread', 5).page, null);
});

test('動いている角は、面に見えるときだけ、折り目の代わりに答える', () => {
  const { folds, calls } = makeItems([4]);
  assert.deepStrictEqual(folds.faceOf('single', 4, 5), { page: 5, flap: true, crease: 1, moving: true });
  assert.deepStrictEqual(folds.faceOf('single', 4, 3), { page: 3, flap: false, crease: 1, moving: true });
  assert.deepStrictEqual(folds.faceOf('single', 4, 6), { page: 4, flap: true, crease: 1, moving: false });
  assert.deepStrictEqual(folds.faceOf('single', 4, null), { page: 4, flap: true, crease: 1, moving: false });
  assert.equal(calls(), 0);
});
