/**
 * @file 数字と持ち物の状態（js/book/charSheet.js）の規則と、冒険の記憶と組にした判定を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCharSheet } from '../../js/book/charSheet.js';
import { createBookMemory, startMemory } from '../../js/book/bookMemory.js';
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

test('自分でも同じ数を足して選んでも破ったことにならず、もう1つ多いと破ったことになる', () => {
  for (const [by, broken] of [[2, false], [3, true]]) {
    const { sheet, memory, pick } = setup();
    pick('start', 'road');
    sheet.write('体力', by);
    pick('pot', 'road');
    assert.equal(memory.snapshot.broken, broken, String(by));
  }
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

const KEY = '小さな鍵';

/**
 * アイテムのある作り物の本を作る。porch に鍵があり、down と hall の store への選択肢は鍵を使う。
 * pot は体力を2、spring は3増やし、trap は3減らす。どの項目からも、どの項目へも行ける。
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeThingBook() {
  const ids = ['start', 'porch', 'down', 'hall', 'store', 'pot', 'spring', 'trap', 'road'];
  const item = (id, overrides = {}) => ({
    id,
    text: '本文',
    choices: ids.map((to) => ({
      to, text: '進む', ...(to === 'store' && (id === 'down' || id === 'hall') ? { uses: [KEY] } : {}),
    })),
    ...overrides,
  });
  const overrides = {
    start: { page: 1 },
    porch: { things: [{ name: KEY, picture: 'key' }] },
    pot: { changes: [{ stat: '体力', by: 2 }] },
    spring: { changes: [{ stat: '体力', by: 3 }] },
    trap: { changes: [{ stat: '体力', by: -3 }] },
  };
  const { book, problem } = parseBook({
    id: 'things',
    sheet: { stats: [{ name: '体力', add: 5, dice: 0, divide: 1 }], belongings: ['ランタン'] },
    items: ids.map((id) => item(id, overrides[id])),
  });
  assert.equal(problem, null);
  return book;
}

/**
 * 本、数字と持ち物、記憶を組にする。
 * @param {object} [options] book は本、place と reached は記憶の差し替え
 * @returns {object} sheet、memory、pick（項目で行き先を選ぶ）、get（項目の鍵を取る）、changes（onChange の回数）
 */
function setupThings({ book = makeThingBook(), ...remembered } = {}) {
  let count = 0;
  const sheet = createCharSheet({
    rules: book.sheet, items: book.items, random: dice(3), onChange: () => { count += 1; },
  });
  const memory = createBookMemory(book.items, { ...startMemory(book.items), ...remembered });
  const pick = (from, to) => {
    const page = book.pages.find((p) => p.type === PAGE_KIND.ITEM && p.id === from);
    const index = page.choices.findIndex((choice) => choice.to === to);
    return sheet.choose(from, to,
      (raised, unmet) => memory.choose(page, index, raised, unmet), page.choices[index].uses);
  };
  const get = (id = 'porch', name = KEY) => sheet.take(id, name, () => memory.take(id));
  return { sheet, memory, pick, get, changes: () => count };
}

test('取ると、持ち物の末尾に足して印を残す。ルールどおりかで、破ったことになる', () => {
  const cases = [
    ['いま居る場面', {}, [['start', 'porch']], true],
    ['着いたことのある項目へ戻って', {}, [['start', 'porch'], ['porch', 'road']], true],
    ['開いただけ', {}, [['start', 'road']], false],
    ['場面が分からない', { place: null, reached: null }, [], true],
  ];
  for (const [label, remembered, moves, lawful] of cases) {
    const { sheet, memory, pick, get, changes } = setupThings(remembered);
    for (const [from, to] of moves) pick(from, to);
    const before = changes();
    assert.equal(get(), true, label);
    assert.equal(changes(), before + 1, label);
    assert.deepEqual(sheet.snapshot.belongings, ['ランタン', KEY], label);
    assert.deepEqual(sheet.snapshot.taken, [{ id: 'porch', name: KEY, lawful }], label);
    assert.equal(memory.snapshot.broken, !lawful, label);
    assert.ok(Object.isFrozen(sheet.snapshot.taken), label);
    assert.ok(Object.isFrozen(sheet.snapshot.taken[0]), label);
  }
});

