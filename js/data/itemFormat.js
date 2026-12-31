/**
 * @file 項目の並びの形（どれが物語の始まりかを含む）と、本のデータの言葉（巻末、印、巻末の一言の種類）を決め、項目の並びを検査して整える。
 */

import { parseChanges } from './charSheetFormat.js';
import { isPlainObject } from './plainObject.js';
import { parseCheck, parseFight } from './trialFormat.js';

/**
 * 項目の選択肢。
 * @typedef {object} Choice
 * @property {string} to 行き先の項目の ID か、ENDING
 * @property {string|null} text 選択肢の文（文を省いた選択肢は null。行き先が ENDING なら必ず文字列）
 * @property {string[]} [uses] 選ぶのに要り、使うと無くなる持ち物の名前（空でない文字列。重ならない。1つもない選択肢は持たない。
 *   その名前が手に入るかは調べない）
 * @property {true} [good] 得な道の印（得な道の選択肢だけが持つ）
 */

/**
 * 項目に浮かぶアイテム。
 * @typedef {object} Thing
 * @property {string} name 取ると持ち物に書き足される名前（空でない文字列。1つの項目の中で重ならない。
 *   取った印を、項目の ID と名前で見分けるため）
 * @property {string} picture 絵の名前（空でない文字列。その名前の絵があるかは調べない）
 */

/**
 * 整えた項目。
 * @typedef {object} Item
 * @property {string} id 項目の ID（本の中で重ならない。ENDING は使えない）
 * @property {string} [heading] 見出し（空でない文字列。番号の行に続けて出る。書かれていない項目は持たない）
 * @property {string} [picture] 絵の名前（空でない文字列。書かれていない項目は持たない。その名前の絵があるかは調べない）
 * @property {string} text 本文（'\n' が段落の区切り）
 * @property {Choice[]} choices 選択肢の並び（ないときは空）
 * @property {string[]} marks 印の並び（MARK の値。ないときは空）
 * @property {number} [page] 固定した番号（1〜項目の数の整数で、本の中で重ならない。固定しない項目は持たない）
 * @property {import('./charSheetFormat.js').StatChange[]} [changes] 数字の書き直し（1つもない項目は持たない）
 * @property {Thing[]} [things] 浮かぶアイテム（1つもない項目は持たない）
 * @property {import('./trialFormat.js').CheckRule} [check] 判定（ない項目は持たない。fight と一緒には持たない）
 * @property {import('./trialFormat.js').FightRule} [fight] 戦闘の相手（ない項目は持たない）
 */

/** 選択肢の行き先に書く、巻末を指す言葉。 */
export const ENDING = '巻末';

/**
 * 項目に付ける印の言葉。
 * @readonly
 * @enum {string}
 */
export const MARK = Object.freeze({
  /** どこからも来られなくてよい項目 */
  NO_ENTRY: '道なし',
  /** 選択肢がなくてよい項目 */
  DEAD_END: '行き止まり',
});

/**
 * 巻末の一言の種類の言葉。値は、本のデータの epilogue の鍵になる。
 * js/book/ と js/data/ はこれを使う。js/view/ は js/data/ を import できないので、
 * 受け取った値を鍵としてそのまま使い、種類の名前を書かない。
 *
 * 種類を1つ足すときに書き足す所
 * 1. この表に1行足す。
 * 2. storyText.js の EPILOGUE_FIELDS に欄の名前を足し、型（Story の epilogue）に足す。
 * 3. bookFormat.js の型（Book の epilogue）に足す。
 * 4. book/bookMemory.js の、どの種類に決めるかの判定に足す。
 * storyText.js の欄の表と行の見分け方、storyBook.js の変換、bookFormat.js の検査は、上の2つの表に従う。
 * @readonly
 * @enum {string}
 */
export const EPILOGUE = Object.freeze({
  /** ルールを守って読んだ */
  KEPT: 'kept',
  /** ルールを破って読んだ */
  BROKEN: 'broken',
});

/**
 * 物語の始まりの項目の ID を返す。1ページ（page が 1）に固定した項目が始まりで、ここだけで決める。
 * @param {ReadonlyArray<Item>} items 整えた項目の並び
 * @returns {string|null} 始まりの項目の ID。1に固定した項目がなければ null
 */
export function storyStart(items) {
  return items.find((item) => item.page === 1)?.id ?? null;
}

