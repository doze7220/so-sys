/**
 * @file 本のデータの形を検査し、エンジンが使う形に整える。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { EPILOGUE, parseItems } from './itemFormat.js';
import { bindBook, bindContents } from './bookPages.js';
import { readPictures } from './pictureFormat.js';
import { parseCharSheet } from './charSheetFormat.js';
import { isPlainObject } from './plainObject.js';

/**
 * 本の1ページ。
 * @typedef {object} Page
 * @property {string} type ページの種類（PAGE_KIND の値）
 * @property {number} [number] 項目番号（NUMBER のページだけ。1以上の整数）
 * @property {string} [text] 本文（TEXT のページだけ。'\n' が段落の区切り）
 * @property {string[][]} [lines] 上から並べた行。各行は文字の配列（ITEM のページだけ。data/itemLayout.js が決める）
 * @property {number} [headingLines] lines の先頭の、番号と見出しの行の数（ITEM のページだけ。data/itemLayout.js が決める）
 * @property {string} [id] 項目の ID（ITEM と PICTURE のページだけ。PICTURE では、どの項目の絵か）
 * @property {import('./pictureFormat.js').Picture} [picture] 項目の絵（ITEM と PICTURE のページだけ。
 *   絵のない項目のページは持たない。data/bookPages.js が付ける）
 * @property {(import('./itemLayout.js').ChoiceRows & {uses?: string[], good?: true})[]} [choices] 選択肢の順の、行き先と lines の中の行の範囲
 *   （ITEM のページだけ）。uses は要る持ち物の名前、good は得な道の印で、ある選択肢だけが持つ（data/itemPages.js が付ける）
 * @property {{name: string, picture: import('./pictureFormat.js').Picture}[]} [things] 浮かぶアイテムの名前と絵
 *   （ITEM と PICTURE のページだけ。絵を引けたアイテムが1つもないページは持たない。data/bookPages.js が付ける）
 * @property {string|null} [title] 表紙と扉に書く題名（COVER と TITLE のページだけ。裏表紙と、題名がない本では null）
 * @property {string} [ownerLabel] 名前の欄に添える言葉（TITLE のページだけ）
 * @property {string} [owner] 持ち主の名前（TITLE のページだけ。名前がなければ空の文字列）
 * @property {{[kind: string]: string[][]}} [epilogue] 巻末の一言の、種類（EPILOGUE の値）ごとの行。書いた種類の鍵だけを持つ
 *   （EPILOGUE のページだけ。data/itemLayout.js が決める）
 * @property {string|null} [leather] 革の色 '#rrggbb'（COVER のページだけ。null は標準の色）
 */

/**
 * 表紙と裏表紙の見た目の指定。
 * @typedef {object} Cover
 * @property {string|null} leather 革の色 '#rrggbb'（指定がないときは null）
 */

/**
 * 整えた本。
 * @typedef {object} Book
 * @property {string} id 本の識別子（ページが1枚もない本を emptyBook で作ったときは空）
 * @property {string|null} title 題名（ないときは null）
 * @property {Cover} cover 表紙と裏表紙の見た目の指定
 * @property {Page[]} pages ページの並び（数は必ず偶数）
 * @property {import('./itemFormat.js').Item[]} [items] 本のデータに書かれた順の項目（items の本だけ。pages はここから data/bookPages.js が作る）
 * @property {string} [ownerLabel] 持ち主の名前の欄に添える言葉（書いた本だけ。扉が付き、最後のページが巻末になる）
 * @property {{kept?: string, broken?: string}} [epilogue] 巻末の一言（鍵は EPILOGUE の値。どれか1つでも書いた items の本だけ）
 * @property {import('./pictureFormat.js').Pictures} [pictures] 名前ごとの絵（読めた絵が1つでもある items の本だけ）
 * @property {import('./charSheetFormat.js').CharSheetRules} [sheet] キャラクターシートの決め方
 *   （欄か持ち物を書いた items の本だけ）
 */

/**
 * ページが1枚もない本を作る。
 * @returns {Book} 新しい本
 */
export function emptyBook() {
  return { id: '', title: null, cover: { leather: null }, pages: [] };
}

