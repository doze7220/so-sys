/**
 * @file 冒険の記憶と判定（js/book/bookMemory.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookMemory, startMemory } from '../../js/book/bookMemory.js';
import { createBookState } from '../../js/book/bookState.js';
import { emptyBook, parseBook } from '../../js/data/bookFormat.js';
import { pageOfTarget } from '../../js/data/bookPages.js';
import { PAGE_KIND } from '../../js/core/pageKind.js';

/**
 * 行き先の並びから、作り物の項目を作る。
 * @param {string} id 項目の ID
 * @param {string[]} targets 選択肢の行き先
 * @param {object} [overrides] 差し替える項目
 * @returns {object} 項目のデータ
 */
function makeItem(id, targets, overrides = {}) {
  return { id, text: '本文', choices: targets.map((to) => ({ to, text: '進む' })), ...overrides };
}

/**
 * 作り物の小さな本を作る。start が始まり、end と bad が結末。
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeBook() {
  const { book, problem } = parseBook({
    id: 'test',
    ownerLabel: '持ち主',
    items: [
      makeItem('start', ['a', 'b'], { page: 1 }),
      makeItem('a', ['b', 'end']),
      makeItem('b', ['a', 'c', 'c']),
      makeItem('c', ['end']),
      makeItem('end', ['巻末', 'start']),
      makeItem('bad', ['巻末']),
    ],
  });
  assert.equal(problem, null);
  return book;
}

/**
 * 本と記憶を組にして、項目の ID と選択肢の番号で選べるようにする。
 * @param {object} [saved] 保存してあった記憶
 * @returns {object} book、memory、pick（選ぶ口）、changes（onChange の回数を返す）
 */
function setup(saved) {
  const book = makeBook();
  let count = 0;
  const memory = createBookMemory(book.items, saved, () => { count += 1; });
  const page = (id) => book.pages.find((p) => p.type === PAGE_KIND.ITEM && p.id === id);
  return {
    book,
    memory,
    page,
    pick: (id, index) => memory.choose(page(id), index),
    changes: () => count,
  };
}

/**
 * 場面が分からない記憶を作る。
 * @returns {object} 記憶の値
 */
function unknownPlace() {
  return { ...startMemory(makeBook().items), place: null };
}

test('始めて開いた本は、物語の始まりに居て、何も数えていない', () => {
  const { memory, changes } = setup();
  assert.deepEqual(memory.snapshot, {
    place: 'start', broken: false, adventures: 0, epilogue: null, visits: [], picks: [],
  });
  assert.equal(changes(), 0);
});

test('始まりで選ぶと、新しい冒険が始まって true を返し、行き先に居る', () => {
  const { memory, pick, changes } = setup();
  assert.equal(pick('start', 0), true);
  assert.equal(memory.snapshot.adventures, 1);
  assert.equal(memory.snapshot.broken, false);
  assert.equal(memory.snapshot.place, 'a');
  assert.equal(changes(), 1);
});

test('いま居る場面で選ぶのはルールどおりで、行き先がいま居る場面と同じ選び方も破らない', () => {
  const { memory, pick } = setup();
  pick('start', 0);
  assert.equal(pick('a', 0), false);
  assert.equal(memory.snapshot.broken, false);
  assert.equal(memory.snapshot.place, 'b');
  // 前のページに戻って、同じ選択肢をもう一度選ぶ。
  pick('a', 0);
  assert.equal(memory.snapshot.broken, false);
  assert.equal(memory.snapshot.place, 'b');
});

test('ほかの場面で選ぶと破ったことになり、新しい冒険まで変わらない', () => {
  const { memory, pick } = setup();
  pick('start', 0);
  pick('c', 0);
  assert.equal(memory.snapshot.broken, true);
  assert.equal(memory.snapshot.place, 'end');
  pick('end', 0);
  assert.equal(memory.snapshot.broken, true);
  pick('start', 1);
  assert.equal(memory.snapshot.broken, false);
});

