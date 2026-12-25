/**
 * @file めくる紙や板を決める規則と、引く・倒れる・終わらせるの規則（js/book/pageTurn.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookFingers } from '../../js/book/bookFingers.js';
import { createBookState } from '../../js/book/bookState.js';
import { createPageTurn } from '../../js/book/pageTurn.js';
import { resetFeel, setFeel } from '../../js/core/feel.js';
import { createRng } from '../../js/core/rng.js';

/**
 * 白いページを並べた本の、本の状態・指・めくりを作る。
 * @param {number} pageCount ページ数（偶数）
 * @param {object} [options] 作り方
 * @param {() => number} [options.random] 狙いのずれに使う乱数（省くと、引くと例外になる）
 * @param {number} [options.resume] 最初に表紙をめくると開くページ
 * @param {number} [options.page] 開いておくページ（省くと、表紙を閉じたまま）
 * @returns {{book: import('../../js/book/bookState.js').BookState,
 *   fingers: import('../../js/book/bookFingers.js').BookFingers,
 *   turn: import('../../js/book/pageTurn.js').PageTurn}} 本の状態・指・めくり
 */
function make(pageCount, { random, resume, page } = {}) {
  /**
   * 乱数を引かないはずの所で使う代わり。
   * @returns {never} 必ず例外を投げる
   */
  const noRandom = () => {
    throw new Error('乱数を引いた');
  };
  const book = createBookState({
    id: 'test',
    title: '作り物の本',
    cover: { leather: '#123456' },
    pages: Array.from({ length: pageCount }, () => ({ type: 'blank' })),
  }, { resume });
  if (page !== undefined) book.goTo(page);
  const fingers = createBookFingers(book);
  const turn = createPageTurn(book, fingers, random ?? noRandom);
  return { book, fingers, turn };
}

/**
 * 紙を引き始め、めくり終わる側へ離して、倒れきらせる。
 * @param {import('../../js/book/pageTurn.js').PageTurn} turn めくり
 * @param {import('../../js/book/pageTurn.js').TurnPlan | null} plan めくる紙
 * @returns {void}
 */
function complete(turn, plan) {
  assert.equal(turn.begin(plan), true);
  assert.equal(turn.release(true), true);
  assert.equal(turn.advance(10), false);
  assert.equal(turn.active, null);
}

/**
 * どの呼び出しでも同じ値を返し、呼ばれた回数を数える乱数を作る。
 * @param {number} value 返す値
 * @returns {{random: () => number, calls: () => number}} 乱数と、呼ばれた回数を返す関数
 */
function fixed(value) {
  let count = 0;
  /**
   * 決まった値を返す。
   * @returns {number} value
   */
  const random = () => {
    count += 1;
    return value;
  };
  /**
   * 乱数が呼ばれた回数。
   * @returns {number} 回数
   */
  const calls = () => count;
  return { random, calls };
}

test('plan は、めくれる紙があれば1枚を返し、状態を変えない', () => {
  const { book, turn } = make(6, { page: 4 });
  assert.deepStrictEqual(turn.plan('spread', 1), {
    mode: 'spread', direction: 1, first: 2, end: 3, turned: 3, board: null, page: null,
  });
  assert.deepStrictEqual(turn.plan('spread', -1), {
    mode: 'spread', direction: -1, first: 1, end: 2, turned: 1, board: null, page: null,
  });
  assert.equal(book.current, 4);
  assert.equal(turn.active, null);
});

test('plan は、端では板を返し、grabbed を渡すと板を返さない', () => {
  const first = make(6, { page: 1 }).turn;
  assert.deepStrictEqual(first.plan('spread', -1), {
    mode: 'spread', direction: -1, first: -1, end: 0, turned: -1, board: 'front', page: null,
  });
  assert.equal(first.plan('spread', -1, 1), null);

  const last = make(6, { page: 6 }).turn;
  assert.deepStrictEqual(last.plan('spread', 1), {
    mode: 'spread', direction: 1, first: 3, end: 4, turned: 4, board: 'back', page: null,
  });
  assert.equal(last.plan('spread', 1, 1), null);
  assert.deepStrictEqual(last.plan('single', 1), {
    mode: 'single', direction: 1, first: 5, end: 6, turned: 6, board: 'back', page: null,
  });
  assert.equal(last.plan('single', 1, 1), null);
});

