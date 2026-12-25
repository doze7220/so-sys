/**
 * @file 数を、位の字（十・百・千）を使う漢数字の文字列にする。
 */

import { toKanjiDigits } from './kanjiNumber.js';

/** 位の字と、その位の大きさ（大きい順。一の位は字がない） */
const PLACES = [
  { unit: '千', size: 1000 },
  { unit: '百', size: 100 },
  { unit: '十', size: 10 },
  { unit: '', size: 1 },
];

/**
 * 数を、位の字を使う漢数字にする（10 は「十」、21 は「二十一」、101 は「百一」）。
 * @param {number} n 1〜9999 の整数
 * @returns {string} 漢数字の文字列
 */
export function toKanjiNumber(n) {
  let text = '';
  for (const { unit, size } of PLACES) {
    const digit = Math.floor(n / size) % 10;
    if (digit === 0) continue;
    // 十・百・千の位の 1 は、位の字だけで表す
    if (digit > 1 || unit === '') text += toKanjiDigits(digit);
    text += unit;
  }
  return text;
}
