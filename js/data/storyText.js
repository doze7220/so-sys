/**
 * @file 文章のファイルの書き方を決め、文章を項目に読み分ける。エンジンは使わない。
 *
 * 欄を1つ足すときに直す所（この順に直す）
 * 1. このファイルの表（本の全体の欄は BOOK_FIELDS、項目の欄は ITEM_FIELDS）に1行足す。
 *    同じ所に何行でも書ける欄は、REPEATABLE_FIELDS にも名前を足す。
 * 2. 型（項目の欄は StoryItem、本の全体の欄は Story）に足す。
 * 3. storyBook.js の変換に足す。
 * 4. itemFormat.js（本の全体の欄は bookFormat.js）の検査に足す。
 * 5. 規則があれば storyCheck.js に、ページに出すなら itemLayout.js に足す。
 * 6. それぞれのテストを足す。
 * 名前に括弧などの文字でない字が入る欄は、FIELD_LINE にも要る（今は EPILOGUE_FIELDS の名前を FIELD_LINE に並べている）。
 */

import { STAT_MAX, STAT_MIN, statRuleProblem } from './charSheetFormat.js';
import { ENDING, EPILOGUE, MARK } from './itemFormat.js';

/**
 * 文章の間違いか注意の、1件の知らせ。
 * @typedef {object} Problem
 * @property {'error'|'warning'} level 間違いは error、注意は warning
 * @property {number|null} line 1から数えた行（特定の行を指せないものは null）
 * @property {{id: string|null, heading: string}|null} item 知らせる項目（項目の外のものは null）
 * @property {string} message 何が悪いかの文
 * @property {{name: string|null, stroke: number|null}} [picture] 絵のファイルの知らせだけが持つ、絵の名前と何番目の線か
 *   （1から。line と item は null。絵の並び全体のことは name が、線のことでなければ stroke が null）
 */

/**
 * 書かれた文字列と、その行。
 * @typedef {object} Written
 * @property {string} text 書かれた文字列
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた選択肢。
 * @typedef {object} StoryChoice
 * @property {string|null} to 行き先の項目の ID か、ENDING（書かれていないときは null）
 * @property {string|null} text 選択肢の文（省いた選択肢は null）
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた項目。
 * @typedef {object} StoryItem
 * @property {string|null} id 項目の ID（書かれていないか、使えないときは null）
 * @property {string} heading 見出し（省いたときは空）
 * @property {number} line ■ の行
 * @property {{number: number, line: number}} [page] 固定した番号と、ページの欄の行（欄を書かない項目は持たない）
 * @property {{name: string, line: number}} [picture] 絵の名前と、絵の欄の行（欄を書かない項目と、値が空の項目は持たない）
 * @property {Written[]} paragraphs 字下げを済ませた段落の並び（空いた1行は text が空）
 * @property {StoryChoice[]} choices 選択肢の並び
 * @property {string[]} marks 印の並び（MARK の値。同じ印は1つ）
 * @property {WrittenChange[]} [changes] 数字の書き直し（書いた順。1つもない項目は持たない）
 * @property {WrittenThing[]} [things] 浮かぶアイテム（書いた順。1つもない項目は持たない）
 * @property {WrittenUse[]} [uses] 選択肢の要る持ち物（書いた順。1つもない項目は持たない）
 * @property {WrittenCheck} [check] 判定（欄を書かない項目は持たない）
 * @property {WrittenFight} [fight] 戦闘の相手（欄を書かない項目は持たない）
 * @property {WrittenGood} [good] 得な道の行き先（欄を書かない項目は持たない）
 */

