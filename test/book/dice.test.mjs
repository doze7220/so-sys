/**
 * @file ダイスの目（js/book/dice.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createDice } from '../../js/book/dice.js';

/**
 * 指定した目が順に出る乱数を作る。並びを使い切ったら、初めに戻る。
 * @param {number[]} faces 出る目
 * @returns {() => number} 乱数
 */
function fixed(...faces) {
  let i = 0;
  return () => (faces[i++ % faces.length] - 0.5) / 6;
}

test('指定がなければ、乱数の両端が 1 と 6 になる', () => {
  assert.deepEqual(createDice(() => 0).roll(2), [1, 1]);
  assert.deepEqual(createDice(() => 0.999999).roll(4), [6, 6, 6, 6]);
});

test('一部だけの指定は先頭から使い、残りと、使い終えたあとは乱数で決める', () => {
  const dice = createDice(fixed(3, 4));
  dice.preset([6, 1]);
  assert.deepEqual(dice.roll(4), [6, 1, 3, 4]);
  assert.deepEqual(dice.roll(2), [3, 4]);
});

test('使い残した指定は次に回り、指定し直すと前の指定は捨てる', () => {
  const dice = createDice(fixed(3));
  dice.preset([6, 5, 4, 2]);
  assert.deepEqual(dice.roll(2), [6, 5]);
  assert.deepEqual(dice.roll(1), [4]);
  dice.preset([1]);
  assert.deepEqual(dice.roll(2), [1, 3]);
});

test('使えない値は飛ばし、指定は4個までにする', () => {
  const dice = createDice(fixed(3));
  dice.preset([0, 7, 2.5, '4', null, NaN, 5]);
  assert.deepEqual(dice.roll(2), [5, 3]);
  dice.preset([1, 2, 4, 5, 6]);
  assert.deepEqual(dice.roll(5), [1, 2, 4, 5, 3]);
});
