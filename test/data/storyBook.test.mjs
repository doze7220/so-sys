/**
 * @file 読み分けた文章を本のデータの形にする処理（js/data/storyBook.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { bookDataOf, itemOf } from '../../js/data/storyBook.js';

/** 作り物の、読み分けた項目。 */
const STORY_ITEM = {
  id: 'gate',
  heading: '門の前',
  line: 6,
  paragraphs: [
    { text: '　門がある。', line: 7 },
    { text: '', line: 8 },
    { text: '「開いている」', line: 9 },
  ],
  choices: [
    { to: 'yard', text: '中へ入る', line: 11 },
    { to: 'road', text: null, line: 12 },
    { to: '巻末', text: '本を閉じる', line: 13 },
  ],
  marks: ['道なし'],
};

test('段落は改行でつなぎ、空いた1行は空の段落になる。見出しは入り、行の番号は入らない', () => {
  assert.deepEqual(itemOf(STORY_ITEM), {
    id: 'gate',
    heading: '門の前',
    text: '　門がある。\n\n「開いている」',
    choices: [
      { to: 'yard', text: '中へ入る' },
      { to: 'road', text: null },
      { to: '巻末', text: '本を閉じる' },
    ],
    marks: ['道なし'],
  });
});

test('本文のない項目は、空の本文になる。見出しのない項目は、heading を持たない', () => {
  const item = { id: 'a', heading: '', line: 1, paragraphs: [], choices: [], marks: [] };
  assert.deepEqual(itemOf(item), { id: 'a', text: '', choices: [], marks: [] });
});

test('本のファイルの値は、省いた文の text を書かず、空の choices と marks を書く', () => {
  const story = {
    title: { text: '試しの本', line: 1 },
    id: { text: 'trial', line: 2 },
    items: [
      STORY_ITEM,
      { id: 'yard', heading: '庭', line: 15, paragraphs: [], choices: [], marks: [] },
    ],
  };
  assert.deepStrictEqual(bookDataOf(story), {
    id: 'trial',
    title: '試しの本',
    items: [
      {
        id: 'gate',
        heading: '門の前',
        text: '　門がある。\n\n「開いている」',
        choices: [
          { to: 'yard', text: '中へ入る' },
          { to: 'road' },
          { to: '巻末', text: '本を閉じる' },
        ],
        marks: ['道なし'],
      },
      { id: 'yard', heading: '庭', text: '', choices: [], marks: [] },
    ],
  });
});

test('固定した番号は id の次の page に、持ち主の欄は title の次の ownerLabel になる', () => {
  const story = {
    title: { text: '試しの本', line: 1 },
    id: { text: 'trial', line: 2 },
    ownerLabel: { text: 'この本の持ち主', line: 3 },
    items: [{ ...STORY_ITEM, page: { number: 1, line: 7 } }],
  };
  assert.equal(itemOf(story.items[0]).page, 1);
  const data = bookDataOf(story);
  assert.equal(data.ownerLabel, 'この本の持ち主');
  assert.deepEqual(Object.keys(data), ['id', 'title', 'ownerLabel', 'items']);
  assert.equal(data.items[0].page, 1);
  assert.deepEqual(Object.keys(data.items[0]), ['id', 'page', 'heading', 'text', 'choices', 'marks']);
});

test('番号を固定しない項目と、持ち主の欄のない文章は、欄そのものを持たない', () => {
  const story = {
    title: { text: '試しの本', line: 1 },
    id: { text: 'trial', line: 2 },
    items: [STORY_ITEM],
  };
  assert.equal('page' in itemOf(STORY_ITEM), false);
  assert.equal('ownerLabel' in bookDataOf(story), false);
});

test('巻末の一言は、ownerLabel の次、items の前の epilogue に、kept、broken の順で書く', () => {
  const story = {
    title: { text: '試しの本', line: 1 },
    id: { text: 'trial', line: 2 },
    ownerLabel: { text: 'この本の持ち主', line: 3 },
    epilogue: { broken: { text: '破った言葉。', line: 4 }, kept: { text: '守った言葉。', line: 5 } },
    items: [STORY_ITEM],
  };
  const data = bookDataOf(story);
  assert.deepEqual(Object.keys(data), ['id', 'title', 'ownerLabel', 'epilogue', 'items']);
  assert.deepStrictEqual(data.epilogue, { kept: '守った言葉。', broken: '破った言葉。' });
  assert.deepEqual(Object.keys(data.epilogue), ['kept', 'broken']);
});

test('巻末の一言は、書いた種類だけを鍵に持ち、書かない文章は epilogue を持たない', () => {
  const story = {
    title: { text: '試しの本', line: 1 },
    id: { text: 'trial', line: 2 },
    items: [STORY_ITEM],
  };
  assert.equal('epilogue' in bookDataOf(story), false);
  const one = { ...story, epilogue: { broken: { text: '破った言葉。', line: 3 } } };
  assert.deepStrictEqual(bookDataOf(one).epilogue, { broken: '破った言葉。' });
});

test('絵の欄は名前だけが項目に入り、欄のない項目は picture を持たない', () => {
  const base = { id: 'a', heading: '', line: 1, paragraphs: [], choices: [], marks: [] };
  assert.equal(itemOf({ ...base, picture: { name: 'village', line: 2 } }).picture, 'village');
  assert.equal(Object.hasOwn(itemOf(base), 'picture'), false);
});

