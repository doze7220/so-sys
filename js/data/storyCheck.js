/**
 * @file 読み分けた文章から、間違いと注意を見つける。エンジンは使わない。
 */

import { BELONGING_NAME_MAX, STAT_COUNT_MAX, STAT_NAME_MAX } from '../core/charSheetSpec.js';
import { PAGE_GRID } from '../core/pageSpec.js';
import { THING_COUNT_MAX, THING_LINES_MAX } from '../core/thingSpec.js';
import { FIGHT_CHOICE_MAX, FIGHT_STAT_MAX, FOE_NAME_MAX, TRIAL_LINES_MAX } from '../core/trialSpec.js';
import { ENDING, EPILOGUE, MARK } from './itemFormat.js';
import { headingRoom, layoutEpilogue, layoutItem, longestNumberLength } from './itemLayout.js';
import { itemOf, usedPictureNames } from './storyBook.js';
import { EPILOGUE_FIELDS } from './storyText.js';

/** 書体にない字の代わりに使う字。 */
const REPLACEMENTS = new Map([
  ['\u2015', '\u2014'],
  ['\uFF5E', '\u301C'],
  ['\u2025', '\u2026'],
]);

/**
 * 文章の、書き方のほかの間違いと注意を見つける。書き方の間違いは storyText.js が見つける。
 * 書き方の間違いがある文章も渡せる。並びの順は決めない（行の順に並べるのは storyCompile.js）。
 * @param {import('./storyText.js').Story} story 読み分けた文章（書き換えない）
 * @param {(ch: string) => boolean} hasGlyph 1字を受け取り、本の書体に字があるかを返す関数
 * @param {Iterable<string>} [pictureNames] 絵のファイルにある絵の名前（省いたら、絵がない）
 * @returns {import('./storyText.js').Problem[]} 知らせの並び
 */
export function checkStory(story, hasGlyph, pictureNames = []) {
  const names = new Set(pictureNames);
  return [
    ...findOverflows(story.items),
    ...findLongHeadings(story.items),
    ...findMissingTargets(story.items),
    ...findDuplicateIds(story.items),
    ...findBadPages(story.items),
    ...findMissingGlyphs(story, hasGlyph),
    ...findUnreachable(story.items),
    ...findNoChoices(story.items),
    ...findMissingEpilogues(story),
    ...findEpilogueOverflows(story),
    ...findUnusedEpilogue(story),
    ...findMissingPictures(story.items, names),
    ...findUnusedPictures(story.items, names),
    ...findBadStats(story.stats ?? []),
    ...findLongBelongings(story.belongings ?? []),
    ...findBadChanges(story),
    ...findBadThings(story.items),
    ...findBadUses(story.items, story.belongings ?? []),
    ...findThingsWithoutSheet(story),
    ...findCrowdedThings(story.items),
    ...findBadTrialStats(story),
    ...findBadTrials(story),
    ...findBadGoods(story.items),
    ...findLongFoeNames(story.items),
    ...findCrowdedTrials(story.items),
    ...findLongFightChoices(story.items),
    ...findCrowdedFightStats(story),
  ];
}

/**
 * 1ページに収まらない項目を見つける。行の数は itemLayout.js の layoutItem で数える。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 間違いの並び
 */
function findOverflows(items) {
  // 行の数は番号で変わらないので、番号はどれも 1 にする。
  const numbering = { numberOf: numberOne, numberLength: longestNumberLength(items.length) };
  const problems = [];
  for (const item of items) {
    const over = layoutItem(itemOf(item), numbering).lines.length - PAGE_GRID.lines;
    if (over > 0) {
      problems.push(makeProblem(
        'error',
        item.line,
        item,
        `1ページ（${PAGE_GRID.lines}行）に収まらない（${over}行はみ出している）`,
      ));
    }
  }
  return problems;
}

/**
 * 番号の行に収まらない見出しを見つける。収まる字数は itemLayout.js の headingRoom で求める。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 間違いの並び
 */
