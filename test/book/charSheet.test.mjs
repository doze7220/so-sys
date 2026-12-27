/**
 * @file 数字と持ち物の状態（js/book/charSheet.js）の規則と、冒険の記憶と組にした判定を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharSheet } from '../../js/book/charSheet.js';
import { createBookMemory } from '../../js/book/bookMemory.js';
import { emptyBook, parseBook } from '../../js/data/bookFormat.js';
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
 * 作り物の本を作る。start が始まり、pot は体力を2増やし、trap は3減らす。
 * @param {object} [startOverrides] 始まりの項目の差し替え
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeBook(startOverrides = {}) {
  const targets = ['start', 'pot', 'road', 'trap', 'end'];
  const { book, problem } = parseBook({
    id: 'test',
    sheet: {
      stats: [
        { name: '技術点', add: 7, dice: 1, divide: 2 },
        { name: '体力', add: 5, dice: 1, divide: 1 },
      ],
      belongings: ['空のランタン'],
    },
    items: [
      makeItem('start', targets, { page: 1, ...startOverrides }),
      makeItem('pot', targets, { changes: [{ stat: '体力', by: 2 }] }),
      makeItem('road', targets),
      makeItem('trap', targets, { changes: [{ stat: '体力', by: -3 }] }),
      makeItem('end', ['巻末', 'start']),
    ],
  });
  assert.equal(problem, null);
  return book;
}

/**
 * 指定した目が順に出る乱数を作る。並びを使い切ったら、初めに戻る。
 * @param {number[]} faces 出る目
 * @returns {() => number} 乱数
 */
function dice(...faces) {
  let i = 0;
  return () => (faces[i++ % faces.length] - 0.5) / 6;
}

/**
 * 本、数字と持ち物、記憶を組にする。ダイスはすべて 3（技術点 9、体力 8）。
 * @param {object} [options] saved と、始まりの項目の差し替え start
 * @returns {object} sheet、memory、pick（項目で行き先を選ぶ）、row（欄の行）、changes（onChange の回数）
 */
function setup({ saved, start } = {}) {
  const book = makeBook(start);
  let count = 0;
  const sheet = createCharSheet({
    rules: book.sheet, items: book.items, saved, random: dice(3), onChange: () => { count += 1; },
  });
  const memory = createBookMemory(book.items);
  const pick = (from, to) => {
    const page = book.pages.find((p) => p.type === PAGE_KIND.ITEM && p.id === from);
    const index = page.choices.findIndex((choice) => choice.to === to);
    return sheet.choose(from, to, (raised) => memory.choose(page, index, raised));
  };
  const row = (name = '体力') => sheet.snapshot.stats.find((r) => r.name === name);
  return { sheet, memory, pick, row, changes: () => count };
}

test('初めの数字は、目が 1 なら最小、6 なら最大になり、value と truth も同じになる', () => {
  const book = makeBook();
  for (const [face, numbers] of [[1, [8, 6]], [6, [10, 11]]]) {
    const { snapshot } = createCharSheet({ rules: book.sheet, items: book.items, random: dice(face) });
    assert.deepEqual(snapshot.stats.map((r) => r.first), numbers);
    for (const r of snapshot.stats) {
      assert.equal(r.value, r.first);
      assert.equal(r.truth, r.first);
      assert.deepEqual(r.crossed, []);
    }
  }
});

test('決まった目の並びで決まった数字になり、saved がなければ初めの状態になる', () => {
  const book = makeBook();
  let changed = 0;
  const { snapshot } = createCharSheet({
    rules: book.sheet, items: book.items, random: dice(5, 2), onChange: () => { changed += 1; },
  });
  assert.deepEqual(snapshot.stats.map((r) => r.value), [10, 7]);
  assert.equal(snapshot.fresh, true);
  assert.deepEqual(snapshot.done, []);
  assert.deepEqual(snapshot.belongings, ['空のランタン']);
  assert.equal(changed, 0);
});

test('saved にある欄はそのまま使い、ない欄だけを決める。持ち物がなければ初めの持ち物になる', () => {
  const saved = {
    stats: [{ name: '体力', first: 6, value: 4, truth: 5, crossed: [6] }], done: ['pot'], fresh: false,
  };
  const { sheet, row } = setup({ saved });
  assert.deepEqual(row(), saved.stats[0]);
  assert.equal(row('技術点').first, 9);
  assert.deepEqual(sheet.snapshot.belongings, ['空のランタン']);
  assert.deepEqual(sheet.snapshot.done, ['pot']);
  assert.equal(sheet.snapshot.fresh, false);
});

