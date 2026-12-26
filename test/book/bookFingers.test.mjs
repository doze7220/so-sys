/**
 * @file 挟んだ指の本数と重なりの規則（js/book/bookFingers.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookFingers } from '../../js/book/bookFingers.js';
import { createBookState } from '../../js/book/bookState.js';
import { resetFeel, setFeel } from '../../js/core/feel.js';

/**
 * 10ページの作り物の本の状態と、指の状態を作る。
 * @returns {{book: import('../../js/book/bookState.js').BookState,
 *   fingers: import('../../js/book/bookFingers.js').BookFingers}} 閉じた本と、指のない状態
 */
function make() {
  const pages = Array.from({ length: 10 }, () => ({ type: 'text', text: '' }));
  const book = createBookState({ id: 'test', title: null, cover: { leather: null }, pages });
  return { book, fingers: createBookFingers(book) };
}

test('閉じた本には、指を挟めない', () => {
  const { book, fingers } = make();
  assert.equal(fingers.room('spread'), 'none');
  assert.equal(fingers.room('single'), 'none');
  assert.equal(fingers.insert('spread'), false);
  assert.deepStrictEqual(fingers.pages, []);
  book.turnTo('spread', 6);
  assert.equal(book.closed, 'back');
  assert.equal(fingers.room('spread'), 'none');
  assert.equal(fingers.insert('spread'), false);
  assert.deepStrictEqual(fingers.pages, []);
});

test('開いた本には、読んでいるページに指を挟め、同じ所にはもう挟めない', () => {
  const { book, fingers } = make();
  book.goTo(3);
  assert.equal(fingers.room('spread'), 'free');
  assert.equal(fingers.insert('spread'), true);
  assert.deepStrictEqual(fingers.pages, [3]);
  assert.equal(fingers.room('spread'), 'none');
  assert.equal(fingers.insert('spread'), false);
  assert.deepStrictEqual(fingers.pages, [3]);
});

test('両方の見せ方で、右と左のどちらのページの指でも同じ所とみなす', (t) => {
  t.after(resetFeel);
  setFeel('fingerMax', 2);
  for (const [inserted, facing] of [[2, 3], [3, 2]]) {
    const { book, fingers } = make();
    book.goTo(inserted);
    fingers.insert('spread');
    book.goTo(facing);
    assert.equal(fingers.room('spread'), 'none', `${inserted} ${facing}`);
    assert.equal(fingers.room('single'), 'none', `${inserted} ${facing}`);
  }
  const { book, fingers } = make();
  book.goTo(3);
  fingers.insert('spread');
  for (const page of [1, 4]) {
    book.goTo(page);
    assert.equal(fingers.room('spread'), 'free', `${page}`);
    assert.equal(fingers.room('single'), 'free', `${page}`);
  }
});

test('上限の本数を挟むと full になり、指のある所は上限でも none になる', (t) => {
  t.after(resetFeel);
  for (const [max, pages] of [[1, [1]], [2, [1, 3]], [3, [1, 3, 5]]]) {
    setFeel('fingerMax', max);
    const { book, fingers } = make();
    for (const page of pages) {
      book.goTo(page);
      assert.equal(fingers.room('single'), 'free', `${max} ${page}`);
      assert.equal(fingers.insert('single'), true, `${max} ${page}`);
    }
    assert.equal(fingers.room('single'), 'none', `${max}`);
    book.goTo(9);
    assert.equal(fingers.room('single'), 'full', `${max}`);
    assert.equal(fingers.insert('single'), false, `${max}`);
    assert.deepStrictEqual(fingers.pages, pages);
  }
});

test('挟んだページは、挟んだ順の、凍結した写しになる', (t) => {
  t.after(resetFeel);
  setFeel('fingerMax', 2);
  const { book, fingers } = make();
  book.goTo(7);
  fingers.insert('spread');
  const first = fingers.pages;
  book.goTo(2);
  fingers.insert('spread');
  assert.deepStrictEqual(fingers.pages, [7, 2]);
  assert.deepStrictEqual(first, [7]);
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(fingers.pages));
});

test('指は、ページを指定して抜くか、すべて抜ける', (t) => {
  t.after(resetFeel);
  setFeel('fingerMax', 2);
  const { book, fingers } = make();
  book.goTo(7);
  fingers.insert('spread');
  book.goTo(2);
  fingers.insert('spread');
  assert.equal(fingers.remove(3), false);
  assert.deepStrictEqual(fingers.pages, [7, 2]);
  assert.equal(fingers.remove(7), true);
  assert.deepStrictEqual(fingers.pages, [2]);
  assert.equal(fingers.remove(7), false);
  book.goTo(7);
  assert.equal(fingers.room('spread'), 'free');
  fingers.insert('spread');
  fingers.clear();
  assert.deepStrictEqual(fingers.pages, []);
  assert.equal(fingers.room('spread'), 'free');
});
