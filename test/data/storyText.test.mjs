/**
 * @file 文章のファイルの読み分け（js/data/storyText.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readStory } from '../../js/data/storyText.js';

/** 作り物の文章の、本の全体の欄（1〜2行目）。 */
const HEAD = ['題名：試しの本', 'ID：trial'];

/**
 * 本の全体の欄に続けて、行を並べた文章を作る。渡した最初の行が3行目になる。
 * @param {...string} lines 3行目からの行
 * @returns {string} 文章
 */
function makeText(...lines) {
  return [...HEAD, ...lines].join('\n');
}

/**
 * 段落の文字列だけを取り出す。
 * @param {{paragraphs: {text: string}[]}} item 読み分けた項目
 * @returns {string[]} 段落の文字列の並び
 */
function textsOf(item) {
  return item.paragraphs.map(
    /**
     * 段落の文字列を取り出す。
     * @param {{text: string}} paragraph 段落
     * @returns {string} 段落の文字列
     */
    (paragraph) => paragraph.text,
  );
}

/**
 * 知らせが1件だけで、指定の行と項目であることを確かめる。
 * @param {string} text 文章
 * @param {number|null} line 知らせる行
 * @param {{id: string|null, heading: string}|null} item 知らせる項目
 * @param {RegExp} pattern 知らせの文に含まれるはずの形
 * @returns {object} 読み分けた文章
 */
function assertOneError(text, line, item, pattern) {
  const { story, problems } = readStory(text);
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.equal(problems[0].level, 'error');
  assert.equal(problems[0].line, line);
  assert.deepEqual(problems[0].item, item);
  assert.match(problems[0].message, pattern);
  return story;
}

/** 書き方の例と同じ構造の、作り物の文章。 */
const SAMPLE = [
  '題名：試しの本',
  'ID：trial',
  '',
  '// 覚え書き。',
  '',
  '■ gate　門の前',
  '門がある。',
  '開いている。',
  '',
  '→ yard　中へ入る',
  '→ road　引き返す',
  '',
  '■ yard　庭',
  '庭に出た。',
  '',
  '→ road',
  '',
  '■ road　道',
  '印：道なし、行き止まり',
  '長い道が続く。',
].join('\n');

/** SAMPLE を読み分けた結果。 */
const SAMPLE_STORY = {
  title: { text: '試しの本', line: 1 },
  id: { text: 'trial', line: 2 },
  items: [
    {
      id: 'gate',
      heading: '門の前',
      line: 6,
      paragraphs: [
        { text: '　門がある。', line: 7 },
        { text: '　開いている。', line: 8 },
      ],
      choices: [
        { to: 'yard', text: '中へ入る', line: 10 },
        { to: 'road', text: '引き返す', line: 11 },
      ],
      marks: [],
    },
    {
      id: 'yard',
      heading: '庭',
      line: 13,
      paragraphs: [{ text: '　庭に出た。', line: 14 }],
      choices: [{ to: 'road', text: null, line: 16 }],
      marks: [],
    },
    {
      id: 'road',
      heading: '道',
      line: 18,
      paragraphs: [{ text: '　長い道が続く。', line: 20 }],
      choices: [],
      marks: ['道なし', '行き止まり'],
    },
  ],
};

test('題名、ID、項目、選択肢、印を読み分ける', () => {
  assert.deepEqual(readStory(SAMPLE), { story: SAMPLE_STORY, problems: [] });
});

test('先頭の BOM と、CRLF と CR の改行があっても、同じに読める', () => {
  for (const newline of ['\r\n', '\r']) {
    const text = `\uFEFF${SAMPLE.split('\n').join(newline)}${newline}`;
    assert.deepEqual(readStory(text), { story: SAMPLE_STORY, problems: [] });
  }
});

test('区切りの空白は全角でも半角でもタブでもよく、欄は半角の : でもよい', () => {
  const { story, problems } = readStory([
    '題名 :　試しの本',
    'ID:trial',
    '■gate 門の 前　右',
    '→　yard\t中へ 入る',
    '■　yard　　庭',
    '→gate',
  ].join('\n'));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.title, { text: '試しの本', line: 1 });
  assert.deepEqual(story.id, { text: 'trial', line: 2 });
  assert.equal(story.items[0].id, 'gate');
  assert.equal(story.items[0].heading, '門の 前　右');
  assert.deepEqual(story.items[0].choices, [{ to: 'yard', text: '中へ 入る', line: 4 }]);
  assert.equal(story.items[1].id, 'yard');
  assert.equal(story.items[1].heading, '庭');
  assert.deepEqual(story.items[1].choices, [{ to: 'gate', text: null, line: 6 }]);
});