test('閉じた本では、grabbed を渡した plan と、外へ向かう plan が null になる', () => {
  const front = make(6).turn;
  assert.equal(front.plan('spread', -1), null);
  assert.equal(front.plan('spread', 1, 2), null);

  const { book, turn } = make(6, { page: 6 });
  book.turnTo('spread', 4);
  assert.equal(turn.plan('spread', 1), null);
  assert.equal(turn.plan('spread', -1, 2), null);
  assert.deepStrictEqual(turn.plan('spread', -1), {
    mode: 'spread', direction: -1, first: 3, end: 4, turned: 3, board: 'back', page: null,
  });
});

test('閉じた表紙から進むめくりは、続きのページまでの紙を含み、続きのページに着く', () => {
  const cases = [
    { mode: 'spread', resume: 1, turned: 0 },
    { mode: 'spread', resume: 5, turned: 2 },
    { mode: 'spread', resume: 6, turned: 3 },
    { mode: 'single', resume: 1, turned: 0 },
    { mode: 'single', resume: 5, turned: 4 },
    { mode: 'single', resume: 6, turned: 5 },
  ];
  for (const { mode, resume, turned } of cases) {
    const { book, turn } = make(6, { resume });
    const plan = turn.plan(mode, 1);
    assert.deepStrictEqual(plan, {
      mode, direction: 1, first: -1, end: turned, turned, board: 'front', page: resume,
    }, `${mode} ${resume}`);
    complete(turn, plan);
    assert.equal(book.closed, null);
    assert.equal(book.current, resume, `${mode} ${resume}`);
  }
});

test('grabbed を渡した plan は、ずれを足した枚数を、めくれる枚数に丸める', (t) => {
  t.after(resetFeel);
  setFeel('aimSpread', 3);
  const low = make(40, { page: 2, random: fixed(0).random }).turn;
  assert.deepStrictEqual(low.plan('spread', 1, 8), {
    mode: 'spread', direction: 1, first: 1, end: 6, turned: 6, board: null, page: null,
  });
  assert.equal(low.plan('spread', 1, 100).turned, 20);
  assert.equal(low.plan('spread', 1, 1).turned, 2);

  const high = make(40, { page: 20, random: fixed(0.999999).random }).turn;
  assert.equal(high.plan('spread', 1, 2).turned, 15);
  assert.equal(high.plan('spread', 1, 100).turned, 20);
  assert.equal(high.plan('spread', -1, 2).turned, 5);
  assert.equal(high.plan('spread', -1, 100).turned, 0);
});

test('同じ種からは、同じ枚数になる', () => {
  /**
   * 種 7 の乱数で、同じ所から続けて決めた枚数を集める。
   * @returns {number[]} めくり終えた枚数の並び
   */
  const draw = () => {
    const { turn } = make(40, { page: 2, random: createRng(7) });
    return Array.from({ length: 10 }, () => turn.plan('spread', 1, 8).turned);
  };
  assert.deepStrictEqual(draw(), draw());
});

test('planTo は、ずらさずに紙を決め、指定のページに着く', () => {
  const cases = [
    { mode: 'spread', page: 31, direction: 1, first: 5, end: 15, turned: 15 },
    { mode: 'spread', page: 40, direction: 1, first: 5, end: 20, turned: 20 },
    { mode: 'spread', page: 1, direction: -1, first: 0, end: 5, turned: 0 },
    { mode: 'single', page: 40, direction: 1, first: 9, end: 39, turned: 39 },
    { mode: 'single', page: 1, direction: -1, first: 0, end: 9, turned: 0 },
  ];
  for (const { mode, page, direction, first, end, turned } of cases) {
    const { book, turn } = make(40, { page: 10 });
    const plan = turn.planTo(mode, page);
    assert.deepStrictEqual(plan, { mode, direction, first, end, turned, board: null, page }, `${mode} ${page}`);
    complete(turn, plan);
    assert.equal(book.current, page, `${mode} ${page}`);
  }
});