/**
 * 読み分けた、数字の欄1つ。
 * @typedef {object} WrittenStat
 * @property {import('./charSheetFormat.js').StatRule} rule 欄の決め方
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた、数字の書き直し1つ。
 * @typedef {object} WrittenChange
 * @property {string} stat 欄の名前（本にある欄かは storyCheck.js が調べる）
 * @property {number} by 増減（0でない整数で、大きさは STAT_MAX 以下）
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた、アイテム1つ。
 * @typedef {object} WrittenThing
 * @property {string} name 持ち物に書き足される名前（長さと重なりは storyCheck.js が調べる）
 * @property {string} picture 絵の名前（その名前の絵があるかは storyCheck.js が調べる）
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた、選択肢の要る持ち物1つ。
 * @typedef {object} WrittenUse
 * @property {string} to 持ち物が要る選択肢の行き先（その項目の選択肢にあるかは storyCheck.js が調べる）
 * @property {string} name 要る持ち物の名前
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた、判定。
 * @typedef {object} WrittenCheck
 * @property {string} stat 欄の名前（本にある欄かは storyCheck.js が調べる）
 * @property {number} cost 判定で減る数（STAT_MIN〜STAT_MAX の整数。省いて書いたときは 0）
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた、戦闘の相手。
 * @typedef {object} WrittenFight
 * @property {string} name 相手の名前（長さと書体の字は storyCheck.js が調べる）
 * @property {number} skill 相手の比べる数（STAT_MIN〜STAT_MAX の整数）
 * @property {number} life 相手の減る数（1〜STAT_MAX の整数）
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた、得な道。
 * @typedef {object} WrittenGood
 * @property {string} to 得な道の選択肢の行き先（その項目の選択肢にあるかは storyCheck.js が調べる）
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた、戦闘に使う欄。
 * @typedef {object} WrittenFightStats
 * @property {string} skill 比べる欄にする、欄の名前（本にある欄かは storyCheck.js が調べる）
 * @property {string} life 減る欄にする、欄の名前（本にある欄か、比べる欄と違うかは storyCheck.js が調べる）
 * @property {number} line 1から数えた行
 */

/**
 * 読み分けた文章。
 * @typedef {object} Story
 * @property {Written|null} title 題名
 * @property {Written|null} id 本の ID
 * @property {Written} [ownerLabel] 扉の名前の欄に添える言葉（欄を書かない本は持たない）
 * @property {{kept?: Written, broken?: Written}} [epilogue] 巻末の一言（鍵は EPILOGUE の値。どちらの欄も書かない本は持たない）
 * @property {WrittenStat[]} [stats] 数字の欄（書いた順。1つもない本は持たない）
 * @property {Written[]} [belongings] 初めの持ち物の名前（書いた順。1つもない本は持たない）
 * @property {WrittenFightStats} [fightStats] 戦闘に使う欄（欄を書かない本は持たない）
 * @property {StoryItem[]} items 書いた順の項目の並び
 */

/**
 * 欄の値を入れる関数。値は空でないものが渡る。
 * @callback FieldSetter
 * @param {Story|StoryItem} target 値を入れる先（BOOK_FIELDS は Story、ITEM_FIELDS は StoryItem）
 * @param {Written} value 欄の値と行
 * @returns {string[]} 値の間違いの文の並び（なければ空）
 */

/**
 * 巻末の一言の欄の名前。鍵は EPILOGUE の値。欄の名前はここだけに書き、
 * BOOK_FIELDS と FIELD_LINE の両方がこれを使う。
 */
export const EPILOGUE_FIELDS = Object.freeze({
  [EPILOGUE.KEPT]: '巻末（守った）',
  [EPILOGUE.BROKEN]: '巻末（破った）',
});

/** 本の全体に書ける欄。欄を足すときは、このファイルの先頭のコメントの順に直す。 */
const BOOK_FIELDS = new Map([
  ['題名', setTitle],
  ['ID', setBookId],
  ['持ち主の欄', setOwnerLabel],
  ...Object.entries(EPILOGUE_FIELDS).map(
    /**
     * 一言の欄の名前と、値を入れる関数の組を作る。
     * @param {[string, string]} entry 一言の種類と欄の名前
     * @returns {[string, FieldSetter]} 欄の表の1行
     */
    ([kind, name]) => [name, epilogueSetter(kind)],
  ),
  ['数字', addStat],
  ['持ち物', addBelonging],
  ['戦闘の欄', setFightStats],
]);