test('見出しは省ける', () => {
  const { story, problems } = readStory(makeText('■ gate'));
  assert.deepEqual(problems, []);
  assert.equal(story.items[0].id, 'gate');
  assert.equal(story.items[0].heading, '');
});

test('// の行は、先頭に空白があっても読み飛ばし、空行にも数えない', () => {
  const { story, problems } = readStory(
    makeText('■ a', '一。', '// 覚え', '　 \t// 覚え：書き', '二。'),
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(textsOf(story.items[0]), ['　一。', '　二。']);
});

test('■ と → の行は、先頭に空白があっても、その行として読む', () => {
  const { story, problems } = readStory(makeText(' \t　■ a', '　→ a'));
  assert.deepEqual(problems, []);
  assert.equal(story.items[0].id, 'a');
  assert.deepEqual(story.items[0].choices, [{ to: 'a', text: null, line: 4 }]);
});

test('先頭に半角の空白やタブが付いた欄の行は、欄として読む', () => {
  const { story, problems } = readStory(makeText('■ a', ' \t印：道なし'));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.items[0].marks, ['道なし']);
  assert.deepEqual(story.items[0].paragraphs, []);
});

test('全角の空白で始まる行と、数字や記号を含む語や9字の語で始まる行は、本文になる', () => {
  const { story, problems } = readStory(makeText(
    '■ a',
    '　印：道なし',
    '残り3：少ない',
    'あ、い：う',
    'あいうえおかきくけ：こ',
  ));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.items[0].marks, []);
  assert.deepEqual(textsOf(story.items[0]), [
    '　印：道なし',
    '　残り3：少ない',
    '　あ、い：う',
    '　あいうえおかきくけ：こ',
  ]);
});

test('8字の語に ： が続く行は、欄とみなし、知らない欄は間違いになる', () => {
  assertOneError(
    makeText('■ a　甲', 'あいうえおかきく：こ'),
    4,
    { id: 'a', heading: '甲' },
    /欄「あいうえおかきく」.*書ける欄：印.*全角の空白/,
  );
});

test('段落は1字下げ、開く括弧と全角の空白で始まる段落は下げない', () => {
  const heads = ['「', '『', '（', '〈', '《', '【', '〔', '［', '｛', '“', '‘', '　'];
  const { story, problems } = readStory(makeText('■ a', 'ふつう。', ...heads.map(
    /**
     * 指定の字で始まる段落の行を作る。
     * @param {string} head 先頭の字
     * @returns {string} 行
     */
    (head) => `${head}字`,
  )));
  assert.deepEqual(problems, []);
  assert.deepEqual(textsOf(story.items[0]), [
    '　ふつう。',
    '「字',
    '『字',
    '（字',
    '〈字',
    '《字',
    '【字',
    '〔字',
    '［字',
    '｛字',
    '“字',
    '‘字',
    '　字',
  ]);
});

test('本文の前後の空行は捨て、途中の空行は空いた1行になる。行末の空白は外す', () => {
  const { story, problems } = readStory(
    makeText('■ a', '', '　', '一。　 ', '', ' \t', '二。', '', '→ a', ''),
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(story.items[0].paragraphs, [
    { text: '　一。', line: 6 },
    { text: '', line: 7 },
    { text: '', line: 8 },
    { text: '　二。', line: 9 },
  ]);
});

test('本文の後の空行は、次の項目に持ち越さない', () => {
  const { story } = readStory(makeText('■ a', '一。', '', '■ b', '二。'));
  assert.deepEqual(textsOf(story.items[0]), ['　一。']);
  assert.deepEqual(textsOf(story.items[1]), ['　二。']);
});

test('巻末への選択肢は、文があれば通る', () => {
  const { story, problems } = readStory(makeText('■ a', '→ 巻末　本を閉じる'));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.items[0].choices, [{ to: '巻末', text: '本を閉じる', line: 4 }]);
});

