/**
 * @file 名前から項目の番号の順を決める規則（js/data/itemOrder.js）を確かめる。
 */

import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { orderItems } from '../../js/data/itemOrder.js';
import { parseBook } from '../../js/data/bookFormat.js';
import { ENDING } from '../../js/data/itemFormat.js';
import { spreadOf } from '../../js/data/pageOrder.js';

/**
 * 作り物の項目を1つ作る。
 * @param {string} id 項目の ID
 * @param {string[]} [to] 選択肢の行き先
 * @param {number} [page] 固定する番号（省くと固定しない）
 * @returns {import('../../js/data/itemFormat.js').Item} 項目
 */
function item(id, to = [], page = undefined) {
  const made = {
    id,
    text: id,
    choices: to.map((target) => ({ to: target, text: null })),
    marks: [],
  };
  return page === undefined ? made : { ...made, page };
}

/**
 * 決まった値を確かめるための12項目を作る。
 * @returns {import('../../js/data/itemFormat.js').Item[]} 項目 a〜l
 */
function sample() {
  return [
    item('a', ['b', 'c'], 1),
    item('b', ['d']),
    item('c', ['d']),
    item('d', ['e', 'f']),
    item('e', ['l']),
    item('f', ['a'], 6),
    item('g'),
    item('h'),
    item('i'),
    item('j'),
    item('k'),
    item('l', [ENDING], 12),
  ];
}

/** 名前と、その名前での番号の順の ID */
const EXPECTED = [
  ['', 'aebhjfgkdcil'],
  ['あかり', 'acihbfedgkjl'],
  ['山田太郎', 'adgjcfkhiebl'],
  ['Alice', 'ajbiefgchkdl'],
  ['\u{20BB7}野家', 'akejhfcdgbil'],
];

/**
 * 並びの ID をつなげる。
 * @param {{id: string}[]} items 項目の並び
 * @returns {string} ID をつなげた文字列
 */
const ids = (items) => items.map(({ id }) => id).join('');

test('決まった名前の並びは、変わらない', () => {
  for (const [owner, expected] of EXPECTED) {
    assert.equal(ids(orderItems(sample(), owner)), expected, `名前: ${owner}`);
  }
});

test('固定した番号が守られ、すべての項目が1回ずつ入る', () => {
  for (const [owner] of EXPECTED) {
    const ordered = orderItems(sample(), owner);
    assert.equal(ordered[0].id, 'a');
    assert.equal(ordered[5].id, 'f');
    assert.equal(ordered[11].id, 'l');
    assert.deepStrictEqual(ordered.map(({ id }) => id).sort(), sample().map(({ id }) => id));
  }
});

test('選択肢のある項目と、その行き先は、同じ見開きに来ない', () => {
  for (const [owner] of EXPECTED) {
    const ordered = orderItems(sample(), owner);
    const spread = new Map(ordered.map(({ id }, i) => [id, spreadOf(i + 1).right]));
    for (const { id, choices } of ordered) {
      for (const { to } of choices) {
        if (to === ENDING || to === id) continue;
        assert.notEqual(spread.get(id), spread.get(to), `名前: ${owner}、${id} → ${to}`);
      }
    }
  }
});

test('どうしても合わない並びでも終わり、固定した番号が守られる', () => {
  const items = [item('a', ['b'], 2), item('b', [], 3), item('c', [], 1)];
  assert.equal(ids(orderItems(items, 'あかり')), 'cab');
});

test('どうしても合わない本では、食い違いのいちばん少ない並びを使う', () => {
  // a と b は固定で必ず向かい合う。c と d は、4 と 5 に分かれなければ向かい合わない。
  const items = [item('a', ['b'], 2), item('b', [], 3), item('c', ['d']), item('d'), item('e')];
  for (const [owner] of EXPECTED) {
    const ordered = ids(orderItems(items, owner));
    assert.notEqual(spreadOf(ordered.indexOf('c') + 1).right, spreadOf(ordered.indexOf('d') + 1).right);
  }
});

test('項目が0個や1個でも動く', () => {
  assert.deepStrictEqual(orderItems([], 'あかり'), []);
  assert.equal(ids(orderItems([item('a', ['a'])], '')), 'a');
});

test('渡した並びは書き換えない', () => {
  const items = sample();
  const ordered = orderItems(items, 'あかり');
  assert.notStrictEqual(ordered, items);
  assert.deepStrictEqual(items, sample());
});

test('『消えない火の洞窟』は、どの名前でも、固定した番号と見開きの条件を守り、40項目が1回ずつ入る', () => {
  const url = new URL('../../books/kienai-hi/book.json', import.meta.url);
  const { book, problem } = parseBook(JSON.parse(readFileSync(url, 'utf8')));
  assert.equal(problem, null);
  const allIds = book.items.map(({ id }) => id).sort();
  assert.equal(allIds.length, 40);
  for (const [owner] of EXPECTED) {
    const ordered = orderItems(book.items, owner);
    assert.equal(ordered[0].id, 'start', `名前: ${owner}`);
    assert.equal(ordered[13].id, 'death', `名前: ${owner}`);
    assert.equal(ordered[39].id, 'endA', `名前: ${owner}`);
    assert.deepStrictEqual(ordered.map(({ id }) => id).sort(), allIds, `名前: ${owner}`);
    const spread = new Map(ordered.map(({ id }, i) => [id, spreadOf(i + 1).right]));
    for (const { id, choices } of ordered) {
      for (const { to } of choices) {
        if (to === ENDING || to === id) continue;
        assert.notEqual(spread.get(id), spread.get(to), `名前: ${owner}、${id} → ${to}`);
      }
    }
  }
});
