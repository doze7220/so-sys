/**
 * @file 読み分けた文章を、本のデータの形にする。エンジンは使わない。
 */

import { EPILOGUE } from './itemFormat.js';

/**
 * 読み分けた項目を、項目の形にする。段落は '\n' でつなぎ、行の番号は写さない。
 * 固定した番号を書かない項目は page を、見出しを書かない項目は heading を、絵を書かない項目は picture を、
 * 書き直しを書かない項目は changes を、アイテムを書かない項目は things を、
 * 判定を書かない項目は check を、敵を書かない項目は fight を持たない。
 * 使うの欄の持ち物は、行き先の合う選択肢の uses に付ける。合う選択肢が1つでないものは付けない
 * （知らせるのは storyCheck.js）。持ち物のない選択肢は uses を持たない。
 * 得な道の欄も同じで、行き先の合う選択肢が1つのときだけ、その選択肢に good を付ける。
 * 本のデータに変えるときと、行を数えるとき（storyCheck.js）は、どちらもこの形を使う。
 * 間違いのある項目も渡せる（書かれていない id と行き先は null のまま）。
 * @param {import('./storyText.js').StoryItem} storyItem 読み分けた項目（書き換えない）
 * @returns {import('./itemFormat.js').Item} 項目
 */
export function itemOf(storyItem) {
  const {
    id, page, heading, picture, paragraphs, choices, marks, changes, things, uses = [], check, fight, good,
  } = storyItem;
  return {
    id,
    ...(page !== undefined && { page: page.number }),
    ...(heading !== '' && { heading }),
    ...(picture !== undefined && { picture: picture.name }),
    text: paragraphs.map(textOf).join('\n'),
    choices: choices.map(
      (choice) => choiceOf(choice, usesOf(choice, choices, uses), isGood(choice, choices, good)),
    ),
    marks: [...marks],
    ...(changes !== undefined && { changes: changes.map(changeOf) }),
    ...(things !== undefined && { things: things.map(thingOf) }),
    ...(check !== undefined && { check: checkOf(check) }),
    ...(fight !== undefined && { fight: fightOf(fight) }),
  };
}

/**
 * 項目が使う絵の名前を集める。項目の絵と、アイテムの絵の両方。
 * 使う絵はここだけで決める（使わない絵の注意と、本のデータに入れる絵が、これを使う）。
 * @param {import('./storyText.js').StoryItem[]} storyItems 読み分けた項目の並び
 * @returns {Set<string>} 絵の名前
 */
export function usedPictureNames(storyItems) {
  return new Set(storyItems.flatMap(({ picture, things = [] }) => [
    ...(picture === undefined ? [] : [picture.name]),
    ...things.map((thing) => thing.picture),
  ]));
}

/**
 * 本のファイル（book.json）に書く値を作る。文を省いた選択肢には text を書かない。
 * 持ち主の欄を書かない文章には ownerLabel を、固定しない項目には page を、
 * 見出しのない項目には heading を、絵のない項目には picture を書かない。
 * 絵のデータ（pictures）はここでは作らない（storyCompile.js が足す）。
 * 巻末の一言は、書いた種類だけを epilogue に書き、どちらも書かない文章には epilogue を書かない。
 * 数字の欄と持ち物は sheet に書く。書いたほうの項目だけを持ち、どちらも書かない文章には sheet を書かない。
 * 戦闘の欄は sheet.fight に書く（間違いのない文章では、数字の欄があるときだけ書かれる）。
 * @param {import('./storyText.js').Story} story 間違いのない文章（題名と ID がある。書き換えない）
 * @returns {{id: string, title: string, ownerLabel?: string, epilogue?: import('./bookFormat.js').Book['epilogue'], sheet?: Partial<import('./charSheetFormat.js').CharSheetRules>, items: object[]}} 本のファイルに書く値
 */
