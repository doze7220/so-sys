/**
 * @file 紙の番号、表と裏のページ、左右に積まれた枚数の規則（js/book/sheetOrder.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spreadOf } from '../../js/data/pageOrder.js';
import {
  FRONT_COVER,
  FRONT_TURNED,
  backCover,
  backTurned,
  boardOf,
  bundleFaces,
  floatSheets,
  maxTurned,
  openSheets,
  pageOfTurned,
  pagesPerSheet,
  paperOf,
  sheetFaces,
  stepTurned,
  totalSheets,
  turnableSheets,
  turnedSheets,
} from '../../js/book/sheetOrder.js';

/** 紙の見せ方 */
const MODES = ['spread', 'single'];

/** 確かめる本のページ数 */
const PAGE_COUNTS = [0, 2, 40, 400];

/**
 * すべての紙の見せ方とページ数の組で、確かめる処理を呼ぶ。
 * @param {(mode: 'spread' | 'single', pageCount: number) => void} check 確かめる処理
 * @returns {void}
 */
function eachBook(check) {
  for (const mode of MODES) {
    for (const pageCount of PAGE_COUNTS) check(mode, pageCount);
  }
}

test('紙の総数は、見開きではページ数の半分、片面ではページ数になる', () => {
  for (const pageCount of PAGE_COUNTS) {
    assert.equal(totalSheets('spread', pageCount), pageCount / 2);
    assert.equal(totalSheets('single', pageCount), pageCount);
  }
});

test('めくっていないとき、左右に積まれた枚数の合計は紙の総数になる', () => {
  eachBook((mode, pageCount) => {
    const total = totalSheets(mode, pageCount);
    for (let turned = FRONT_TURNED; turned <= backTurned(mode, pageCount); turned += 1) {
      const { stacks } = openSheets(mode, pageCount, turned, turned);
      assert.equal(stacks.left + stacks.right, total, `${mode} ${pageCount} ${turned}`);
      assert.ok(stacks.left >= 0 && stacks.right >= 0);
    }
  });
});

test('紙が浮いているとき、左右の枚数と浮いている紙の合計は紙の総数になる（板は数えない）', () => {
  eachBook((mode, pageCount) => {
    const total = totalSheets(mode, pageCount);
    const last = backTurned(mode, pageCount);
    // 大きい本は、両端と中ほどだけを確かめる
    const marks = [...new Set([-1, 0, 1, 2, Math.floor(last / 2), last - 2, last - 1, last])]
      .filter((mark) => mark >= FRONT_TURNED && mark <= last);
    for (const first of marks) {
      for (const end of marks) {
        if (end <= first) continue;
        const { stacks } = openSheets(mode, pageCount, first, end);
        const floating = Math.max(0, Math.min(end, total) - Math.max(first, 0));
        assert.equal(stacks.left + stacks.right + floating, total, `${mode} ${pageCount} ${first}-${end}`);
      }
    }
  });
});

test('表紙と裏表紙の板は、左右の枚数に数えない', () => {
  assert.deepStrictEqual(openSheets('spread', 40, -1, 0).stacks, { left: 20, right: 0 });
  assert.deepStrictEqual(openSheets('spread', 40, 20, 21).stacks, { left: 0, right: 20 });
  assert.deepStrictEqual(openSheets('single', 40, -1, 0).stacks, { left: 40, right: 0 });
});

test('めくり終えた枚数と読んでいるページは、行き来できる', () => {
  // 表紙の裏の見開きでは1ページ目を読んでいることにする。片面の0ページ目は、めくっていない扱い
  assert.equal(pageOfTurned('spread', 0), 1);
  assert.equal(turnedSheets('single', 0), 0);
  eachBook((mode, pageCount) => {
    for (let turned = 0; turned <= maxTurned(mode, pageCount); turned += 1) {
      assert.equal(turnedSheets(mode, pageOfTurned(mode, turned)), turned);
    }
    for (let page = 1; page <= pageCount; page += 1) {
      const opened = pageOfTurned(mode, turnedSheets(mode, page));
      if (mode === 'single') assert.equal(opened, page);
      else assert.deepStrictEqual(spreadOf(opened), spreadOf(page));
    }
  });
});