/** 項目に書ける欄。欄を足すときは、このファイルの先頭のコメントの順に直す。 */
const ITEM_FIELDS = new Map([
  ['印', addMarks],
  ['ページ', setPage],
  ['絵', setPicture],
  ['書き直し', addChange],
  ['アイテム', addThing],
  ['使う', addUse],
  ['判定', setCheck],
  ['敵', setFight],
  ['得な道', setGood],
]);

/** 同じ所に何行でも書ける欄の名前。ほかの欄は、同じ所に1つだけ。 */
const REPEATABLE_FIELDS = new Set(['数字', '持ち物', '書き直し', 'アイテム', '使う']);

/** 1つの欄に並べる値の区切り。 */
const VALUE_SEPARATOR = /[、,，]/u;

/** この字で始まる段落は、字下げしない（開く括弧と、書き手が入れた全角の空白）。 */
const NO_INDENT_HEADS = '「『（〈《【〔［｛“‘　';

/** 欄の形（名前は1〜8字の文字か、一言の欄の名前そのもの）。全角の空白で始まる行は、欄にしない。 */
const FIELD_LINE = new RegExp(
  `^[ \\t]*(\\p{L}{1,8}|${Object.values(EPILOGUE_FIELDS).join('|')})[ \\t　]*[：:]`,
  'u',
);

/**
 * 読んでいる途中の状態。
 * @typedef {object} Reading
 * @property {Story} story ここまでに読めた文章
 * @property {Problem[]} problems ここまでに見つけた間違い
 * @property {StoryItem|null} item 読んでいる項目（項目が始まる前は null）
 * @property {Set<string>} fields いまの場所（本の全体か、項目）に書かれた欄の名前
 * @property {Written[]} blanks 次の段落があれば、その前に入れる空いた行
 */

/**
 * 文章を読み分ける。書き方の間違いがあっても最後まで読み、読めた分と、間違いの全部を返す。
 * 行き先があるか、項目が1ページに収まるかなどは調べない（storyCheck.js が調べる）。
 * @param {string} text 文章のファイルの中身
 * @returns {{story: Story, problems: Problem[]}} 読み分けた文章と、書き方の間違い
 */
export function readStory(text) {
  /** @type {Reading} */
  const reading = {
    story: { title: null, id: null, items: [] },
    problems: [],
    item: null,
    fields: new Set(),
    blanks: [],
  };

  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  for (let i = 0; i < lines.length; i += 1) {
    readLine(reading, lines[i].trimEnd(), i + 1);
  }

  const { story, problems } = reading;
  if (story.title === null) {
    problems.push(makeError(null, null, '題名がない'));
  }
  if (story.id === null) {
    problems.push(makeError(null, null, 'ID がない'));
  }
  if (story.items.length === 0) {
    problems.push(makeError(null, null, '項目が1つもない'));
  }
  return { story, problems };
}

/**
 * 1行の種類を決めて読む。
 * @param {Reading} reading 読んでいる途中の状態
 * @param {string} source 行末の空白を外した行
 * @param {number} line 1から数えた行
 * @returns {void}
 */
function readLine(reading, source, line) {
  const marked = source.replace(/^[ \t　]+/, '');
  if (marked.startsWith('//')) {
    return;
  }
  if (marked.startsWith('■')) {
    readHeading(reading, marked.slice(1), line);
    return;
  }
  if (marked.startsWith('→')) {
    readChoice(reading, marked.slice(1), line);
    return;
  }
  const field = FIELD_LINE.exec(source);
  if (field !== null) {
    readField(reading, field[1], source.slice(field[0].length), line);
    return;
  }
  if (source === '') {
    // 最初の段落の前の空行は捨てる。最後の段落の後の空行は、入れないまま残る。
    if (reading.item !== null && reading.item.paragraphs.length > 0) {
      reading.blanks.push({ text: '', line });
    }
    return;
  }
  readParagraph(reading, source, line);
}