test('同じものは2度取れず、ないアイテムは取れない。そのときは judge も onChange も呼ばない', () => {
  const { sheet, get, changes } = setupThings();
  assert.equal(get(), true);
  const { snapshot } = sheet;
  const judge = () => assert.fail('judge を呼んではならない');
  assert.equal(sheet.take('porch', KEY, judge), false);
  assert.equal(sheet.take('porch', '石', judge), false);
  assert.equal(sheet.take('road', KEY, judge), false);
  assert.equal(sheet.take('gone', KEY, judge), false);
  assert.equal(sheet.snapshot, snapshot);
  assert.equal(changes(), 1);
  const plain = createCharSheet({ random: dice(1) });
  assert.equal(plain.take('porch', KEY, judge), false);
});

test('持って使うと持ち物から消えて印は残り、持たずに選ぶと破ったことになる', () => {
  for (const from of ['down', 'hall']) {
    const held = setupThings();
    held.pick('start', 'porch');
    held.get();
    held.pick('porch', from);
    held.pick(from, 'store');
    assert.equal(held.memory.snapshot.broken, false, from);
    assert.deepEqual(held.sheet.snapshot.belongings, ['ランタン'], from);
    assert.equal(held.sheet.snapshot.taken.length, 1, from);
    assert.equal(held.get(), false, from);

    const empty = setupThings();
    empty.pick('start', from);
    empty.pick(from, 'store');
    assert.equal(empty.memory.snapshot.broken, true, from);
    assert.deepEqual(empty.sheet.snapshot.belongings, ['ランタン'], from);
  }
});

test('使ったあとに戻って同じ選択肢を選び直しても、場面が分からなくても、破ったことにならない', () => {
  const again = setupThings();
  again.pick('start', 'porch');
  again.get();
  again.pick('porch', 'down');
  again.pick('down', 'store');
  again.pick('down', 'store');
  assert.equal(again.memory.snapshot.broken, false);

  const unknown = setupThings({ place: null, reached: null });
  unknown.pick('down', 'store');
  assert.equal(unknown.memory.snapshot.broken, false);
});

test('要る持ち物が一部しかなければ、unmet を渡して、どれも消さない。揃えば1つずつ消す', () => {
  const { sheet, get } = setupThings();
  get();
  const judged = [];
  const judge = (raised, unmet) => judged.push(unmet);
  sheet.choose('down', 'store', judge, [KEY, '縄']);
  assert.deepEqual(sheet.snapshot.belongings, ['ランタン', KEY]);
  sheet.choose('down', 'store', judge, [KEY, 'ランタン']);
  assert.deepEqual(sheet.snapshot.belongings, []);
  assert.deepEqual(judged, [true, false]);
});

test('始まりで選ぶ前に取って始めると破ったことになる', () => {
  const { sheet, memory, pick, get } = setupThings();
  get();
  pick('start', 'road');
  assert.equal(memory.snapshot.broken, true);
  assert.deepEqual(sheet.snapshot.belongings, ['ランタン', KEY]);
});

test('始まりへめくって戻って選ぶと、鍵も印も消えて、破っていない。新しい冒険でまた取れる', () => {
  const { sheet, memory, pick, get } = setupThings();
  pick('start', 'road');
  get();
  assert.equal(memory.snapshot.broken, true);
  pick('start', 'porch');
  assert.equal(memory.snapshot.broken, false);
  assert.deepEqual(sheet.snapshot.belongings, ['ランタン']);
  assert.deepEqual(sheet.snapshot.taken, []);
  assert.equal(get(), true);
  assert.equal(memory.snapshot.broken, false);
  pick('porch', 'start');
  assert.deepEqual(sheet.snapshot.taken, []);
  assert.equal(get(), true);
});