test('planTo は、開いている所と同じ、または範囲の外のページで null になる', () => {
  const { turn } = make(40, { page: 10 });
  for (const page of [10, 11, 0, 41, 2.5, Number.NaN]) {
    assert.equal(turn.planTo('spread', page), null, `${page}`);
  }
  assert.equal(turn.planTo('single', 10), null);
});

test('planNear は、ずれを足した紙を決め、乱数を1つだけ引く', (t) => {
  t.after(resetFeel);
  setFeel('aimSpread', 3);
  const low = fixed(0);
  assert.deepStrictEqual(make(40, { page: 10, random: low.random }).turn.planNear('spread', 31), {
    mode: 'spread', direction: 1, first: 5, end: 12, turned: 12, board: null, page: null,
  });
  assert.equal(low.calls(), 1);

  const high = fixed(0.999999);
  assert.equal(make(40, { page: 10, random: high.random }).turn.planNear('spread', 31).turned, 18);
  assert.equal(high.calls(), 1);
});

test('planNear は端を越えず、ずらした先が開いている所なら null になる', (t) => {
  t.after(resetFeel);
  setFeel('aimSpread', 3);
  const low = make(40, { page: 10, random: fixed(0).random }).turn;
  assert.equal(low.planNear('spread', 1).turned, 0);
  assert.equal(low.planNear('single', 1).turned, 0);
  assert.equal(low.planNear('spread', 16), null);

  const high = make(40, { page: 10, random: fixed(0.999999).random }).turn;
  assert.equal(high.planNear('spread', 40).turned, 20);
  assert.equal(high.planNear('single', 40).turned, 39);
  assert.equal(high.planNear('spread', 4), null);
});

test('planNear は、範囲の外のページで null になる', () => {
  const { turn } = make(40, { page: 10, random: fixed(0).random });
  for (const page of [0, 41, 2.5, Number.NaN]) {
    assert.equal(turn.planNear('spread', page), null, `${page}`);
  }
});

test('閉じた本では、planTo と planNear が null になる', () => {
  const front = make(6).turn;
  const back = make(6, { page: 6 });
  back.book.turnTo('spread', 4);
  for (const turn of [front, back.turn]) {
    assert.equal(turn.planTo('spread', 3), null);
    assert.equal(turn.planNear('spread', 3), null);
  }
});

test('begin は、動いている紙があると false になり、紙を置き換えない', () => {
  const { turn } = make(6, { page: 4 });
  const forward = turn.plan('spread', 1);
  const backward = turn.plan('spread', -1);
  assert.equal(turn.begin(forward), true);
  const { id, ...rest } = turn.active;
  assert.deepStrictEqual(rest, {
    mode: 'spread', direction: 1, first: 2, end: 3, board: null, progress: 0, speed: 0,
  });
  assert.equal(turn.begin(backward), false);
  assert.equal(turn.active.direction, 1);
  assert.equal(turn.active.id, id);

  turn.finish();
  assert.equal(turn.begin(backward), true);
  assert.equal(turn.active.progress, 1);
  assert.notEqual(turn.active.id, id);
});

test('pull は、引いている紙の進み具合を 0〜1 に丸め、変わったときだけ true になる', () => {
  const { turn } = make(6, { page: 4 });
  assert.equal(turn.pull(0.5), false);
  turn.begin(turn.plan('spread', 1));
  assert.equal(turn.pull(0.5), true);
  assert.equal(turn.active.progress, 0.5);
  assert.equal(turn.pull(0.5), false);
  assert.equal(turn.pull(Number.NaN), false);
  assert.equal(turn.active.progress, 0.5);
  assert.equal(turn.pull(2), true);
  assert.equal(turn.active.progress, 1);
  assert.equal(turn.pull(-1), true);
  assert.equal(turn.active.progress, 0);
  turn.release(true);
  assert.equal(turn.pull(0.5), false);
});

test('本の状態は、倒れきったときだけ移る', () => {
  const { book, turn } = make(6, { page: 4 });
  assert.equal(turn.release(true), false);
  turn.begin(turn.plan('spread', 1));
  turn.pull(1);
  turn.advance(10);
  assert.equal(book.current, 4);
  turn.pull(0.5);
  assert.equal(turn.release(true), true);
  assert.equal(turn.release(true), false);
  assert.equal(turn.advance(0.01), true);
  assert.ok(turn.active.progress > 0.5);
  assert.equal(book.current, 4);
  assert.equal(turn.advance(10), false);
  assert.equal(turn.active, null);
  assert.equal(book.current, 6);
  assert.equal(turn.advance(10), false);
});

