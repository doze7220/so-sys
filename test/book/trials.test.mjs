/**
 * @file 判定と戦闘の途中（js/book/trials.js）の規則と、数字と持ち物、冒険の記憶と組にした判定を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrials } from '../../js/book/trials.js';
import { createCharSheet } from '../../js/book/charSheet.js';
import { createBookMemory, startMemory } from '../../js/book/bookMemory.js';
import { emptyBook, parseBook } from '../../js/data/bookFormat.js';
import { PAGE_KIND } from '../../js/core/pageKind.js';

/** 作り物の項目の ID（どの項目からも、すべての項目へ進める）。 */
const IDS = ['start', 'gate', 'luck', 'beast', 'brute', 'hall', 'hurt', 'dead'];

/** 読者が勝つ目、負ける目、引き分ける目（技術点 9 と 6 のとき）。 */
const WIN = [6, 6, 1, 1];
const LOSE = [1, 1, 6, 6];
const DRAW = [1, 1, 2, 3];

/**
 * 作り物の本を作る。gate と luck は判定、beast と brute は戦闘で、得な道は hall（gate と beast は start も）。
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeBook() {
  const extra = {
    start: { page: 1 },
    gate: { check: { stat: '技術点', cost: 0 } },
    luck: { check: { stat: '運勢点', cost: 1 } },
    beast: { fight: { name: '敵', skill: 6, life: 5 } },
    brute: { fight: { name: '敵', skill: 6, life: 4 } },
  };
  const isGood = (id, to) => (to === 'hall' && extra[id]) || (to === 'start' && (id === 'gate' || id === 'beast'));
  const { book, problem } = parseBook({
    id: 'test',
    sheet: {
      stats: [
        { name: '技術点', add: 7, dice: 1, divide: 2 },
        { name: '体力', add: 5, dice: 1, divide: 1 },
        { name: '運勢点', add: 7, dice: 1, divide: 1 },
      ],
      fight: { skill: '技術点', life: '体力' },
    },
    items: IDS.map((id) => ({
      id,
      text: '本文',
      choices: IDS.map((to) => ({ to, text: '進む', ...(isGood(id, to) ? { good: true } : {}) })),
      ...extra[id],
    })),
  });
  assert.equal(problem, null);
  return book;
}

/**
 * 本、数字と持ち物、判定と戦闘、記憶を組にする。初めの数字は、技術点 9、体力 8、運勢点 10。
 * pick は main.js と同じ順（trials.choose、charSheet.choose、その中で memory.choose）で選ぶ。
 * @param {object} [options] 記憶の保存値 memory と、判定と戦闘の保存値 saved
 * @returns {object} sheet、trials、memory、pick、roll（振って残す）、row、broken、changes
 */
function setup({ memory: savedMemory, saved } = {}) {
  const book = makeBook();
  let count = 0;
  let trials;
  const sheet = createCharSheet({
    rules: book.sheet, items: book.items, random: () => 2.5 / 6, onRestore: () => trials.restart(),
  });
  trials = createTrials({
    items: book.items, stats: book.sheet.fight, saved, sheet, onChange: () => { count += 1; },
  });
  const memory = createBookMemory(book.items, savedMemory);
  const pick = (from, to) => {
    const page = book.pages.find((p) => p.type === PAGE_KIND.ITEM && p.id === from);
    const index = page.choices.findIndex((choice) => choice.to === to);
    const judged = trials.choose({ from, to, good: page.choices[index].good === true, place: memory.snapshot.place });
    sheet.choose(from, to, (raised, unmet) => memory.choose(page, index, raised, unmet || judged.unmet));
    return judged;
  };
  const roll = (id, eyes) => {
    const outcome = trials.outcome(id, eyes);
    trials.commit(id, outcome);
    return outcome;
  };
  const row = (name = '体力') => sheet.snapshot.stats.find((r) => r.name === name);
  return {
    book, sheet, trials, memory, pick, roll, row,
    broken: () => memory.snapshot.broken,
    changes: () => count,
  };
}

/**
 * 体力を、シートの数字と本当の値の両方で、指定の数まで減らす。
 * @param {object} t setup の戻り値
 * @param {number} life 残す数
 * @returns {void}
 */
