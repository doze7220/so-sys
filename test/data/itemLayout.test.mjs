/**
 * @file 項目のページの行の置き方（js/data/itemLayout.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { headingRoom, layoutEpilogue, layoutItem, longestNumberLength } from '../../js/data/itemLayout.js';

/**
 * 全角の空白を、指定の数だけ並べる。
 * @param {number} count 空白の数
 * @returns {string} 空白の並び
 */
function blank(count) {
  return '　'.repeat(count);
}

/**
 * 作り物の項目を1つ、決まった番号で行にして、行ごとの文字列にする。
 * 項目の番号は 3、行き先の番号は target。
 * @param {object} item 差し替える項目（text と choices）
 * @param {number} [target] 行き先の番号
 * @param {number} [numberLength] 本の番号の最も長い字数
 * @returns {string[]} 行の並び
 */
function layout(item, target = 14, numberLength = 2) {
  const full = { id: 'here', text: '', choices: [], marks: [], ...item };
  /**
   * 項目の ID から、番号を返す。
   * @param {string} id 項目の ID
   * @returns {number} 番号
   */
  const numberOf = (id) => (id === 'here' ? 3 : target);
  return layoutItem(full, { numberOf, numberLength }).lines.map((line) => line.join(''));
}

test('1行目は、2字下げた項目の番号になる', () => {
  assert.deepEqual(layout({}), ['　　三']);
});

test('見出しは、番号の後に1字空けて、同じ行に続ける', () => {
  assert.deepEqual(layout({ heading: '門の前' }), ['　　三　門の前']);
});

test('番号と見出しの行の数を、headingLines で返す', () => {
  /**
   * どの項目にも、番号 14 を返す。
   * @returns {number} 番号
   */
  const numberOf = () => 14;
  const numbering = { numberOf, numberLength: 2 };
  const item = { id: 'here', text: 'あ', choices: [], marks: [] };
  assert.equal(layoutItem(item, numbering).headingLines, 1);
  assert.equal(layoutItem({ ...item, heading: '門' }, numbering).headingLines, 1);
});

test('見出しに使える字数は、字下げと、いちばん長い番号と、空き1字を除いた残りになる', () => {
  assert.equal(headingRoom(1), 27);
  assert.equal(headingRoom(3), 25);
});

test('いちばん長い番号と見出しで1行ちょうどになり、超えた分は切る', () => {
  const fit = 'あ'.repeat(headingRoom(3));
  const full = `　　三十三　${fit}`;
  assert.equal(Array.from(full).length, 31);
  assert.deepEqual(layout({ heading: fit }, 14, 3), [`　　三　${fit}`]);
  assert.deepEqual(layout({ heading: `${fit}い` }, 14, 3), [`　　三　${fit}`]);
  /**
   * どの項目にも、番号 33 を返す。
   * @returns {number} 番号
   */
  const numberOf = () => 33;
  const { lines } = layoutItem(
    { id: 'here', heading: `${fit}い`, text: '', choices: [], marks: [] },
    { numberOf, numberLength: 3 },
  );
  assert.deepEqual(lines.map((line) => line.join('')), [full]);
});

test('見出しがあってもなくても、行の数と、本文と選択肢の行の位置は変わらない', () => {
  const item = { text: 'あ'.repeat(32), choices: [{ to: 'there', text: 'い' }] };
  const plain = layout(item);
  const headed = layout({ ...item, heading: '門の前' });
  assert.equal(headed.length, plain.length);
  assert.deepEqual(headed.slice(1), plain.slice(1));
  assert.deepEqual(choiceRows({ ...item, heading: '門の前' }), choiceRows(item));
});

test('行は、文字を1字ずつ並べた配列で返る', () => {
  /**
   * どの項目にも、番号 14 を返す。
   * @returns {number} 番号
   */
  const numberOf = () => 14;
  const { lines } = layoutItem(
    { id: 'here', text: 'ab', choices: [], marks: [] },
    { numberOf, numberLength: 2 },
  );
  assert.deepEqual(lines, [['　', '　', '十', '四'], ['a', 'b']]);
});

test('本文は2行目から31字で折り返し、本文のあとと選択肢の間に空いた1行がある', () => {
  const lines = layout({
    text: 'あ'.repeat(32),
    choices: [{ to: 'there', text: 'い' }, { to: 'there', text: 'う' }],
  });
  assert.deepEqual(lines, [
    '　　三',
    'あ'.repeat(31),
    'あ',
    '',
    `　　い${blank(25)}十四へ`,
    '',
    `　　う${blank(25)}十四へ`,
  ]);
});

