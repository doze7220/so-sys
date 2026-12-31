/**
 * @file 項目の並びの検査と整え方（js/data/itemFormat.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { ENDING, MARK, parseItems, storyStart } from '../../js/data/itemFormat.js';

/**
 * 検査を通る、作り物の項目を作る。
 * @param {string} id 項目の ID
 * @param {object} [overrides] 差し替える項目
 * @returns {object} 項目のデータ
 */
function makeItem(id, overrides = {}) {
  return { id, text: '本文', ...overrides };
}

/**
 * 値と、その中の値をすべて凍結する。
 * @param {unknown} value 凍結する値
 * @returns {unknown} 渡した値
 */
function deepFreeze(value) {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/**
 * 検査が失敗し、理由の文が指定の形であることを確かめる。
 * @param {unknown} raw 項目の並びの値
 * @param {RegExp} pattern 理由の文に含まれるはずの形
 * @returns {void}
 */
function assertRejected(raw, pattern) {
  const { items, problem } = parseItems(raw);
  assert.equal(items, null);
  assert.equal(typeof problem, 'string');
  assert.match(problem, pattern);
}

test('巻末と印の言葉は、文章のファイルと同じ日本語で書く', () => {
  assert.equal(ENDING, '巻末');
  assert.deepEqual({ ...MARK }, { NO_ENTRY: '道なし', DEAD_END: '行き止まり' });
});

test('省いた choices・marks は空の並びに、省いた選択肢の text は null になる', () => {
  const raw = [
    makeItem('a', { choices: [{ to: 'b' }, { to: 'a', text: '戻る' }] }),
    { id: 'b', text: '' },
  ];
  assert.deepEqual(parseItems(raw), {
    items: [
      { id: 'a', text: '本文', choices: [{ to: 'b', text: null }, { to: 'a', text: '戻る' }], marks: [] },
      { id: 'b', text: '', choices: [], marks: [] },
    ],
    problem: null,
  });
});

test('後ろの項目への行き先と、巻末への行き先と、印が通る', () => {
  const raw = [
    makeItem('a', { choices: [{ to: 'c', text: '先へ' }] }),
    makeItem('b', { choices: [{ to: '巻末', text: '終わる' }], marks: ['道なし'] }),
    makeItem('c', { choices: [], marks: ['行き止まり', '道なし'] }),
  ];
  const { items, problem } = parseItems(raw);
  assert.equal(problem, null);
  assert.deepEqual(items.map((item) => item.id), ['a', 'b', 'c']);
  assert.deepEqual(items[0].choices, [{ to: 'c', text: '先へ' }]);
  assert.deepEqual(items[1].choices, [{ to: '巻末', text: '終わる' }]);
  assert.deepEqual(items[1].marks, ['道なし']);
  assert.deepEqual(items[2].marks, ['行き止まり', '道なし']);
});

test('空の並びは通る', () => {
  assert.deepEqual(parseItems([]), { items: [], problem: null });
});

test('items は配列でなければならない', () => {
  for (const raw of [undefined, null, 0, '', 'items', {}]) {
    assertRejected(raw, /items が配列ではない/);
  }
});

test('項目はオブジェクトでなければならない', () => {
  for (const item of [undefined, null, 0, 'a', []]) {
    assertRejected([item], /^items\[0\]: .*オブジェクト/);
    assertRejected([makeItem('a'), item], /^items\[1\]: .*オブジェクト/);
  }
});

test('id は、空でなく、巻末でない文字列でなければならない', () => {
  for (const id of [undefined, null, '', 1, ['a']]) {
    assertRejected([makeItem('a'), makeItem(id, { id })], /^items\[1\]: id/);
  }
  assertRejected([makeItem('巻末')], /^items\[0\]: .*巻末/);
});

test('id が重なる項目は、後ろの項目の場所を入れて失敗する', () => {
  assertRejected([makeItem('a'), makeItem('b'), makeItem('a')], /^items\[2\]（a）: id が重なっている/);
});

test('text は文字列でなければならない', () => {
  for (const text of [undefined, null, 0, ['a']]) {
    assertRejected([makeItem('a', { text })], /^items\[0\]（a）: text/);
    assertRejected([makeItem('a'), makeItem('fall', { text })], /^items\[1\]（fall）: text/);
  }
});

test('choices は、書くなら配列でなければならない', () => {
  for (const choices of [null, 0, 'a', {}]) {
    assertRejected([makeItem('a', { choices })], /^items\[0\]（a）: choices が配列ではない/);
  }
});

test('選択肢の間違いは、項目と選択肢の場所を入れて失敗する', () => {
  const cases = [
    [null, /オブジェクト/],
    ['a', /オブジェクト/],
    [[], /オブジェクト/],
    [{}, /to が/],
    [{ to: '' }, /to が/],
    [{ to: 1 }, /to が/],
    [{ to: 'x' }, /行き先の項目 "x" がない/],
    [{ to: 'a', text: '' }, /text/],
    [{ to: 'a', text: null }, /text/],
    [{ to: 'a', text: 1 }, /text/],
    [{ to: '巻末' }, /text を省けない/],
    [{ to: '巻末', text: '' }, /text/],
  ];
  for (const [choice, reason] of cases) {
    const first = parseItems([makeItem('a', { choices: [choice] })]);
    assert.equal(first.items, null);
    assert.match(first.problem, /^items\[0\]（a）の choices\[0\]: /);
    assert.match(first.problem, reason);
    assertRejected(
      [makeItem('a'), makeItem('fall', { choices: [{ to: 'a' }, choice] })],
      /^items\[1\]（fall）の choices\[1\]: /,
    );
  }
});

test('marks は、書くなら印の言葉の配列でなければならない', () => {
  for (const marks of [null, 0, '道なし', {}]) {
    assertRejected([makeItem('a', { marks })], /^items\[0\]（a）: marks が配列ではない/);
  }
  for (const mark of [undefined, null, '', '行き止り', 'NO_ENTRY', 1]) {
    assertRejected([makeItem('a', { marks: [mark] })], /^items\[0\]（a）: marks\[0\]/);
    assertRejected([makeItem('a', { marks: ['道なし', mark] })], /^items\[0\]（a）: marks\[1\]/);
  }
});

test('渡したデータは書き換えない', () => {
  const raw = [makeItem('a', { choices: [{ to: 'a', extra: 1 }], marks: ['道なし'], extra: 1 }), makeItem('b')];
  const before = structuredClone(raw);
  const { problem } = parseItems(deepFreeze(raw));
  assert.equal(problem, null);
  assert.deepEqual(raw, before);
});

test('知らない項目は写さない', () => {
  const { items } = parseItems([
    makeItem('a', { title: '題', choices: [{ to: 'a', text: 'b', note: 'x' }], number: 3 }),
  ]);
  assert.deepEqual(items, [{ id: 'a', text: '本文', choices: [{ to: 'a', text: 'b' }], marks: [] }]);
});

test('heading は、空でない文字列なら持ち、ほかは持たせない', () => {
  const { items, problem } = parseItems([makeItem('a', { heading: '門の前' })]);
  assert.equal(problem, null);
  assert.equal(items[0].heading, '門の前');
  for (const heading of [undefined, null, '', 1, ['a']]) {
    const parsed = parseItems([makeItem('a', { heading })]);
    assert.equal(parsed.problem, null);
    assert.equal(Object.hasOwn(parsed.items[0], 'heading'), false);
  }
});

test('page は、1〜項目の数の整数なら、そのまま持つ', () => {
  const { items, problem } = parseItems([makeItem('a', { page: 3 }), makeItem('b'), makeItem('c', { page: 1 })]);
  assert.equal(problem, null);
  assert.equal(items[0].page, 3);
  assert.equal(items[2].page, 1);
});

test('page を省いた項目は、page そのものを持たない', () => {
  const { items } = parseItems([makeItem('a'), makeItem('b', { page: undefined })]);
  assert.equal(Object.hasOwn(items[0], 'page'), false);
  assert.equal(Object.hasOwn(items[1], 'page'), false);
});

test('page は、書くなら 1〜項目の数の整数でなければならない', () => {
  for (const page of [null, 0, -1, 3, 1.5, NaN, Infinity, '1', [1]]) {
    assertRejected([makeItem('a', { page }), makeItem('b')], /^items\[0\]（a）: page/);
    assertRejected([makeItem('a'), makeItem('b', { page })], /^items\[1\]（b）: page/);
  }
});

test('page が重なる項目は、後ろの項目の場所を入れて失敗する', () => {
  assertRejected(
    [makeItem('a', { page: 2 }), makeItem('b'), makeItem('c', { page: 2 })],
    /^items\[2\]（c）: page が重なっている/,
  );
});

test('物語の始まりは、1に固定した項目で、なければ null になる', () => {
  const { items } = parseItems([makeItem('a'), makeItem('b', { page: 1 }), makeItem('c', { page: 2 })]);
  assert.equal(storyStart(items), 'b');
  assert.equal(storyStart(parseItems([makeItem('a'), makeItem('b', { page: 2 })]).items), null);
  assert.equal(storyStart([]), null);
});

test('picture は、空でない文字列のときだけ持つ', () => {
  const raw = [
    makeItem('a', { picture: 'village' }),
    makeItem('b', { picture: '' }),
    makeItem('c', { picture: 3 }),
    makeItem('d'),
  ];
  const { items, problem } = parseItems(raw);
  assert.equal(problem, null);
  assert.equal(items[0].picture, 'village');
  for (const item of items.slice(1)) {
    assert.equal(Object.hasOwn(item, 'picture'), false);
  }
});

test('changes は、欄の名前を渡すと持ち、ない項目は持たせない', () => {
  const { items, problem } = parseItems(
    [makeItem('a', { changes: [{ stat: '力', by: -1 }] }), makeItem('b', { changes: [] }), makeItem('c')],
    ['力'],
  );
  assert.equal(problem, null);
  assert.deepStrictEqual(items[0].changes, [{ stat: '力', by: -1 }]);
  assert.equal(Object.hasOwn(items[1], 'changes'), false);
  assert.equal(Object.hasOwn(items[2], 'changes'), false);
});

test('changes の間違いは、項目の場所を入れて失敗する。欄の名前を省くと、欄は1つもない', () => {
  assertRejected(
    [makeItem('a', { changes: [{ stat: '力', by: 1 }] })],
    /^items\[0\]（a）: changes\[0\]: 欄 "力" がない$/,
  );
});

test('things は、書いた順に名前と絵の名前を持ち、知らない項目は写さない', () => {
  const things = [{ name: '鍵', picture: 'key', extra: 1 }, { name: '縄', picture: 'key' }];
  const { items, problem } = parseItems(deepFreeze([makeItem('a', { things }), makeItem('b', { things: [{ name: '鍵', picture: 'key' }] })]));
  assert.equal(problem, null);
  assert.deepEqual(items[0].things, [{ name: '鍵', picture: 'key' }, { name: '縄', picture: 'key' }]);
  assert.deepEqual(items[1].things, [{ name: '鍵', picture: 'key' }]);
});

test('things と uses のない項目と、空の並びの項目は、持たない', () => {
  const { items, problem } = parseItems([
    makeItem('a', { choices: [{ to: 'a', text: 'b' }] }),
    makeItem('b', { things: [], choices: [{ to: 'a', text: 'b', uses: [] }] }),
  ]);
  assert.equal(problem, null);
  for (const item of items) {
    assert.equal(Object.hasOwn(item, 'things'), false);
    assert.deepStrictEqual(item.choices, [{ to: 'a', text: 'b' }]);
  }
});

test('things の間違いは、項目の場所を入れて失敗する', () => {
  for (const things of [null, 0, '鍵', {}]) {
    assertRejected([makeItem('a', { things })], /^items\[0\]（a）: things が配列ではない/);
  }
  const key = { name: '鍵', picture: 'key' };
  const cases = [
    [null, /オブジェクト/],
    ['鍵', /オブジェクト/],
    [{ picture: 'key' }, /name が/],
    [{ name: '', picture: 'key' }, /name が/],
    [{ name: 1, picture: 'key' }, /name が/],
    [{ name: '縄' }, /picture が/],
    [{ name: '縄', picture: '' }, /picture が/],
    [{ name: '縄', picture: 1 }, /picture が/],
    [{ name: '鍵', picture: 'other' }, /重なっている/],
  ];
  for (const [thing, reason] of cases) {
    const { items, problem } = parseItems([makeItem('a', { things: [key, thing] })]);
    assert.equal(items, null);
    assert.match(problem, /^items\[0\]（a）: things\[1\]: /);
    assert.match(problem, reason);
  }
});

test('uses は、ある選択肢だけが、書いた順に持つ', () => {
  const choices = [{ to: 'a', text: 'b', uses: ['鍵', '縄'] }, { to: 'a', uses: ['鍵'] }, { to: 'a' }];
  const { items, problem } = parseItems(deepFreeze([makeItem('a', { choices })]));
  assert.equal(problem, null);
  assert.deepStrictEqual(items[0].choices, [
    { to: 'a', text: 'b', uses: ['鍵', '縄'] },
    { to: 'a', text: null, uses: ['鍵'] },
    { to: 'a', text: null },
  ]);
});

test('uses は、空でない、重ならない名前の配列でなければならない', () => {
  const cases = [
    [null, /uses が配列ではない/],
    ['鍵', /uses が配列ではない/],
    [{}, /uses が配列ではない/],
    [[''], /uses\[0\] が空でない文字列ではない/],
    [['鍵', 1], /uses\[1\] が空でない文字列ではない/],
    [['鍵', '鍵'], /uses\[1\].*重なっている/],
  ];
  for (const [uses, reason] of cases) {
    const { items, problem } = parseItems([makeItem('a', { choices: [{ to: 'a', uses }] })]);
    assert.equal(items, null);
    assert.match(problem, /^items\[0\]（a）の choices\[0\]: /);
    assert.match(problem, reason);
  }
});

test('good は、true の選択肢だけが持つ', () => {
  const choices = [{ to: 'a', good: true }, { to: 'a', good: false }, { to: 'a' }];
  const { items, problem } = parseItems(deepFreeze([makeItem('a', { choices })]));
  assert.equal(problem, null);
  assert.deepStrictEqual(items[0].choices, [
    { to: 'a', text: null, good: true },
    { to: 'a', text: null },
    { to: 'a', text: null },
  ]);
});

test('good は、書くなら真偽値でなければならない', () => {
  for (const good of [null, 0, 1, 'true', {}]) {
    assertRejected([makeItem('a', { choices: [{ to: 'a', good }] })], /^items\[0\]（a）の choices\[0\]: good/);
  }
});