function findLongHeadings(items) {
  const room = headingRoom(longestNumberLength(items.length));
  const problems = [];
  for (const item of items) {
    const over = Array.from(item.heading).length - room;
    if (over > 0) {
      problems.push(makeProblem(
        'error',
        item.line,
        item,
        `見出しが番号の行に収まらない（${room}字まで。${over}字はみ出している）`,
      ));
    }
  }
  return problems;
}

/**
 * どの項目の番号にも 1 を返す。
 * @returns {number} 1
 */
function numberOne() {
  return 1;
}

/**
 * 行き先の項目がない選択肢を見つける。行き先が巻末か、書かれていないものは除く。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 間違いの並び
 */
function findMissingTargets(items) {
  const ids = new Set();
  for (const { id } of items) {
    ids.add(id);
  }
  const problems = [];
  for (const item of items) {
    for (const { to, line } of item.choices) {
      if (to !== null && to !== ENDING && !ids.has(to)) {
        problems.push(makeProblem('error', line, item, `行き先の項目「${to}」がない`));
      }
    }
  }
  return problems;
}

/**
 * 前の項目と同じ ID の項目を見つける。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 間違いの並び（2つ目から）
 */
function findDuplicateIds(items) {
  const firstLines = new Map();
  const problems = [];
  for (const item of items) {
    if (item.id === null) {
      continue;
    }
    if (firstLines.has(item.id)) {
      problems.push(makeProblem(
        'error',
        item.line,
        item,
        `同じ ID の項目がある（1つ目は ${firstLines.get(item.id)}行目）`,
      ));
    } else {
      firstLines.set(item.id, item.line);
    }
  }
  return problems;
}

/**
 * 固定する番号の間違いを見つける。項目の数より大きい番号、前の項目と同じ番号、
 * 1に固定した項目（物語の始まり）がないことの3つ。項目が1つもなければ、何も知らせない。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 間違いの並び
 */
function findBadPages(items) {
  const firstLines = new Map();
  const problems = [];
  for (const item of items) {
    if (item.page === undefined) {
      continue;
    }
    const { number, line } = item.page;
    if (number > items.length) {
      problems.push(makeProblem(
        'error',
        line,
        item,
        `ページ ${number} が、項目の数（${items.length}）より大きい`,
      ));
    }
    if (firstLines.has(number)) {
      problems.push(makeProblem(
        'error',
        line,
        item,
        `同じページ ${number} の項目がある（1つ目は ${firstLines.get(number)}行目）`,
      ));
    } else {
      firstLines.set(number, line);
    }
  }
  if (items.length > 0 && !firstLines.has(1)) {
    problems.push(makeProblem('error', null, null, 'ページ 1 に固定した項目（物語の始まり）がない'));
  }
  return problems;
}

/**
 * 題名、持ち主の欄、巻末の一言、数字の欄の名前、持ち物の名前、アイテムの名前、相手の名前、見出し、段落、選択肢の文から、
 * 書体に字がない文字を見つける。シートの名前も、本の書体で調べる（鉛筆の書体にない字は、本の書体で出るため）。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @param {(ch: string) => boolean} hasGlyph 本の書体に字があるかを返す関数
 * @returns {import('./storyText.js').Problem[]} 間違いの並び
 */