test('数字の欄と持ち物は sheet に、書き直しは項目の changes に入る。行の番号は入らない', () => {
  const data = bookDataOf({
    title: { text: '試し', line: 1 },
    id: { text: 'trial', line: 2 },
    stats: [{ rule: { name: '体力', add: 5, dice: 1, divide: 1 }, line: 3 }],
    belongings: [{ text: '縄', line: 4 }],
    items: [{ ...STORY_ITEM, changes: [{ stat: '体力', by: -2, line: 14 }] }],
  });
  assert.deepEqual(data.sheet, { stats: [{ name: '体力', add: 5, dice: 1, divide: 1 }], belongings: ['縄'] });
  assert.deepEqual(data.items[0].changes, [{ stat: '体力', by: -2 }]);
});

test('持ち物だけの本の sheet は stats を持たず、どちらもない本は sheet を持たない', () => {
  const base = { title: { text: '試し', line: 1 }, id: { text: 'trial', line: 2 }, items: [STORY_ITEM] };
  assert.deepEqual(bookDataOf({ ...base, belongings: [{ text: '縄', line: 3 }] }).sheet, { belongings: ['縄'] });
  assert.equal(Object.hasOwn(bookDataOf(base), 'sheet'), false);
  assert.equal(Object.hasOwn(itemOf(STORY_ITEM), 'changes'), false);
});

test('アイテムは行の番号を除いて項目に入り、使うの持ち物は行き先の合う選択肢に付く', () => {
  const storyItem = {
    ...STORY_ITEM,
    things: [{ name: '小さな鍵', picture: 'key', line: 14 }],
    uses: [
      { to: 'yard', name: '小さな鍵', line: 15 },
      { to: 'road', name: '縄', line: 16 },
      { to: 'road', name: '小さな鍵', line: 17 },
    ],
  };
  const item = itemOf(storyItem);
  assert.deepStrictEqual(item.things, [{ name: '小さな鍵', picture: 'key' }]);
  assert.deepStrictEqual(item.choices, [
    { to: 'yard', text: '中へ入る', uses: ['小さな鍵'] },
    { to: 'road', text: null, uses: ['縄', '小さな鍵'] },
    { to: '巻末', text: '本を閉じる' },
  ]);
  const data = bookDataOf({ title: { text: '試し', line: 1 }, id: { text: 'trial', line: 2 }, items: [storyItem] });
  assert.deepStrictEqual(data.items[0].things, [{ name: '小さな鍵', picture: 'key' }]);
  assert.deepStrictEqual(data.items[0].choices, [
    { to: 'yard', text: '中へ入る', uses: ['小さな鍵'] },
    { to: 'road', uses: ['縄', '小さな鍵'] },
    { to: '巻末', text: '本を閉じる' },
  ]);
});

test('行き先の合う選択肢が1つでない使うは、どの選択肢にも付かない', () => {
  const choices = [{ to: 'a', text: '一', line: 3 }, { to: 'a', text: '二', line: 4 }];
  const item = itemOf({
    ...STORY_ITEM,
    choices,
    uses: [{ to: 'a', name: '縄', line: 2 }, { to: 'b', name: '縄', line: 5 }],
  });
  assert.deepStrictEqual(item.choices, [{ to: 'a', text: '一' }, { to: 'a', text: '二' }]);
  assert.equal(Object.hasOwn(item, 'things'), false);
});

test('戦闘の欄は sheet.fight に、判定と敵は項目に、得な道は行き先の合う選択肢に入る', () => {
  const base = { heading: '', line: 1, paragraphs: [], marks: [] };
  const data = bookDataOf({
    title: { text: '試し', line: 1 },
    id: { text: 'trial', line: 2 },
    stats: [{ rule: { name: '力', add: 5, dice: 0, divide: 1 }, line: 3 }],
    fightStats: { skill: '力', life: '命', line: 4 },
    items: [
      {
        ...base,
        id: 'a',
        choices: [{ to: 'b', text: '進む', line: 6 }, { to: 'a', text: '戻る', line: 7 }],
        check: { stat: '力', cost: 0, line: 5 },
        good: { to: 'b', line: 5 },
      },
      { ...base, id: 'b', choices: [], fight: { name: '獣', skill: 6, life: 4, line: 9 } },
    ],
  });
  assert.deepStrictEqual(data.sheet.fight, { skill: '力', life: '命' });
  assert.deepStrictEqual(data.items[0].check, { stat: '力', cost: 0 });
  assert.deepStrictEqual(data.items[0].choices, [{ to: 'b', text: '進む', good: true }, { to: 'a', text: '戻る' }]);
  assert.deepStrictEqual(data.items[1].fight, { name: '獣', skill: 6, life: 4 });
  assert.equal(Object.hasOwn(data.items[0], 'fight'), false);
  assert.equal(Object.hasOwn(data.items[1], 'check'), false);
});

test('行き先の合う選択肢が1つでない得な道は、どの選択肢にも付かない', () => {
  const item = itemOf({
    ...STORY_ITEM,
    choices: [{ to: 'a', text: '一', line: 3 }, { to: 'a', text: '二', line: 4 }],
    good: { to: 'a', line: 2 },
  });
  assert.deepStrictEqual(item.choices, [{ to: 'a', text: '一' }, { to: 'a', text: '二' }]);
});