export function bookDataOf(story) {
  return {
    id: story.id.text,
    title: story.title.text,
    ...(story.ownerLabel !== undefined && { ownerLabel: story.ownerLabel.text }),
    ...(story.epilogue !== undefined && { epilogue: epilogueDataOf(story.epilogue) }),
    ...((story.stats !== undefined || story.belongings !== undefined) && { sheet: sheetDataOf(story) }),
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
 * 読み分けた数字の欄、持ち物、戦闘の欄を、本のファイルに書く形にする。書かないものの項目は持たない。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {Partial<import('./charSheetFormat.js').CharSheetRules>} 本のファイルの sheet
 */
function sheetDataOf({ stats, belongings, fightStats }) {
  return {
    ...(stats !== undefined && { stats: stats.map(({ rule }) => ({ ...rule })) }),
    ...(belongings !== undefined && { belongings: belongings.map(textOf) }),
    ...(fightStats !== undefined && { fight: { skill: fightStats.skill, life: fightStats.life } }),
  };
}

/**
 * 段落や持ち物の、書かれた文字列を取り出す。
 * @param {import('./storyText.js').Written} written 書かれた文字列と行
 * @returns {string} 文字列
 */
function textOf(written) {
  return written.text;
}

/**
 * 1つの選択肢に付く、要る持ち物の名前を集める。行き先の同じ選択肢がほかにもあれば、どれにも付けない。
 * @param {import('./storyText.js').StoryChoice} choice 付ける先の選択肢
 * @param {import('./storyText.js').StoryChoice[]} choices 同じ項目の選択肢の並び
 * @param {import('./storyText.js').WrittenUse[]} uses 同じ項目の使うの欄の並び
 * @returns {string[]} 持ち物の名前（同じ名前は1つ）
 */
function usesOf(choice, choices, uses) {
  if (choices.filter(({ to }) => to === choice.to).length !== 1) return [];
  return [...new Set(uses.filter(({ to }) => to === choice.to).map(({ name }) => name))];
}

/**
 * 1つの選択肢が得な道かを返す。行き先の同じ選択肢がほかにもあれば、どれも得な道にしない。
 * @param {import('./storyText.js').StoryChoice} choice 調べる選択肢
 * @param {import('./storyText.js').StoryChoice[]} choices 同じ項目の選択肢の並び
 * @param {import('./storyText.js').WrittenGood} [good] 同じ項目の得な道の欄
 * @returns {boolean} 得な道なら true
 */
function isGood(choice, choices, good) {
  return good?.to === choice.to && choices.filter(({ to }) => to === choice.to).length === 1;
}

/**
 * 読み分けた選択肢を、選択肢の形にする。
 * @param {import('./storyText.js').StoryChoice} storyChoice 読み分けた選択肢
 * @param {string[]} uses この選択肢の要る持ち物の名前（なければ空で、uses を持たせない）
 * @param {boolean} good 得な道か（false なら good を持たせない）
 * @returns {import('./itemFormat.js').Choice} 選択肢
 */
function choiceOf({ to, text }, uses, good) {
  return { to, text, ...(uses.length > 0 && { uses }), ...(good && { good }) };
}

/**
 * 読み分けた判定を、判定の形にする。行の番号は写さない。
 * @param {import('./storyText.js').WrittenCheck} check 読み分けた判定
 * @returns {import('./trialFormat.js').CheckRule} 判定
 */
function checkOf({ stat, cost }) {
  return { stat, cost };
}

/**
 * 読み分けた戦闘の相手を、相手の形にする。行の番号は写さない。
 * @param {import('./storyText.js').WrittenFight} fight 読み分けた相手
 * @returns {import('./trialFormat.js').FightRule} 戦闘の相手
 */
function fightOf({ name, skill, life }) {
  return { name, skill, life };
}

/**
 * 読み分けたアイテムを、アイテムの形にする。行の番号は写さない。
 * @param {import('./storyText.js').WrittenThing} thing 読み分けたアイテム
 * @returns {import('./itemFormat.js').Thing} アイテム
 */
function thingOf({ name, picture }) {
  return { name, picture };
}

/**
 * 読み分けた書き直しを、書き直しの形にする。
 * @param {import('./storyText.js').WrittenChange} change 読み分けた書き直し
 * @returns {import('./charSheetFormat.js').StatChange} 書き直し
 */
function changeOf({ stat, by }) {
  return { stat, by };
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
 * @returns {{to: string, text?: string, uses?: string[], good?: true}} 本のファイルの choices の1つ
 */
function choiceDataOf({ to, text, uses, good }) {
  return {
    to,
    ...(text !== null && { text }),
    ...(uses !== undefined && { uses }),
    ...(good !== undefined && { good }),
  };
}