test('同じ印は1つになり、印は 、 , ， と空白で分ける', () => {
  for (const separator of ['、', ',', '，', ' ', '　', '\t']) {
    const { story, problems } = readStory(
      makeText('■ a', `印：道なし${separator}行き止まり${separator}道なし`),
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(story.items[0].marks, ['道なし', '行き止まり']);
  }
});

test('空の文章は、題名、ID、項目がない間違いになる', () => {
  const { story, problems } = readStory('');
  assert.deepEqual(story, { title: null, id: null, items: [] });
  assert.deepEqual(problems, [
    { level: 'error', line: null, item: null, message: '題名がない' },
    { level: 'error', line: null, item: null, message: 'ID がない' },
    { level: 'error', line: null, item: null, message: '項目が1つもない' },
  ]);
});

test('題名がないのは間違い', () => {
  assertOneError('ID：trial\n■ a', null, null, /題名がない/);
});

test('ID がないのは間違い', () => {
  assertOneError('題名：試し\n■ a', null, null, /ID がない/);
});

test('項目が1つもないのは間違い', () => {
  assertOneError(makeText(), null, null, /項目が1つもない/);
});

test('項目が始まる前の本文は間違い', () => {
  assertOneError(makeText('前書き。', '■ a'), 3, null, /項目が始まる前に本文/);
});

test('項目が始まる前の選択肢は間違い', () => {
  assertOneError(makeText('→ a', '■ a'), 3, null, /項目が始まる前に選択肢/);
});

test('■ のあとに ID がないのは間違いで、項目は残る', () => {
  const story = assertOneError(makeText('■　'), 3, { id: null, heading: '' }, /ID がない/);
  assert.equal(story.items.length, 1);
  assert.equal(story.items[0].id, null);
});

test('項目の ID に巻末は使えず、項目は残る', () => {
  const story = assertOneError(
    makeText('■ 巻末　奥'),
    3,
    { id: null, heading: '奥' },
    /巻末.*使えない/,
  );
  assert.equal(story.items[0].id, null);
});

test('→ のあとに行き先がないのは間違いで、選択肢は残る', () => {
  const story = assertOneError(makeText('■ a　甲', '→'), 4, { id: 'a', heading: '甲' }, /行き先がない/);
  assert.deepEqual(story.items[0].choices, [{ to: null, text: null, line: 4 }]);
});

test('巻末への選択肢の文を省くのは間違いで、選択肢は残る', () => {
  const story = assertOneError(makeText('■ a　甲', '→ 巻末'), 4, { id: 'a', heading: '甲' }, /文を省けない/);
  assert.deepEqual(story.items[0].choices, [{ to: '巻末', text: null, line: 4 }]);
});

test('選択肢のあとの本文は間違い。選択肢のあとの空行はよい', () => {
  assertOneError(
    makeText('■ a　甲', '→ a', '', '続き。'),
    6,
    { id: 'a', heading: '甲' },
    /選択肢のあとに本文/,
  );
});

test('項目に本の全体の欄を書くと、知らない欄になる', () => {
  assertOneError(makeText('■ a　甲', '題名：別'), 4, { id: 'a', heading: '甲' }, /欄「題名」.*書ける欄：印/);
});

test('本の全体に項目の欄を書くと、知らない欄になる', () => {
  assertOneError(makeText('印：道なし', '■ a'), 3, null, /欄「印」.*書ける欄：題名、ID.*全角の空白/);
});

test('表にない名前は、どれも知らない欄になる', () => {
  assertOneError(makeText('toString：x', '■ a'), 3, null, /欄「toString」/);
});

test('値のない欄は間違い', () => {
  assertOneError(makeText('■ a　甲', '印：　'), 4, { id: 'a', heading: '甲' }, /欄「印」に値がない/);
});

test('同じ場所に同じ欄が2つあるのは間違いで、最初の値が残る', () => {
  const story = assertOneError(makeText('題名：二つ目', '■ a'), 3, null, /欄「題名」が2つある/);
  assert.deepEqual(story.title, { text: '試しの本', line: 1 });
  assertOneError(
    makeText('■ a　甲', '印：道なし', '印：行き止まり'),
    5,
    { id: 'a', heading: '甲' },
    /欄「印」が2つある/,
  );
});

test('別の項目の同じ欄は、間違いにならない', () => {
  const { problems } = readStory(makeText('■ a', '印：道なし', '■ b', '印：道なし'));
  assert.deepEqual(problems, []);
});

test('知らない印は間違いで、知っている印は残る', () => {
  const story = assertOneError(
    makeText('■ a　甲', '印：道なし、近道'),
    4,
    { id: 'a', heading: '甲' },
    /知らない印「近道」/,
  );
  assert.deepEqual(story.items[0].marks, ['道なし']);
});

test('間違いが2つ以上あるときは、全部を知らせる', () => {
  const { problems } = readStory(['前書き。', '■', '→', '■ b　乙', '印：近道、抜け道'].join('\n'));
  assert.deepEqual(problems.map(
    /**
     * 知らせの行と項目を取り出す。
     * @param {{line: number|null, item: object|null}} problem 知らせ
     * @returns {Array} 行と項目の ID の組（項目の外は '外'）
     */
    (problem) => [problem.line, problem.item === null ? '外' : problem.item.id],
  ), [
    [1, '外'],
    [2, null],
    [3, null],
    [5, 'b'],
    [5, 'b'],
    [null, '外'],
    [null, '外'],
  ]);
});

test('持ち主の欄は本の全体の欄、ページは項目の欄で、全角の数字も読む', () => {
  const { story, problems } = readStory(makeText(
    '持ち主の欄：この本の持ち主',
    '■ a',
    'ページ：１４',
    '■ b',
    'ページ: 2',
  ));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.ownerLabel, { text: 'この本の持ち主', line: 3 });
  assert.deepEqual(story.items[0].page, { number: 14, line: 5 });
  assert.deepEqual(story.items[1].page, { number: 2, line: 7 });
});