/**
 * 項目の並びを検査し、整える。raw は書き換えない。知らない項目は写さない。
 * 省いた choices と marks は空の並びに、省いた選択肢の text は null にする。省いた page は持たせない。
 * heading と picture は、空でない文字列のときだけ持たせる（ほかの値は、間違いにせず、持たせない）。
 * changes は data/charSheetFormat.js の parseChanges で検査し、1つもなければ持たせない。
 * things と選択肢の uses は、形を検査し、1つもなければ持たせない。
 * check と fight は data/trialFormat.js の parseCheck・parseFight で検査し、ない項目には持たせない。両方ある項目は失敗にする。
 * 選択肢の good は、書くなら真偽値で、true のときだけ持たせる。
 * @param {unknown} raw JSON として読んだ items の値
 * @param {ReadonlyArray<string>} [statNames] 本のシートの欄の名前（省くと、欄が1つもない）
 * @returns {{items: Item[]|null, problem: string|null}} 成功すれば items、形が違えば problem に理由の文
 */
export function parseItems(raw, statNames = []) {
  if (!Array.isArray(raw)) {
    return fail('items が配列ではない');
  }

  // 後ろの項目への行き先があるので、ID を先にすべて集める。
  const ids = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    if (!isPlainObject(raw[i])) {
      return fail(`items[${i}]: 項目がオブジェクトではない`);
    }
    const { id } = raw[i];
    if (typeof id !== 'string' || id === '') {
      return fail(`items[${i}]: id が空でない文字列ではない`);
    }
    if (id === ENDING) {
      return fail(`items[${i}]: id に "${ENDING}" は使えない`);
    }
    if (ids.has(id)) {
      return fail(`items[${i}]（${id}）: id が重なっている`);
    }
    ids.add(id);
  }

  const items = [];
  const pages = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    const { id, page, heading, picture, text, choices, marks, changes, things, check, fight } = raw[i];
    const place = `items[${i}]（${id}）`;
    if (page !== undefined) {
      if (!Number.isInteger(page) || page < 1 || page > raw.length) {
        return fail(`${place}: page が 1〜${raw.length} の整数ではない`);
      }
      if (pages.has(page)) {
        return fail(`${place}: page が重なっている`);
      }
      pages.add(page);
    }
    if (typeof text !== 'string') {
      return fail(`${place}: text が文字列ではない`);
    }
    if (choices !== undefined && !Array.isArray(choices)) {
      return fail(`${place}: choices が配列ではない`);
    }
    const parsedChoices = [];
    for (let j = 0; j < (choices?.length ?? 0); j += 1) {
      const { choice, problem } = parseChoice(choices[j], ids);
      if (problem !== null) {
        return fail(`${place}の choices[${j}]: ${problem}`);
      }
      parsedChoices.push(choice);
    }
    const { marks: parsedMarks, problem } = parseMarks(marks);
    if (problem !== null) {
      return fail(`${place}: ${problem}`);
    }
    const parsedChanges = parseChanges(changes, statNames);
    if (parsedChanges.problem !== null) {
      return fail(`${place}: ${parsedChanges.problem}`);
    }
    const parsedThings = parseThings(things);
    if (parsedThings.problem !== null) {
      return fail(`${place}: ${parsedThings.problem}`);
    }
    const parsedCheck = parseCheck(check, statNames);
    if (parsedCheck.problem !== null) {
      return fail(`${place}: ${parsedCheck.problem}`);
    }
    const parsedFight = parseFight(fight);
    if (parsedFight.problem !== null) {
      return fail(`${place}: ${parsedFight.problem}`);
    }
    if (parsedCheck.check !== null && parsedFight.fight !== null) {
      return fail(`${place}: check と fight の両方がある`);
    }
    const item = { id, text, choices: parsedChoices, marks: parsedMarks };
    if (page !== undefined) item.page = page;
    if (typeof heading === 'string' && heading !== '') item.heading = heading;
    if (typeof picture === 'string' && picture !== '') item.picture = picture;
    if (parsedChanges.changes !== null) item.changes = parsedChanges.changes;
    if (parsedThings.things !== null) item.things = parsedThings.things;
    if (parsedCheck.check !== null) item.check = parsedCheck.check;
    if (parsedFight.fight !== null) item.fight = parsedFight.fight;
    items.push(item);
  }

  return { items, problem: null };
}

/**
 * 選択肢1つ分の値を検査して写す。
 * @param {unknown} raw 選択肢の値
 * @param {Set<string>} ids 本にある項目の ID
 * @returns {{choice: Choice|null, problem: string|null}} 成功すれば choice、形が違えば problem に理由の文
 */
