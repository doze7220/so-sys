/**
 * @file 続けてめくれる動きの、紙の分け方と時刻の規則（js/book/riffleTiming.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { riffleSteps, stepProgress } from '../../js/book/riffleTiming.js';
import { turnedSheets } from '../../js/book/sheetOrder.js';
import { bindContents, pageOfNumber } from '../../js/data/bookPages.js';
import { FEEL_ITEMS, feel, resetFeel, setFeel } from '../../js/core/feel.js';

/** 両方の見せ方 */
const MODES = ['spread', 'single'];

/** 43枚をめくるときの、紙の範囲 */
const ENDS = [0, 43];

/** 399枚をめくるときの、紙の範囲 */
const THICK_ENDS = [0, 399];

/**
 * 動き全体の終わる時刻。
 * @param {import('../../js/book/riffleTiming.js').RiffleStep[]} steps 回の並び
 * @returns {number} 秒数
 */
function endTime(steps) {
  const last = steps.at(-1);
  return last.start + last.duration;
}

/**
 * 同時に浮く回の数の最大。
 * @param {import('../../js/book/riffleTiming.js').RiffleStep[]} steps 回の並び
 * @returns {number} 最大の数
 */
function mostFloating(steps) {
  return Math.max(...steps.map(({ start }) => (
    steps.filter((step) => step.start <= start && start < step.start + step.duration).length
  )));
}

/**
 * 分けた紙の範囲、動く順、同時に浮く数、倒れきることの規則を確かめる。
 * @param {number} first 最初の紙の番号
 * @param {number} end 最後の紙の次の番号
 * @param {1 | -1} direction 向き
 * @returns {void}
 */
function checkRules(first, end, direction) {
  const steps = riffleSteps(first, end, direction);
  const inOrder = direction > 0 ? steps : [...steps].reverse();
  assert.equal(inOrder[0].first, first);
  assert.equal(inOrder.at(-1).end, end);
  inOrder.forEach((step, index) => {
    assert.ok(step.end > step.first);
    if (index > 0) assert.equal(step.first, inOrder[index - 1].end);
  });
  steps.forEach((step, index) => {
    assert.ok(step.start >= 0 && step.duration > 0);
    if (index === 0) return;
    const before = steps[index - 1];
    assert.ok(step.start >= before.start, '浮く順が崩れている');
    assert.ok(step.start + step.duration >= before.start + before.duration, '紙が追い越している');
  });
  assert.ok(steps.length <= feel.riffleCount);
  assert.ok(mostFloating(steps) <= feel.riffleAir);
  for (const step of steps) assert.equal(stepProgress(step, endTime(steps)), 1);
}

test('隣の1枚は0.52秒', () => {
  resetFeel();
  const steps = riffleSteps(3, 4, 1);
  assert.equal(steps.length, 1);
  assert.ok(Math.abs(endTime(steps) - 0.52) < 1e-9);
});

test('31枚以上をめくると1.30秒で、30枚はそれより短い', () => {
  resetFeel();
  for (const sheets of [31, 41, 43]) {
    assert.ok(Math.abs(endTime(riffleSteps(0, sheets, 1)) - 1.3) < 1e-9, `${sheets} 枚`);
  }
  assert.ok(endTime(riffleSteps(0, 30, 1)) < 1.3 - 1e-9);
});

test('同じ2つの項目の間の時間は、両方の見せ方で、距離を項目の番号の差 − 1、riffleFar を30として決まる', () => {
  resetFeel();
  const book = { pages: bindContents(Array.from({ length: 40 }, () => ({ type: 'blank' }))) };
  for (let from = 1; from <= 40; from += 1) {
    for (let to = 1; to <= 40; to += 1) {
      if (from === to) continue;
      const ratio = Math.min(1, (Math.abs(to - from) - 1) / 30) ** feel.riffleGrow;
      const expected = feel.riffleNear + (feel.riffleFull - feel.riffleNear) * ratio;
      for (const mode of MODES) {
        const a = turnedSheets(mode, pageOfNumber(book, from));
        const b = turnedSheets(mode, pageOfNumber(book, to));
        const time = endTime(riffleSteps(Math.min(a, b), Math.max(a, b), b > a ? 1 : -1));
        assert.ok(Math.abs(time - expected) < 1e-9, `${mode} ${from}→${to}`);
      }
    }
  }
});