function findMissingGlyphs(story, hasGlyph) {
  const problems = [];

  /**
   * 1つの行の文字列を調べ、字がない文字を足す。同じ字は1回だけ知らせる。
   * @param {string} text 調べる文字列
   * @param {number} line 1から数えた行
   * @param {import('./storyText.js').StoryItem|null} item 知らせる項目
   * @returns {void}
   */
  const check = (text, line, item) => {
    for (const ch of new Set(text)) {
      if (!hasGlyph(ch)) {
        problems.push(makeProblem('error', line, item, glyphMessage(ch)));
      }
    }
  };

  if (story.title !== null) {
    check(story.title.text, story.title.line, null);
  }
  if (story.ownerLabel !== undefined) {
    check(story.ownerLabel.text, story.ownerLabel.line, null);
  }
  for (const { text, line } of Object.values(story.epilogue ?? {})) {
    check(text, line, null);
  }
  for (const { rule, line } of story.stats ?? []) {
    check(rule.name, line, null);
  }
  for (const { text, line } of story.belongings ?? []) {
    check(text, line, null);
  }
  for (const item of story.items) {
    check(item.heading, item.line, item);
    for (const { text, line } of item.paragraphs) {
      check(text, line, item);
    }
    for (const { text, line } of item.choices) {
      if (text !== null) {
        check(text, line, item);
      }
    }
    for (const { name, line } of item.things ?? []) {
      check(name, line, item);
    }
    if (item.fight !== undefined) {
      check(item.fight.name, item.fight.line, item);
    }
  }
  return problems;
}

/**
 * 書体に字がない文字の知らせの文を作る。
 * @param {string} ch 字がない文字
 * @returns {string} 文字と文字の番号。代わりの字があれば添える
 */
function glyphMessage(ch) {
  const message = `書体にない文字「${ch}」（${codeOf(ch)}）`;
  const other = REPLACEMENTS.get(ch);
  return other === undefined ? message : `${message}。「${other}」（${codeOf(other)}）を使う`;
}

/**
 * 文字の番号を U+XXXX の形にする。
 * @param {string} ch 文字
 * @returns {string} 16進・大文字・4桁以上の番号
 */
