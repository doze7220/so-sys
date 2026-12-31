/**
 * @file 本のデータの検査と整え方（js/data/bookFormat.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyBook, parseBook } from '../../js/data/bookFormat.js';
import sample40 from '../../books/sample-40/book.json' with { type: 'json' };
import sample400 from '../../books/sample-400/book.json' with { type: 'json' };
import sampleEmpty from '../../books/sample-empty/book.json' with { type: 'json' };

/**
 * 検査を通る、作り物の本のデータを作る。
 * @param {object} [overrides] 差し替える項目
 * @returns {object} 本のデータ
 */
function makeRaw(overrides = {}) {
  return { id: 'test', pages: [], ...overrides };
}

/**
 * 番号だけのページを並べた、作り物のページの並びを作る。
 * @param {number} count ページ数
 * @returns {{type: string, number: number}[]} ページの並び
 */
function numberPages(count) {
  return Array.from({ length: count }, (_, i) => ({ type: 'number', number: i + 1 }));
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
 * @param {unknown} raw 本のデータ
 * @param {RegExp} pattern 理由の文に含まれるはずの形
 * @returns {void}
 */
function assertRejected(raw, pattern) {
  const { book, problem } = parseBook(raw);
  assert.equal(book, null);
  assert.equal(typeof problem, 'string');
  assert.match(problem, pattern);
}

test('オブジェクトでない値は、本にならない', () => {
  for (const raw of [undefined, null, 0, 1, '', '本', true, [], [makeRaw()]]) {
    assertRejected(raw, /オブジェクト/);
  }
});

test('id は空でない文字列でなければならない', () => {
  for (const id of [undefined, null, '', 1, ['a']]) {
    assertRejected(makeRaw({ id }), /id/);
  }
  assert.equal(parseBook(makeRaw({ id: 'a' })).book.id, 'a');
});

test('title は省くと null になり、書くなら文字列でなければならない', () => {
  assert.equal(parseBook(makeRaw()).book.title, null);
  assert.equal(parseBook(makeRaw({ title: '' })).book.title, '');
  assert.equal(parseBook(makeRaw({ title: '作り物' })).book.title, '作り物');
  for (const title of [null, 0, 1, ['a'], {}]) {
    assertRejected(makeRaw({ title }), /title/);
  }
});

test('cover は省けて、書くならオブジェクトでなければならない', () => {
  assert.deepEqual(parseBook(makeRaw()).book.cover, { leather: null });
  assert.deepEqual(parseBook(makeRaw({ cover: {} })).book.cover, { leather: null });
  for (const cover of [null, 0, '#123456', []]) {
    assertRejected(makeRaw({ cover }), /cover/);
  }
});

test('革の色は # と16進数6桁の文字列だけを受け付ける', () => {
  for (const leather of ['#000000', '#09afAF', '#FFFFFF']) {
    assert.deepEqual(parseBook(makeRaw({ cover: { leather } })).book.cover, { leather });
  }
  const invalid = [null, 0x123456, '', '123456', '#12345', '#1234567', '#12345g', ' #123456', '#123456 ', 'red'];
  for (const leather of invalid) {
    assertRejected(makeRaw({ cover: { leather } }), /leather/);
  }
});

test('pages は配列でなければならない', () => {
  for (const pages of [undefined, null, 0, 'abc', {}]) {
    assertRejected(makeRaw({ pages }), /pages/);
  }
});

test('ページがオブジェクトでないと、何ページ目かを理由の文に入れて失敗する', () => {
  for (const page of [null, 0, 'number', []]) {
    assertRejected(makeRaw({ pages: [...numberPages(1), page] }), /^pages\[1\]（2ページ目）.*オブジェクト/);
  }
  assertRejected(makeRaw({ pages: [null] }), /^pages\[0\]（1ページ目）/);
});

test('number のページの番号は、1以上の整数でなければならない', () => {
  for (const number of [1, 2, 1000]) {
    const { book } = parseBook(makeRaw({ pages: [{ type: 'number', number }] }));
    assert.deepEqual(book.pages[1], { type: 'number', number });
  }
  for (const number of [undefined, null, 0, -1, 1.5, '1', Number.NaN, Number.POSITIVE_INFINITY]) {
    assertRejected(makeRaw({ pages: [{ type: 'number', number }] }), /^pages\[0\].*number/);
  }
});

test('text のページの本文は、文字列でなければならない', () => {
  for (const text of ['', '一行目\n二行目']) {
    const { book } = parseBook(makeRaw({ pages: [{ type: 'text', text }] }));
    assert.deepEqual(book.pages[1], { type: 'text', text });
  }
  for (const text of [undefined, null, 0, ['a']]) {
    assertRejected(makeRaw({ pages: [{ type: 'text', text }] }), /^pages\[0\].*text/);
  }
});

test('本のファイルに書けない種類と、知らない種類のページは、失敗する', () => {
  for (const type of [undefined, '', 'Number', 'picture', 'blank', 'endpaper', 'cover']) {
    assertRejected(makeRaw({ pages: [{ type, number: 1, text: 'a' }] }), /^pages\[0\].*type/);
  }
});

test('pages の本は、要素ごとに白いページが向かい合い、前と後ろに白いページが付く', () => {
  for (const count of [1, 2, 3, 4, 5, 6]) {
    const { book, problem } = parseBook(makeRaw({ pages: numberPages(count) }));
    assert.equal(problem, null);
    const pairs = numberPages(count).map((page) => [page, { type: 'blank' }]).flat();
    assert.deepEqual(book.pages, [{ type: 'blank' }, ...pairs, { type: 'blank' }]);
  }
});

test('ページのない本は通る', () => {
  assert.deepEqual(parseBook(makeRaw()), {
    book: { id: 'test', title: null, cover: { leather: null }, pages: [] },
    problem: null,
  });
});

test('渡したデータは書き換えない', () => {
  const raw = makeRaw({
    title: '作り物',
    cover: { leather: '#123456', extra: 1 },
    pages: [{ type: 'text', text: 'a', extra: 1 }],
    extra: 1,
  });
  const before = structuredClone(raw);
  const { problem } = parseBook(deepFreeze(raw));
  assert.equal(problem, null);
  assert.deepEqual(raw, before);
});

test('知らない項目は写さない', () => {
  const { book } = parseBook(makeRaw({
    title: '作り物',
    author: '誰か',
    cover: { leather: '#123456', pattern: 'x' },
    pages: [
      { type: 'number', number: 3, text: 'a', note: 'x' },
      { type: 'text', text: 'b', number: 9, note: 'x' },
    ],
  }));
  assert.deepEqual(book, {
    id: 'test',
    title: '作り物',
    cover: { leather: '#123456' },
    pages: [
      { type: 'blank' },
      { type: 'number', number: 3 },
      { type: 'blank' },
      { type: 'text', text: 'b' },
      { type: 'blank' },
      { type: 'blank' },
    ],
  });
});

test('emptyBook は、識別子が空で、題名も革の色もページもない本を、呼ぶたびに新しく作る', () => {
  const expected = { id: '', title: null, cover: { leather: null }, pages: [] };
  const first = emptyBook();
  assert.deepEqual(first, expected);
  first.pages.push({ type: 'blank' });
  first.cover.leather = '#123456';
  assert.deepEqual(emptyBook(), expected);
});

test('見本の本は検査を通り、ページ数は 82・802・0 になる', () => {
  for (const [raw, pageCount] of [[sample40, 82], [sample400, 802], [sampleEmpty, 0]]) {
    const { book, problem } = parseBook(raw);
    assert.equal(problem, null);
    assert.equal(book.pages.length, pageCount);
  }
});

/**
 * items を持つ、作り物の本のデータを作る。
 * @param {object[]} items 項目の並び
 * @returns {object} 本のデータ
 */
function makeItemRaw(items) {
  return { id: 'test', items };
}

/**
 * 本文だけの、作り物の項目を並べる。
 * @param {number} count 項目の数
 * @returns {{id: string, text: string}[]} 項目の並び
 */
function textItems(count) {
  return Array.from({ length: count }, (_, i) => ({ id: `item${i}`, text: 'あ' }));
}

test('items の本は、1項目が文と絵の2ページになって通る', () => {
  assert.deepEqual(parseBook(makeItemRaw([{ id: 'a', text: 'あ', page: 1 }, { id: 'b', text: 'い' }])), {
    book: {
      id: 'test',
      title: null,
      cover: { leather: null },
      pages: [
        { type: 'blank' },
        { type: 'item', id: 'a', lines: [['　', '　', '一'], ['あ']], headingLines: 1, choices: [] },
        { type: 'picture', id: 'a' },
        { type: 'item', id: 'b', lines: [['　', '　', '二'], ['い']], headingLines: 1, choices: [] },
        { type: 'picture', id: 'b' },
        { type: 'blank' },
      ],
      items: [
        { id: 'a', text: 'あ', choices: [], marks: [], page: 1 },
        { id: 'b', text: 'い', choices: [], marks: [] },
      ],
    },
    problem: null,
  });
});

test('items の本のページ数は、項目の数の2倍に、前と後ろの2ページを足した数になる', () => {
  for (const [count, expected] of [[0, 0], [1, 4], [2, 6], [3, 8]]) {
    const { book, problem } = parseBook(makeItemRaw(textItems(count)));
    assert.equal(problem, null);
    assert.equal(book.pages.length, expected);
  }
});

test('pages と items の両方がある本は、失敗する', () => {
  for (const [pages, items] of [[[], []], [numberPages(2), textItems(2)], [null, []], [[], null]]) {
    assertRejected({ id: 'test', pages, items }, /pages と items の両方/);
  }
});

test('pages も items もない本は、失敗する', () => {
  assertRejected({ id: 'test' }, /pages も items もない/);
});

test('項目の並びの間違いは、理由の文になる', () => {
  assertRejected(makeItemRaw(null), /^items が配列ではない$/);
  assertRejected(makeItemRaw([{ id: 'a' }]), /^items\[0\]（a）: text が文字列ではない$/);
  assertRejected(
    makeItemRaw([{ id: 'a', text: '', choices: [{ to: 'x' }] }]),
    /^items\[0\]（a）の choices\[0\]: 行き先の項目 "x" がない$/,
  );
});

test('pages に item の種類を書くと、知らない種類になる', () => {
  assertRejected(makeRaw({ pages: [{ type: 'item', lines: [] }] }), /^pages\[0\].*type が知らない値（"item"）/);
});

test('ownerLabel は省けて、書くなら items の本の、空でない文字列でなければならない', () => {
  assert.equal('ownerLabel' in parseBook(makeItemRaw(textItems(2))).book, false);
  assert.equal(parseBook({ ...makeItemRaw(textItems(2)), ownerLabel: '持ち主' }).book.ownerLabel, '持ち主');
  for (const ownerLabel of [null, 0, '', ['a']]) {
    assertRejected({ ...makeItemRaw(textItems(2)), ownerLabel }, /ownerLabel/);
  }
  assertRejected(makeRaw({ ownerLabel: '持ち主' }), /ownerLabel/);
});

test('epilogue は省けて、書いた種類だけが本に残る。知らない鍵は写さない', () => {
  const raw = makeItemRaw(textItems(2));
  assert.equal('epilogue' in parseBook(raw).book, false);
  assert.deepStrictEqual(
    parseBook({ ...raw, epilogue: { kept: '守った言葉。', broken: '破った言葉。', other: 1 } }).book.epilogue,
    { kept: '守った言葉。', broken: '破った言葉。' },
  );
  assert.deepStrictEqual(parseBook({ ...raw, epilogue: { kept: '守った言葉。' } }).book.epilogue, { kept: '守った言葉。' });
  assert.deepStrictEqual(parseBook({ ...raw, epilogue: { broken: '破った言葉。' } }).book.epilogue, { broken: '破った言葉。' });
  for (const epilogue of [{}, { other: '言葉' }]) {
    assert.equal('epilogue' in parseBook({ ...raw, epilogue }).book, false);
  }
});

test('epilogue は items の本の、オブジェクトで、値は空でない文字列でなければならない', () => {
  const raw = makeItemRaw(textItems(2));
  for (const epilogue of [null, 0, '', '言葉', ['言葉']]) {
    assertRejected({ ...raw, epilogue }, /epilogue がオブジェクトではない/);
  }
  for (const kind of ['kept', 'broken']) {
    for (const text of [null, 0, '', ['a'], {}]) {
      assertRejected({ ...raw, epilogue: { [kind]: text } }, new RegExp(`epilogue\\.${kind}`));
    }
  }
  assertRejected(makeRaw({ epilogue: { kept: '言葉' } }), /epilogue は items の本にだけ/);
});

test('pictures のない本と、読める絵のない本は、pictures を持たない', () => {
  const items = [{ id: 'a', text: '本文', picture: 'village' }];
  for (const pictures of [undefined, null, 3, {}, { village: 'こわれた' }]) {
    const { book, problem } = parseBook({ id: 'test', items, pictures });
    assert.equal(problem, null);
    assert.equal(Object.hasOwn(book, 'pictures'), false);
    assert.equal(book.pages.some((page) => Object.hasOwn(page, 'picture')), false);
  }
});

test('壊れた線があっても本は読めて、残りの線の絵が残る', () => {
  const line = { kind: 'line', points: [0, 0, 1, 1] };
  const { book, problem } = parseBook({
    id: 'test',
    items: [{ id: 'a', text: '本文' }],
    pictures: { village: { seed: 1, strokes: [line, { kind: 'unknown' }] } },
  });
  assert.equal(problem, null);
  assert.deepEqual(book.pictures, { village: { seed: 1, strokes: [line] } });
});

test('sheet と changes のない items の本は、どちらも持たない', () => {
  const { book } = parseBook(makeItemRaw(textItems(2)));
  assert.equal(Object.hasOwn(book, 'sheet'), false);
  assert.equal(book.items.some((item) => Object.hasOwn(item, 'changes')), false);
});

test('sheet と changes は、本と項目に残る。欄も持ち物もない sheet は持たせない', () => {
  const sheet = { stats: [{ name: '力', add: 7, dice: 1, divide: 2 }], belongings: ['袋'] };
  const items = [{ id: 'a', text: 'あ', changes: [{ stat: '力', by: 2 }] }];
  const { book, problem } = parseBook({ id: 'test', items, sheet });
  assert.equal(problem, null);
  assert.deepStrictEqual(book.sheet, sheet);
  assert.deepStrictEqual(book.items[0].changes, [{ stat: '力', by: 2 }]);
  assert.equal(Object.hasOwn(parseBook({ ...makeItemRaw(textItems(2)), sheet: {} }).book, 'sheet'), false);
});

test('同じ名前の欄、本にない欄、0 の増減、pages の本の sheet は、失敗する', () => {
  const stat = { name: '力', add: 7, dice: 1, divide: 2 };
  const changing = (change) => [{ id: 'a', text: 'あ', changes: [change] }];
  assertRejected({ ...makeItemRaw(textItems(2)), sheet: { stats: [stat, stat] } }, /重なっている/);
  assertRejected({ id: 'test', items: changing({ stat: '技', by: 1 }), sheet: { stats: [stat] } }, /欄 "技" がない/);
  assertRejected({ id: 'test', items: changing({ stat: '力', by: 1 }) }, /欄 "力" がない/);
  assertRejected({ id: 'test', items: changing({ stat: '力', by: 0 }), sheet: { stats: [stat] } }, /by/);
  assertRejected(makeRaw({ sheet: { stats: [stat] } }), /sheet は items の本にだけ/);
});

test('sheet のある本は、things と uses が項目に残る', () => {
  const items = [{ id: 'a', text: 'あ', things: [{ name: '鍵', picture: 'key' }], choices: [{ to: 'a', uses: ['鍵'] }] }];
  for (const sheet of [{ belongings: ['袋'] }, { stats: [{ name: '力', add: 7, dice: 1, divide: 2 }] }]) {
    const { book, problem } = parseBook({ id: 'test', items, sheet });
    assert.equal(problem, null);
    assert.deepStrictEqual(book.items[0].things, [{ name: '鍵', picture: 'key' }]);
    assert.deepStrictEqual(book.items[0].choices[0].uses, ['鍵']);
  }
});

test('sheet のない本に things か uses があると、失敗する', () => {
  const things = [{ id: 'a', text: 'あ', things: [{ name: '鍵', picture: 'key' }] }];
  const uses = [{ id: 'a', text: 'あ', choices: [{ to: 'a', uses: ['鍵'] }] }];
  for (const sheet of [undefined, {}]) {
    assertRejected({ id: 'test', items: things, sheet }, /^items\[0\]（a）: .*things/);
    assertRejected({ id: 'test', items: uses, sheet }, /^items\[0\]（a）の choices\[0\]: .*uses/);
  }
});

test('sheet.fight のある本は、戦闘と判定が項目に残り、得な道の印が項目とページに付く', () => {
  const sheet = {
    stats: [{ name: '技', add: 6, dice: 1, divide: 1 }, { name: '命', add: 12, dice: 2, divide: 1 }],
    fight: { skill: '技', life: '命' },
  };
  const items = [
    { id: 'a', text: 'あ', fight: { name: '影', skill: 6, life: 4 }, choices: [{ to: 'b', good: true }, { to: 'a' }] },
    { id: 'b', text: 'あ', check: { stat: '技', cost: 0 } },
  ];
  const { book, problem } = parseBook(deepFreeze({ id: 'test', items, sheet }));
  assert.equal(problem, null);
  assert.deepStrictEqual(book.sheet.fight, sheet.fight);
  assert.deepStrictEqual(book.items[0].fight, items[0].fight);
  assert.deepStrictEqual(book.items[1].check, items[1].check);
  const page = book.pages.find((other) => other.type === 'item' && other.id === 'a');
  assert.deepStrictEqual(page.choices.map((choice) => choice.good), [true, undefined]);
  assert.equal(Object.hasOwn(page.choices[1], 'good'), false);
});

test('sheet.fight のない本に fight があると、失敗する', () => {
  const items = [{ id: 'a', text: 'あ', fight: { name: '影', skill: 6, life: 4 } }];
  const stats = [{ name: '技', add: 6, dice: 1, divide: 1 }];
  for (const sheet of [undefined, {}, { stats }, { belongings: ['袋'] }]) {
    assertRejected({ id: 'test', items, sheet }, /^items\[0\]（a）: .*fight/);
  }
});

test('シートのない本の check は、欄がないので失敗する', () => {
  const items = [{ id: 'a', text: 'あ', check: { stat: '技', cost: 0 } }];
  assertRejected({ id: 'test', items }, /欄 "技" がない/);
});