test('シートのない本とページのない本でも動き、判定は破っていないになる', () => {
  for (const book of [emptyBook(), parseBook({ id: 'plain', items: [makeItem('s', ['巻末'], { page: 1 })] }).book]) {
    const sheet = createCharSheet({ rules: book.sheet, items: book.items, random: dice(1) });
    assert.deepEqual(sheet.snapshot.stats, []);
    assert.deepEqual(sheet.snapshot.belongings, []);
    assert.equal(sheet.write('体力', 1), false);
    sheet.adjust('体力', 1);
    const judged = [];
    assert.deepEqual(sheet.choose('s', '巻末', (raised) => judged.push(raised)), []);
    assert.deepEqual(judged, [false]);
  }
});

test('選択肢で着いたときの書き直しは、そこで選んでも、戻って選び直しても、1度だけ', () => {
  const { pick, row, sheet } = setup();
  pick('start', 'pot');
  assert.equal(row().value, 10);
  assert.equal(row().truth, 10);
  pick('pot', 'road');
  pick('pot', 'road');
  pick('road', 'pot');
  assert.equal(row().value, 10);
  assert.deepEqual(sheet.snapshot.done, ['pot']);
});

test('めくって開いた項目は、選んだときに1度だけ書き直す', () => {
  const { pick, row } = setup();
  assert.equal(row().value, 8);
  pick('pot', 'road');
  assert.equal(row().value, 10);
  pick('pot', 'road');
  assert.equal(row().value, 10);
});

test('始まりの項目の書き直しは、着いたときではなく、そこで選んだときに行う', () => {
  const { pick, row } = setup({ start: { changes: [{ stat: '体力', by: 1 }] } });
  pick('start', 'road');
  assert.equal(row().value, 9);
  pick('road', 'start');
  assert.equal(row().value, 8);
  pick('start', 'road');
  assert.equal(row().value, 9);
});

test('増やすと破ったことになる。1つの欄だけ大きくても同じ', () => {
  const { sheet, memory, pick } = setup();
  pick('start', 'road');
  sheet.write('技術点', 1);
  sheet.write('体力', -1);
  pick('road', 'road');
  assert.equal(memory.snapshot.broken, true);
});

test('減らす、減らして戻す、増やして戻すは、破ったことにならない', () => {
  for (const writes of [[-1], [-2, 2], [2, -2], [-1, 3, -2]]) {
    const { sheet, memory, pick } = setup();
    pick('start', 'road');
    for (const by of writes) sheet.write('体力', by);
    pick('road', 'road');
    assert.equal(memory.snapshot.broken, false, String(writes));
  }
});

test('減らしてから本が増やしても破ったことにならず、自分で先に足してから本が増やすと破ったことになる', () => {
  for (const [by, broken] of [[-2, false], [2, true]]) {
    const { sheet, memory, pick } = setup();
    pick('start', 'road');
    sheet.write('体力', by);
    pick('road', 'pot');
    pick('pot', 'road');
    assert.equal(memory.snapshot.broken, broken);
  }
});

test('めくって開いた項目で、先に自分で足して選ぶと破ったことになる', () => {
  const { sheet, memory, pick } = setup();
  pick('start', 'road');
  sheet.write('体力', 2);
  pick('pot', 'road');
  assert.equal(memory.snapshot.broken, true);
});

test('0 で止まる。読者が 0 にしたあと本が減らしても、破ったことにならない', () => {
  const { sheet, memory, pick, row } = setup();
  pick('start', 'road');
  sheet.write('体力', -100);
  assert.equal(row().value, 0);
  assert.equal(sheet.write('体力', -1), false);
  pick('road', 'trap');
  pick('trap', 'road');
  assert.equal(row().value, 0);
  assert.equal(row().truth, 5);
  assert.equal(memory.snapshot.broken, false);
  sheet.adjust('体力', -100);
  assert.equal(row().truth, 0);
});

test('99 で止まる。本の増減で両方が 99 にそろえば、破ったことにならない', () => {
  const { sheet, memory, pick, row } = setup();
  pick('start', 'road');
  sheet.write('体力', 200);
  assert.equal(row().value, 99);
  assert.equal(sheet.write('体力', 1), false);
  sheet.adjust('体力', 200);
  assert.equal(row().value, 99);
  assert.equal(row().truth, 99);
  pick('road', 'road');
  assert.equal(memory.snapshot.broken, false);
});

test('始まりで選んだときに増やしてあれば、新しい冒険で破ったことになり、一言も「破った」になる', () => {
  const { sheet, memory, pick } = setup();
  sheet.write('体力', 1);
  pick('start', 'end');
  assert.equal(memory.snapshot.broken, true);
  pick('end', '巻末');
  assert.equal(memory.snapshot.epilogue, 'broken');
});

test('結末から巻末へ選ぶときに増やすと、一言は「破った」になる', () => {
  const { sheet, memory, pick } = setup();
  pick('start', 'end');
  sheet.write('体力', 1);
  pick('end', '巻末');
  assert.equal(memory.snapshot.epilogue, 'broken');
});