test('本文が空なら、本文の行はない', () => {
  assert.deepEqual(layout({ choices: [{ to: 'there', text: null }] }), [
    '　　三',
    '',
    `${blank(26)}十四へ進め`,
  ]);
});

test('文を省いた選択肢は、下の端に「へ進め」で書く', () => {
  assert.deepEqual(layout({ choices: [{ to: 'there', text: null }] }, 1).at(-1), `${blank(27)}一へ進め`);
});

test('選択肢の折り返した行も2字下がり、番号は最後の行の31マス目で終わる', () => {
  const lines = layout({ choices: [{ to: 'there', text: 'い'.repeat(30) }] });
  assert.deepEqual(lines, [
    '　　三',
    '',
    `　　${'い'.repeat(29)}`,
    `　　い${blank(25)}十四へ`,
  ]);
});

test('巻末への選択肢には、番号が付かない', () => {
  const lines = layout({ choices: [{ to: '巻末', text: 'い'.repeat(29) }] });
  assert.deepEqual(lines, ['　　三', '', `　　${'い'.repeat(29)}`]);
});

test('番号の最も長い字数が2のとき、文が25字なら同じ行、26字なら次の行に番号を置く', () => {
  assert.deepEqual(layout({ choices: [{ to: 'there', text: 'い'.repeat(25) }] }), [
    '　　三',
    '',
    `　　${'い'.repeat(25)}　十四へ`,
  ]);
  assert.deepEqual(layout({ choices: [{ to: 'there', text: 'い'.repeat(26) }] }), [
    '　　三',
    '',
    `　　${'い'.repeat(26)}`,
    `${blank(28)}十四へ`,
  ]);
});

test('番号の最も長い字数が1のとき、文が26字なら同じ行、27字なら次の行に番号を置く', () => {
  assert.deepEqual(layout({ choices: [{ to: 'there', text: 'い'.repeat(26) }] }, 9, 1), [
    '　　三',
    '',
    `　　${'い'.repeat(26)}　九へ`,
  ]);
  assert.deepEqual(layout({ choices: [{ to: 'there', text: 'い'.repeat(27) }] }, 9, 1), [
    '　　三',
    '',
    `　　${'い'.repeat(27)}`,
    `${blank(29)}九へ`,
  ]);
});

test('番号を次の行に送るかは、実際の番号の字数ではなく、最も長い字数で決める', () => {
  assert.deepEqual(layout({ choices: [{ to: 'there', text: 'い'.repeat(25) }] }, 1, 3), [
    '　　三',
    '',
    `　　${'い'.repeat(25)}`,
    `${blank(29)}一へ`,
  ]);
});

test('最も長い字数が同じなら、番号が変わっても、行の数と文の位置は変わらない', () => {
  const item = {
    choices: [{ to: 'there', text: 'い'.repeat(24) }, { to: 'there', text: 'う'.repeat(25) }],
  };
  assert.deepEqual(layout(item, 1, 3), [
    '　　三',
    '',
    `　　${'い'.repeat(24)}${blank(3)}一へ`,
    '',
    `　　${'う'.repeat(25)}`,
    `${blank(29)}一へ`,
  ]);
  assert.deepEqual(layout(item, 99, 3), [
    '　　三',
    '',
    `　　${'い'.repeat(24)}　九十九へ`,
    '',
    `　　${'う'.repeat(25)}`,
    `${blank(27)}九十九へ`,
  ]);
});

test('句読点をぶら下げた行には番号を置かず、次の行に置く', () => {
  const text = `${'い'.repeat(29)}。`;
  assert.deepEqual(layout({ choices: [{ to: 'there', text }] }), [
    '　　三',
    '',
    `　　${text}`,
    `${blank(28)}十四へ`,
  ]);
});

test('1ページの13行を超えても、切らずに全部返す', () => {
  const choices = Array.from({ length: 7 }, () => ({ to: 'there', text: null }));
  const lines = layout({ choices });
  assert.equal(lines.length, 15);
  assert.equal(lines[14], `${blank(26)}十四へ進め`);
});

/**
 * 作り物の項目の、選択肢の行き先と行の範囲を求める。どの項目の番号も 14。
 * @param {object} item 差し替える項目（text と choices）
 * @returns {{to: string, first: number, end: number}[]} 選択肢の行の範囲
 */
function choiceRows(item) {
  const full = { id: 'here', text: '', choices: [], marks: [], ...item };
  /**
   * どの項目にも、番号 14 を返す。
   * @returns {number} 番号
   */
  const numberOf = () => 14;
  return layoutItem(full, { numberOf, numberLength: 2 }).choices;
}

test('1行の選択肢の範囲は、本文と空いた行のあとの1行になる', () => {
  assert.deepEqual(
    choiceRows({ text: 'あ'.repeat(32), choices: [{ to: 'there', text: 'い' }] }),
    [{ to: 'there', first: 4, end: 5 }],
  );
});

