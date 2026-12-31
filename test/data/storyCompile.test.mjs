/**
 * @file 文章を本のデータの文字列にする処理（js/data/storyCompile.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBook } from '../../js/data/bookFormat.js';
import { compileStory } from '../../js/data/storyCompile.js';

/**
 * どの字も、書体にあると答える。
 * @returns {boolean} true
 */
function hasAll() {
  return true;
}

/** 間違いも注意もない、作り物の文章。 */
const CLEAN = [
  '題名：試しの本',
  'ID：trial',
  '■ gate　門の前',
  '門がある。',
  '→ yard',
  'ページ：1',
  '■ yard　庭',
  '印：行き止まり',
  '庭に出た。',
].join('\n');

/**
 * 知らせから、重さと行だけを取り出す。
 * @param {{level: string, line: number|null}} problem 知らせ
 * @returns {[string, number|null]} 重さと行
 */
function levelAndLine({ level, line }) {
  return [level, line];
}

test('間違いがなければ、2字下げの JSON に改行を1つ付けた文字列になる', () => {
  const { json, problems } = compileStory(CLEAN, hasAll);
  assert.deepEqual(problems, []);
  assert.equal(json, `{
  "id": "trial",
  "title": "試しの本",
  "items": [
    {
      "id": "gate",
      "page": 1,
      "heading": "門の前",
      "text": "　門がある。",
      "choices": [
        {
          "to": "yard"
        }
      ],
      "marks": []
    },
    {
      "id": "yard",
      "heading": "庭",
      "text": "　庭に出た。",
      "choices": [],
      "marks": [
        "行き止まり"
      ]
    }
  ]
}
`);
});

test('同じ文章からは、同じ文字列ができる', () => {
  assert.equal(compileStory(CLEAN, hasAll).json, compileStory(CLEAN, hasAll).json);
});

test('作った文字列は、本のデータとして読める', () => {
  const { book, problem } = parseBook(JSON.parse(compileStory(CLEAN, hasAll).json));
  assert.equal(problem, null);
  assert.equal(book.id, 'trial');
  assert.equal(book.pages.length, 6);
});

test('注意だけなら、本のデータを作る', () => {
  const { json, problems } = compileStory(
    `${CLEAN.replace('\n庭に出た。', '')}\n■ lost\n迷子。`,
    hasAll,
  );
  assert.deepEqual(problems.map(levelAndLine), [['warning', 9], ['warning', 9]]);
  assert.equal(JSON.parse(json).items.length, 3);
});

test('書き方の間違いがあれば、json は null', () => {
  const { json, problems } = compileStory(CLEAN.replace('ID：trial', ''), hasAll);
  assert.equal(json, null);
  assert.deepEqual(problems.map(levelAndLine), [['error', null]]);
});

test('検査の間違いがあれば、json は null', () => {
  const { json, problems } = compileStory(CLEAN.replace('→ yard', '→ yard\n→ nowhere'), hasAll);
  assert.equal(json, null);
  assert.deepEqual(problems.map(levelAndLine), [['error', 6]]);
});

test('知らせは行の順に並び、行のないものが先頭になる', () => {
  const text = [
    'ID：trial',
    '■ gate',
    'ページ：1',
    '→ nowhere',
    '■ lost',
    '知らない欄：x',
  ].join('\n');
  const { json, problems } = compileStory(text, hasAll);
  assert.equal(json, null);
  assert.deepEqual(problems.map(levelAndLine), [
    ['error', null],
    ['error', 4],
    ['warning', 5],
    ['warning', 5],
    ['error', 6],
  ]);
});

/** 持ち主の欄と、巻末への選択肢と、2つの一言の欄がある、作り物の文章。 */
const ENDED = [
  '題名：試しの本',
  'ID：trial',
  '持ち主の欄：持ち主',
  '巻末（守った）：守って読んだ。',
  '巻末（破った）：破って読んだ。',
  '■ gate　門の前',
  'ページ：1',
  '門がある。',
  '→ 巻末　本を閉じる',
].join('\n');

test('一言の欄は、本のデータの epilogue になる', () => {
  const { json, problems } = compileStory(ENDED, hasAll);
  assert.deepEqual(problems, []);
  assert.deepEqual(JSON.parse(json).epilogue, { kept: '守って読んだ。', broken: '破って読んだ。' });
});

test('要る一言の欄がなければ、json は null', () => {
  const { json, problems } = compileStory(ENDED.replace('巻末（破った）：破って読んだ。\n', ''), hasAll);
  assert.equal(json, null);
  assert.deepEqual(problems.map(levelAndLine), [['error', null]]);
});

