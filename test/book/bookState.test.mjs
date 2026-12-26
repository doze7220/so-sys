/**
 * @file 本を読んでいる状態（いま読んでいるページ、本の開閉、続きのページ）の規則（js/book/bookState.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookState } from '../../js/book/bookState.js';
import { parseBook } from '../../js/data/bookFormat.js';

/**
 * 本文のページを並べた、作り物の本を作る。
 * @param {number} pageCount ページ数（偶数）
 * @returns {{id: string, title: string, cover: {leather: string}, pages: {type: string, text: string}[]}} 本
 */
function makeBook(pageCount) {
  return {
    id: 'test',
    title: '作り物の本',
    cover: { leather: '#123456' },
    pages: Array.from({ length: pageCount }, (_, i) => ({ type: 'text', text: `${i + 1}` })),
  };
}

/**
 * onChange が呼ばれた回数を数えられる状態を作る。
 * @param {number} pageCount ページ数
 * @returns {{state: import('../../js/book/bookState.js').BookState, calls: () => number}} 状態と、呼ばれた回数を返す関数
 */
function counted(pageCount) {
  let count = 0;
  /**
   * 状態が変わったときに呼ばれ、回数を1つ数える。
   * @returns {void}
   */
  const onChange = () => {
    count += 1;
  };
  const state = createBookState(makeBook(pageCount), { onChange });
  /**
   * onChange が呼ばれた回数。
   * @returns {number} 回数
   */
  const calls = () => count;
  return { state, calls };
}

test('最初は表紙が閉じていて、読んでいるページと続きは 1 になる', () => {
  const state = createBookState(makeBook(6));
  assert.equal(state.closed, 'front');
  assert.equal(state.current, 1);
  assert.equal(state.resume, 1);
  assert.equal(state.pageCount, 6);
  assert.equal(state.turned('spread'), -1);
  assert.equal(state.turned('single'), -1);
});

test('続きの初期値は 1〜ページ数の整数だけを使い、ほかは 1 になる', () => {
  for (const resume of [1, 2, 5, 6]) {
    assert.equal(createBookState(makeBook(6), { resume }).resume, resume);
  }
  for (const resume of [0, -1, 7, 2.5, Number.NaN, '3', null]) {
    assert.equal(createBookState(makeBook(6), { resume }).resume, 1, `${resume}`);
  }
});

test('閉じた表紙から進む先は、続きのページを開く枚数になる', () => {
  const cases = [
    { resume: 1, spread: 0, single: 0 },
    { resume: 4, spread: 2, single: 2 },
    { resume: 5, spread: 2, single: 2 },
    { resume: 6, spread: 3, single: 3 },
  ];
  for (const { resume, spread, single } of cases) {
    const state = createBookState(makeBook(6), { resume });
    assert.equal(state.nextTurned('spread', 1), spread, `spread ${resume}`);
    assert.equal(state.nextTurned('single', 1), single, `single ${resume}`);
    assert.equal(state.nextTurned('spread', -1), null);
    assert.equal(state.nextTurned('single', -1), null);
    assert.equal(state.closed, 'front');
  }
});

test('開いている本の1つ先は、いまの枚数の前後になり、状態は変わらない', () => {
  const state = createBookState(makeBook(6));
  state.goTo(3);
  assert.equal(state.nextTurned('spread', 1), 2);
  assert.equal(state.nextTurned('spread', -1), 0);
  assert.equal(state.nextTurned('single', 1), 2);
  assert.equal(state.nextTurned('single', -1), 0);
  assert.equal(state.current, 3);
});

test('閉じると、表紙でも裏表紙でも、続きが 1 に戻る', () => {
  const front = createBookState(makeBook(6), { resume: 5 });
  front.goTo(5);
  assert.equal(front.turnTo('spread', -1), true);
  assert.equal(front.closed, 'front');
  assert.equal(front.current, 1);
  assert.equal(front.resume, 1);

  for (const [mode, turned] of [['spread', 4], ['single', 4]]) {
    const back = createBookState(makeBook(6), { resume: 5 });
    back.goTo(5);
    assert.equal(back.turnTo(mode, turned), true, mode);
    assert.equal(back.closed, 'back', mode);
    assert.equal(back.current, 6, mode);
    assert.equal(back.resume, 1, mode);
    assert.equal(back.turned(mode), turned, mode);
  }
});

test('開いている間の続きは、読んでいるページと同じになる', () => {
  const state = createBookState(makeBook(6), { resume: 5 });
  for (const page of [2, 6, 1, 4]) {
    state.goTo(page);
    assert.equal(state.current, page);
    assert.equal(state.resume, page);
  }
});

test('goTo は、閉じた本を開き、範囲の外を端のページに丸める', () => {
  const state = createBookState(makeBook(6));
  assert.equal(state.goTo(1), true);
  assert.equal(state.closed, null);
  assert.equal(state.current, 1);
  assert.equal(state.goTo(1), false);
  assert.equal(state.goTo(100), true);
  assert.equal(state.current, 6);
  assert.equal(state.goTo(7), false);
  assert.equal(state.goTo(0), true);
  assert.equal(state.current, 1);
  assert.equal(state.goTo(-5), false);
});

test('goTo は、整数でない値では動かず、閉じた本も開かない', () => {
  const { state, calls } = counted(6);
  for (const page of [2.5, Number.NaN, Infinity, '3', null, undefined]) {
    assert.equal(state.goTo(page), false, `${page}`);
  }
  assert.equal(state.closed, 'front');
  assert.equal(state.current, 1);
  assert.equal(calls(), 0);
});

