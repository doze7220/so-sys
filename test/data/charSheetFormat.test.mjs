/**
 * @file キャラクターシートのデータの検査と整え方（js/data/charSheetFormat.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STAT_MAX, STAT_MIN, parseChanges, parseCharSheet, statRange, statRuleProblem,
} from '../../js/data/charSheetFormat.js';

/**
 * 検査を通る、作り物の欄を作る。
 * @param {object} [overrides] 差し替える項目
 * @returns {object} 欄のデータ
 */
function makeStat(overrides = {}) {
  return { name: '力', add: 7, dice: 1, divide: 2, ...overrides };
}

test('数字の範囲は 0 から 99', () => {
  assert.equal(STAT_MIN, 0);
  assert.equal(STAT_MAX, 99);
});

test('初めの数字の範囲は、足す数と、ダイスの合計を割って切り上げた数の和', () => {
  assert.deepEqual(statRange({ add: 7, dice: 1, divide: 2 }), { min: 8, max: 10 });
  assert.deepEqual(statRange({ add: 5, dice: 1, divide: 1 }), { min: 6, max: 11 });
  assert.deepEqual(statRange({ add: 10, dice: 0, divide: 3 }), { min: 10, max: 10 });
  assert.deepEqual(statRange({ add: 0, dice: 2, divide: 5 }), { min: 1, max: 3 });
});

test('欄の決め方の間違いは、理由の文になる', () => {
  assert.equal(statRuleProblem(makeStat()), null);
  assert.equal(statRuleProblem(makeStat({ add: 0, dice: 0, divide: 1 })), null);
  assert.equal(statRuleProblem(makeStat({ add: 93, dice: 1, divide: 1 })), null);
  for (const value of [undefined, null, -1, 1.5, NaN, Infinity, '1']) {
    assert.match(statRuleProblem(makeStat({ add: value })), /add/);
    assert.match(statRuleProblem(makeStat({ dice: value })), /dice/);
    assert.match(statRuleProblem(makeStat({ divide: value })), /divide/);
  }
  assert.match(statRuleProblem(makeStat({ divide: 0 })), /divide/);
  assert.match(statRuleProblem(makeStat({ add: 94, dice: 1, divide: 1 })), /99/);
  assert.match(statRuleProblem(makeStat({ add: 100, dice: 0 })), /99/);
});

test('sheet は、書いた順の欄と持ち物になる。省いた並びは空になり、知らない項目は写さない', () => {
  const stats = [makeStat({ name: '乙' }), makeStat({ name: '甲', extra: 1 })];
  assert.deepStrictEqual(parseCharSheet({ stats, belongings: ['袋', '袋'], extra: 1 }), {
    charSheet: { stats: [makeStat({ name: '乙' }), makeStat({ name: '甲' })], belongings: ['袋', '袋'] },
    problem: null,
  });
  assert.deepStrictEqual(parseCharSheet({ stats: [makeStat()] }).charSheet, { stats: [makeStat()], belongings: [] });
  assert.deepStrictEqual(parseCharSheet({ belongings: ['袋'] }).charSheet, { stats: [], belongings: ['袋'] });
});

test('省いた sheet と、欄も持ち物もない sheet は、何も持たない', () => {
  for (const raw of [undefined, {}, { stats: [] }, { belongings: [] }, { stats: [], belongings: [] }]) {
    assert.deepStrictEqual(parseCharSheet(raw), { charSheet: null, problem: null });
  }
});

test('sheet の間違いは、理由の文になる', () => {
  const cases = [
    [null, /sheet がオブジェクトではない/],
    [[], /sheet がオブジェクトではない/],
    [{ stats: {} }, /stats が配列ではない/],
    [{ belongings: '袋' }, /belongings が配列ではない/],
    [{ stats: [null] }, /stats\[0\].*オブジェクト/],
    [{ stats: [makeStat({ name: '' })] }, /name/],
    [{ stats: [makeStat({ name: 1 })] }, /name/],
    [{ stats: [makeStat(), makeStat()] }, /stats\[1\].*重なっている/],
    [{ stats: [makeStat({ divide: 0 })] }, /stats\[0\].*divide/],
    [{ belongings: [''] }, /belongings\[0\]/],
    [{ belongings: ['袋', 1] }, /belongings\[1\]/],
  ];
  for (const [raw, reason] of cases) {
    const { charSheet, problem } = parseCharSheet(raw);
    assert.equal(charSheet, null);
    assert.match(problem, reason);
  }
});

test('changes は、本にある欄の増減になる。省くか空なら、何も持たない', () => {
  assert.deepStrictEqual(parseChanges([{ stat: '力', by: 2, extra: 1 }, { stat: '力', by: -99 }], ['力']), {
    changes: [{ stat: '力', by: 2 }, { stat: '力', by: -99 }],
    problem: null,
  });
  for (const raw of [undefined, []]) {
    assert.deepStrictEqual(parseChanges(raw, ['力']), { changes: null, problem: null });
  }
});

test('changes の間違いは、理由の文になる', () => {
  const cases = [
    [null, /changes が配列ではない/],
    [{}, /changes が配列ではない/],
    [[null], /changes\[0\].*オブジェクト/],
    [[{ stat: '技', by: 1 }], /欄 "技" がない/],
    [[{ by: 1 }], /欄/],
    ...[undefined, 0, 1.5, '1', 100, -100].map((by) => [[{ stat: '力', by }], /by/]),
  ];
  for (const [raw, reason] of cases) {
    const { changes, problem } = parseChanges(raw, ['力']);
    assert.equal(changes, null);
    assert.match(problem, reason);
  }
});

test('sheet.fight は、欄の名前の組として写る。省いた sheet は、鍵を持たない', () => {
  const stats = [makeStat({ name: '技' }), makeStat({ name: '命' })];
  const { charSheet, problem } = parseCharSheet({ stats, fight: { skill: '技', life: '命', extra: 1 } });
  assert.equal(problem, null);
  assert.deepStrictEqual(charSheet, { stats, belongings: [], fight: { skill: '技', life: '命' } });
  assert.equal(Object.hasOwn(parseCharSheet({ stats }).charSheet, 'fight'), false);
});

test('sheet.fight の間違いは、理由の文になる。欄も持ち物もない sheet でも調べる', () => {
  const stats = [makeStat({ name: '技' }), makeStat({ name: '命' })];
  const cases = [
    [{ stats, fight: null }, /sheet\.fight がオブジェクトではない/],
    [{ stats, fight: [] }, /sheet\.fight がオブジェクトではない/],
    [{ stats, fight: { life: '命' } }, /fight\.skill/],
    [{ stats, fight: { skill: '技' } }, /fight\.life/],
    [{ stats, fight: { skill: '力', life: '命' } }, /欄 "力" がない/],
    [{ stats, fight: { skill: '命', life: '命' } }, /同じ欄/],
    [{ fight: { skill: '技', life: '命' } }, /欄 "技" がない/],
    [{ belongings: ['袋'], fight: { skill: '技', life: '命' } }, /欄 "技" がない/],
  ];
  for (const [raw, reason] of cases) {
    const { charSheet, problem } = parseCharSheet(raw);
    assert.equal(charSheet, null);
    assert.match(problem, reason);
  }
});