/**
 * ■ の行を読み、項目を始める。
 * @param {Reading} reading 読んでいる途中の状態
 * @param {string} rest ■ より後ろ
 * @param {number} line 1から数えた行
 * @returns {void}
 */
function readHeading(reading, rest, line) {
  const [id, heading] = splitHead(rest);
  const item = {
    id: id === '' || id === ENDING ? null : id,
    heading,
    line,
    paragraphs: [],
    choices: [],
    marks: [],
  };
  reading.story.items.push(item);
  reading.item = item;
  reading.fields = new Set();
  reading.blanks = [];
  if (id === '') {
    report(reading, line, '■ のあとに項目の ID がない');
  } else if (id === ENDING) {
    report(reading, line, `項目の ID に「${ENDING}」は使えない`);
  }
}

/**
 * → の行を読み、選択肢を足す。
 * @param {Reading} reading 読んでいる途中の状態
 * @param {string} rest → より後ろ
 * @param {number} line 1から数えた行
 * @returns {void}
 */
function readChoice(reading, rest, line) {
  if (reading.item === null) {
    report(reading, line, '項目が始まる前に選択肢がある');
    return;
  }
  const [to, text] = splitHead(rest);
  reading.item.choices.push({ to: to === '' ? null : to, text: text === '' ? null : text, line });
  if (to === '') {
    report(reading, line, '→ のあとに行き先がない');
  } else if (to === ENDING && text === '') {
    report(reading, line, `行き先が「${ENDING}」の選択肢は、文を省けない`);
  }
}

/**
 * 欄の行を読み、いまの場所の表にある欄なら値を入れる。
 * @param {Reading} reading 読んでいる途中の状態
 * @param {string} name 欄の名前
 * @param {string} rest ： より後ろ
 * @param {number} line 1から数えた行
 * @returns {void}
 */
function readField(reading, name, rest, line) {
  const table = reading.item === null ? BOOK_FIELDS : ITEM_FIELDS;
  const setValue = table.get(name);
  if (setValue === undefined) {
    const known = [...table.keys()].join('、');
    report(
      reading,
      line,
      `欄「${name}」は、ここには書けない（書ける欄：${known}）。本文なら、行の先頭に全角の空白を入れる`,
    );
    return;
  }
  if (!REPEATABLE_FIELDS.has(name) && reading.fields.has(name)) {
    report(reading, line, `欄「${name}」が2つある`);
    return;
  }
  reading.fields.add(name);
  const value = rest.replace(/^[ \t　]+/, '');
  if (value === '') {
    report(reading, line, `欄「${name}」に値がない`);
    return;
  }
  for (const message of setValue(reading.item ?? reading.story, { text: value, line })) {
    report(reading, line, message);
  }
}

/**
 * 本文の行を読み、字下げして段落を足す。
 * @param {Reading} reading 読んでいる途中の状態
 * @param {string} source 行末の空白を外した行（空でない）
 * @param {number} line 1から数えた行
 * @returns {void}
 */
function readParagraph(reading, source, line) {
  const { item } = reading;
  if (item === null) {
    report(reading, line, '項目が始まる前に本文がある');
    return;
  }
  if (item.choices.length > 0) {
    report(reading, line, '選択肢のあとに本文がある');
  }
  const text = NO_INDENT_HEADS.includes(source[0]) ? source : `　${source}`;
  item.paragraphs.push(...reading.blanks, { text, line });
  reading.blanks = [];
}

/**
 * 記号より後ろを、最初の空白までと、残りに分ける。
 * @param {string} rest ■ か → より後ろ
 * @returns {[string, string]} 最初の語と、残り（ないものは空）
 */
function splitHead(rest) {
  const [, head, tail] = /^[ \t　]*([^ \t　]*)[ \t　]*(.*)$/u.exec(rest);
  return [head, tail];
}

