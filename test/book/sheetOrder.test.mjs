/**
 * @file 紙の番号、表と裏のページ、左右に積まれた枚数の規則（js/book/sheetOrder.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBook } from '../../js/data/bookFormat.js';
import { bindBook, pageOfTarget } from '../../js/data/bookPages.js';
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
  openedPages,
  pageOfTurned,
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

test('紙の総数は、両方の見せ方でページ数の半分になる', () => {
  eachBook((mode, pageCount) => {
    assert.equal(totalSheets(mode, pageCount), pageCount / 2);
  });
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
  assert.deepStrictEqual(openSheets('single', 40, -1, 0).stacks, { left: 20, right: 0 });
});

test('めくり終えた枚数と読んでいるページは、行き来できる', () => {
  // 表紙の裏の開きでは1ページ目を読んでいることにする。0ページ目は、めくっていない扱い
  assert.equal(pageOfTurned('spread', 0), 1);
  assert.equal(turnedSheets('single', 0), 0);
  eachBook((mode, pageCount) => {
    for (let turned = 0; turned <= maxTurned(mode, pageCount); turned += 1) {
      assert.equal(turnedSheets(mode, pageOfTurned(mode, turned)), turned);
    }
    for (let page = 1; page <= pageCount; page += 1) {
      const opened = pageOfTurned(mode, turnedSheets(mode, page));
      assert.deepStrictEqual(spreadOf(opened), spreadOf(page));
    }
  });
});

test('めくり終えた枚数の上限は、両方の見せ方でページ数の半分で、ページのない本では0になる', () => {
  const expected = [
    ['spread', 0, 0],
    ['spread', 2, 1],
    ['spread', 40, 20],
    ['spread', 400, 200],
    ['single', 0, 0],
    ['single', 2, 1],
    ['single', 40, 20],
    ['single', 400, 200],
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
    ['single', 40, 0, 20, 0],
    ['single', 40, 3, 17, 3],
    ['single', 40, 20, 0, 20],
    ['single', 400, 0, 200, 0],
    ['single', 400, 150, 50, 150],
    ['single', 400, 200, 0, 200],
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

test('片面の紙は、表がその開きで見えるページで裏が無地、表紙の裏は見返し、裏表紙の板の裏は裏表紙になる', () => {
  assert.deepStrictEqual(sheetFaces('single', 40, -1), { front: FRONT_COVER, back: 0 });
  assert.deepStrictEqual(sheetFaces('single', 40, 0), { front: 1, back: null });
  assert.deepStrictEqual(sheetFaces('single', 40, 1), { front: 2, back: null });
  assert.deepStrictEqual(sheetFaces('single', 40, 19), { front: 38, back: null });
  assert.deepStrictEqual(sheetFaces('single', 40, 20), { front: 40, back: backCover(40) });
});

test('ページのない本の片面の板は、まとめてめくると表が表紙、裏が裏表紙になる', () => {
  assert.deepStrictEqual(bundleFaces('single', 0, -1, backTurned('single', 0)), { front: FRONT_COVER, back: backCover(0) });
});

test('束の表は最初の紙の表、束の裏は最後の紙の裏になる', () => {
  assert.deepStrictEqual(bundleFaces('spread', 40, 2, 5), { front: 5, back: 10 });
  assert.deepStrictEqual(bundleFaces('spread', 40, -1, 21), { front: FRONT_COVER, back: backCover(40) });
  assert.deepStrictEqual(bundleFaces('single', 40, 2, 5), { front: 4, back: null });
  assert.deepStrictEqual(bundleFaces('single', 40, -1, 21), { front: FRONT_COVER, back: backCover(40) });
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
  assert.deepStrictEqual(openSheets('single', 40, 3, 3).pages, { single: 6, right: null });
  // 表紙が閉じている（読み終えた側には何もない）
  assert.deepStrictEqual(openSheets('single', 40, -1, -1).pages, { single: FRONT_COVER });
  // 表紙を浮かせている間も、読み終えた側には何もない
  assert.deepStrictEqual(openSheets('single', 40, -1, 0).pages, { single: 1 });
  // 裏表紙が閉じている
  assert.deepStrictEqual(openSheets('single', 40, 21, 21).pages, { right: backCover(40) });
  assert.deepStrictEqual(openSheets('single', 0, 1, 1).pages, { right: backCover(0) });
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

test('どのページでも、めくり終えた枚数は片面と見開きで同じになる', () => {
  for (const pageCount of PAGE_COUNTS) {
    for (let page = 0; page <= pageCount; page += 1) {
      assert.equal(turnedSheets('single', page), turnedSheets('spread', page), `${pageCount} ${page}`);
    }
  }
});

test('片面で見えるページは、扉か偶数のページだけになる（絵のページは単独で開かない）', () => {
  /**
   * 片面で見えてよいページ（扉か偶数のページ）かどうか。
   * @param {number} page ページ番号
   * @returns {boolean} 扉か偶数のページなら true
   */
  const visible = (page) => page === 1 || page % 2 === 0;
  for (const pageCount of PAGE_COUNTS) {
    if (pageCount === 0) continue;
    for (let turned = 0; turned <= maxTurned('single', pageCount); turned += 1) {
      const label = `${pageCount} ${turned}`;
      assert.ok(visible(pageOfTurned('single', turned)), label);
      assert.ok(visible(openSheets('single', pageCount, turned, turned).pages.single), label);
      assert.ok(visible(sheetFaces('single', pageCount, turned).front), label);
    }
  }
});

