/**
 * @file 名前の書体を読み込み、書体を指定する文字列を作る。
 */

import { BOOK_FONT_FAMILIES, loadFont } from './bookFont.js';

/** 読み込んだ書体を指す名前（端末に入っている書体と重ならない名前にする） */
const FAMILY = 'SO Name Klee';

/** 名前の書体（手書き風）のファイルの場所（ファイル名は、ここにだけ書く） */
const FONT_URL = new URL('../../assets/fonts/klee-one-japanese-400-normal.woff2', import.meta.url);

/**
 * 名前の書体を読み込み、document.fonts に足す。例外は出さない。
 * 呼ぶまで読み込まない。読み込み終わる前と、失敗したときは、nameFontOf の指定は本の書体で見える。
 * @returns {Promise<boolean>} 読み込めたら true、失敗したら false
 */
export function loadNameFont() {
  return loadFont(FAMILY, FONT_URL);
}

/**
 * ctx.font に渡す文字列を作る。字ごとに、名前の書体、本の書体、代わりの書体の順で使える書体が選ばれる。
 * @param {number} sizePx 文字の大きさ（CSS ピクセル）
 * @returns {string} 名前の書体、本の書体、代わりの書体を並べた指定
 */
export function nameFontOf(sizePx) {
  return `${sizePx}px "${FAMILY}", ${BOOK_FONT_FAMILIES}`;
}