test('turnTo のページの指定は、その枚数で開けているときだけ効く', () => {
  const cases = [
    ['spread', 0, null, 1],
    ['spread', 0, 1, 1],
    ['spread', 2, null, 4],
    ['spread', 2, 4, 4],
    ['spread', 2, 5, 5],
    ['spread', 2, 3, 4],
    ['spread', 2, 6, 4],
    ['spread', 3, null, 6],
    ['single', 0, null, 1],
    ['single', 2, null, 4],
    ['single', 2, 4, 4],
    ['single', 2, 5, 5],
    ['single', 2, 3, 4],
    ['single', 3, null, 6],
  ];
  for (const [mode, turned, page, expected] of cases) {
    const state = createBookState(makeBook(6));
    state.turnTo(mode, turned, page);
    assert.equal(state.closed, null, `${mode} ${turned} ${page}`);
    assert.equal(state.current, expected, `${mode} ${turned} ${page}`);
  }
});

test('onChange は、作るときには呼ばれず、ページか開閉が変わったときだけ呼ばれる', () => {
  const { state, calls } = counted(6);
  assert.equal(calls(), 0);
  assert.equal(state.turnTo('spread', -1), false);
  assert.equal(calls(), 0);
  assert.equal(state.turnTo('spread', 0), true);
  assert.equal(calls(), 1);
  assert.equal(state.turnTo('spread', 0), false);
  assert.equal(state.goTo(1), false);
  assert.equal(calls(), 1);
  assert.equal(state.goTo(4), true);
  assert.equal(calls(), 2);
  assert.equal(state.turnTo('spread', 2, 5), true);
  assert.equal(calls(), 3);
  assert.equal(state.turnTo('spread', 4), true);
  assert.equal(calls(), 4);
  assert.equal(state.turnTo('spread', 4), false);
  assert.equal(calls(), 4);
});

test('閉じた本で続きのページへ goTo すると、ページが変わらず開いただけでも、onChange が1回呼ばれる', () => {
  const { state, calls } = counted(6);
  assert.equal(state.current, state.resume);
  assert.equal(state.goTo(state.resume), true);
  assert.equal(state.closed, null);
  assert.equal(state.current, 1);
  assert.equal(calls(), 1);
});

test('pageAt は、表紙と裏表紙の番号で表紙のページ、ほかの範囲の外で見返しを返す', () => {
  const book = makeBook(6);
  const state = createBookState(book);
  assert.deepStrictEqual(state.pageAt(-1), { type: 'cover', title: '作り物の本', leather: '#123456' });
  assert.deepStrictEqual(state.pageAt(8), { type: 'cover', title: null, leather: '#123456' });
  assert.equal(state.pageAt(-1), state.pageAt(-1));
  assert.equal(state.pageAt(8), state.pageAt(8));
  assert.equal(state.pageAt(1), book.pages[0]);
  assert.equal(state.pageAt(6), book.pages[5]);
  for (const n of [-2, 0, 7, 9]) {
    assert.deepStrictEqual(state.pageAt(n), { type: 'endpaper' }, `${n}`);
  }
});

test('ページのない本は、例外を出さず、読んでいるページと続きが 0 になる', () => {
  const { state, calls } = counted(0);
  assert.equal(createBookState(makeBook(0), { resume: 3 }).resume, 0);
  assert.equal(state.current, 0);
  assert.equal(state.resume, 0);
  assert.equal(state.pageCount, 0);
  assert.equal(state.closed, 'front');
  assert.equal(state.goTo(1), false);
  assert.equal(state.closed, 'front');
  assert.equal(calls(), 0);
  assert.equal(state.nextTurned('spread', 1), 1);
  assert.equal(state.nextTurned('single', 1), 1);
  assert.equal(state.nextTurned('spread', -1), null);
  assert.equal(state.pageAt(-1).type, 'cover');
  assert.equal(state.pageAt(2).type, 'cover');
  assert.equal(state.pageAt(0).type, 'endpaper');
  assert.equal(state.pageAt(1).type, 'endpaper');
  for (const [mode, turned] of [['spread', 1], ['single', 1]]) {
    assert.equal(state.turnTo(mode, turned), true, mode);
    assert.equal(state.closed, 'back', mode);
    assert.equal(state.current, 0, mode);
    assert.equal(state.resume, 0, mode);
    assert.equal(state.turnTo(mode, -1), true, mode);
    assert.equal(state.closed, 'front', mode);
    assert.equal(state.current, 0, mode);
    assert.equal(state.resume, 0, mode);
  }
});

test('続きがなければ、扉のある本は 1、扉のない本は最初の中身から開き、表紙や裏表紙を閉じたあとも同じ', () => {
  const items = [{ id: 'start', text: '本文', page: 1, choices: [{ to: '巻末', text: '進む' }] }];
  const cases = [
    ['扉のある本', { id: 'test', ownerLabel: '持ち主', items }, 1],
    ['扉のない項目の本', { id: 'test', items }, 2],
    ['pages の本', { id: 'test', pages: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] }, 2],
  ];
  for (const [name, source, first] of cases) {
    const { book, problem } = parseBook(source);
    assert.equal(problem, null, name);
    const last = book.pages.length;
    for (const resume of [undefined, null]) {
      assert.equal(createBookState(book, { resume }).resume, first, name);
    }
    for (const turned of [-1, last / 2 + 1]) {
      const state = createBookState(book, { resume: last });
      assert.equal(state.resume, last, name);
      state.goTo(last);
      state.turnTo('spread', turned);
      assert.notEqual(state.closed, null, name);
      assert.equal(state.resume, first, name);
    }
  }
});