/**
 * 本のファイルの中身を検査し、本に整える。
 * 本の中身は pages（ページの並び）か items（項目の並び）のどちらか1つで持つ。
 * pages の本のページは、pages の要素から data/bookPages.js が作る。
 * items の本は、項目と ownerLabel と epilogue と sheet（後の3つは items の本にだけ書ける）を本に残し、名前のない本のページを data/bookPages.js で作る。raw は書き換えない。知らない項目は写さない。
 * sheet のない本（欄も持ち物もない本を含む）の項目に things か選択肢の uses があれば、失敗にする（書き足す先がないため）。
 * sheet.fight（戦闘に使う欄）のない本の項目に fight があれば、失敗にする。
 * pictures は items の本だけで読み、壊れた所は data/pictureFormat.js の readPictures が飛ばす（本の読み込みは失敗しない）。
 * @param {unknown} raw JSON として読んだ値
 * @returns {{book: Book|null, problem: string|null}} 成功すれば book、形が違えば problem に理由の文
 */
export function parseBook(raw) {
  if (!isPlainObject(raw)) {
    return fail('本のデータがオブジェクトではない');
  }
  const { id, title, cover, pages, items, ownerLabel, epilogue, pictures, sheet } = raw;
  if (typeof id !== 'string' || id === '') {
    return fail('id が空でない文字列ではない');
  }
  if (title !== undefined && typeof title !== 'string') {
    return fail('title が文字列ではない');
  }
  const parsedCover = parseCover(cover);
  if (parsedCover.problem !== null) {
    return fail(parsedCover.problem);
  }
  if (pages !== undefined && items !== undefined) {
    return fail('pages と items の両方がある');
  }
  if (pages === undefined && items === undefined) {
    return fail('pages も items もない');
  }

  if (ownerLabel !== undefined) {
    if (items === undefined) {
      return fail('ownerLabel は items の本にだけ書ける');
    }
    if (typeof ownerLabel !== 'string' || ownerLabel === '') {
      return fail('ownerLabel が空でない文字列ではない');
    }
  }

  if (epilogue !== undefined && items === undefined) {
    return fail('epilogue は items の本にだけ書ける');
  }
  const parsedEpilogue = parseEpilogue(epilogue);
  if (parsedEpilogue.problem !== null) {
    return fail(parsedEpilogue.problem);
  }

  if (sheet !== undefined && items === undefined) {
    return fail('sheet は items の本にだけ書ける');
  }
  const parsedSheet = parseCharSheet(sheet);
  if (parsedSheet.problem !== null) {
    return fail(parsedSheet.problem);
  }

  const book = { id, title: title ?? null, cover: parsedCover.cover, pages: [] };
  if (items !== undefined) {
    const statNames = parsedSheet.charSheet?.stats.map((stat) => stat.name);
    const parsed = parseItems(items, statNames);
    if (parsed.problem !== null) {
      return fail(parsed.problem);
    }
    if (parsedSheet.charSheet === null) {
      const problem = belongingUseProblem(parsed.items);
      if (problem !== null) {
        return fail(problem);
      }
    }
    if (parsedSheet.charSheet?.fight === undefined) {
      const problem = fightWithoutStatsProblem(parsed.items);
      if (problem !== null) {
        return fail(problem);
      }
    }
    book.items = parsed.items;
    if (ownerLabel !== undefined) book.ownerLabel = ownerLabel;
    if (parsedEpilogue.epilogue !== null) book.epilogue = parsedEpilogue.epilogue;
    if (parsedSheet.charSheet !== null) book.sheet = parsedSheet.charSheet;
    const parsedPictures = readPictures(pictures);
    if (Object.keys(parsedPictures).length > 0) book.pictures = parsedPictures;
    return { book: bindBook(book, ''), problem: null };
  }

  const parsed = parsePages(pages);
  if (parsed.problem !== null) {
    return fail(parsed.problem);
  }
  book.pages = bindContents(parsed.pages);

  return { book, problem: null };
}

/**
 * キャラクターシートのない本の項目に、持ち物に関わる欄がないかを調べる。
 * @param {import('./itemFormat.js').Item[]} items 整えた項目の並び
 * @returns {string|null} things も選択肢の uses もなければ null、あれば理由の文
 */
function belongingUseProblem(items) {
  for (let i = 0; i < items.length; i += 1) {
    const { id, things, choices } = items[i];
    const place = `items[${i}]（${id}）`;
    if (things !== undefined) {
      return `${place}: sheet のない本には things を書けない`;
    }
    const j = choices.findIndex((choice) => choice.uses !== undefined);
    if (j !== -1) {
      return `${place}の choices[${j}]: sheet のない本には uses を書けない`;
    }
  }
  return null;
}