function setLife(t, life) {
  t.sheet.adjust('体力', life - t.row().value);
}

test('戦闘の1回は、合計を比べて勝ち、負け、引き分けになり、負けた側の体力が2減る', () => {
  const t = setup();
  assert.deepEqual(t.trials.outcome('beast', WIN), {
    kind: 'fight', eyes: WIN, skill: 9, foeSkill: 6, own: 21, foe: 8, result: 1,
  });
  assert.equal(t.trials.snapshot.fights.length, 0);
  t.roll('beast', WIN);
  assert.equal(t.trials.of('beast').foe.life, 3);
  assert.equal(t.row().value, 8);
  t.roll('beast', LOSE);
  assert.equal(t.row().value, 6);
  assert.equal(t.row().truth, 6);
  assert.equal(t.roll('beast', DRAW).result, 0);
  assert.equal(t.row().value, 6);
  const view = t.trials.of('beast');
  assert.equal(view.foe.life, 3);
  assert.deepEqual(view.foe.crossed, [5]);
  assert.deepEqual(view.rounds.map((r) => r.result), [1, -1, 0]);
  assert.equal(view.last, view.rounds[2]);
  assert.equal(view.over, false);
  assert.equal(view.dice, 4);
  assert.equal(t.changes(), 3);
});

test('体力が奇数の相手は 0 で止まり、決着のあとは結果が null で、数字が変わらない', () => {
  const t = setup();
  for (let i = 0; i < 3; i += 1) t.roll('beast', WIN);
  const view = t.trials.of('beast');
  assert.equal(view.foe.life, 0);
  assert.deepEqual(view.foe.crossed, [5, 3, 1]);
  assert.equal(view.over, true);
  assert.equal(t.trials.outcome('beast', LOSE), null);
  const before = t.trials.snapshot;
  t.trials.commit('beast', null);
  t.trials.commit('beast', view.last);
  assert.equal(t.trials.snapshot, before);
  assert.equal(t.row().value, 8);
});

test('体力が奇数の読者は 0 で止まって決着し、消すと減った分だけ戻る', () => {
  const t = setup();
  setLife(t, 1);
  t.roll('beast', LOSE);
  assert.equal(t.row().value, 0);
  assert.equal(t.trials.of('beast').over, true);
  assert.equal(t.trials.outcome('beast', WIN), null);
  assert.equal(t.trials.undo('beast'), true);
  assert.equal(t.row().value, 1);
  assert.equal(t.row().truth, 1);
  assert.equal(t.trials.of('beast').over, false);
});

test('体力が 0 のまま始めた戦闘も、1回は振れる', () => {
  const t = setup();
  setLife(t, 0);
  assert.equal(t.trials.of('beast').over, false);
  t.roll('beast', LOSE);
  assert.equal(t.trials.of('beast').over, true);
});

test('最後の1回を消すと、勝ち、負け、引き分けのそれぞれが、書く前に戻る', () => {
  const t = setup();
  const initial = t.row();
  t.roll('beast', WIN);
  t.roll('beast', LOSE);
  t.roll('beast', DRAW);
  t.trials.undo('beast');
  assert.equal(t.row().value, 6);
  assert.equal(t.trials.of('beast').rounds.length, 2);
  t.trials.undo('beast');
  assert.deepEqual(t.row(), initial);
  assert.equal(t.trials.of('beast').foe.life, 3);
  t.trials.undo('beast');
  assert.equal(t.trials.of('beast').foe.life, 5);
  assert.deepEqual(t.trials.snapshot.fights, []);
  assert.equal(t.trials.undo('beast'), false);
  assert.equal(t.trials.undo('gate'), false);
});

test('負けたあとに読者が書き換えてから消すと、書いた数字に減った分を足し戻す', () => {
  const t = setup();
  t.roll('beast', LOSE);
  t.sheet.write('体力', -3);
  t.trials.undo('beast');
  assert.equal(t.row().value, 5);
  assert.equal(t.row().truth, 8);
  assert.deepEqual(t.row().crossed, [8, 6, 3]);
});