/**
 * 題名の欄の値を入れる。
 * @type {FieldSetter}
 * @param {Story} story 値を入れる文章
 * @param {Written} value 欄の値と行
 * @returns {string[]} 空の並び
 */
function setTitle(story, value) {
  story.title = value;
  return [];
}

/**
 * ID の欄の値を入れる。
 * @type {FieldSetter}
 * @param {Story} story 値を入れる文章
 * @param {Written} value 欄の値と行
 * @returns {string[]} 空の並び
 */
function setBookId(story, value) {
  story.id = value;
  return [];
}

/**
 * 持ち主の欄の値を入れる。
 * @type {FieldSetter}
 * @param {Story} story 値を入れる文章
 * @param {Written} value 欄の値と行
 * @returns {string[]} 空の並び
 */
function setOwnerLabel(story, value) {
  story.ownerLabel = value;
  return [];
}

/**
 * 巻末の一言の欄の値を入れる関数を作る。
 * @param {string} kind 一言の種類（EPILOGUE の値）
 * @returns {FieldSetter} 値を Story の epilogue に入れ、空の並びを返す関数
 */
function epilogueSetter(kind) {
  return (story, value) => {
    story.epilogue = { ...story.epilogue, [kind]: value };
    return [];
  };
}

/**
 * ページの欄の値を、固定する番号として項目に入れる。全角の数字は NFKC で半角にそろえる。
 * 番号が項目の数より大きいか、重なるかは調べない（storyCheck.js が調べる）。
 * @type {FieldSetter}
 * @param {StoryItem} item 番号を入れる項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 1以上の整数でないときの間違いの文の並び
 */
function setPage(item, value) {
  const digits = value.text.normalize('NFKC');
  if (!/^[1-9][0-9]*$/.test(digits)) {
    return [`欄「ページ」の値「${value.text}」が、1以上の整数ではない`];
  }
  item.page = { number: Number(digits), line: value.line };
  return [];
}

/**
 * 絵の欄の値を、絵の名前として項目に入れる。その名前の絵があるかは調べない（storyCheck.js が調べる）。
 * @type {FieldSetter}
 * @param {StoryItem} item 絵の名前を入れる項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 空の並び
 */
function setPicture(item, value) {
  item.picture = { name: value.text, line: value.line };
  return [];
}

/**
 * 印の欄の値を分けて、項目に足す。
 * @type {FieldSetter}
 * @param {StoryItem} item 印を足す項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 知らない印の間違いの文の並び
 */
function addMarks(item, value) {
  const known = Object.values(MARK);
  const messages = [];
  for (const mark of value.text.split(/[、,，\s]+/u)) {
    if (mark === '') {
      continue;
    }
    if (!known.includes(mark)) {
      messages.push(`知らない印「${mark}」（書ける印：${known.join('、')}）`);
    } else if (!item.marks.includes(mark)) {
      item.marks.push(mark);
    }
  }
  return messages;
}

/**
 * 数字の欄の値（名前、足す数、ダイスの数、割る数）を分けて、本の欄に足す。
 * 数の範囲は charSheetFormat.js の statRuleProblem で調べる。欄の名前と数は調べない（storyCheck.js が調べる）。
 * @type {FieldSetter}
 * @param {Story} story 欄を足す文章
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、欄を足さない
 */
function addStat(story, value) {
  const parts = splitValues(value.text);
  if (parts.length !== 4 || parts[0] === '') {
    return [`欄「数字」の値「${value.text}」が、「名前、足す数、ダイスの数、割る数」の4つではない`];
  }
  const [name, add, dice, divide] = parts;
  const rule = { name, add: integerOf(add), dice: integerOf(dice), divide: integerOf(divide) };
  const problem = statRuleProblem(rule);
  if (problem !== null) {
    return [`欄「数字」の値「${value.text}」：${problem}`];
  }
  story.stats = [...(story.stats ?? []), { rule, line: value.line }];
  return [];
}

