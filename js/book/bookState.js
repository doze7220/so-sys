/**
 * @file 本を読んでいる状態（いま読んでいるページ）を持ち、ページの移動の規則を守る。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { spreadOf } from './pageOrder.js';
import { maxTurned, pageOfTurned, turnedSheets } from './sheetOrder.js';

/** @typedef {import('../data/bookFormat.js').Book} Book */
/** @typedef {import('../data/bookFormat.js').Page} Page */
/** @typedef {import('./pageOrder.js').Spread} Spread */
/** @typedef {import('./sheetOrder.js').SheetMode} SheetMode */

/**
 * 表紙の裏と裏表紙の裏として返すページ。
 * @type {Readonly<Page>}
 */
const ENDPAPER_PAGE = Object.freeze({ type: PAGE_KIND.ENDPAPER });

/**
 * 本を読んでいる状態と、その操作の口。
 * 移動の操作は描画を呼ばない。描き直しは、true を受け取った呼び出し側が依頼する。
 * @typedef {object} BookState
 * @property {number} current いま読んでいるページ（読み取り専用。ページが1枚もない本では 0）
 * @property {number} pageCount 本のページ数（読み取り専用。必ず偶数）
 * @property {() => Spread} spread いま読んでいるページを含む見開きを返す
 * @property {(n: number) => Readonly<Page>} pageAt n ページ目を返す（1〜pageCount の外は見返し）
 * @property {(direction: number) => boolean} moveSpread 見開き単位で1つ動く（進むとき +1、戻るとき -1）
 * @property {(direction: number) => boolean} movePage 1ページ動く（進むとき +1、戻るとき -1）
 * @property {(page: number) => boolean} goTo 指定のページへ動く
 * @property {(mode: SheetMode, direction: number) => number | null} pageAfterTurn 紙を1枚めくった先のページを返す（本の端より先なら null）
 */

/**
 * 本を1ページ目から読み始める状態を作る。
 * ページ番号は1から数える。0 は表紙の裏、pageCount + 1 は裏表紙の裏を表す。
 * @param {Book} book 整えた本（ページ数は偶数。書き換えない）
 * @returns {BookState} 新しい状態
 */
export function createBookState(book) {
  const pageCount = book.pages.length;
  let current = pageCount > 0 ? 1 : 0;

  /**
   * いま読んでいるページを置き換える。
   * @param {number} next 移る先のページ番号（範囲内の整数）
   * @returns {boolean} ページが変わったら true
   */
  function setCurrent(next) {
    if (next === current) {
      return false;
    }
    current = next;
    return true;
  }

  return {
    /**
     * いま読んでいるページ。
     * @returns {number} ページ番号（ページが1枚もない本では 0）
     */
    get current() {
      return current;
    },

    /**
     * 本のページ数。
     * @returns {number} ページ数
     */
    get pageCount() {
      return pageCount;
    },

    /**
     * いま読んでいるページを含む見開き。
     * @returns {Spread} 見開き
     */
    spread() {
      return spreadOf(current);
    },

    /**
     * n ページ目。
     * @param {number} n ページ番号
     * @returns {Readonly<Page>} そのページ（1〜pageCount の外は見返し）
     */
    pageAt(n) {
      return n >= 1 && n <= pageCount ? book.pages[n - 1] : ENDPAPER_PAGE;
    },

    /**
     * 紙を1枚めくった先のページ番号。状態は変えない。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} direction 進むとき +1、戻るとき -1
     * @returns {number | null} 移る先のページ番号（本の端より先なら null）
     */
    pageAfterTurn(mode, direction) {
      const turned = turnedSheets(mode, current) + direction;
      if (turned < 0 || turned > maxTurned(mode, pageCount)) {
        return null;
      }
      return pageOfTurned(mode, turned);
    },

    /**
     * 見開き単位で1つ動く。本の端より先へは動かない。
     * @param {number} direction 進むとき +1、戻るとき -1
     * @returns {boolean} いま読んでいるページが変わったら true、変わらなければ false
     */
    moveSpread(direction) {
      if (pageCount === 0) {
        return false;
      }
      const next = spreadOf(current).right + 2 * direction;
      if (next < 0 || next > pageCount) {
        return false;
      }
      // 表紙の裏の見開き（右が 0）へ戻るときは、1ページ目を読んでいることにする
      return setCurrent(next === 0 ? 1 : next);
    },

    /**
     * 1ページ動く。本の端より先へは動かない。
     * @param {number} direction 進むとき +1、戻るとき -1
     * @returns {boolean} いま読んでいるページが変わったら true、変わらなければ false
     */
    movePage(direction) {
      const next = current + direction;
      if (next < 1 || next > pageCount) {
        return false;
      }
      return setCurrent(next);
    },

    /**
     * 指定のページへ動く。範囲の外は 1〜pageCount に丸める。
     * 整数でない値では動かない。ページが1枚もない本でも動かない。
     * @param {number} page 移る先のページ番号
     * @returns {boolean} いま読んでいるページが変わったら true、変わらなければ false
     */
    goTo(page) {
      if (pageCount === 0 || !Number.isInteger(page)) {
        return false;
      }
      return setCurrent(Math.min(Math.max(page, 1), pageCount));
    },
  };
}