test('書かない欄は、項目そのものを持たない', () => {
  const { story } = readStory(makeText('■ a'));
  assert.equal('ownerLabel' in story, false);
  assert.equal('page' in story.items[0], false);
});

test('ページの値が、数でないか 0 のときは間違いで、番号は持たない', () => {
  for (const value of ['十四', '0', '０', '-1', '1.5', '3ページ', '01']) {
    const story = assertOneError(
      makeText('■ a　甲', `ページ：${value}`),
      4,
      { id: 'a', heading: '甲' },
      /欄「ページ」の値.*1以上の整数ではない/,
    );
    assert.equal('page' in story.items[0], false);
  }
});

test('巻末の一言の2つの欄は、本の全体の欄として読む。片方だけでもよい', () => {
  const item = ['■ a', '本文。'];
  const both = readStory(makeText('巻末（守った）：守った言葉。', '巻末（破った）:破った言葉。', ...item));
  assert.deepEqual(both.problems, []);
  assert.deepEqual(both.story.epilogue, {
    kept: { text: '守った言葉。', line: 3 },
    broken: { text: '破った言葉。', line: 4 },
  });
  for (const [kind, name] of [['kept', '巻末（守った）'], ['broken', '巻末（破った）']]) {
    const one = readStory(makeText(`${name}：言葉。`, ...item));
    assert.deepEqual(one.problems, []);
    assert.deepEqual(one.story.epilogue, { [kind]: { text: '言葉。', line: 3 } });
  }
});

test('巻末の一言の欄を書かない文章は、epilogue を持たない', () => {
  assert.equal('epilogue' in readStory(SAMPLE).story, false);
});

test('巻末の一言の欄に値がないのと、同じ欄が2つあるのは間違い', () => {
  assertOneError(makeText('巻末（守った）：', '■ a', '本文。'), 3, null, /値がない/);
  const story = assertOneError(
    makeText('巻末（破った）：一つ目。', '巻末（破った）：二つ目。', '■ a', '本文。'),
    4,
    null,
    /2つある/,
  );
  assert.equal(story.epilogue.broken.text, '一つ目。');
});

test('巻末の一言の欄を項目の中に書くと間違いになり、本文に入らない', () => {
  const story = assertOneError(
    makeText('■ a', '本文。', '巻末（守った）：言葉。'),
    5,
    { id: 'a', heading: '' },
    /ここには書けない/,
  );
  assert.deepEqual(textsOf(story.items[0]), ['　本文。']);
  assert.equal('epilogue' in story, false);
});