test('始まりで選ぶと、死んだあと、途中、続けて2回のどれでも数え直す', () => {
  const { memory, pick } = setup();
  pick('start', 0);
  pick('bad', 0);
  assert.equal(memory.snapshot.broken, true);
  assert.equal(memory.snapshot.epilogue, 'broken');
  assert.equal(pick('start', 0), true);
  assert.deepEqual(
    [memory.snapshot.adventures, memory.snapshot.broken, memory.snapshot.epilogue],
    [2, false, null],
  );
  pick('a', 0);
  assert.equal(pick('start', 1), true);
  assert.equal(pick('start', 1), true);
  assert.equal(memory.snapshot.adventures, 4);
  assert.equal(memory.snapshot.broken, false);
});

test('結末で巻末へを選び、戻ってもう一度選んでも破らない', () => {
  const { memory, pick } = setup();
  pick('start', 0);
  pick('a', 1);
  pick('end', 0);
  assert.equal(memory.snapshot.epilogue, 'kept');
  assert.equal(memory.snapshot.place, 'end');
  pick('end', 0);
  assert.equal(memory.snapshot.broken, false);
  assert.equal(memory.snapshot.epilogue, 'kept');
});

test('居るはずのない結末から巻末へを選ぶと、破ったほうの一言になる', () => {
  const { memory, pick } = setup();
  pick('start', 0);
  pick('end', 0);
  assert.equal(memory.snapshot.broken, true);
  assert.equal(memory.snapshot.epilogue, 'broken');
});

test('出た一言は、ほかのページで破っても変わらず、次の巻末へで変わり、新しい冒険で消える', () => {
  const { memory, pick } = setup();
  pick('start', 0);
  pick('a', 1);
  pick('end', 0);
  pick('b', 0);
  assert.equal(memory.snapshot.broken, true);
  assert.equal(memory.snapshot.epilogue, 'kept');
  pick('end', 0);
  assert.equal(memory.snapshot.epilogue, 'broken');
  pick('start', 0);
  assert.equal(memory.snapshot.epilogue, null);
});

test('場面が分からないまま途中で選ぶと、そこに居たものとみなす', () => {
  const { memory, pick } = setup(unknownPlace());
  pick('b', 1);
  assert.deepEqual(
    [memory.snapshot.broken, memory.snapshot.place, memory.snapshot.adventures],
    [false, 'c', 0],
  );
});

test('場面が分からないまま始まりで選ぶと、新しい冒険が始まる', () => {
  const { memory, pick } = setup(unknownPlace());
  assert.equal(pick('start', 0), true);
  assert.deepEqual(
    [memory.snapshot.broken, memory.snapshot.place, memory.snapshot.adventures],
    [false, 'a', 1],
  );
});

test('場面が分からないまま結末で巻末へを選ぶと、守ったほうの一言になり、結末に居る', () => {
  const { memory, pick } = setup(unknownPlace());
  pick('end', 0);
  assert.equal(memory.snapshot.broken, false);
  assert.equal(memory.snapshot.epilogue, 'kept');
  assert.equal(memory.snapshot.place, 'end');
});

test('累計は、着いた回数、読んだ回数、選択肢ごとに数え、新しい冒険でも消えない', () => {
  const { memory, pick } = setup();
  pick('start', 1);
  pick('b', 1);
  pick('start', 1);
  pick('b', 2);
  pick('c', 0);
  pick('end', 0);
  const visit = (id) => memory.snapshot.visits.find((v) => v.id === id);
  assert.deepEqual(visit('start'), { id: 'start', arrived: 0, read: 2 });
  assert.deepEqual(visit('b'), { id: 'b', arrived: 2, read: 2 });
  assert.deepEqual(visit('c'), { id: 'c', arrived: 2, read: 1 });
  assert.deepEqual(visit('end'), { id: 'end', arrived: 1, read: 1 });
  // 巻末は着いた回数に入らない。
  assert.equal(visit('巻末'), undefined);
  const counts = memory.snapshot.picks.map((p) => [p.from, p.to, p.nth, p.count]);
  assert.deepEqual(counts, [
    ['start', 'b', 1, 2],
    ['b', 'c', 1, 1],
    ['b', 'c', 2, 1],
    ['c', 'end', 1, 1],
    ['end', '巻末', 1, 1],
  ]);
});