test('持ち主の欄のない一言は注意なので、本のデータを作る', () => {
  const { json, problems } = compileStory(ENDED.replace('持ち主の欄：持ち主\n', ''), hasAll);
  assert.notEqual(json, null);
  assert.deepEqual(problems.map(levelAndLine), [['warning', 3]]);
});

/** 始まりの項目に絵の欄を足した、作り物の文章。 */
const WITH_PICTURE = CLEAN.replace('ページ：1', 'ページ：1\n絵：village');

/** 作り物の絵のファイルの中身。 */
const ART = {
  spare: { seed: 2, strokes: [] },
  village: {
    seed: 1,
    strokes: [
      { kind: 'line', points: [-10.25, 0, 10.5, 3] },
      { kind: 'ring', x: 0, y: 0, rx: 4, ry: 4 },
    ],
  },
};

test('使う絵だけが pictures に入り、読み直すと同じ値になる。使わない絵は注意になる', () => {
  const { json, problems } = compileStory(WITH_PICTURE, hasAll, ART);
  assert.deepEqual(problems.map(levelAndLine), [['warning', null]]);
  assert.equal(problems[0].picture.name, 'spare');
  const data = JSON.parse(json);
  assert.deepEqual(data.pictures, { village: ART.village });
  assert.equal(data.items[0].picture, 'village');
  assert.equal(Object.hasOwn(data.items[1], 'picture'), false);
  const { book, problem } = parseBook(data);
  assert.equal(problem, null);
  assert.deepEqual(book.pictures, { village: ART.village });
});

test('絵を使う項目がなければ、絵のファイルがあってもなくても、同じ文字列になる', () => {
  assert.equal(compileStory(CLEAN, hasAll, {}).json, compileStory(CLEAN, hasAll).json);
  assert.equal(compileStory(CLEAN, hasAll, ART).json, compileStory(CLEAN, hasAll, null).json);
});

test('絵の間違いは、絵の名前と何番目かを持ち、本のデータを作らない', () => {
  const art = { village: { seed: 1, strokes: [ART.village.strokes[0], { kind: 'unknown' }] } };
  const { json, problems } = compileStory(WITH_PICTURE, hasAll, art);
  assert.equal(json, null);
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.equal(problems[0].level, 'error');
  assert.deepEqual(problems[0].picture, { name: 'village', stroke: 2 });
});

test('絵のファイルがないのに絵の欄があると、間違いになる', () => {
  const { json, problems } = compileStory(WITH_PICTURE, hasAll);
  assert.equal(json, null);
  assert.deepEqual(problems.map(levelAndLine), [['error', 7]]);
});

test('数字・持ち物・書き直しの欄から作った本のデータは、parseBook で読める', () => {
  const text = [
    '題名：試しの本',
    'ID：trial',
    '数字：体力、5、1、1',
    '持ち物：縄',
    '■ gate',
    'ページ：1',
    '印：行き止まり',
    '書き直し：体力、+2',
    '門がある。',
  ].join('\n');
  const { json, problems } = compileStory(text, hasAll);
  assert.deepEqual(problems, []);
  const { book, problem } = parseBook(JSON.parse(json));
  assert.equal(problem, null);
  assert.deepEqual(book.sheet, { stats: [{ name: '体力', add: 5, dice: 1, divide: 1 }], belongings: ['縄'] });
  assert.deepEqual(book.items[0].changes, [{ stat: '体力', by: 2 }]);
});

/**
 * 本のフォルダの book.json を読んで、本に整える。
 * @param {string} id 本のフォルダの名前
 * @returns {object} 整えた本
 */
function readBookFile(id) {
  const url = new URL(`../../books/${id}/book.json`, import.meta.url);
  const { book, problem } = parseBook(JSON.parse(readFileSync(url, 'utf8')));
  assert.equal(problem, null);
  return book;
}

test('kienai-hi の本は、3つの欄と持ち物1つと、書き直し2つを持つ', () => {
  const book = readBookFile('kienai-hi');
  assert.deepEqual(book.sheet.stats.map((stat) => stat.name), ['技術点', '体力', '運勢点']);
  assert.deepEqual(book.sheet.belongings, ['空のランタン']);
  assert.deepEqual(
    book.items.filter((item) => item.changes !== undefined).map((item) => [item.id, item.changes]),
    [['pot', [{ stat: '体力', by: 2 }]], ['store', [{ stat: '運勢点', by: 1 }]]],
  );
});

