/**
 * @file 文章を本のデータの文字列にする処理（js/data/storyCompile.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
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
