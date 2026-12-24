/**
 * @file 本のフォルダから本のデータを取得し、検査を通して渡す。
 */

import { emptyBook, parseBook } from './bookFormat.js';

/** 本のフォルダの中の、本のデータのファイル名 */
const BOOK_FILE = 'book.json';

/**
 * 本を読む。返す Promise は必ず成功する。
 * 通信の失敗、HTTP のエラー、JSON の誤り、形の違いは、理由を console.error に出して、
 * ページが1枚もない本にする。
 * @param {string} bookDir 本のフォルダの場所（末尾の '/' はあってもなくてもよい）
 * @returns {Promise<import('./bookFormat.js').Book>} 読んだ本
 */
export async function loadBook(bookDir) {
  try {
    const url = `${String(bookDir).replace(/\/+$/, '')}/${BOOK_FILE}`;
    const response = await fetch(url);
    if (!response.ok) {
      return giveUp(bookDir, `HTTP のエラー（${response.status} ${response.statusText}）`);
    }
    const { book, problem } = parseBook(await response.json());
    return book ?? giveUp(bookDir, problem);
  } catch (error) {
    // 通信の失敗と JSON の誤りは、どちらもここに来る
    return giveUp(bookDir, error);
  }
}

/**
 * 読めなかった理由を出して、代わりの本を返す。
 * @param {string} bookDir 読もうとした本のフォルダの場所
 * @param {unknown} reason 理由の文、または例外
 * @returns {import('./bookFormat.js').Book} ページが1枚もない本
 */
function giveUp(bookDir, reason) {
  console.error(`本を読めない: ${String(bookDir)}:`, reason);
  return emptyBook();
}
