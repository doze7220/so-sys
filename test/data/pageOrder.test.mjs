/**
 * @file 見開きで向かい合うページの組の規則（js/data/pageOrder.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spreadOf } from '../../js/data/pageOrder.js';

test('右が偶数のページ、左がその次の奇数のページになる', () => {
  for (let page = 0; page <= 41; page += 1) {
    const { right, left } = spreadOf(page);
    assert.equal(right % 2, 0);
    assert.equal(left, right + 1);
    assert.ok(page === right || page === left);
  }
});

test('0 は表紙の裏の見開きで、右が 0、左が 1 ページになる', () => {
  assert.deepStrictEqual(spreadOf(0), { right: 0, left: 1 });
  assert.deepStrictEqual(spreadOf(1), { right: 0, left: 1 });
});