test('めくり終えた枚数の上限は、見開きではページ数の半分、片面ではページ数より1少なく、ページのない本では0になる', () => {
  const expected = [
    ['spread', 0, 0],
    ['spread', 2, 1],
    ['spread', 40, 20],
    ['spread', 400, 200],
    ['single', 0, 0],
    ['single', 2, 1],
    ['single', 40, 39],
    ['single', 400, 399],
  ];
  for (const [mode, pageCount, max] of expected) {
    assert.equal(maxTurned(mode, pageCount), max, `${mode} ${pageCount}`);
  }
});

test('めくれる枚数は、その向きの端までの枚数になる', () => {
  // 紙の見せ方、ページ数、めくり終えた枚数、進む向きの枚数、戻る向きの枚数
  const expected = [
    ['spread', 0, 0, 0, 0],
    ['spread', 2, 0, 1, 0],
    ['spread', 2, 1, 0, 1],
    ['spread', 40, 0, 20, 0],
    ['spread', 40, 3, 17, 3],
    ['spread', 40, 20, 0, 20],
    ['spread', 400, 0, 200, 0],
    ['spread', 400, 150, 50, 150],
    ['spread', 400, 200, 0, 200],
    ['single', 0, 0, 0, 0],
    ['single', 2, 0, 1, 0],
    ['single', 2, 1, 0, 1],
    ['single', 40, 0, 39, 0],
    ['single', 40, 3, 36, 3],
    ['single', 40, 39, 0, 39],
    ['single', 400, 0, 399, 0],
    ['single', 400, 150, 249, 150],
    ['single', 400, 399, 0, 399],
  ];
  for (const [mode, pageCount, turned, forward, backward] of expected) {
    assert.equal(turnableSheets(mode, pageCount, turned, 1), forward, `${mode} ${pageCount} ${turned} +1`);
    assert.equal(turnableSheets(mode, pageCount, turned, -1), backward, `${mode} ${pageCount} ${turned} -1`);
  }
});

test('1つめくると隣の枚数になり、端の先へは越えずに null を返す', () => {
  eachBook((mode, pageCount) => {
    const back = backTurned(mode, pageCount);
    assert.equal(stepTurned(mode, pageCount, FRONT_TURNED, -1), null);
    assert.equal(stepTurned(mode, pageCount, back, 1), null);
    if (pageCount === 0) return;
    for (let turned = FRONT_TURNED; turned < back; turned += 1) {
      assert.equal(stepTurned(mode, pageCount, turned, 1), turned + 1);
      assert.equal(stepTurned(mode, pageCount, turned + 1, -1), turned);
    }
  });
});

test('ページのない本は、表紙と裏表紙の間を直接移る', () => {
  for (const mode of MODES) {
    const back = backTurned(mode, 0);
    assert.equal(stepTurned(mode, 0, FRONT_TURNED, 1), back);
    assert.equal(stepTurned(mode, 0, back, -1), FRONT_TURNED);
  }
});

test('紙の番号は、表と裏のページで同じになる', () => {
  for (const pageCount of PAGE_COUNTS) {
    for (let page = 1; page <= pageCount; page += 2) {
      assert.equal(paperOf(pageCount, page), (page - 1) / 2);
      assert.equal(paperOf(pageCount, page + 1), (page - 1) / 2);
    }
  }
});

test('範囲の外と整数でないページには、紙の番号がなく null になる', () => {
  for (const pageCount of PAGE_COUNTS) {
    for (const page of [-1, 0, pageCount + 1, pageCount + 2, 1.5, Number.NaN]) {
      assert.equal(paperOf(pageCount, page), null, `${pageCount} ${page}`);
    }
  }
});

