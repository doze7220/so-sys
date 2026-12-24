/**
 * @file 数を、各桁を漢数字に置き換えた文字列にする。
 */

/** 0〜9 に当たる漢数字（添字が数字） */
const KANJI_DIGITS = '〇一二三四五六七八九';

/**
 * 数の各桁を漢数字に置き換える（位の字は使わない。10 は「一〇」）。
 * @param {number} n 0以上の整数
 * @returns {string} 漢数字の文字列
 */
export function toKanjiDigits(n) {
  return String(n).replace(/[0-9]/g, (digit) => KANJI_DIGITS[Number(digit)]);
}