/**
 * 持ち物の欄の値を、初めの持ち物の名前1つとして本に足す。区切りの字があっても分けない。
 * @type {FieldSetter}
 * @param {Story} story 持ち物を足す文章
 * @param {Written} value 欄の値と行
 * @returns {string[]} 空の並び
 */
function addBelonging(story, value) {
  story.belongings = [...(story.belongings ?? []), value];
  return [];
}

/**
 * 書き直しの欄の値（欄の名前、符号の付いた増減）を分けて、項目に足す。
 * @type {FieldSetter}
 * @param {StoryItem} item 書き直しを足す項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、書き直しを足さない
 */
function addChange(item, value) {
  const parts = splitValues(value.text);
  if (parts.length !== 2 || parts[0] === '') {
    return [`欄「書き直し」の値「${value.text}」が、「欄の名前、増減」の2つではない`];
  }
  const [stat, amount] = parts;
  const by = /^[+\-\u2212]/u.test(amount.normalize('NFKC')) ? integerOf(amount) : NaN;
  if (!Number.isInteger(by) || by === 0 || Math.abs(by) > STAT_MAX) {
    return [`欄「書き直し」の増減「${amount}」が、+ か - を付けた、1以上 ${STAT_MAX} 以下の整数ではない`];
  }
  item.changes = [...(item.changes ?? []), { stat, by, line: value.line }];
  return [];
}

/**
 * アイテムの欄の値（名前、絵の名前）を分けて、項目に足す。
 * @type {FieldSetter}
 * @param {StoryItem} item アイテムを足す項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、アイテムを足さない
 */
function addThing(item, value) {
  const parts = splitValues(value.text);
  if (parts.length !== 2 || parts.includes('')) {
    return [`欄「アイテム」の値「${value.text}」が、「名前、絵の名前」の2つではない`];
  }
  const [name, picture] = parts;
  item.things = [...(item.things ?? []), { name, picture, line: value.line }];
  return [];
}

/**
 * 使うの欄の値（行き先、持ち物の名前）を分けて、項目に足す。
 * 選択肢より前に書く欄なので、ここでは選択肢に付けない（付けるのは storyBook.js の itemOf）。
 * @type {FieldSetter}
 * @param {StoryItem} item 要る持ち物を足す項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、足さない
 */
function addUse(item, value) {
  const parts = splitValues(value.text);
  if (parts.length !== 2 || parts.includes('')) {
    return [`欄「使う」の値「${value.text}」が、「行き先、持ち物の名前」の2つではない`];
  }
  const [to, name] = parts;
  item.uses = [...(item.uses ?? []), { to, name, line: value.line }];
  return [];
}

/**
 * 戦闘の欄の欄の値（比べる欄の名前、減る欄の名前）を分けて、本に入れる。
 * 本にある欄か、2つが違うかは調べない（storyCheck.js が調べる）。
 * @type {FieldSetter}
 * @param {Story} story 欄の名前を入れる文章
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、入れない
 */
function setFightStats(story, value) {
  const parts = splitValues(value.text);
  if (parts.length !== 2 || parts.includes('')) {
    return [`欄「戦闘の欄」の値「${value.text}」が、「比べる欄の名前、減る欄の名前」の2つではない`];
  }
  const [skill, life] = parts;
  story.fightStats = { skill, life, line: value.line };
  return [];
}

/**
 * 判定の欄の値（欄の名前と、省ける減る数）を分けて、項目に入れる。
 * @type {FieldSetter}
 * @param {StoryItem} item 判定を入れる項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、入れない
 */
function setCheck(item, value) {
  const parts = splitValues(value.text);
  if (parts.length > 2 || parts.includes('')) {
    return [`欄「判定」の値「${value.text}」が、「欄の名前」か「欄の名前、減る数」ではない`];
  }
  const [stat, amount] = parts;
  const cost = amount === undefined ? 0 : integerOf(amount);
  if (!isWithin(cost, STAT_MIN)) {
    return [`欄「判定」の減る数「${amount}」が、${STAT_MIN} 以上 ${STAT_MAX} 以下の整数ではない`];
  }
  item.check = { stat, cost, line: value.line };
  return [];
}