test('一言の欄の名前そのものでない、括弧の入った行は、本文になる', () => {
  const lines = [
    '声（小さく）：行こう。',
    '巻末（守った）の話：続き。',
    '巻末(守った)：半角の括弧。',
    '　巻末（守った）：全角の空白で始まる。',
  ];
  const { story, problems } = readStory(makeText('■ a', ...lines));
  assert.deepEqual(problems, []);
  assert.deepEqual(textsOf(story.items[0]), [
    '　声（小さく）：行こう。',
    '　巻末（守った）の話：続き。',
    '　巻末(守った)：半角の括弧。',
    '　巻末（守った）：全角の空白で始まる。',
  ]);
  assert.equal('epilogue' in story, false);
});

test('絵の欄は、名前と行を項目に持たせる。欄のない項目は picture を持たない', () => {
  const { story, problems } = readStory(makeText('■ a', '絵：village', '■ b', '本文。'));
  assert.deepEqual(problems, []);
  assert.deepStrictEqual(story.items[0].picture, { name: 'village', line: 4 });
  assert.equal(Object.hasOwn(story.items[1], 'picture'), false);
});

test('空の絵の欄は間違いで、項目は picture を持たない', () => {
  const story = assertOneError(makeText('■ a', '絵：'), 4, { id: 'a', heading: '' }, /値がない/);
  assert.equal(Object.hasOwn(story.items[0], 'picture'), false);
});

test('1項目の2つ目の絵の欄は間違いで、1つ目が残る', () => {
  const story = assertOneError(makeText('■ a', '絵：one', '絵：two'), 5, { id: 'a', heading: '' }, /2つある/);
  assert.deepEqual(story.items[0].picture, { name: 'one', line: 4 });
});

test('数字・持ち物・書き直しの欄を読み分ける。3つは同じ所に何行でも書ける', () => {
  const { story, problems } = readStory(makeText(
    '数字：技術点、7、1、2',
    '数字 : 体力 , 5，1 、1',
    '持ち物：空のランタン',
    '持ち物：縄、小刀',
    '■ pot　鍋',
    '書き直し：体力、+2',
    '書き直し：技術点、-1',
  ));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.stats, [
    { rule: { name: '技術点', add: 7, dice: 1, divide: 2 }, line: 3 },
    { rule: { name: '体力', add: 5, dice: 1, divide: 1 }, line: 4 },
  ]);
  assert.deepEqual(story.belongings, [{ text: '空のランタン', line: 5 }, { text: '縄、小刀', line: 6 }]);
  assert.deepEqual(story.items[0].changes, [
    { stat: '体力', by: 2, line: 8 },
    { stat: '技術点', by: -1, line: 9 },
  ]);
});

test('全角の数字と符号、U+2212 の符号を読める', () => {
  const { story, problems } = readStory(makeText(
    '数字：体力、５、１、１',
    '■ pot',
    '書き直し：体力、＋２',
    '書き直し：体力、\u22123',
    '書き直し：体力、\uFF0D４',
  ));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.stats[0].rule, { name: '体力', add: 5, dice: 1, divide: 1 });
  assert.deepEqual(story.items[0].changes.map((change) => change.by), [2, -3, -4]);
});

test('欄を書かない文章は、数字・持ち物・書き直しの項目を持たない', () => {
  const { story } = readStory(makeText('■ pot'));
  assert.equal(Object.hasOwn(story, 'stats'), false);
  assert.equal(Object.hasOwn(story, 'belongings'), false);
  assert.equal(Object.hasOwn(story.items[0], 'changes'), false);
});

test('ほかの欄は、2つ目が間違いになる', () => {
  assertOneError(makeText('持ち主の欄：あなた', '持ち主の欄：わたし', '■ pot'), 4, null, /2つある/);
});

test('数字の欄の、値の数・数・範囲の間違いは、値を入れない', () => {
  for (const value of ['体力、5、1', '体力、5、1、1、1', '、5、1、1', '体力、a、1、1', '体力、-1、1、1', '体力、5、1、0', '体力、99、1、1', '体力、1.5、1、1']) {
    const story = assertOneError(makeText(`数字：${value}`, '■ pot'), 3, null, /欄「数字」/);
    assert.equal(Object.hasOwn(story, 'stats'), false, value);
  }
});

test('書き直しの欄の、値の数・符号・範囲の間違いは、値を入れない', () => {
  const place = { id: 'pot', heading: '' };
  for (const value of ['体力', '体力、+1、+1', '、+1', '体力、2', '体力、+0', '体力、+100', '体力、+a']) {
    const story = assertOneError(makeText('■ pot', `書き直し：${value}`), 4, place, /書き直し/);
    assert.equal(Object.hasOwn(story.items[0], 'changes'), false, value);
  }
});

