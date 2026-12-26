/**
 * @file 今回の冒険で文を表示した項目の、足すと残すの規則（js/book/shownItems.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createShownItems } from '../../js/book/shownItems.js';

/**
 * 呼ばれた回数を数える集まりを作る。
 * @param {string[]} [saved] 保存してあった ID の並び
 * @returns {{shown: import('../../js/book/shownItems.js').ShownItems, changes: () => number}}
 *   集まりと、onChange が呼ばれた回数
 */
function make(saved) {
  let count = 0;
  const shown = createShownItems(saved, () => { count += 1; });
  return { shown, changes: () => count };
}

test('何も渡さなければ空で、作るだけでは知らせない', () => {
  const { shown, changes } = make();
  assert.deepStrictEqual(shown.snapshot, []);
  assert.equal(shown.has('a'), false);
  assert.equal(changes(), 0);
});

test('足すと入り、増えたときだけ知らせる', () => {
  const { shown, changes } = make(['a']);
  assert.equal(shown.add('b'), true);
  assert.equal(shown.has('b'), true);
  assert.equal(changes(), 1);
  assert.equal(shown.add('b'), false);
  assert.equal(shown.add('a'), false);
  assert.equal(changes(), 1);
  assert.deepStrictEqual(shown.snapshot, ['a', 'b']);
});

test('ID でない値は足さない', () => {
  const { shown, changes } = make();
  for (const id of [undefined, null, '', 1]) {
    assert.equal(shown.add(id), false, `${id}`);
  }
  assert.deepStrictEqual(shown.snapshot, []);
  assert.equal(changes(), 0);
});

test('新しい冒険では、始まりの項目だけが残る', () => {
  const { shown, changes } = make(['a', 'start', 'b']);
  assert.equal(shown.restart('start'), true);
  assert.deepStrictEqual(shown.snapshot, ['start']);
  assert.equal(changes(), 1);
  assert.equal(shown.restart('start'), false);
  assert.equal(changes(), 1);
});

test('始まりの項目のない本や、始まりがまだ入っていないときは、空になる', () => {
  for (const startId of [null, 'start']) {
    const { shown, changes } = make(['a', 'b']);
    assert.equal(shown.restart(startId), true);
    assert.deepStrictEqual(shown.snapshot, []);
    assert.equal(changes(), 1);
    assert.equal(shown.restart(startId), false);
    assert.equal(changes(), 1);
  }
});