/**
 * 敵の欄の値（名前、比べる数、減る数）を分けて、項目に入れる。名前の長さは調べない（storyCheck.js が調べる）。
 * @type {FieldSetter}
 * @param {StoryItem} item 相手を入れる項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、入れない
 */
function setFight(item, value) {
  const parts = splitValues(value.text);
  if (parts.length !== 3 || parts.includes('')) {
    return [`欄「敵」の値「${value.text}」が、「名前、比べる数、減る数」の3つではない`];
  }
  const [name, skillText, lifeText] = parts;
  const skill = integerOf(skillText);
  const life = integerOf(lifeText);
  const messages = [];
  if (!isWithin(skill, STAT_MIN)) {
    messages.push(`欄「敵」の1つ目の数「${skillText}」が、${STAT_MIN} 以上 ${STAT_MAX} 以下の整数ではない`);
  }
  if (!isWithin(life, 1)) {
    messages.push(`欄「敵」の2つ目の数「${lifeText}」が、1 以上 ${STAT_MAX} 以下の整数ではない`);
  }
  if (messages.length === 0) item.fight = { name, skill, life, line: value.line };
  return messages;
}

/**
 * 得な道の欄の値（行き先）を項目に入れる。
 * 選択肢より前に書く欄なので、ここでは選択肢に付けない（付けるのは storyBook.js の itemOf）。
 * @type {FieldSetter}
 * @param {StoryItem} item 得な道を入れる項目
 * @param {Written} value 欄の値と行
 * @returns {string[]} 間違いの文の並び。間違いがあれば、入れない
 */
function setGood(item, value) {
  const parts = splitValues(value.text);
  if (parts.length !== 1 || parts[0] === '') {
    return [`欄「得な道」の値「${value.text}」が、行き先1つではない`];
  }
  item.good = { to: parts[0], line: value.line };
  return [];
}

/**
 * 数が、下の端から STAT_MAX までの整数かを返す。
 * @param {number} number 調べる数（整数の書き方でなかったものは NaN）
 * @param {number} min 下の端
 * @returns {boolean} 範囲の中の整数なら true
 */
function isWithin(number, min) {
  return Number.isInteger(number) && number >= min && number <= STAT_MAX;
}

/**
 * 欄の値を区切りで分け、それぞれの前後の空白を取る。
 * @param {string} text 欄の値
 * @returns {string[]} 分けた値の並び
 */
function splitValues(text) {
  return text.split(VALUE_SEPARATOR).map((part) => part.trim());
}

/**
 * 書かれた数を整数にする。全角は NFKC で半角にそろえ、符号は +、-、−（U+2212）を認める。
 * @param {string} text 書かれた数
 * @returns {number} 整数。整数の書き方でなければ NaN
 */
function integerOf(text) {
  const digits = text.normalize('NFKC').replace('\u2212', '-');
  return /^[+-]?[0-9]+$/.test(digits) ? Number(digits) : NaN;
}

/**
 * いまの場所の間違いを足す。
 * @param {Reading} reading 読んでいる途中の状態
 * @param {number} line 1から数えた行
 * @param {string} message 何が悪いかの文
 * @returns {void}
 */
function report(reading, line, message) {
  const { item } = reading;
  const place = item === null ? null : { id: item.id, heading: item.heading };
  reading.problems.push(makeError(line, place, message));
}

/**
 * 間違いの知らせを作る。
 * @param {number|null} line 1から数えた行
 * @param {{id: string|null, heading: string}|null} item 知らせる項目
 * @param {string} message 何が悪いかの文
 * @returns {Problem} 知らせ
 */
function makeError(line, item, message) {
  return { level: 'error', line, item, message };
}