test('選択肢で始まりに着くと初めに戻り、first は変わらない', () => {
  const { sheet, pick, row } = setup();
  pick('start', 'pot');
  sheet.write('体力', -3);
  pick('pot', 'start');
  assert.deepEqual(row(), { name: '体力', first: 8, value: 8, truth: 8, crossed: [] });
  assert.deepEqual(sheet.snapshot.done, []);
  assert.equal(sheet.snapshot.fresh, true);
});

test('始まりに着いてから書き換えて選んでも消えず、増やしていれば破ったことになる', () => {
  const { sheet, memory, pick, row } = setup();
  pick('start', 'road');
  pick('road', 'start');
  sheet.write('体力', 1);
  pick('start', 'road');
  assert.equal(row().value, 9);
  assert.equal(memory.snapshot.broken, true);
});

test('作った直後に、始まりで減らして選んでも消えない', () => {
  const { sheet, pick, row } = setup();
  sheet.write('体力', -1);
  pick('start', 'road');
  assert.equal(row().value, 7);
});

test('自分でめくって始まりへ戻って選ぶと、初めに戻る（着いたあと別の項目で選んだときも）', () => {
  const first = setup();
  first.pick('start', 'pot');
  first.pick('start', 'road');
  assert.equal(first.row().value, 8);
  assert.deepEqual(first.sheet.snapshot.done, []);

  const second = setup();
  second.pick('start', 'road');
  second.pick('road', 'start');
  second.pick('pot', 'road');
  second.pick('start', 'road');
  assert.equal(second.row().value, 8);
  assert.equal(second.row().first, 8);
});

test('1回の書き直しは前の数字を1つ残し、3つまで残す', () => {
  const { sheet, row } = setup();
  sheet.write('体力', -1);
  assert.deepEqual(row().crossed, [8]);
  sheet.write('体力', -1);
  sheet.write('体力', -1);
  sheet.write('体力', -1);
  assert.deepEqual(row().crossed, [7, 6, 5]);
});

test('続きの書き換えは始まりの数字1つにまとめ、始まりに戻ると何も残さない', () => {
  const { sheet, row } = setup();
  sheet.write('体力', -1);
  sheet.write('体力', -1);
  sheet.write('体力', -1, true);
  sheet.write('体力', -1, true);
  assert.deepEqual(row().crossed, [8, 7]);
  sheet.write('体力', 3, true);
  assert.equal(row().value, 7);
  assert.deepEqual(row().crossed, [8]);
  sheet.write('体力', -1, true);
  assert.deepEqual(row().crossed, [8, 7]);
});

test('始まりがないときと、本が書き直したあとと、初めに戻したあとは、続きでも新しい書き直しになる', () => {
  const { sheet, pick, row } = setup();
  sheet.write('体力', -1, true);
  assert.deepEqual(row().crossed, [8]);
  sheet.adjust('体力', 2);
  assert.deepEqual(row().crossed, [8, 7]);
  sheet.write('体力', -1, true);
  assert.deepEqual(row().crossed, [8, 7, 9]);
  pick('road', 'start');
  sheet.write('体力', -1, true);
  assert.deepEqual(row().crossed, [8]);
});

test('choose は本が書き直した欄の前の行を返し、初めに戻したときは返さない', () => {
  const { pick, row } = setup();
  const old = row();
  assert.deepEqual(pick('start', 'pot'), [old]);
  assert.deepEqual(pick('pot', 'road'), []);
  assert.deepEqual(pick('trap', 'start'), []);
});

test('from と to の両方が同じ欄を書き直すと、最初の前の行を1つだけ返し、順に全部足す', () => {
  const { pick, row } = setup();
  const old = row();
  assert.deepEqual(pick('pot', 'trap'), [old]);
  assert.equal(row().value, 7);
  assert.deepEqual(row().crossed, [8, 10]);
});

test('onChange は、値が変わったときに1回だけ呼ぶ', () => {
  const { sheet, pick, changes } = setup();
  pick('start', 'pot');
  assert.equal(changes(), 1);
  sheet.write('体力', -1);
  assert.equal(changes(), 2);
  sheet.write('ない欄', 1);
  sheet.adjust('ない欄', 1);
  sheet.write('体力', 0);
  assert.equal(changes(), 2);
  sheet.adjust('体力', 1);
  assert.equal(changes(), 3);
});

test('snapshot は中まで凍結している', () => {
  const { sheet, pick } = setup();
  pick('start', 'pot');
  const { snapshot } = sheet;
  for (const value of [snapshot, snapshot.stats, snapshot.belongings, snapshot.done]) {
    assert.ok(Object.isFrozen(value));
  }
  for (const r of snapshot.stats) {
    assert.ok(Object.isFrozen(r));
    assert.ok(Object.isFrozen(r.crossed));
  }
});