test('kienai-hi の本のアイテムは porch の鍵1つで、持ち物の要る選択肢は down と hall の store への2つ', () => {
  const book = readBookFile('kienai-hi');
  assert.deepEqual(
    book.items.filter((item) => item.things !== undefined).map((item) => [item.id, item.things]),
    [['porch', [{ name: '小さな鍵', picture: 'key' }]]],
  );
  assert.deepEqual(
    book.items.flatMap((item) => item.choices
      .filter((choice) => choice.uses !== undefined)
      .map((choice) => [item.id, choice.to, choice.uses])),
    [['down', 'store', ['小さな鍵']], ['hall', 'store', ['小さな鍵']]],
  );
});

test('sample-sheet の本は、欄が5つと持ち物が12個ある', () => {
  const book = readBookFile('sample-sheet');
  assert.equal(book.sheet.stats.length, 5);
  assert.equal(book.sheet.belongings.length, 12);
});

test('アイテムと使うの欄は、book.json の things と uses になり、アイテムだけが使う絵も pictures に入る', () => {
  const text = [
    '題名：試しの本',
    'ID：trial',
    '持ち物：縄',
    '■ porch',
    'ページ：1',
    'アイテム：小さな鍵、key',
    '使う：store、小さな鍵',
    '使う：yard、小さな鍵',
    '玄関だ。',
    '→ store　鍵を持っているなら',
    '→ yard',
    '■ store',
    '印：行き止まり',
    '■ yard',
    '印：行き止まり',
  ].join('\n');
  const art = { key: { seed: 3, strokes: [] }, spare: ART.spare };
  const { json, problems } = compileStory(text, hasAll, art);
  assert.deepEqual(problems.map(levelAndLine), [['warning', null]]);
  assert.equal(problems[0].picture.name, 'spare');
  const data = JSON.parse(json);
  assert.deepEqual(data.pictures, { key: art.key });
  assert.deepEqual(data.items[0].things, [{ name: '小さな鍵', picture: 'key' }]);
  assert.deepEqual(data.items[0].choices, [
    { to: 'store', text: '鍵を持っているなら', uses: ['小さな鍵'] },
    { to: 'yard', uses: ['小さな鍵'] },
  ]);
  assert.equal(parseBook(data).problem, null);
});

test('戦闘の欄・判定・敵・得な道の欄から作った本のデータは、parseBook で読める', () => {
  const text = [
    '題名：試しの本',
    'ID：trial',
    '数字：力、5、0、1',
    '数字：命、5、0、1',
    '戦闘の欄：力、命',
    '■ gate',
    'ページ：1',
    '判定：力',
    '得な道：den',
    '門がある。',
    '→ den　進む',
    '■ den',
    '敵：獣、6、4',
    '得な道：gate',
    '→ gate　戻る',
  ].join('\n');
  const { json, problems } = compileStory(text, hasAll);
  assert.deepEqual(problems, []);
  const { book, problem } = parseBook(JSON.parse(json));
  assert.equal(problem, null);
  assert.deepEqual(book.sheet.fight, { skill: '力', life: '命' });
  assert.deepEqual(book.items[0].check, { stat: '力', cost: 0 });
  assert.deepEqual(book.items[0].choices, [{ to: 'den', text: '進む', good: true }]);
  assert.deepEqual(book.items[1].fight, { name: '獣', skill: 6, life: 4 });
});

test('kienai-hi の本は、戦闘の欄と、判定2つと戦闘2つと、それぞれの得な道を持つ', () => {
  const book = readBookFile('kienai-hi');
  assert.deepEqual(book.sheet.fight, { skill: '技術点', life: '体力' });
  assert.deepEqual(
    book.items.filter((item) => item.check !== undefined).map((item) => [item.id, item.check]),
    [['careful', { stat: '技術点', cost: 0 }], ['sneak', { stat: '運勢点', cost: 1 }]],
  );
  assert.deepEqual(
    book.items.filter((item) => item.fight !== undefined).map((item) => [item.id, item.fight]),
    [
      ['catfight', { name: '暗がりの獣', skill: 6, life: 4 }],
      ['battle', { name: '火の番人', skill: 7, life: 6 }],
    ],
  );
  assert.deepEqual(
    book.items.flatMap((item) => item.choices
      .filter((choice) => choice.good === true)
      .map((choice) => [item.id, choice.to])),
    [['careful', 'hall'], ['sneak', 'hall'], ['catfight', 'cat'], ['battle', 'truth']],
  );
});
