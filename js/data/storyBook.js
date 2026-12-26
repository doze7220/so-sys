/**
 * @file 読み分けた文章を、本のデータの形にする。エンジンは使わない。
 */

import { EPILOGUE } from './itemFormat.js';

/**
 * 読み分けた項目を、項目の形にする。段落は '\n' でつなぎ、行の番号は写さない。
 * 固定した番号を書かない項目は page を、見出しを書かない項目は heading を、絵を書かない項目は picture を持たない。
 * 本のデータに変えるときと、行を数えるとき（storyCheck.js）は、どちらもこの形を使う。
 * 間違いのある項目も渡せる（書かれていない id と行き先は null のまま）。
 * @param {import('./storyText.js').StoryItem} storyItem 読み分けた項目（書き換えない）
 * @returns {import('./itemFormat.js').Item} 項目
 */
export function itemOf(storyItem) {
  const { id, page, heading, picture, paragraphs, choices, marks } = storyItem;
  return {
    id,
    ...(page !== undefined && { page: page.number }),
    ...(heading !== '' && { heading }),
    ...(picture !== undefined && { picture: picture.name }),
    text: paragraphs.map(textOf).join('\n'),
    choices: choices.map(choiceOf),
    marks: [...marks],
  };
}

/**
 * 本のファイル（book.json）に書く値を作る。文を省いた選択肢には text を書かない。
 * 持ち主の欄を書かない文章には ownerLabel を、固定しない項目には page を、
 * 見出しのない項目には heading を、絵のない項目には picture を書かない。
 * 絵のデータ（pictures）はここでは作らない（storyCompile.js が足す）。
 * 巻末の一言は、書いた種類だけを epilogue に書き、どちらも書かない文章には epilogue を書かない。
 * @param {import('./storyText.js').Story} story 間違いのない文章（題名と ID がある。書き換えない）
 * @returns {{id: string, title: string, ownerLabel?: string, epilogue?: import('./bookFormat.js').Book['epilogue'], items: object[]}} 本のファイルに書く値
 */
export function bookDataOf(story) {
  return {
    id: story.id.text,
    title: story.title.text,
    ...(story.ownerLabel !== undefined && { ownerLabel: story.ownerLabel.text }),
    ...(story.epilogue !== undefined && { epilogue: epilogueDataOf(story.epilogue) }),
    items: story.items.map(itemDataOf),
  };
}

/**
 * 読み分けた巻末の一言を、本のファイルに書く形にする。鍵は EPILOGUE の順に並べる。
 * @param {NonNullable<import('./storyText.js').Story['epilogue']>} epilogue 読み分けた一言
 * @returns {NonNullable<import('./bookFormat.js').Book['epilogue']>} 本のファイルの epilogue
 */
function epilogueDataOf(epilogue) {
  const data = {};
  for (const kind of Object.values(EPILOGUE)) {
    if (epilogue[kind] !== undefined) data[kind] = epilogue[kind].text;
  }
  return data;
}

/**
 * 段落の文字列を取り出す。
 * @param {import('./storyText.js').Written} paragraph 段落
 * @returns {string} 段落の文字列
 */
function textOf(paragraph) {
  return paragraph.text;
}

/**
 * 読み分けた選択肢を、選択肢の形にする。
 * @param {import('./storyText.js').StoryChoice} storyChoice 読み分けた選択肢
 * @returns {import('./itemFormat.js').Choice} 選択肢
 */
function choiceOf({ to, text }) {
  return { to, text };
}

/**
 * 読み分けた項目を、本のファイルに書く形にする。
 * @param {import('./storyText.js').StoryItem} storyItem 読み分けた項目
 * @returns {object} 本のファイルの items の1つ
 */
function itemDataOf(storyItem) {
  const item = itemOf(storyItem);
  return { ...item, choices: item.choices.map(choiceDataOf) };
}

/**
 * 選択肢を、本のファイルに書く形にする。
 * @param {import('./itemFormat.js').Choice} choice 選択肢
 * @returns {{to: string, text?: string}} 本のファイルの choices の1つ
 */
function choiceDataOf({ to, text }) {
  return text === null ? { to } : { to, text };
}