/**
 * 戦闘に使う欄（sheet.fight）のない本の項目に、戦闘がないかを調べる。
 * @param {import('./itemFormat.js').Item[]} items 整えた項目の並び
 * @returns {string|null} fight のある項目がなければ null、あれば理由の文
 */
function fightWithoutStatsProblem(items) {
  const i = items.findIndex((item) => item.fight !== undefined);
  return i === -1 ? null : `items[${i}]（${items[i].id}）: sheet.fight のない本には fight を書けない`;
}

/**
 * cover の値を検査して写す。知らない項目は写さない。
 * cover に項目を足すときは、この検査に加えて、book/bookState.js の表紙のページと、
 * view/coverView.js にも書き足す。
 * @param {unknown} raw cover の値（省略されていれば undefined）
 * @returns {{cover: Cover|null, problem: string|null}} 成功すれば cover、形が違えば problem に理由の文
 */
function parseCover(raw) {
  if (raw === undefined) {
    return { cover: { leather: null }, problem: null };
  }
  if (!isPlainObject(raw)) {
    return { cover: null, problem: 'cover がオブジェクトではない' };
  }
  const { leather } = raw;
  if (leather === undefined) {
    return { cover: { leather: null }, problem: null };
  }
  if (typeof leather !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(leather)) {
    return { cover: null, problem: 'cover.leather が #rrggbb の形の文字列ではない' };
  }
  return { cover: { leather }, problem: null };
}

/**
 * epilogue の値を検査して写す。知らない鍵は写さない。
 * @param {unknown} raw epilogue の値（省略されていれば undefined）
 * @returns {{epilogue: NonNullable<Book['epilogue']>|null, problem: string|null}} 成功すれば epilogue
 *   （省いたか、知っている鍵が1つもないときは null）、形が違えば problem に理由の文
 */
function parseEpilogue(raw) {
  if (raw === undefined) {
    return { epilogue: null, problem: null };
  }
  if (!isPlainObject(raw)) {
    return { epilogue: null, problem: 'epilogue がオブジェクトではない' };
  }
  const epilogue = {};
  for (const kind of Object.values(EPILOGUE)) {
    const text = raw[kind];
    if (text === undefined) continue;
    if (typeof text !== 'string' || text === '') {
      return { epilogue: null, problem: `epilogue.${kind} が空でない文字列ではない` };
    }
    epilogue[kind] = text;
  }
  return { epilogue: Object.keys(epilogue).length === 0 ? null : epilogue, problem: null };
}

/**
 * pages の値を検査して写す。
 * @param {unknown} raw pages の値
 * @returns {{pages: Page[]|null, problem: string|null}} 成功すれば pages、形が違えば problem に理由の文
 */
function parsePages(raw) {
  if (!Array.isArray(raw)) {
    return { pages: null, problem: 'pages が配列ではない' };
  }
  const pages = [];
  for (let i = 0; i < raw.length; i += 1) {
    const { page, problem } = parsePage(raw[i]);
    if (problem !== null) {
      return { pages: null, problem: `pages[${i}]（${i + 1}ページ目）: ${problem}` };
    }
    pages.push(page);
  }
  return { pages, problem: null };
}

/**
 * 1ページ分の値を検査して写す。本のファイルの pages に書ける種類は、ここで扱うものだけ。
 * @param {unknown} raw ページの値
 * @returns {{page: Page|null, problem: string|null}} 成功すれば page、形が違えば problem に理由の文
 */
function parsePage(raw) {
  if (!isPlainObject(raw)) {
    return { page: null, problem: 'ページがオブジェクトではない' };
  }
  switch (raw.type) {
    case PAGE_KIND.NUMBER:
      if (!Number.isInteger(raw.number) || raw.number < 1) {
        return { page: null, problem: 'number が1以上の整数ではない' };
      }
      return { page: { type: raw.type, number: raw.number }, problem: null };
    case PAGE_KIND.TEXT:
      if (typeof raw.text !== 'string') {
        return { page: null, problem: 'text が文字列ではない' };
      }
      return { page: { type: raw.type, text: raw.text }, problem: null };
    default:
      return { page: null, problem: `type が知らない値（${JSON.stringify(raw.type)}）` };
  }
}

/**
 * 検査の失敗の戻り値を作る。
 * @param {string} problem どこがどう違うかの文
 * @returns {{book: null, problem: string}} 失敗の戻り値
 */
function fail(problem) {
  return { book: null, problem };
}
