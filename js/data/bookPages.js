/** @file 扉・項目・巻末の紙を並べて本のページを作り、項目の番号と紙の順のページ番号の対応を決める。 */

/*
 * 項目を持つ本（Book.items がある本）の紙の並びは、次のとおり。
 *   扉（TITLE）、白、項目（番号の順）、項目が奇数なら白、巻末の表（白）、巻末の裏（白）
 * 扉と巻末の紙は、ownerLabel がある本だけに付く。ない本は、項目（と、奇数なら白）だけになる。
 * 項目の前に入るページは紙の単位（偶数）とする。番号と紙の順のページ番号の偶数・奇数をそろえ、
 * 番号で向かい合う組が紙の上でも向かい合うようにするため（data/itemOrder.js の条件の前提）。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { orderItems } from './itemOrder.js';
import { toItemPages } from './itemPages.js';

/**
 * 項目の前に入る、扉の紙を作る。項目の番号と紙の順のページ番号のずれは、この戻り値の長さだけで決まる。
 * @param {import('./bookFormat.js').Book} book 項目を持つ本
 * @param {string} owner そろえた持ち主の名前。名前のない本は空の文字列
 * @returns {import('./bookFormat.js').Page[]} 扉と白のページ（ownerLabel のない本は空）
 */
function titleSheet(book, owner) {
  if (book.ownerLabel === undefined) return [];
  return [
    { type: PAGE_KIND.TITLE, title: book.title, ownerLabel: book.ownerLabel, owner },
    { type: PAGE_KIND.BLANK },
  ];
}

/**
 * 項目のあとに入る、巻末の紙を作る。
 * @param {import('./bookFormat.js').Book} book 項目を持つ本
 * @returns {import('./bookFormat.js').Page[]} 白のページ2枚（ownerLabel のない本は空）
 */
function endSheet(book) {
  if (book.ownerLabel === undefined) return [];
  return [{ type: PAGE_KIND.BLANK }, { type: PAGE_KIND.BLANK }];
}

/**
 * 持ち主の名前に合わせて、項目を持つ本のページを作り直す。項目の番号の順は data/itemOrder.js が決める。
 * @param {import('./bookFormat.js').Book} book 整えた本（書き換えない）
 * @param {string} owner そろえた持ち主の名前（data/ownerName.js）。名前のない本は空の文字列
 * @returns {import('./bookFormat.js').Book} pages だけを差し替えた新しい本。項目を持たない本は、渡された本そのもの
 */
export function bindBook(book, owner) {
  if (book.items === undefined) return book;
  const pages = [...titleSheet(book, owner), ...toItemPages(orderItems(book.items, owner))];
  if (pages.length % 2 !== 0) {
    pages.push({ type: PAGE_KIND.BLANK });
  }
  pages.push(...endSheet(book));
  return { ...book, pages };
}

/**
 * 項目の番号に当たる、紙の順のページ番号を返す。この対応はここだけで決め、ほかで数え直さない。
 * @param {import('./bookFormat.js').Book} book 整えた本
 * @param {number} number 項目の番号（項目を持たない本では、紙の順のページ番号）
 * @returns {number|null} 項目を持つ本では、番号を 1〜項目の数に丸めた項目のページ番号
 *   （番号が整数でないとき、項目が0個のときは null）。項目を持たない本では、渡された値そのもの
 */
export function pageOfNumber(book, number) {
  if (book.items === undefined) return number;
  const count = book.items.length;
  if (!Number.isInteger(number) || count === 0) return null;
  // 扉の紙の長さは名前で変わらないので、名前は空でよい。
  return titleSheet(book, '').length + Math.min(Math.max(number, 1), count);
}
