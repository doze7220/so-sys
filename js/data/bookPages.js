/**
 * @file 扉・項目・絵・巻末のページを並べて本のページを作り、項目の番号や選択肢の行き先と紙の順のページ番号の対応、
 * 初めて表紙を開いたときに開くページ（firstPage）を決める。
 */

/*
 * 本のページの並びは、どの本も [前のページ, (中身, 向かいのページ) の組を中身の数だけ, 後ろのページ] とする。
 *
 *   本                       前のページ   中身           向かいのページ   後ろのページ
 *   項目あり・持ち主の欄あり  扉（TITLE）  ITEM           PICTURE          一言があれば EPILOGUE、なければ BLANK
 *   項目あり・持ち主の欄なし  BLANK        ITEM           PICTURE          BLANK（一言が書いてあっても BLANK）
 *   項目なし（pages の本）    BLANK        pages の1要素  BLANK            BLANK
 *
 * ページ数は 2×(中身の数)+2（必ず偶数）。中身が0個のときは、持ち主の欄がある本だけ2ページ
 * （扉と後ろのページ）、ほかは0ページ。
 * 前のページを1ページだけにするのは、n 番目の中身をページ番号 2n（見開きの右。data/pageOrder.js）に、
 * 向かいのページを 2n+1（その左）に置き、1つの中身とその向かいが同じ見開きに来るようにするため。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { orderItems } from './itemOrder.js';
import { toItemPages } from './itemPages.js';
import { layoutEpilogue } from './itemLayout.js';
import { ENDING } from './itemFormat.js';

/**
 * 前のページ、中身と向かいのページの組、後ろのページを、1つの並びにする。どの本の並びも、ここで作る。
 * @param {import('./bookFormat.js').Page} front 前のページ
 * @param {[import('./bookFormat.js').Page, import('./bookFormat.js').Page][]} pairs 中身と向かいのページの組
 * @param {import('./bookFormat.js').Page} back 後ろのページ
 * @returns {import('./bookFormat.js').Page[]} ページの並び
 */
function arrange(front, pairs, back) {
  return [front, ...pairs.flat(), back];
}

/**
 * 持ち主の欄のある本の、後ろのページ（巻末）を作る。
 * @param {import('./bookFormat.js').Book} book 項目と ownerLabel を持つ本
 * @returns {import('./bookFormat.js').Page} 一言のある本は EPILOGUE のページ（行は data/itemLayout.js が決める）、ない本は白のページ
 */
function endPage(book) {
  if (book.epilogue === undefined) return { type: PAGE_KIND.BLANK };
  const epilogue = Object.fromEntries(
    Object.entries(book.epilogue).map(([kind, text]) => [kind, layoutEpilogue(text)]),
  );
  return { type: PAGE_KIND.EPILOGUE, epilogue };
}

/**
 * 持ち主の名前に合わせて、項目を持つ本のページを作り直す。項目の番号の順は data/itemOrder.js が決める。
 * ページに絵（picture）とアイテム（things）を付けるのは、ここだけ。項目とアイテムの絵の名前で本の pictures を引き、
 * 文と絵の両方のページに付ける。名前のない項目と、引けない名前の項目のページには、picture を付けない。
 * 絵を引けないアイテムは並びに入れず（見えない物を取らせないため）、1つも残らないページには、things を付けない。
 * @param {import('./bookFormat.js').Book} book 整えた本（書き換えない）
 * @param {string} owner そろえた持ち主の名前（data/ownerName.js）。名前のない本は空の文字列
 * @returns {import('./bookFormat.js').Book} pages だけを差し替えた新しい本。項目を持たない本は、渡された本そのもの
 */
export function bindBook(book, owner) {
  if (book.items === undefined) return book;
  const owned = book.ownerLabel !== undefined;
  const itemsById = new Map(book.items.map((item) => [item.id, item]));
  const pairs = toItemPages(orderItems(book.items, owner)).map((page) => {
    const item = itemsById.get(page.id);
    return itemPair(page, pictureNamed(book, item.picture), thingsOf(book, item));
  });
  if (!owned && pairs.length === 0) return { ...book, pages: [] };
  const front = owned
    ? { type: PAGE_KIND.TITLE, title: book.title, ownerLabel: book.ownerLabel, owner }
    : { type: PAGE_KIND.BLANK };
  const back = owned ? endPage(book) : { type: PAGE_KIND.BLANK };
  return { ...book, pages: arrange(front, pairs, back) };
}

/**
 * 本の絵を、名前で引く。
 * @param {import('./bookFormat.js').Book} book 整えた本
 * @param {string|undefined} name 絵の名前（絵を書かない項目は undefined）
 * @returns {import('./pictureFormat.js').Picture|undefined} 絵。名前がないか、本にその名前の絵がなければ undefined
 */
