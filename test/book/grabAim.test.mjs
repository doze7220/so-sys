/**
 * @file 狙いのずれと、まとめてめくる枚数の規則（js/book/grabAim.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { aimOffset, aimSheets } from '../../js/book/grabAim.js';
import { resetFeel, setFeel } from '../../js/core/feel.js';
import { createRng } from '../../js/core/rng.js';

/** 1より小さい、いちばん大きい側の乱数の値 */
const NEAR_ONE = 1 - 2 ** -32;

test('狙いのずれは -r〜r の整数で、両端を含むすべての値が出る', (t) => {
  t.after(resetFeel);
  for (const r of [0, 1, 3, 10]) {
    setFeel('aimSpread', r);
    const random = createRng(1);
    const seen = new Set();
    for (let i = 0; i < 2000; i += 1) seen.add(aimOffset(random));
    const expected = Array.from({ length: 2 * r + 1 }, (_, i) => i - r);
    assert.deepStrictEqual([...seen].sort((a, b) => a - b), expected);
    assert.equal(aimOffset(() => 0), r === 0 ? 0 : -r);
    assert.equal(aimOffset(() => NEAR_ONE), r);
  }
});

test('ずれの範囲は、手触りの数字を整数に丸めた値になる', (t) => {
  t.after(resetFeel);
  setFeel('aimSpread', 2.6);
  assert.equal(aimOffset(() => 0), -3);
  assert.equal(aimOffset(() => NEAR_ONE), 3);
});

test('まとめてめくる枚数は、1 以上 上限以下に丸まる', (t) => {
  t.after(resetFeel);
  setFeel('aimSpread', 3);
  assert.equal(aimSheets(1, 20, () => 0), 1);
  assert.equal(aimSheets(19, 20, () => NEAR_ONE), 20);
  assert.equal(aimSheets(1, 1, () => NEAR_ONE), 1);
  assert.equal(aimSheets(10, 20, () => 0), 7);
  assert.equal(aimSheets(10, 20, () => NEAR_ONE), 13);
});

test('狙いのずれも枚数も、1回で乱数を1つだけ引く', () => {
  let calls = 0;
  /**
   * 呼ばれた回数を数えて、いつも 0.5 を返す乱数の代わり。
   * @returns {number} 0.5
   */
  const random = () => {
    calls += 1;
    return 0.5;
  };
  aimOffset(random);
  assert.equal(calls, 1);
  aimSheets(5, 10, random);
  assert.equal(calls, 2);
});

test('同じ種の乱数からは、同じ枚数の並びになる', () => {
  /**
   * 同じ種の乱数を作り直して、まとめてめくる枚数を50回分引く。
   * @returns {number[]} 引いた順の枚数
   */
  const draw = () => {
    const random = createRng(20261225);
    return Array.from({ length: 50 }, () => aimSheets(10, 20, random));
  };
  assert.deepStrictEqual(draw(), draw());
});