function codeOf(ch) {
  return `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * どこからも来られない項目を見つける。1に固定した項目と、道なしの項目は除く。
 * 自分自身への選択肢は数えない。ID のない項目は、書き方の間違いで知らせ済みなので除く。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 注意の並び
 */
function findUnreachable(items) {
  const targets = new Set();
  for (const item of items) {
    for (const { to } of item.choices) {
      if (to !== item.id) {
        targets.add(to);
      }
    }
  }
  const problems = [];
  for (const item of items) {
    if (
      item.page?.number !== 1
      && item.id !== null
      && !targets.has(item.id)
      && !item.marks.includes(MARK.NO_ENTRY)
    ) {
      problems.push(makeProblem('warning', item.line, item, 'どこからも来られない'));
    }
  }
  return problems;
}

/**
 * 選択肢のない項目を見つける。行き止まりの項目は除く。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 注意の並び
 */
function findNoChoices(items) {
  const problems = [];
  for (const item of items) {
    if (item.choices.length === 0 && !item.marks.includes(MARK.DEAD_END)) {
      problems.push(makeProblem('warning', item.line, item, '選択肢がない'));
    }
  }
  return problems;
}

/**
 * 要るのに書いていない巻末の一言の欄を、種類ごとに見つける。
 * 持ち主の欄があり、行き先が巻末の選択肢が1つでもある文章では、どの種類の欄も要る。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} 行のない間違いの並び
 */
function findMissingEpilogues(story) {
  const reachesEnd = story.items.some((item) => item.choices.some(({ to }) => to === ENDING));
  if (story.ownerLabel === undefined || !reachesEnd) {
    return [];
  }
  return Object.values(EPILOGUE)
    .filter((kind) => story.epilogue?.[kind] === undefined)
    .map((kind) => makeProblem(
      'error',
      null,
      null,
      `欄「${EPILOGUE_FIELDS[kind]}」がない（持ち主の欄と、行き先が「${ENDING}」の選択肢がある本では要る）`,
    ));
}

/**
 * 1ページに収まらない巻末の一言を見つける。行の数は itemLayout.js の layoutEpilogue で数える。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} 間違いの並び
 */
function findEpilogueOverflows(story) {
  const problems = [];
  for (const [kind, { text, line }] of Object.entries(story.epilogue ?? {})) {
    const over = layoutEpilogue(text).length - PAGE_GRID.lines;
    if (over > 0) {
      problems.push(makeProblem(
        'error',
        line,
        null,
        `欄「${EPILOGUE_FIELDS[kind]}」が1ページ（${PAGE_GRID.lines}行）に収まらない（${over}行はみ出している）`,
      ));
    }
  }
  return problems;
}

/**
 * 持ち主の欄がないために、本に出ない巻末の一言を見つける。欄が2つあっても知らせは1件だけ。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} 先に書いた欄の行の注意の並び（0件か1件）
 */
function findUnusedEpilogue(story) {
  if (story.ownerLabel !== undefined || story.epilogue === undefined) {
    return [];
  }
  const line = Math.min(...Object.values(story.epilogue).map((written) => written.line));
  return [makeProblem('warning', line, null, '持ち主の欄がないので、巻末の紙が付かず、巻末の一言は出ない')];
}

/**
 * ない絵の名前を書いた、絵の欄とアイテムの欄を見つける。絵の欄のない項目は知らせない。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @param {Set<string>} names 絵のファイルにある絵の名前
 * @returns {import('./storyText.js').Problem[]} その欄の行の間違いの並び
 */
function findMissingPictures(items, names) {
  const problems = [];
  for (const item of items) {
    const written = [
      ...(item.picture === undefined ? [] : [item.picture]),
      ...(item.things ?? []).map(({ picture, line }) => ({ name: picture, line })),
    ];
    for (const { name, line } of written) {
      if (!names.has(name)) {
        problems.push(makeProblem('error', line, item, `絵「${name}」がない`));
      }
    }
  }
  return problems;
}

/**
 * どの項目も使わない絵を見つける。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @param {Set<string>} names 絵のファイルにある絵の名前
 * @returns {import('./storyText.js').Problem[]} 行のない、絵の名前を持つ注意の並び
 */
function findUnusedPictures(items, names) {
  const used = usedPictureNames(items);
  return [...names]
    .filter((name) => !used.has(name))
    .map((name) => ({
      ...makeProblem('warning', null, null, 'どの項目も使っていない（本のデータに入れない）'),
      picture: { name, stroke: null },
    }));
}

/**
 * 数字の欄の間違いを見つける。前の欄と同じ名前、長すぎる名前、多すぎる欄の3つ。
 * @param {import('./storyText.js').WrittenStat[]} stats 数字の欄の並び
 * @returns {import('./storyText.js').Problem[]} 欄の行の間違いの並び（多すぎる欄は、超えた最初の欄の行の1件）
 */
function findBadStats(stats) {
  const firstLines = new Map();
  const problems = [];
  for (const { rule: { name }, line } of stats) {
    if (firstLines.has(name)) {
      problems.push(makeProblem(
        'error',
        line,
        null,
        `同じ名前の欄「${name}」がある（1つ目は ${firstLines.get(name)}行目）`,
      ));
    } else {
      firstLines.set(name, line);
    }
    if (Array.from(name).length > STAT_NAME_MAX) {
      problems.push(makeProblem('error', line, null, `欄の名前「${name}」が長すぎる（${STAT_NAME_MAX}字まで）`));
    }
  }
  if (stats.length > STAT_COUNT_MAX) {
    problems.push(makeProblem(
      'error',
      stats[STAT_COUNT_MAX].line,
      null,
      `数字の欄が多すぎる（${STAT_COUNT_MAX}欄まで。いまは ${stats.length}欄）`,
    ));
  }
  return problems;
}

/**
 * 長すぎる持ち物の名前を見つける。
 * @param {import('./storyText.js').Written[]} belongings 持ち物の名前の並び
 * @returns {import('./storyText.js').Problem[]} 持ち物の行の間違いの並び
 */
function findLongBelongings(belongings) {
  return belongings
    .filter(({ text }) => Array.from(text).length > BELONGING_NAME_MAX)
    .map(({ text, line }) => makeProblem(
      'error',
      line,
      null,
      `持ち物の名前「${text}」が長すぎる（${BELONGING_NAME_MAX}字まで）`,
    ));
}

/**
 * 書き直しの間違いを見つける。本にない欄と、1つの項目の中の同じ欄の2つ目からの書き直しの2つ。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} 書き直しの行の間違いの並び
 */
function findBadChanges(story) {
  const names = new Set((story.stats ?? []).map(({ rule }) => rule.name));
  const problems = [];
  for (const item of story.items) {
    const written = new Set();
    for (const { stat, line } of item.changes ?? []) {
      if (!names.has(stat)) {
        problems.push(makeProblem('error', line, item, `書き直しの欄「${stat}」が、本の数字の欄にない`));
      }
      if (written.has(stat)) {
        problems.push(makeProblem('error', line, item, `欄「${stat}」の書き直しが2つある`));
      }
      written.add(stat);
    }
  }
  return problems;
}

/**
 * アイテムの名前の間違いを見つける。長すぎる名前と、1つの項目の中の同じ名前の2つ目からの2つ。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} アイテムの欄の行の間違いの並び
 */
function findBadThings(items) {
  const problems = [];
  for (const item of items) {
    const written = new Set();
    for (const { name, line } of item.things ?? []) {
      if (Array.from(name).length > BELONGING_NAME_MAX) {
        problems.push(makeProblem(
          'error',
          line,
          item,
          `アイテムの名前「${name}」が長すぎる（${BELONGING_NAME_MAX}字まで）`,
        ));
      }
      if (written.has(name)) {
        problems.push(makeProblem('error', line, item, `アイテム「${name}」が2つある`));
      }
      written.add(name);
    }
  }
  return problems;
}

/**
 * 使うの欄の間違いを見つける。行き先の選択肢がないか2つ以上ある、1つの項目の同じ組の2つ目から、
 * 持ち物が本のどこでも手に入らない（どのアイテムにも、初めの持ち物にもない）の3つ。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @param {import('./storyText.js').Written[]} belongings 初めの持ち物の名前の並び
 * @returns {import('./storyText.js').Problem[]} 使うの欄の行の間違いの並び
 */
function findBadUses(items, belongings) {
  const obtainable = new Set([
    ...belongings.map(({ text }) => text),
    ...items.flatMap((item) => (item.things ?? []).map(({ name }) => name)),
  ]);
  const problems = [];
  for (const item of items) {
    const written = new Set();
    for (const { to, name, line } of item.uses ?? []) {
      const count = item.choices.filter((choice) => choice.to === to).length;
      if (count === 0) {
        problems.push(makeProblem('error', line, item, `行き先が「${to}」の選択肢が、この項目にない`));
      } else if (count > 1) {
        problems.push(makeProblem(
          'error',
          line,
          item,
          `行き先が「${to}」の選択肢が${count}つあって、どれか決められない`,
        ));
      }
      // 欄の値は区切りの字で分けてあるので、'、' でつなげば組が重ならない。
      const pair = `${to}、${name}`;
      if (written.has(pair)) {
        problems.push(makeProblem('error', line, item, `欄「使う」の「${pair}」が2つある`));
      }
      written.add(pair);
      if (!obtainable.has(name)) {
        problems.push(makeProblem('error', line, item, `持ち物「${name}」が、本のどこでも手に入らない`));
      }
    }
  }
  return problems;
}

/**
 * 数字の欄も持ち物もない文章の、アイテムと使うの欄を見つける（書き足す先がないため）。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} 最初の欄の行の間違いの並び（0件か1件）
 */
function findThingsWithoutSheet(story) {
  if (story.stats !== undefined || story.belongings !== undefined) {
    return [];
  }
  const [first] = story.items
    .flatMap((item) => [...(item.things ?? []), ...(item.uses ?? [])].map(({ line }) => ({ item, line })))
    .sort((a, b) => a.line - b.line);
  if (first === undefined) {
    return [];
  }
  return [makeProblem(
    'error',
    first.line,
    first.item,
    '欄「数字」も「持ち物」もない本には、欄「アイテム」と「使う」を書けない',
  )];
}

/**
 * アイテムが浮かぶ場所の足りない項目を見つける。行の多すぎる項目と、アイテムの多すぎる項目の2つ。
 * アイテムのない項目は調べない。行の数は itemLayout.js の layoutItem で数える。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} ■ の行の注意の並び
 */
function findCrowdedThings(items) {
  // 行の数は番号で変わらないので、番号はどれも 1 にする。
  const numbering = { numberOf: numberOne, numberLength: longestNumberLength(items.length) };
  const problems = [];
  for (const item of items) {
    if (item.things === undefined) {
      continue;
    }
    const lines = layoutItem(itemOf(item), numbering).lines.length;
    if (lines > THING_LINES_MAX) {
      problems.push(makeProblem(
        'warning',
        item.line,
        item,
        `アイテムのある項目が${THING_LINES_MAX}行を超えている（${lines}行）`,
      ));
    }
    if (item.things.length > THING_COUNT_MAX) {
      problems.push(makeProblem(
        'warning',
        item.line,
        item,
        `アイテムが多すぎる（${THING_COUNT_MAX}つまで。いまは ${item.things.length}つ）`,
      ));
    }
  }
  return problems;
}

/**
 * 判定と戦闘の欄が指す、数字の欄の間違いを見つける。本の数字の欄にない欄と、戦闘の欄の2つが同じことの2つ。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} 判定の欄か戦闘の欄の行の間違いの並び
 */
function findBadTrialStats(story) {
  const names = new Set((story.stats ?? []).map(({ rule }) => rule.name));
  const problems = [];
  if (story.fightStats !== undefined) {
    const { skill, life, line } = story.fightStats;
    for (const stat of new Set([skill, life])) {
      if (!names.has(stat)) {
        problems.push(makeProblem('error', line, null, `戦闘の欄「${stat}」が、本の数字の欄にない`));
      }
    }
    if (skill === life) {
      problems.push(makeProblem('error', line, null, `戦闘の欄の2つが、同じ欄「${skill}」になっている`));
    }
  }
  for (const item of story.items) {
    if (item.check !== undefined && !names.has(item.check.stat)) {
      problems.push(makeProblem(
        'error',
        item.check.line,
        item,
        `判定の欄「${item.check.stat}」が、本の数字の欄にない`,
      ));
    }
  }
  return problems;
}

/**
 * 判定と敵の欄の組み合わせの間違いを見つける。戦闘の欄のない本の敵、1つの項目の判定と敵の両方、
 * 得な道のない判定と敵、判定も敵もない項目の得な道の4つ。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} その欄の行の間違いの並び
 *   （両方あるときは後に書いた欄の行、得な道がないときは先に書いた欄の行）
 */
function findBadTrials(story) {
  const problems = [];
  for (const item of story.items) {
    const { check, fight, good } = item;
    const lines = [check, fight].filter((written) => written !== undefined).map((written) => written.line);
    if (fight !== undefined && story.fightStats === undefined) {
      problems.push(makeProblem('error', fight.line, item, '本に欄「戦闘の欄」がないので、欄「敵」を書けない'));
    }
    if (lines.length === 2) {
      problems.push(makeProblem('error', Math.max(...lines), item, '欄「判定」と「敵」は、1つの項目に両方書けない'));
    }
    if (lines.length > 0 && good === undefined) {
      problems.push(makeProblem('error', Math.min(...lines), item, '判定か敵のある項目に、欄「得な道」がない'));
    }
    if (lines.length === 0 && good !== undefined) {
      problems.push(makeProblem('error', good.line, item, '欄「得な道」があるのに、判定も敵もない'));
    }
  }
  return problems;
}

/**
 * 得な道の行き先の選択肢が、その項目にないか、2つ以上あるものを見つける。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 得な道の欄の行の間違いの並び
 */
function findBadGoods(items) {
  const problems = [];
  for (const item of items) {
    if (item.good === undefined) {
      continue;
    }
    const { to, line } = item.good;
    const count = item.choices.filter((choice) => choice.to === to).length;
    if (count === 0) {
      problems.push(makeProblem('error', line, item, `得な道の行き先が「${to}」の選択肢が、この項目にない`));
    } else if (count > 1) {
      problems.push(makeProblem(
        'error',
        line,
        item,
        `得な道の行き先が「${to}」の選択肢が${count}つあって、どれか決められない`,
      ));
    }
  }
  return problems;
}

/**
 * 長すぎる相手の名前を見つける。書体にない字は findMissingGlyphs が見つける。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 敵の欄の行の間違いの並び
 */
function findLongFoeNames(items) {
  return items
    .filter(({ fight }) => fight !== undefined && Array.from(fight.name).length > FOE_NAME_MAX)
    .map((item) => makeProblem(
      'error',
      item.fight.line,
      item,
      `相手の名前「${item.fight.name}」が長すぎる（${FOE_NAME_MAX}字まで）`,
    ));
}

/**
 * 行の多すぎる、判定か戦闘のある項目を見つける。行の数は itemLayout.js の layoutItem で数える。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} ■ の行の注意の並び
 */
function findCrowdedTrials(items) {
  // 行の数は番号で変わらないので、番号はどれも 1 にする。
  const numbering = { numberOf: numberOne, numberLength: longestNumberLength(items.length) };
  const problems = [];
  for (const item of items) {
    if (item.check === undefined && item.fight === undefined) {
      continue;
    }
    const lines = layoutItem(itemOf(item), numbering).lines.length;
    if (lines > TRIAL_LINES_MAX) {
      problems.push(makeProblem(
        'warning',
        item.line,
        item,
        `判定か戦闘のある項目が${TRIAL_LINES_MAX}行を超えている（${lines}行）`,
      ));
    }
  }
  return problems;
}

/**
 * 戦闘のある項目の、長すぎる選択肢の文を見つける。
 * @param {import('./storyText.js').StoryItem[]} items 項目の並び
 * @returns {import('./storyText.js').Problem[]} 選択肢の行の注意の並び
 */
function findLongFightChoices(items) {
  const problems = [];
  for (const item of items) {
    if (item.fight === undefined) {
      continue;
    }
    for (const { text, line } of item.choices) {
      if (text !== null && Array.from(text).length > FIGHT_CHOICE_MAX) {
        problems.push(makeProblem(
          'warning',
          line,
          item,
          `戦闘のある項目の選択肢の文が${FIGHT_CHOICE_MAX}字を超えている（${Array.from(text).length}字）`,
        ));
      }
    }
  }
  return problems;
}

/**
 * 戦闘のある本の、多すぎる数字の欄を見つける。戦闘の欄のない本は調べない（敵の欄を findBadTrials が知らせる）。
 * @param {import('./storyText.js').Story} story 読み分けた文章
 * @returns {import('./storyText.js').Problem[]} 戦闘の欄の行の注意の並び（0件か1件）
 */
function findCrowdedFightStats(story) {
  const count = story.stats?.length ?? 0;
  const fights = story.items.some((item) => item.fight !== undefined);
  if (story.fightStats === undefined || !fights || count <= FIGHT_STAT_MAX) {
    return [];
  }
  return [makeProblem(
    'warning',
    story.fightStats.line,
    null,
    `戦闘のある本の数字の欄が${FIGHT_STAT_MAX}欄を超えている（${count}欄）`,
  )];
}

/**
 * 知らせを作る。
 * @param {'error'|'warning'} level 間違いは error、注意は warning
 * @param {number|null} line 1から数えた行（特定の行を指せないものは null）
 * @param {import('./storyText.js').StoryItem|null} item 知らせる項目
 * @param {string} message 何が悪いかの文
 * @returns {import('./storyText.js').Problem} 知らせ
 */
function makeProblem(level, line, item, message) {
  const place = item === null ? null : { id: item.id, heading: item.heading };
  return { level, line, item: place, message };
}
