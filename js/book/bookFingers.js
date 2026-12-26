/**
 * @file 挟んだ指のページを持ち、本数と重なりの決まりを守る。
 */

import { feel } from '../core/feel.js';
import { turnedSheets } from './sheetOrder.js';

/** @typedef {import('./bookState.js').BookState} BookState */
/** @typedef {import('./sheetOrder.js').SheetMode} SheetMode */

/**
 * いま開いているページに指を挟めるか。
 * 'none' は本が閉じているか、いま開いている所にもう指がある。'full' は本数の上限に達している。'free' は挟める。
 * @typedef {'none' | 'full' | 'free'} FingerRoom
 */

/**
 * 挟んだ指の状態と、その操作の口。操作は描画を呼ばない。描き直しは呼び出し側が依頼する。
 * 指はページ番号で持つので、紙の見せ方が変わっても残る。本と組で作り、別の本には持ち越さない。
 * 「いま開いている所の指」は turnedSheets(mode, 指のページ) === book.turned(mode) の指を言う
 * （右の文と左の絵のどちらのページの指でも、その開きに挟まっている。見せ方によらない）。
 * @typedef {object} BookFingers
 * @property {ReadonlyArray<number>} pages 挟んだページの番号（挟んだ順。凍結した写し）
 * @property {(mode: SheetMode) => FingerRoom} room いま開いているページに挟めるかを返す
 * @property {(mode: SheetMode) => boolean} insert いま読んでいるページに指を挟む
 * @property {(page: number) => boolean} remove 指定のページの指を抜く
 * @property {() => void} clear 指をすべて抜く
 */

/**
 * 指を1本も挟んでいない状態を作る。
 * @param {BookState} book 指を挟む本の状態（読むだけで変えない）
 * @returns {BookFingers} 新しい状態
 */
export function createBookFingers(book) {
  /** @type {number[]} 挟んだページの番号（挟んだ順） */
  let pages = [];

  /**
   * いま開いているページに指を挟めるか。本が閉じているかは book.closed だけで決める。
   * 'none' を 'full' より先に見る。
   * @param {SheetMode} mode 紙の見せ方
   * @returns {FingerRoom} 挟めるか
   */
  function room(mode) {
    if (book.closed !== null) return 'none';
    const turned = book.turned(mode);
    if (pages.some((page) => turnedSheets(mode, page) === turned)) return 'none';
    return pages.length >= feel.fingerMax ? 'full' : 'free';
  }

  return {
    /**
     * 挟んだページの番号。
     * @returns {ReadonlyArray<number>} 挟んだ順に並ぶ、凍結した写し
     */
    get pages() {
      return Object.freeze([...pages]);
    },

    room,

    /**
     * いま読んでいるページ（book.current）に指を挟む。
     * @param {SheetMode} mode 紙の見せ方
     * @returns {boolean} room が 'free' で、挟んだら true
     */
    insert(mode) {
      if (room(mode) !== 'free') return false;
      pages.push(book.current);
      return true;
    },

    /**
     * 指定のページの指を抜く。
     * @param {number} page 指を挟んだページの番号
     * @returns {boolean} 抜いたら true（そのページに指がなければ false）
     */
    remove(page) {
      const index = pages.indexOf(page);
      if (index < 0) return false;
      pages.splice(index, 1);
      return true;
    },

    /**
     * 指をすべて抜く。
     * @returns {void}
     */
    clear() {
      pages = [];
    },
  };
}