test('増えすぎは、本当の値に本が足した合計を加えた数より大きいとき', () => {
  const cases = [
    ['ちょうど', [['start', 'pot']], 2, false],
    ['1つ上', [['start', 'pot']], 3, true],
    ['書き直しの前に足す', [['start', 'road']], 2, true],
    ['複数の項目でちょうど', [['start', 'pot'], ['pot', 'spring']], 5, false],
    ['複数の項目で1つ上', [['start', 'pot'], ['pot', 'spring']], 6, true],
    ['減らす項目は合計に入れない（ちょうど）', [['start', 'pot'], ['pot', 'trap']], 2, false],
    ['減らす項目は合計に入れない（1つ上）', [['start', 'pot'], ['pot', 'trap']], 3, true],
    ['新しい冒険のあと', [['start', 'pot'], ['pot', 'start'], ['start', 'road']], 1, true],
  ];
  for (const [label, moves, by, broken] of cases) {
    const { sheet, memory, pick } = setupThings();
    for (const [from, to] of moves) pick(from, to);
    sheet.write('体力', by);
    pick(moves.at(-1)[1], 'road');
    assert.equal(memory.snapshot.broken, broken, label);
  }
});

test('消えない火の洞窟では、down でも hall でも、鍵を持って使えば守り、持たなければ破る', () => {
  const file = new URL('../../books/kienai-hi/book.json', import.meta.url);
  const { book, problem } = parseBook(JSON.parse(readFileSync(file, 'utf8')));
  assert.equal(problem, null);
  const start = startMemory(book.items).place;
  for (const from of ['down', 'hall']) {
    for (const take of [true, false]) {
      // 鍵のある porch を通って from に居るところから
      const { sheet, memory, pick, get } = setupThings({ book, place: from, reached: [start, 'porch', from] });
      if (take) assert.equal(get(), true);
      pick(from, 'store');
      assert.equal(memory.snapshot.broken, !take, `${from} ${take}`);
      assert.ok(!sheet.snapshot.belongings.includes(KEY), `${from} ${take}`);
    }
  }
});

/**
 * 体力の行を指定して、数字と持ち物を作る。
 * @param {object} [numbers] 体力の行の差し替え（value、truth、crossed）
 * @returns {object} setup の戻り値
 */
function setupBody(numbers = {}) {
  const body = { name: '体力', first: 8, value: 8, truth: 8, crossed: [], ...numbers };
  return setup({ saved: { stats: [body], fresh: false } });
}

/**
 * 行の、シートの数字、本当の値、前の数字を取り出す。
 * @param {object} row 欄の行
 * @returns {Array} [value, truth, crossed]
 */
function numbersOf({ value, truth, crossed }) {
  return [value, truth, [...crossed]];
}

test('adjust は実際に動いた数を返し、0 で止まった分は戻さない', () => {
  const { sheet, row, changes } = setupBody({ value: 1, truth: 1 });
  const moved = sheet.adjust('体力', -2);
  assert.deepEqual(moved, { name: '体力', value: -1, truth: -1, before: { value: 1, crossed: [] } });
  assert.deepEqual(numbersOf(row()), [0, 0, [1]]);
  assert.equal(sheet.revert(moved), true);
  assert.deepEqual(numbersOf(row()), [1, 1, []]);
  assert.equal(changes(), 2);
});

test('どちらの数字も動かなければ、adjust は null を返し、onChange を呼ばない', () => {
  const { sheet, changes } = setupBody({ value: 0, truth: 0 });
  assert.equal(sheet.adjust('体力', -2), null);
  assert.equal(sheet.adjust('ない欄', -2), null);
  assert.equal(changes(), 0);
});

test('シートの数字と本当の値は、それぞれ動いた分だけを戻す', () => {
  for (const [value, truth, expected] of [[1, 5, [-1, -2]], [5, 1, [-2, -1]], [0, 5, [0, -2]], [5, 0, [-2, 0]]]) {
    const { sheet, row } = setupBody({ value, truth, crossed: [7] });
    const moved = sheet.adjust('体力', -2);
    assert.deepEqual([moved.value, moved.truth], expected);
    assert.equal(sheet.revert(moved), true);
    assert.deepEqual(numbersOf(row()), [value, truth, [7]]);
  }
});

test('戻すと引いた線も消え、前の数字が3つある欄でも元の並びに戻る', () => {
  const { sheet, row } = setupBody({ crossed: [11, 10, 9] });
  const moved = sheet.adjust('体力', -2);
  assert.deepEqual(numbersOf(row()), [6, 6, [10, 9, 8]]);
  assert.equal(sheet.revert(moved), true);
  assert.deepEqual(numbersOf(row()), [8, 8, [11, 10, 9]]);
});