test('アイテムと使うの欄を読み分ける。2つは同じ所に何行でも書け、書かない項目は持たない', () => {
  const { story, problems } = readStory(makeText(
    '■ porch',
    'アイテム：小さな鍵、key',
    'アイテム : 縄 , rope',
    '使う：store、小さな鍵',
    '使う：yard，縄',
    '■ yard',
  ));
  assert.deepEqual(problems, []);
  assert.deepEqual(story.items[0].things, [
    { name: '小さな鍵', picture: 'key', line: 4 },
    { name: '縄', picture: 'rope', line: 5 },
  ]);
  assert.deepEqual(story.items[0].uses, [
    { to: 'store', name: '小さな鍵', line: 6 },
    { to: 'yard', name: '縄', line: 7 },
  ]);
  assert.equal(Object.hasOwn(story.items[1], 'things'), false);
  assert.equal(Object.hasOwn(story.items[1], 'uses'), false);
});

test('アイテムと使うの欄は、値が2つでないか、どちらかが空なら間違いで、値を入れない', () => {
  const place = { id: 'porch', heading: '' };
  for (const [name, key] of [['アイテム', 'things'], ['使う', 'uses']]) {
    for (const value of ['a', 'a、b、c', '、b', 'a、']) {
      const story = assertOneError(makeText('■ porch', `${name}：${value}`), 4, place, new RegExp(`欄「${name}」.*2つではない`));
      assert.equal(Object.hasOwn(story.items[0], key), false, value);
    }
  }
});

test('戦闘の欄・判定・敵・得な道の欄を読み分ける。判定の減る数は省くと 0', () => {
  const { story, problems } = readStory(makeText(
    '戦闘の欄：技術点、体力',
    '■ a',
    '判定：技術点',
    '得な道：hall',
    '■ b',
    '判定 : 運勢点 ， １',
    '■ c',
    '敵：暗がりの獣、６、4',
  ));
  assert.deepEqual(problems, []);
  assert.deepStrictEqual(story.fightStats, { skill: '技術点', life: '体力', line: 3 });
  assert.deepStrictEqual(story.items[0].check, { stat: '技術点', cost: 0, line: 5 });
  assert.deepStrictEqual(story.items[0].good, { to: 'hall', line: 6 });
  assert.deepStrictEqual(story.items[1].check, { stat: '運勢点', cost: 1, line: 8 });
  assert.deepStrictEqual(story.items[2].fight, { name: '暗がりの獣', skill: 6, life: 4, line: 10 });
  assert.equal(Object.hasOwn(story.items[2], 'check'), false);
  assert.equal(Object.hasOwn(story.items[0], 'fight'), false);
});

test('戦闘の欄・判定・敵・得な道の欄の、値の個数と数の範囲の間違いは、値を入れない', () => {
  for (const value of ['技術点', '技術点、', '、体力', 'a、b、c']) {
    const story = assertOneError(makeText(`戦闘の欄：${value}`, '■ a'), 3, null, /欄「戦闘の欄」/);
    assert.equal(Object.hasOwn(story, 'fightStats'), false, value);
  }
  const place = { id: 'a', heading: '' };
  const cases = [
    ['判定', 'check', ['a、1、2', '、1', 'a、', 'a、-1', 'a、100', 'a、x', 'a、1.5']],
    ['敵', 'fight', ['獣、6', '獣、6、4、1', '、6、4', '獣、-1、4', '獣、100、4', '獣、6、0', '獣、6、100', '獣、x、4']],
    ['得な道', 'good', ['a、b', '、']],
  ];
  for (const [name, key, values] of cases) {
    for (const value of values) {
      const story = assertOneError(makeText('■ a', `${name}：${value}`), 4, place, new RegExp(`欄「${name}」`));
      assert.equal(Object.hasOwn(story.items[0], key), false, value);
    }
  }
});

test('戦闘の欄・判定・敵・得な道の欄は、同じ所に1つだけ', () => {
  assertOneError(makeText('戦闘の欄：a、b', '戦闘の欄：a、b', '■ x'), 4, null, /2つある/);
  for (const line of ['判定：a', '敵：獣、1、1', '得な道：b']) {
    assertOneError(makeText('■ x', line, line), 5, { id: 'x', heading: '' }, /2つある/);
  }
});
