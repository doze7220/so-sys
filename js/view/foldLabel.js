/**
 * @file 折り目の一覧の各行の文字（何番目の折り目か、本のどのあたりか）を作る。
 */

import { paperOf, totalSheets } from '../book/sheetOrder.js';
import { toKanjiNumber } from '../core/kanjiCount.js';

/** 本の中の場所の言い方（本の前のほうから順。紙をこの数で等分する） */
const AREA_NAMES = ['最初の方', '前の方', '中ぐらい', '後ろの方', '最後の方'];

/** 「〜つ目」と数える最後の番目（これより後は「〜個目」） */
const LAST_TSU = 9;

/**
 * 折り目の一覧の各行の文字を作る（例：「一つ目　最初の方」）。ページ番号は出さない。
 * @param {ReadonlyArray<number>} pages 折ったページの並び（小さい順。どれも 1〜pageCount）
 * @param {number} pageCount 本のページ数
 * @returns {string[]} pages と同じ順の、各行の文字
 */
export function foldLabels(pages, pageCount) {
  // 場所は物としての紙（表と裏で1枚）で決めるので、画面の向きによらず同じになる
  const total = totalSheets('spread', pageCount);
  return pages.map((page, index) => {
    const order = index + 1;
    const counter = order <= LAST_TSU ? 'つ目' : '個目';
    const area = Math.floor((paperOf(pageCount, page) * AREA_NAMES.length) / total);
    return `${toKanjiNumber(order)}${counter}　${AREA_NAMES[area]}`;
  });
}