test('項目でないページか、ない選択肢では、何も変えない', () => {
  const { book, memory, page, changes } = setup();
  const before = memory.snapshot;
  assert.equal(memory.choose(book.pages[0], 0), false);
  assert.equal(memory.choose(page('start'), 2), false);
  assert.deepEqual(memory.snapshot, before);
  assert.equal(changes(), 0);
});

test('ページを移っても、記憶は変わらず、onChange も呼ばれない', () => {
  const { book, memory, changes } = setup();
  const state = createBookState(book);
  const before = memory.snapshot;
  for (const id of ['end', 'c', 'start', '巻末']) {
    state.goTo(pageOfTarget(book, id));
  }
  assert.deepEqual(memory.snapshot, before);
  assert.equal(changes(), 0);
});

test('snapshot は凍結していて、渡した記憶は書き換えない', () => {
  const saved = structuredClone(startMemory(makeBook().items));
  const before = structuredClone(saved);
  const { memory, pick } = setup(saved);
  pick('start', 0);
  assert.deepEqual(saved, before);
  assert.equal(Object.isFrozen(memory.snapshot), true);
  assert.equal(Object.isFrozen(memory.snapshot.visits), true);
  assert.equal(Object.isFrozen(memory.snapshot.visits[0]), true);
  assert.equal(Object.isFrozen(memory.snapshot.picks[0]), true);
});

test('renewed は場面と今回の冒険を最初に戻して累計を引き継ぎ、状態は変えない', () => {
  const { memory, pick, changes } = setup();
  pick('start', 0);
  pick('bad', 0);
  const before = memory.snapshot;
  assert.deepEqual(memory.renewed(), {
    place: 'start',
    broken: false,
    adventures: 1,
    epilogue: null,
    visits: before.visits,
    picks: before.picks,
  });
  assert.deepEqual(memory.snapshot, before);
  assert.equal(changes(), 2);
});

test('項目が0個の本、始まりのない本、items を持たない本でも、例外が出ない', () => {
  const pagesBook = parseBook({ id: 'p', pages: [{ type: PAGE_KIND.TEXT, text: '本文' }] }).book;
  const noStart = parseBook({ id: 'n', items: [makeItem('a', ['a'])] }).book;
  for (const items of [[], noStart.items, pagesBook.items, emptyBook().items]) {
    assert.equal(startMemory(items).place, null);
    const memory = createBookMemory(items);
    assert.equal(memory.choose({ type: PAGE_KIND.BLANK }, 0), false);
    assert.equal(memory.snapshot.place, null);
    assert.equal(memory.snapshot.adventures, 0);
    assert.equal(memory.renewed().place, null);
  }
});

test('始まりのない本では、冒険した回数は増えない', () => {
  const { book } = parseBook({ id: 'n', items: [makeItem('a', ['a'])] });
  const memory = createBookMemory(book.items);
  const page = book.pages.find((p) => p.type === PAGE_KIND.ITEM);
  assert.equal(memory.choose(page, 0), false);
  assert.equal(memory.snapshot.adventures, 0);
  assert.equal(memory.snapshot.place, 'a');
});

test('raised を渡すと、道順どおりでも破ったことになる', () => {
  const { memory, page } = setup();
  memory.choose(page('start'), 0);
  assert.equal(memory.snapshot.broken, false);
  memory.choose(page('a'), 0, true);
  assert.equal(memory.snapshot.broken, true);
});

test('raised は、始まりで新しい冒険を始めたときにも効き、次の冒険には残らない', () => {
  const { memory, page } = setup();
  assert.equal(memory.choose(page('start'), 0, true), true);
  assert.equal(memory.snapshot.broken, true);
  memory.choose(page('start'), 0);
  assert.equal(memory.snapshot.broken, false);
});

test('結末から「巻末へ」を raised で選ぶと、一言は「破った」になる', () => {
  const { memory, page } = setup();
  memory.choose(page('start'), 0);
  memory.choose(page('a'), 1);
  memory.choose(page('end'), 0, true);
  assert.equal(memory.snapshot.epilogue, 'broken');
});