test('見せ方を切り替えても、同じ開きになる', () => {
  for (const pageCount of PAGE_COUNTS) {
    for (let page = 1; page <= pageCount; page += 1) {
      for (const [from, to] of [['spread', 'single'], ['single', 'spread']]) {
        const opened = pageOfTurned(to, turnedSheets(from, page));
        assert.deepStrictEqual(spreadOf(opened), spreadOf(page), `${from}→${to} ${pageCount} ${page}`);
      }
    }
  }
});

test('『消えない火の洞窟』は、どの名前のどの選択肢でも、両方の見せ方で1枚以上めくれる', () => {
  const url = new URL('../../books/kienai-hi/book.json', import.meta.url);
  const { book, problem } = parseBook(JSON.parse(readFileSync(url, 'utf8')));
  assert.equal(problem, null);
  for (const owner of ['', 'あかり', '山田太郎', 'Alice', '\u{20BB7}野家']) {
    const bound = bindBook(book, owner);
    let count = 0;
    bound.pages.forEach((page, index) => {
      for (const { to } of page.choices ?? []) {
        const target = pageOfTarget(bound, to);
        for (const mode of MODES) {
          const sheets = Math.abs(turnedSheets(mode, target) - turnedSheets(mode, index + 1));
          assert.ok(sheets >= 1, `${mode} 名前: ${owner}、${index + 1} → ${to}`);
        }
        count += 1;
      }
    });
    assert.ok(count > 0, `名前: ${owner}`);
  }
});

test('1つの面に見えるページは、片面の項目だけが文と絵の2ページで、範囲の外は空になる', () => {
  for (let page = 1; page <= 6; page += 1) {
    assert.deepStrictEqual(openedPages('spread', 6, page), [page]);
  }
  for (const [page, pages] of [[1, [1]], [2, [2, 3]], [3, [2, 3]], [4, [4, 5]], [5, [4, 5]], [6, [6]]]) {
    assert.deepStrictEqual(openedPages('single', 6, page), pages, `${page}`);
  }
  for (const mode of MODES) {
    for (const page of [-1, 0, 7, 2.5, Number.NaN]) {
      assert.deepStrictEqual(openedPages(mode, 6, page), [], `${mode} ${page}`);
    }
    assert.deepStrictEqual(openedPages(mode, 0, 1), [], mode);
  }
});