test('判定は、合計が比べる数と同じなら成功、1つ上なら失敗になる', () => {
  const t = setup();
  assert.deepEqual(t.trials.outcome('gate', [4, 5]), {
    kind: 'check', eyes: [4, 5], sum: 9, stat: '技術点', limit: 9, won: true,
  });
  assert.equal(t.trials.outcome('gate', [5, 5]).won, false);
  assert.equal(t.trials.of('gate').last, null);
  t.roll('gate', [4, 5]);
  assert.equal(t.trials.of('gate').last.won, true);
  assert.equal(t.row('技術点').value, 9);
});

test('判定で減る欄は初めの1回だけ減り、振り直しは最初の数字と比べる', () => {
  const t = setup();
  assert.equal(t.roll('luck', [6, 6]).limit, 10);
  assert.equal(t.row('運勢点').value, 9);
  const again = t.roll('luck', [5, 5]);
  assert.equal(again.limit, 10);
  assert.equal(again.won, true);
  assert.equal(t.row('運勢点').value, 9);
  assert.deepEqual(t.trials.snapshot.checks, [{ id: 'luck', limit: 10, eyes: [5, 5] }]);
});

test('判定の得な道は、結果が成功のときだけ守ったことになり、損な道はいつでも守ったことになる', () => {
  const cases = [
    { rolls: [], to: 'hall', unmet: true },
    { rolls: [[1, 1]], to: 'hall', unmet: false },
    { rolls: [[6, 6]], to: 'hall', unmet: true },
    { rolls: [[6, 6], [1, 1]], to: 'hall', unmet: false },
    { rolls: [[1, 1], [6, 6]], to: 'hall', unmet: true },
    { rolls: [], to: 'hurt', unmet: false },
    { rolls: [[1, 1]], to: 'hurt', unmet: false },
    { rolls: [[6, 6]], to: 'hurt', unmet: false },
  ];
  for (const { rolls, to, unmet } of cases) {
    const t = setup();
    t.pick('start', 'gate');
    for (const eyes of rolls) t.roll('gate', eyes);
    assert.equal(t.pick('gate', to).unmet, unmet);
    assert.equal(t.broken(), unmet);
  }
});

test('戦闘の得な道は、相手の体力が 0 のときだけ守ったことになる', () => {
  const cases = [
    { rolls: [], unmet: true },
    { rolls: [WIN], unmet: true },
    { rolls: [WIN, WIN], unmet: false },
    { rolls: [LOSE, LOSE, LOSE, LOSE], unmet: true },
  ];
  for (const { rolls, unmet } of cases) {
    for (const to of ['hall', 'hurt']) {
      const t = setup();
      t.pick('start', 'brute');
      for (const eyes of rolls) t.roll('brute', eyes);
      assert.equal(t.pick('brute', to).unmet, to === 'hall' && unmet);
      assert.equal(t.broken(), to === 'hall' && unmet);
    }
  }
  const t = setup();
  t.pick('start', 'brute');
  t.roll('brute', WIN);
  t.roll('brute', WIN);
  t.trials.undo('brute');
  t.pick('brute', 'hall');
  assert.equal(t.broken(), true);
});

test('unmet は、戻す前の値で出る', () => {
  const t = setup();
  t.pick('start', 'brute');
  setLife(t, 2);
  t.roll('brute', LOSE);
  t.pick('brute', 'hurt');
  assert.equal(t.pick('brute', 'hall').unmet, true);

  // 始まりへ進むと結果が消えるので、消えたあとの値で求めると unmet が true になる。
  for (const [id, rolls] of [['gate', [[1, 1]]], ['beast', [WIN, WIN, WIN]]]) {
    const won = setup();
    won.pick('start', id);
    for (const eyes of rolls) won.roll(id, eyes);
    assert.equal(won.pick(id, 'start').unmet, false);
    assert.equal(won.broken(), false);
    assert.deepEqual(won.trials.snapshot, { checks: [], fights: [] });
  }
});

/**
 * 体力を 2 にして brute に負け、損な道 hurt を選んだところまで進める。
 * @returns {object} setup の戻り値
 */
function fallen() {
  const t = setup();
  t.pick('start', 'brute');
  t.sheet.adjust('体力', -6);
  t.roll('brute', LOSE);
  t.pick('brute', 'hurt');
  assert.equal(t.trials.snapshot.fights[0].fallen, true);
  assert.equal(t.broken(), false);
  return t;
}