test('遠いほど、全体の時間は短くならない', () => {
  resetFeel();
  let before = 0;
  for (let sheets = 1; sheets <= 400; sheets += 1) {
    const time = endTime(riffleSteps(0, sheets, 1));
    assert.ok(time >= before - 1e-9, `${sheets} 枚`);
    before = time;
  }
});

test('最初の紙は0.26秒、最後の紙は0.46秒で倒れ、最後の紙の終わりが全体の時間になる', () => {
  resetFeel();
  const steps = riffleSteps(...ENDS, 1);
  assert.ok(Math.abs(steps[0].duration - 0.26) < 1e-9);
  assert.ok(Math.abs(steps.at(-1).duration - 0.46) < 1e-9);
  assert.equal(steps[0].start, 0);
  assert.equal(Math.max(...steps.map((step) => step.start + step.duration)), endTime(steps));
});

test('43枚は43回で、どれも1枚', () => {
  resetFeel();
  const steps = riffleSteps(...ENDS, 1);
  assert.equal(steps.length, 43);
  for (const step of steps) assert.equal(step.end - step.first, 1);
});

test('399枚は riffleCount 以下の回数で、最後の1回は1枚', () => {
  resetFeel();
  for (const direction of [1, -1]) {
    const steps = riffleSteps(...THICK_ENDS, direction);
    assert.ok(steps.length <= feel.riffleCount);
    assert.equal(steps.at(-1).end - steps.at(-1).first, 1);
  }
});

test('分けた範囲は隙間なく全体になり、順に並び、同時に浮く数は上限を超えない', () => {
  resetFeel();
  for (const direction of [1, -1]) {
    for (const sheets of [1, 2, 5, 21, 43, 199, 399]) checkRules(2, 2 + sheets, direction);
  }
});

test('同時に浮く紙の上限を下げると、紙をまとめて上限に収める', () => {
  resetFeel();
  setFeel('riffleAir', 4);
  checkRules(...ENDS, 1);
  assert.ok(riffleSteps(...ENDS, 1).length < 43);
  resetFeel();
});

test('戻る向きでは、番号の大きい紙から動く', () => {
  resetFeel();
  const steps = riffleSteps(3, 8, -1);
  assert.deepEqual(steps.map((step) => step.first), [7, 6, 5, 4, 3]);
});

test('つまみを端の値にしても、順が崩れず、終わる時刻には倒れきる', () => {
  const keys = ['riffleNear', 'riffleFull', 'riffleFar', 'riffleGrow', 'riffleEase',
    'riffleFirst', 'riffleLast', 'riffleAir', 'riffleCount'];
  const items = keys.map((key) => FEEL_ITEMS.find((item) => item.key === key));
  for (let bits = 0; bits < 2 ** items.length; bits += 1) {
    items.forEach((item, index) => setFeel(item.key, (bits >> index) & 1 ? item.max : item.min));
    for (const sheets of [1, 2, 7, 43, 399]) {
      checkRules(1, 1 + sheets, 1);
      checkRules(0, sheets, -1);
    }
  }
  resetFeel();
});

test('最初か最後の紙の秒数を全体の時間より長くしても、終わる時刻には倒れきる', () => {
  for (const key of ['riffleLast', 'riffleFirst']) {
    resetFeel();
    setFeel('riffleNear', 0.2);
    setFeel('riffleFull', 0.5);
    setFeel(key, 1);
    for (const sheets of [1, 2, 43]) {
      checkRules(0, sheets, 1);
      // 紙が1枚なら最後の紙だけなので、最初の紙の秒数は使わない
      if (key === 'riffleFirst' && sheets === 1) continue;
      assert.ok(endTime(riffleSteps(0, sheets, 1)) >= 1 - 1e-9);
    }
  }
  resetFeel();
});

test('倒れた割合は、浮く前は0で、半分の時間で半分になる', () => {
  const step = { first: 0, end: 1, start: 0.5, duration: 0.4 };
  assert.equal(stepProgress(step, 0), 0);
  assert.equal(stepProgress(step, 0.5), 0);
  assert.ok(Math.abs(stepProgress(step, 0.7) - 0.5) < 1e-9);
  assert.equal(stepProgress(step, 2), 1);
});

test('動く紙がなければ、回はない', () => {
  assert.deepEqual(riffleSteps(3, 3, 1), []);
});