test('間に読者が書き換えたら、書いた数字に線を引いて、動いた分だけを足し戻す', () => {
  const { sheet, row } = setupBody();
  const moved = sheet.adjust('体力', -2);
  sheet.write('体力', -1);
  assert.equal(sheet.revert(moved), true);
  assert.deepEqual(numbersOf(row()), [7, 8, [8, 6, 5]]);
});

test('読者が書き換えて元の数字に戻していれば、戻すと動く前の形になる', () => {
  const { sheet, row } = setupBody();
  const moved = sheet.adjust('体力', -2);
  sheet.write('体力', -1);
  sheet.write('体力', 1, true);
  assert.equal(sheet.revert(moved), true);
  assert.deepEqual(numbersOf(row()), [8, 8, []]);
});

test('続けて2回減らして後ろから戻すと、元の形になる', () => {
  const { sheet, row } = setupBody({ crossed: [9] });
  const first = sheet.adjust('体力', -2);
  const second = sheet.adjust('体力', -2);
  assert.equal(sheet.revert(second), true);
  assert.deepEqual(numbersOf(row()), [6, 6, [9, 8]]);
  assert.equal(sheet.revert(first), true);
  assert.deepEqual(numbersOf(row()), [8, 8, [9]]);
});

test('setBack は2つの数字を渡した数にし、シートの数字が変わったら前の行を返して線を引く', () => {
  const { sheet, row, changes } = setupBody({ value: 4, truth: 3, crossed: [8] });
  const before = sheet.setBack('体力', { value: 7, truth: 6 });
  assert.deepEqual(numbersOf(before), [4, 3, [8]]);
  assert.deepEqual(numbersOf(row()), [7, 6, [8, 4]]);
  assert.equal(sheet.setBack('体力', { value: 7, truth: 5 }), null);
  assert.deepEqual(numbersOf(row()), [7, 5, [8, 4]]);
  assert.equal(changes(), 2);
  assert.equal(sheet.setBack('体力', { value: 7, truth: 5 }), null);
  assert.equal(sheet.setBack('ない欄', { value: 1, truth: 1 }), null);
  assert.equal(changes(), 2);
  sheet.setBack('体力', { value: 200, truth: -1 });
  assert.deepEqual(numbersOf(row()), [99, 0, [8, 4, 7]]);
});

test('adjust・revert・setBack のあとの読者の書き換えは、続きでも新しい書き直しになる', () => {
  const moves = [
    (sheet) => sheet.adjust('体力', -1),
    (sheet) => sheet.revert({ name: '体力', value: 1, truth: 1, before: { value: 5, crossed: [] } }),
    (sheet) => sheet.setBack('体力', { value: 3, truth: 3 }),
  ];
  for (const move of moves) {
    const { sheet, row } = setupBody();
    sheet.write('体力', 1);
    move(sheet);
    const { value, crossed } = row();
    sheet.write('体力', 1, true);
    assert.deepEqual(row().crossed, [...crossed, value].slice(-3));
  }
});

test('戻した数は本が足した合計に入らず、選んでも増えすぎにならない', () => {
  const { sheet, memory, pick } = setup();
  pick('start', 'road');
  sheet.revert(sheet.adjust('体力', -2));
  pick('road', 'end');
  assert.equal(memory.snapshot.broken, false);
  sheet.write('体力', 1);
  pick('road', 'end');
  assert.equal(memory.snapshot.broken, true);
});

test('onRestore は、初めに戻すときだけ呼ぶ', () => {
  const book = makeBook();
  let restored = 0;
  const sheet = createCharSheet({
    rules: book.sheet, items: book.items, random: dice(3), onRestore: () => { restored += 1; },
  });
  sheet.choose('start', 'road', () => {});
  sheet.revert(sheet.adjust('体力', -2));
  sheet.adjust('体力', -2);
  sheet.setBack('体力', { value: 5, truth: 5 });
  sheet.write('体力', 1);
  sheet.choose('road', 'trap', () => {});
  assert.equal(restored, 0);
  sheet.choose('trap', 'start', () => {});
  assert.equal(restored, 1);
  sheet.choose('start', 'road', () => {});
  assert.equal(restored, 1);
  sheet.choose('road', 'pot', () => {});
  sheet.choose('start', 'road', () => {});
  assert.equal(restored, 2);
});