test('負けて損な道を選び、戻って別の道を選ぶと、体力と戦闘が始まる前に戻る', () => {
  const t = fallen();
  const judged = t.pick('brute', 'hall');
  assert.equal(t.row().value, 2);
  assert.equal(t.row().truth, 2);
  assert.deepEqual(judged.rewritten.map((r) => [r.name, r.value]), [['体力', 0]]);
  assert.deepEqual(t.trials.snapshot.fights, []);
});

test('戻って同じ道を選ぶのと、死亡の項目から始まりへ進むのでは、戻さない', () => {
  const same = fallen();
  assert.deepEqual(same.pick('brute', 'hurt').rewritten, []);
  assert.equal(same.row().value, 0);
  assert.equal(same.trials.snapshot.fights[0].fallen, true);

  const dead = fallen();
  dead.pick('hurt', 'dead');
  assert.deepEqual(dead.pick('dead', 'start').rewritten, []);
  assert.deepEqual(dead.trials.snapshot, { checks: [], fights: [] });
});

test('負けた回を消すと fallen ではなくなり、負けていないのに損な道を選んでも fallen にならない', () => {
  const t = fallen();
  t.trials.undo('brute');
  assert.deepEqual(t.trials.snapshot.fights, []);

  const other = setup();
  other.pick('start', 'brute');
  other.roll('brute', LOSE);
  other.pick('brute', 'hurt');
  assert.equal(other.trials.snapshot.fights[0].fallen, false);
});

test('新しい冒険が始まる（始まりで選び直す、始まりに着く）と、全部なくなる', () => {
  const again = setup();
  again.pick('start', 'gate');
  again.roll('gate', [1, 1]);
  again.roll('beast', LOSE);
  again.pick('start', 'gate');
  assert.deepEqual(again.trials.snapshot, { checks: [], fights: [] });
  assert.equal(again.row().value, 8);

  const back = setup();
  back.pick('start', 'gate');
  back.roll('gate', [1, 1]);
  back.roll('beast', LOSE);
  back.pick('gate', 'start');
  assert.deepEqual(back.trials.snapshot, { checks: [], fights: [] });
});

test('場面か着いた項目が分からない間は、破ったことにならない', () => {
  const unknowns = [{ place: null }, { reached: null }];
  for (const unknown of unknowns) {
    const t = setup({ memory: { ...startMemory(makeBook().items), place: 'gate', ...unknown } });
    assert.equal(t.pick('gate', 'hall').unmet, true);
    assert.equal(t.broken(), false);
  }
});

test('残した値を渡すと続きから始まり、値は中まで凍結している', () => {
  const t = setup();
  t.roll('luck', [1, 2]);
  t.roll('beast', LOSE);
  const saved = JSON.parse(JSON.stringify(t.trials.snapshot));
  const next = createTrials({
    items: t.book.items, stats: t.book.sheet.fight, saved, sheet: t.sheet,
  });
  assert.deepEqual(next.snapshot, saved);
  assert.ok(Object.isFrozen(next.snapshot.fights[0].rounds[0].lost.before.crossed));
  assert.ok(Object.isFrozen(next.snapshot.checks[0].eyes));
  next.undo('beast');
  assert.equal(t.row().value, 8);
});

test('判定も戦闘もない本、項目が 0 個の本、シートのない本でも動く', () => {
  for (const book of [emptyBook(), { items: [] }, { items: [{ id: 'a', choices: [] }] }]) {
    const sheet = createCharSheet({ rules: book.sheet, items: book.items, random: () => 0 });
    const trials = createTrials({ items: book.items, stats: book.sheet?.fight, sheet });
    assert.equal(trials.of('a'), null);
    assert.equal(trials.outcome('a', [1, 1]), null);
    trials.commit('a', null);
    assert.equal(trials.undo('a'), false);
    assert.deepEqual(trials.choose({ from: 'a', to: 'b', good: true, place: 'c' }), { unmet: false, rewritten: [] });
    trials.restart();
    assert.deepEqual(trials.snapshot, { checks: [], fights: [] });
  }
});
