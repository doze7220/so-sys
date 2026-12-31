/**
 * @file 項目の判定と戦闘の検査（js/data/trialFormat.js と、それを使う項目と本の検査）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCheck, parseFight } from '../../js/data/trialFormat.js';
import { parseItems } from '../../js/data/itemFormat.js';

const STATS = ['技', '命'];
const CHECK = { stat: '技', cost: 1 };
const FIGHT = { name: '影', skill: 6, life: 4 };

test('check は、欄の名前と減る数になる。知らない項目は写さず、省くと何も持たない', () => {
  assert.deepStrictEqual(parseCheck({ ...CHECK, extra: 1 }, STATS), { check: CHECK, problem: null });
  for (const cost of [0, 99]) {
    assert.deepStrictEqual(parseCheck({ stat: '命', cost }, STATS).check, { stat: '命', cost });
  }
  assert.deepStrictEqual(parseCheck(undefined, STATS), { check: null, problem: null });
});

test('check の間違いは、理由の文になる', () => {
  const cases = [
    [null, /check がオブジェクトではない/],
    [[], /check がオブジェクトではない/],
    ['技', /check がオブジェクトではない/],
    [{ cost: 1 }, /欄/],
    [{ stat: '力', cost: 1 }, /欄 "力" がない/],
    ...[undefined, null, -1, 100, 1.5, '1'].map((cost) => [{ stat: '技', cost }, /cost/]),
  ];
  for (const [raw, reason] of cases) {
    const { check, problem } = parseCheck(raw, STATS);
    assert.equal(check, null);
    assert.match(problem, reason);
  }
});

test('fight は、名前と技術点と体力になる。知らない項目は写さず、省くと何も持たない', () => {
  assert.deepStrictEqual(parseFight({ ...FIGHT, extra: 1 }), { fight: FIGHT, problem: null });
  for (const [skill, life] of [[0, 1], [99, 99]]) {
    assert.deepStrictEqual(parseFight({ name: '影', skill, life }).fight, { name: '影', skill, life });
  }
  assert.deepStrictEqual(parseFight(undefined), { fight: null, problem: null });
});

test('fight の間違いは、理由の文になる', () => {
  const cases = [
    [null, /fight がオブジェクトではない/],
    [[], /fight がオブジェクトではない/],
    ...[undefined, '', 1].map((name) => [{ ...FIGHT, name }, /name/]),
    ...[undefined, -1, 100, 1.5, '6'].map((skill) => [{ ...FIGHT, skill }, /skill/]),
    ...[undefined, 0, 100, 1.5, '4'].map((life) => [{ ...FIGHT, life }, /life/]),
  ];
  for (const [raw, reason] of cases) {
    const { fight, problem } = parseFight(raw);
    assert.equal(fight, null);
    assert.match(problem, reason);
  }
});

test('項目は check か fight を持ち、ない項目は持たない', () => {
  const { items, problem } = parseItems([
    { id: 'a', text: '', check: CHECK },
    { id: 'b', text: '', fight: FIGHT },
    { id: 'c', text: '' },
  ], STATS);
  assert.equal(problem, null);
  assert.deepStrictEqual(items[0].check, CHECK);
  assert.equal(Object.hasOwn(items[0], 'fight'), false);
  assert.deepStrictEqual(items[1].fight, FIGHT);
  assert.equal(Object.hasOwn(items[1], 'check'), false);
  assert.equal(Object.hasOwn(items[2], 'check') || Object.hasOwn(items[2], 'fight'), false);
});

test('項目の check と fight の間違いと、両方ある項目は、項目の場所を入れて失敗する', () => {
  const cases = [
    [{ check: CHECK, fight: FIGHT }, /両方/],
    [{ check: { stat: '力', cost: 0 } }, /欄 "力" がない/],
    [{ fight: { ...FIGHT, life: 0 } }, /life/],
  ];
  for (const [extra, reason] of cases) {
    const { items, problem } = parseItems([{ id: 'a', text: '', ...extra }], STATS);
    assert.equal(items, null);
    assert.match(problem, /^items\[0\]（a）: /);
    assert.match(problem, reason);
  }
});