test('戻るめくりは、進み具合が 0 の側へ倒れきると移る', () => {
  const { book, turn } = make(6, { page: 4 });
  turn.begin(turn.plan('spread', -1));
  turn.pull(0.5);
  turn.release(true);
  turn.advance(0.01);
  assert.ok(turn.active.progress < 0.5);
  turn.advance(10);
  assert.equal(book.current, 2);
});

test('元の側へ離すと、倒れきっても本の状態は移らない', () => {
  const { book, turn } = make(6, { page: 4 });
  turn.begin(turn.plan('spread', 1));
  turn.pull(0.5);
  assert.equal(turn.release(false), true);
  turn.advance(0.01);
  assert.ok(turn.active.progress < 0.5);
  assert.equal(turn.advance(10), false);
  assert.equal(turn.active, null);
  assert.equal(book.current, 4);
});

test('finish は、引いている途中なら元に戻し、倒れる途中なら倒れる先にする', () => {
  const { book, turn } = make(6, { page: 4 });
  assert.equal(turn.finish(), false);

  turn.begin(turn.plan('spread', 1));
  turn.pull(1);
  assert.equal(turn.finish(), true);
  assert.equal(turn.active, null);
  assert.equal(book.current, 4);

  turn.begin(turn.plan('spread', 1));
  turn.release(false);
  assert.equal(turn.finish(), true);
  assert.equal(book.current, 4);

  turn.begin(turn.plan('spread', 1));
  turn.release(true);
  assert.equal(turn.finish(), true);
  assert.equal(turn.active, null);
  assert.equal(book.current, 6);
});

test('めくり終えて本が閉じたら、指がすべて抜ける', (t) => {
  t.after(resetFeel);
  setFeel('fingerMax', 2);
  for (const [from, direction, closed] of [[1, -1, 'front'], [6, 1, 'back']]) {
    const { book, fingers, turn } = make(6, { page: 3 });
    fingers.insert('spread');
    book.goTo(from);
    fingers.insert('spread');
    assert.equal(fingers.pages.length, 2);

    turn.begin(turn.plan('spread', direction));
    turn.finish();
    assert.equal(fingers.pages.length, 2, closed);

    turn.begin(turn.plan('spread', direction));
    turn.release(true);
    turn.advance(0.01);
    assert.equal(fingers.pages.length, 2, closed);
    turn.advance(10);
    assert.equal(book.closed, closed);
    assert.deepStrictEqual(fingers.pages, [], closed);
  }
});

test('本が開いたままのめくりでは、指は抜けない', () => {
  const { fingers, turn } = make(6, { page: 3 });
  fingers.insert('spread');
  complete(turn, turn.plan('spread', 1));
  assert.deepStrictEqual(fingers.pages, [3]);
});

test('ページのない本は、表紙と裏表紙の間をめくれて、例外が出ない', () => {
  for (const [mode, turned] of [['spread', 1], ['single', 0]]) {
    const { book, turn } = make(0);
    assert.equal(turn.plan(mode, -1), null);
    assert.equal(turn.plan(mode, 1, 1), null);
    assert.equal(turn.planTo(mode, 1), null);
    assert.equal(turn.planNear(mode, 1), null);
    assert.equal(turn.finish(), false);

    const forward = turn.plan(mode, 1);
    assert.deepStrictEqual(forward, {
      mode, direction: 1, first: -1, end: turned, turned, board: 'both', page: null,
    });
    complete(turn, forward);
    assert.equal(book.closed, 'back', mode);
    assert.equal(turn.plan(mode, 1), null);

    const backward = turn.plan(mode, -1);
    assert.deepStrictEqual(backward, {
      mode, direction: -1, first: -1, end: turned, turned: -1, board: 'both', page: null,
    });
    complete(turn, backward);
    assert.equal(book.closed, 'front', mode);
  }
});