test('動く範囲に含まれる板は、表紙、裏表紙、両方、なしの4つになる', () => {
  for (const mode of MODES) {
    const back = backTurned(mode, 40);
    assert.equal(boardOf(mode, 40, -1, 0), 'front');
    assert.equal(boardOf(mode, 40, back - 1, back), 'back');
    assert.equal(boardOf(mode, 40, -1, back), 'both');
    assert.equal(boardOf(mode, 40, 0, 1), null);
    assert.equal(boardOf(mode, 0, -1, backTurned(mode, 0)), 'both');
  }
});

test('見開きの紙は、表が奇数ページ、裏が偶数ページになる', () => {
  assert.deepStrictEqual(sheetFaces('spread', 40, 0), { front: 1, back: 2 });
  assert.deepStrictEqual(sheetFaces('spread', 40, 19), { front: 39, back: 40 });
});

test('見開きの板は、表紙と表紙の裏、裏表紙の裏と裏表紙になる', () => {
  assert.deepStrictEqual(sheetFaces('spread', 40, -1), { front: FRONT_COVER, back: 0 });
  assert.deepStrictEqual(sheetFaces('spread', 40, 20), { front: 41, back: backCover(40) });
});

test('片面の紙は裏が無地で、表紙の裏は見返し、最後の紙の裏は裏表紙になる', () => {
  assert.deepStrictEqual(sheetFaces('single', 40, -1), { front: FRONT_COVER, back: 0 });
  assert.deepStrictEqual(sheetFaces('single', 40, 0), { front: 1, back: null });
  assert.deepStrictEqual(sheetFaces('single', 40, 38), { front: 39, back: null });
  assert.deepStrictEqual(sheetFaces('single', 40, 39), { front: 40, back: backCover(40) });
});

test('ページのない本の片面の板は、表が表紙、裏が裏表紙になる', () => {
  assert.deepStrictEqual(sheetFaces('single', 0, -1), { front: FRONT_COVER, back: backCover(0) });
});

test('束の表は最初の紙の表、束の裏は最後の紙の裏になる', () => {
  assert.deepStrictEqual(bundleFaces('spread', 40, 2, 5), { front: 5, back: 10 });
  assert.deepStrictEqual(bundleFaces('spread', 40, -1, 21), { front: FRONT_COVER, back: backCover(40) });
  assert.deepStrictEqual(bundleFaces('single', 40, 2, 5), { front: 3, back: null });
  assert.deepStrictEqual(bundleFaces('single', 40, -1, 40), { front: FRONT_COVER, back: backCover(40) });
});

test('見開きでは、下に何も寝ていない側の鍵を持たない', () => {
  assert.deepStrictEqual(openSheets('spread', 40, 3, 3).pages, { right: 6, left: 7 });
  assert.deepStrictEqual(openSheets('spread', 40, 3, 5).pages, { right: 6, left: 11 });
  // 表紙が閉じている（右には何もない）
  assert.deepStrictEqual(openSheets('spread', 40, -1, -1).pages, { left: -1 });
  // 裏表紙が閉じている（左には何もない）
  assert.deepStrictEqual(openSheets('spread', 40, 21, 21).pages, { right: 42 });
});

test('片面では、読み終えた側の無地は null、何も寝ていない場所は鍵がない', () => {
  assert.deepStrictEqual(openSheets('single', 40, 3, 3).pages, { single: 4, right: null });
  // 表紙が閉じている（読み終えた側には何もない）
  assert.deepStrictEqual(openSheets('single', 40, -1, -1).pages, { single: FRONT_COVER });
  // 表紙を浮かせている間も、読み終えた側には何もない
  assert.deepStrictEqual(openSheets('single', 40, -1, 0).pages, { single: 1 });
  // 裏表紙が閉じている
  assert.deepStrictEqual(openSheets('single', 40, 40, 40).pages, { right: backCover(40) });
  assert.deepStrictEqual(openSheets('single', 0, 0, 0).pages, { right: backCover(0) });
});