test('文が折り返した選択肢の範囲は、折り返した行をすべて含む', () => {
  assert.deepEqual(
    choiceRows({ choices: [{ to: 'there', text: 'い'.repeat(30) }] }),
    [{ to: 'there', first: 2, end: 4 }],
  );
});

test('番号が次の行に送られた選択肢の範囲は、番号の行を含む', () => {
  assert.deepEqual(
    choiceRows({ choices: [{ to: 'there', text: 'い'.repeat(26) }] }),
    [{ to: 'there', first: 2, end: 4 }],
  );
});

test('文を省いた選択肢の範囲は、行き先の番号の1行になる', () => {
  assert.deepEqual(
    choiceRows({ choices: [{ to: 'there', text: null }] }),
    [{ to: 'there', first: 2, end: 3 }],
  );
});

test('巻末への選択肢も、行き先と行の範囲を持つ', () => {
  assert.deepEqual(
    choiceRows({ choices: [{ to: '巻末', text: 'い'.repeat(30) }] }),
    [{ to: '巻末', first: 2, end: 4 }],
  );
});

test('選択肢の範囲は選択肢の順に並び、重ならず、間に空いた1行がある', () => {
  const item = {
    text: 'あ',
    choices: [
      { to: 'one', text: 'い'.repeat(30) },
      { to: 'two', text: null },
      { to: '巻末', text: 'う' },
    ],
  };
  assert.deepEqual(choiceRows(item), [
    { to: 'one', first: 3, end: 5 },
    { to: 'two', first: 6, end: 7 },
    { to: '巻末', first: 8, end: 9 },
  ]);
  const lines = layout(item);
  assert.equal(lines.length, 9);
  assert.deepEqual([lines[2], lines[5], lines[7]], ['', '', '']);
});

test('選択肢のない項目の範囲は、空の並びになる', () => {
  assert.deepEqual(choiceRows({ text: 'あ' }), []);
});

test('番号の最も長い字数は、1からその数までの漢数字の字数の最大になる', () => {
  const cases = [
    [0, 0], [1, 1], [9, 1], [10, 1], [11, 2], [20, 2], [21, 3], [40, 3], [100, 3], [400, 5],
  ];
  for (const [count, expected] of cases) {
    assert.equal(longestNumberLength(count), expected, `count = ${count}`);
  }
});

/**
 * 巻末の一言を行にして、行ごとの文字列にする。
 * @param {string} text 一言
 * @returns {string[]} 行の並び
 */
function epilogue(text) {
  return layoutEpilogue(text).map((line) => line.join(''));
}

test('1行の一言は、13行のまん中の7行目に、字数の中ほどに置く', () => {
  const empty = ['', '', '', '', '', ''];
  assert.deepEqual(epilogue('あ'.repeat(21)), [...empty, `${blank(5)}${'あ'.repeat(21)}`]);
  assert.deepEqual(epilogue('あ'.repeat(28)), [...empty, `${blank(1)}${'あ'.repeat(28)}`]);
  assert.deepEqual(epilogue('あ'.repeat(31)), [...empty, 'あ'.repeat(31)]);
});

test('一言の行は、文字を1字ずつ並べた配列で返る', () => {
  assert.deepEqual(layoutEpilogue('a'.repeat(29)).at(-1), ['　', ...'a'.repeat(29)]);
});

test('2行の一言は、空いた行を5つ入れ、いちばん長い行で字下げをそろえる', () => {
  assert.deepEqual(epilogue('あ'.repeat(40)), ['', '', '', '', '', 'あ'.repeat(31), 'あ'.repeat(9)]);
  assert.deepEqual(
    epilogue(`${'あ'.repeat(11)}\n${'い'.repeat(5)}`),
    ['', '', '', '', '', `${blank(10)}${'あ'.repeat(11)}`, `${blank(10)}${'い'.repeat(5)}`],
  );
});

test('一言の中の空いた行には、空白を入れない', () => {
  assert.deepEqual(
    epilogue('あ\n\nい'),
    ['', '', '', '', '', `${blank(15)}あ`, '', `${blank(15)}い`],
  );
});

test('句読点をぶら下げて1行の字数を超えた一言には、字下げを入れない', () => {
  const text = `${'あ'.repeat(31)}。`;
  assert.equal(epilogue(text).at(-1), text);
});

test('13行を超える一言は、前に空いた行を入れず、切らずに全部返す', () => {
  const lines = epilogue('あ'.repeat(31 * 15));
  assert.equal(lines.length, 15);
  assert.equal(lines[0], 'あ'.repeat(31));
});
