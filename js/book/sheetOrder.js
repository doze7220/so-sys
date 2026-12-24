/**
 * @file 紙の番号、表と裏のページ、左右に積まれた枚数を求める。
 */

import { spreadOf } from './pageOrder.js';

/*
 * 紙は、本の始めから 0, 1, 2… と番号を振る。めくり終えた枚数を turned と呼び、
 * 紙 0 以上 turned 未満が右に、turned 以上が左に積まれている。
 * ページの数（pageCount）は偶数。
 */

/**
 * 紙の見せ方。'spread' は2ページで紙1枚、'single' は1ページを紙1枚として見せる。
 * 値は view/layout.js の Layout の mode と同じ文字列にする。
 * @typedef {'spread' | 'single'} SheetMode
 */

/**
 * 紙1枚の表と裏のページ番号。
 * @typedef {object} SheetFaces
 * @property {number} front 表のページ番号
 * @property {number | null} back 裏のページ番号（無地なら null）
 */

/**
 * 下に見えているページと、左右に積まれた枚数。
 * pages の鍵は、view/layout.js の Slot の role と同じ名前にする。
 * @typedef {object} OpenSheets
 * @property {{ right: number, left: number } | { single: number }} pages 置く場所ごとのページ番号（'spread' は right と left、'single' は single）
 * @property {{ left: number, right: number }} stacks 左右に積まれた紙の枚数
 */

/**
 * あるページを開いているときの、めくり終えた枚数。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} page ページ番号（0以上の整数）
 * @returns {number} めくり終えた枚数
 */
export function turnedSheets(mode, page) {
  return mode === 'spread' ? spreadOf(page).right / 2 : Math.max(0, page - 1);
}

/**
 * 紙の総数。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @returns {number} 紙の総数
 */
export function totalSheets(mode, pageCount) {
  return mode === 'spread' ? pageCount / 2 : pageCount;
}

/**
 * めくり終えた枚数の上限。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @returns {number} 上限
 */
export function maxTurned(mode, pageCount) {
  return mode === 'spread' ? pageCount / 2 : Math.max(0, pageCount - 1);
}

/**
 * その向きへ、あと何枚めくれるか。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} turned めくり終えた枚数（0 以上 maxTurned 以下）
 * @param {1 | -1} direction 進むとき +1、戻るとき -1
 * @returns {number} めくれる枚数（0以上）
 */
export function turnableSheets(mode, pageCount, turned, direction) {
  return direction > 0 ? maxTurned(mode, pageCount) - turned : turned;
}

/**
 * その枚数をめくって開いたときに、読んでいるページ。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} turned めくり終えた枚数（0 以上 maxTurned 以下）
 * @returns {number} ページ番号
 */
export function pageOfTurned(mode, turned) {
  if (mode !== 'spread') {
    return turned + 1;
  }
  // 表紙の裏の見開き（右が 0）では、1ページ目を読んでいることにする
  return turned === 0 ? 1 : 2 * turned;
}

/**
 * 紙の表と裏のページ。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} sheet 紙の番号
 * @returns {SheetFaces} 表と裏
 */
export function sheetFaces(mode, sheet) {
  return mode === 'spread'
    ? { front: 2 * sheet + 1, back: 2 * sheet + 2 }
    : { front: sheet + 1, back: null };
}

/**
 * 紙 first 以上 end 未満をまとめた束の、表と裏のページ。
 * 表は最初の紙の表、裏は最後の紙の裏になる。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} first 束の最初の紙の番号
 * @param {number} end 束の最後の紙の次の番号（first より大きい）
 * @returns {SheetFaces} 表と裏
 */
export function bundleFaces(mode, first, end) {
  return { front: sheetFaces(mode, first).front, back: sheetFaces(mode, end - 1).back };
}

/**
 * 紙 first 以上 end 未満が宙に浮いているときの、下に見えているページと、左右に積まれた枚数。
 * めくっていないときは、first と end の両方にめくり終えた枚数を渡す。
 * 片面でも、右には読み終えた枚数を返す。片面で右の厚みを見せるかは、描く側が決める。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} first 浮いている最初の紙の番号
 * @param {number} end 浮いている最後の紙の次の番号
 * @returns {OpenSheets} 見えているページと枚数
 */
export function openSheets(mode, pageCount, first, end) {
  const left = totalSheets(mode, pageCount) - end;
  if (mode !== 'spread') {
    return { pages: { single: end + 1 }, stacks: { left, right: first } };
  }
  return {
    pages: { right: spreadOf(2 * first).right, left: spreadOf(2 * end).left },
    stacks: { left, right: first },
  };
}