/**
 * 左右に積まれた枚数と、浮いている紙の枚数の合計。
 * @param {ReturnType<typeof floatSheets>} float 数えた結果
 * @returns {number} 合計の枚数
 */
function sheetSum(float) {
  return float.spans.reduce((sum, { low, high }) => sum + high - low, float.stacks.left + float.stacks.right);
}

/**
 * 紙の番号の範囲の両端と中ほどの、区切りの番号（小さい順）。
 * @param {'spread' | 'single'} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @returns {number[]} 区切りの番号
 */
function marksOf(mode, pageCount) {
  const last = backTurned(mode, pageCount);
  return [...new Set([-1, 0, 1, 2, Math.floor(last / 2), last - 2, last - 1, last])]
    .filter((mark) => mark >= FRONT_TURNED && mark <= last)
    .sort((a, b) => a - b);
}

test('紙1枚に当たるページの数は、見開きが2、片面が1になる', () => {
  assert.equal(pagesPerSheet('spread'), 2);
  assert.equal(pagesPerSheet('single'), 1);
});

test('浮いている紙がないとき、範囲はめくり終えた枚数になり、合計は紙の総数になる', () => {
  eachBook((mode, pageCount) => {
    for (const turned of marksOf(mode, pageCount)) {
      const float = floatSheets(mode, pageCount, turned, []);
      assert.deepStrictEqual(float, { first: turned, end: turned, ...openSheets(mode, pageCount, turned, turned), spans: [] });
      assert.equal(sheetSum(float), totalSheets(mode, pageCount), `${mode} ${pageCount} ${turned}`);
    }
  });
});

test('浮いている紙が1つのときは openSheets と同じ値になり、板は枚数に数えない', () => {
  eachBook((mode, pageCount) => {
    const total = totalSheets(mode, pageCount);
    const marks = marksOf(mode, pageCount);
    for (const first of marks) {
      for (const end of marks) {
        if (end <= first) continue;
        const float = floatSheets(mode, pageCount, first, [{ first, end }]);
        const { pages, stacks } = openSheets(mode, pageCount, first, end);
        const label = `${mode} ${pageCount} ${first}-${end}`;
        assert.deepStrictEqual([float.first, float.end, float.pages, float.stacks], [first, end, pages, stacks], label);
        assert.deepStrictEqual(float.spans, [{ low: Math.max(first, 0), high: Math.min(end, total) }], label);
        assert.equal(sheetSum(float), total, label);
      }
    }
  });
});

test('浮いている紙が何枚あっても、左右の枚数と浮いている紙の合計は紙の総数になる', () => {
  eachBook((mode, pageCount) => {
    const total = totalSheets(mode, pageCount);
    const marks = marksOf(mode, pageCount);
    // 区切りを、続いた紙の並びにする（板を含むまとまりも混ざる）
    for (let from = 0; from < marks.length; from += 1) {
      for (let to = from + 2; to < marks.length; to += 1) {
        const leaves = marks.slice(from, to).map((first, index) => ({ first, end: marks[from + index + 1] }));
        const float = floatSheets(mode, pageCount, 0, leaves);
        const label = `${mode} ${pageCount} ${marks[from]}-${marks[to]}`;
        assert.equal(float.first, marks[from], label);
        assert.equal(float.end, marks[to], label);
        assert.equal(float.spans.length, leaves.length, label);
        assert.equal(sheetSum(float), total, label);
      }
    }
    // 1枚ずつの紙が、すべて浮いている
    const all = Array.from({ length: total }, (_, sheet) => ({ first: sheet, end: sheet + 1 }));
    const float = floatSheets(mode, pageCount, 0, all);
    assert.equal(sheetSum(float), total, `${mode} ${pageCount}`);
  });
});