function pictureNamed(book, name) {
  if (name === undefined || book.pictures === undefined) return undefined;
  return Object.hasOwn(book.pictures, name) ? book.pictures[name] : undefined;
}

/**
 * 1つの項目のアイテムの、名前と引いた絵の並びを作る。
 * @param {import('./bookFormat.js').Book} book 整えた本
 * @param {import('./itemFormat.js').Item} item 整えた項目
 * @returns {import('./bookFormat.js').Page['things']} 絵を引けたアイテムの並び。1つもなければ undefined
 */
function thingsOf(book, item) {
  const things = (item.things ?? []).flatMap(({ name, picture }) => {
    const found = pictureNamed(book, picture);
    return found === undefined ? [] : [{ name, picture: found }];
  });
  return things.length === 0 ? undefined : things;
}

/**
 * 1つの項目の、文のページと絵のページの組を作る。
 * @param {import('./bookFormat.js').Page} page 項目の文のページ
 * @param {import('./pictureFormat.js').Picture|undefined} picture 項目の絵（ないときは、どちらにも付けない）
 * @param {import('./bookFormat.js').Page['things']} things 項目のアイテム（ないときは、どちらにも付けない）
 * @returns {[import('./bookFormat.js').Page, import('./bookFormat.js').Page]} 文のページと絵のページ
 */
function itemPair(page, picture, things) {
  const extra = {};
  if (picture !== undefined) extra.picture = picture;
  if (things !== undefined) extra.things = things;
  return [{ ...page, ...extra }, { type: PAGE_KIND.PICTURE, id: page.id, ...extra }];
}

/**
 * 項目を持たない本の、pages の要素から、ページの並びを作る。
 * @param {import('./bookFormat.js').Page[]} contents 検査して写した pages の要素（書き換えない）
 * @returns {import('./bookFormat.js').Page[]} ページの並び（要素が0個のときは空）
 */
export function bindContents(contents) {
  if (contents.length === 0) return [];
  const pairs = contents.map((page) => [page, { type: PAGE_KIND.BLANK }]);
  return arrange({ type: PAGE_KIND.BLANK }, pairs, { type: PAGE_KIND.BLANK });
}

/**
 * 番号に当たる、紙の順のページ番号を返す。この対応はここだけで決め、ほかで数え直さない。
 * @param {import('./bookFormat.js').Book} book 整えた本
 * @param {number} number 項目の番号（項目を持たない本では、何番目の中身か）
 * @returns {number|null} 番号を 1〜中身の数に丸めた、その中身（項目を持つ本では文）のページ番号。
 *   番号が整数でないとき、中身が0個のときは null
 */
export function pageOfNumber(book, number) {
  // 前と後ろの2ページを除いた残りが、中身と向かいのページの組（ページがない本は負になる）。
  const count = book.pages.length / 2 - 1;
  if (!Number.isInteger(number) || count < 1) return null;
  return 2 * Math.min(Math.max(number, 1), count);
}

/**
 * 初めて表紙を開いたときに開くページを返す。
 * @param {import('./bookFormat.js').Book} book 整えた本
 * @returns {number} 1ページ目が白の本は最初の中身のページ番号、ほかは 1（ページが0枚のときも 1）
 */
export function firstPage(book) {
  return book.pages[0]?.type === PAGE_KIND.BLANK ? pageOfNumber(book, 1) : 1;
}

/**
 * その ID の項目の番号を返す。この対応はここだけで決め、ほかで数え直さない。
 * @param {import('./bookFormat.js').Book} book bindBook が返した、名前の並びの本
 * @param {string} id 項目の ID
 * @returns {number|null} 項目の番号（1始まり）。その ID の項目がないときは null
 */
export function numberOfItem(book, id) {
  const index = book.pages.filter((page) => page.type === PAGE_KIND.ITEM).findIndex((page) => page.id === id);
  return index === -1 ? null : index + 1;
}

/**
 * 選択肢の行き先に当たる、紙の順のページ番号を返す。この対応はここだけで決め、ほかで数え直さない。
 * @param {import('./bookFormat.js').Book} book bindBook が返した、名前の並びの本
 * @param {string} to 行き先の項目の ID か、ENDING
 * @returns {number|null} 項目の ID なら、その項目のページ番号。ENDING なら、本の最後のページ番号
 *   （巻末の一言がある本では、そのページ）。ID の項目がないとき、ページが1枚もないときは null
 */
export function pageOfTarget(book, to) {
  if (to === ENDING) return book.pages.length || null;
  const number = numberOfItem(book, to);
  return number === null ? null : pageOfNumber(book, number);
}