function parseChoice(raw, ids) {
  if (!isPlainObject(raw)) {
    return { choice: null, problem: '選択肢がオブジェクトではない' };
  }
  const { to, text, uses, good } = raw;
  if (typeof to !== 'string' || to === '') {
    return { choice: null, problem: 'to が空でない文字列ではない' };
  }
  if (to !== ENDING && !ids.has(to)) {
    return { choice: null, problem: `行き先の項目 ${JSON.stringify(to)} がない` };
  }
  if (text !== undefined && (typeof text !== 'string' || text === '')) {
    return { choice: null, problem: 'text が空でない文字列ではない' };
  }
  if (to === ENDING && text === undefined) {
    return { choice: null, problem: `行き先が "${ENDING}" の選択肢は text を省けない` };
  }
  if (good !== undefined && typeof good !== 'boolean') {
    return { choice: null, problem: 'good が真偽値ではない' };
  }
  const parsedUses = parseUses(uses);
  if (parsedUses.problem !== null) {
    return { choice: null, problem: parsedUses.problem };
  }
  const choice = { to, text: text ?? null };
  if (parsedUses.uses !== null) choice.uses = parsedUses.uses;
  if (good === true) choice.good = true;
  return { choice, problem: null };
}

/**
 * 選択肢の要る持ち物の並びを検査して写す。
 * @param {unknown} raw uses の値（省略されていれば undefined）
 * @returns {{uses: string[]|null, problem: string|null}} 成功すれば uses
 *   （省いたか、1つもないときは null）、形が違えば problem に理由の文
 */
function parseUses(raw) {
  if (raw === undefined) {
    return { uses: null, problem: null };
  }
  if (!Array.isArray(raw)) {
    return { uses: null, problem: 'uses が配列ではない' };
  }
  const uses = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    if (typeof raw[i] !== 'string' || raw[i] === '') {
      return { uses: null, problem: `uses[${i}] が空でない文字列ではない` };
    }
    if (uses.has(raw[i])) {
      return { uses: null, problem: `uses[${i}] の名前（${JSON.stringify(raw[i])}）が重なっている` };
    }
    uses.add(raw[i]);
  }
  return { uses: uses.size === 0 ? null : [...uses], problem: null };
}

/**
 * 項目のアイテムの並びを検査して写す。知らない項目は写さない。
 * @param {unknown} raw things の値（省略されていれば undefined）
 * @returns {{things: Thing[]|null, problem: string|null}} 成功すれば things
 *   （省いたか、1つもないときは null）、形が違えば problem に理由の文
 */
function parseThings(raw) {
  if (raw === undefined) {
    return { things: null, problem: null };
  }
  if (!Array.isArray(raw)) {
    return { things: null, problem: 'things が配列ではない' };
  }
  const things = [];
  const names = new Set();
  for (let i = 0; i < raw.length; i += 1) {
    const place = `things[${i}]`;
    if (!isPlainObject(raw[i])) {
      return { things: null, problem: `${place}: アイテムがオブジェクトではない` };
    }
    const { name, picture } = raw[i];
    if (typeof name !== 'string' || name === '') {
      return { things: null, problem: `${place}: name が空でない文字列ではない` };
    }
    if (typeof picture !== 'string' || picture === '') {
      return { things: null, problem: `${place}: picture が空でない文字列ではない` };
    }
    if (names.has(name)) {
      return { things: null, problem: `${place}: name（${JSON.stringify(name)}）が重なっている` };
    }
    names.add(name);
    things.push({ name, picture });
  }
  return { things: things.length === 0 ? null : things, problem: null };
}

/**
 * 印の並びを検査して写す。
 * @param {unknown} raw marks の値（省略されていれば undefined）
 * @returns {{marks: string[]|null, problem: string|null}} 成功すれば marks、形が違えば problem に理由の文
 */
function parseMarks(raw) {
  if (raw === undefined) {
    return { marks: [], problem: null };
  }
  if (!Array.isArray(raw)) {
    return { marks: null, problem: 'marks が配列ではない' };
  }
  const known = Object.values(MARK);
  for (let i = 0; i < raw.length; i += 1) {
    if (!known.includes(raw[i])) {
      return { marks: null, problem: `marks[${i}] が知らない印（${JSON.stringify(raw[i])}）` };
    }
  }
  return { marks: [...raw], problem: null };
}

/**
 * 検査の失敗の戻り値を作る。
 * @param {string} problem どこがどう違うかの文
 * @returns {{items: null, problem: string}} 失敗の戻り値
 */
function fail(problem) {
  return { items: null, problem };
}
