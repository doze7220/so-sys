/**
 * @file 本を読んでいる状態（いま読んでいるページと、本の開閉）を持ち、移動の規則を守る。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import {
  backCover, backTurned, FRONT_COVER, FRONT_TURNED, maxTurned, pageOfTurned, turnedSheets,
} from './sheetOrder.js';

/** @typedef {import('../data/bookFormat.js').Book} Book */
/** @typedef {import('../data/bookFormat.js').Page} Page */
/** @typedef {import('./sheetOrder.js').SheetMode} SheetMode */

/**
 * 表紙の裏と裏表紙の裏として返すページ。
 * @type {Readonly<Page>}
 */
const ENDPAPER_PAGE = Object.freeze({ type: PAGE_KIND.ENDPAPER });

/**
 * 閉じている側。'front' は表紙を閉じている、'back' は裏表紙を閉じている、null は開いている。
 * @typedef {'front' | 'back' | null} ClosedSide
 */

/**
 * 本を読んでいる状態と、その操作の口。
 * 移動の操作は描画を呼ばない。描き直しは、true を受け取った呼び出し側が依頼する。
 * 本が開いているかどうかは closed だけで判断し、ほかで決めない（current やめくり終えた枚数から推し量らない）。
 * @typedef {object} BookState
 * @property {number} current いま読んでいるページ（読み取り専用。ページが1枚もない本では 0）
 * @property {number} pageCount 本のページ数（読み取り専用。必ず偶数）
 * @property {ClosedSide} closed 閉じている側（読み取り専用。開いていれば null）
 * @property {(mode: SheetMode) => number} turned いまのめくり終えた枚数を返す（閉じているときは板の外側の値）
 * @property {(n: number) => Readonly<Page>} pageAt n ページ目を返す（表紙と裏表紙の番号は表紙のページ、ほかの範囲の外は見返し）
 * @property {(page: number) => boolean} goTo 指定のページへ動く（閉じていれば開く）
 * @property {(mode: SheetMode, turned: number) => boolean} turnTo めくり終えた先へ移る
 * @property {(mode: SheetMode, delta: number) => number | null} pageAfterTurn 紙を何枚かめくった先のページを返す（本の端より先なら null）
 */

/**
 * 本を1ページ目から読み始める状態を作る。ページが1枚もない本は、表紙を閉じた状態で始める。
 * ページ番号は1から数える。0 は表紙の裏、pageCount + 1 は裏表紙の裏を表す。
 * 表紙と裏表紙の面の番号は、sheetOrder.js の FRONT_COVER と backCover。
 * @param {Book} book 整えた本（ページ数は偶数。書き換えない）
 * @returns {BookState} 新しい状態
 */
export function createBookState(book) {
  const pageCount = book.pages.length;
  let current = pageCount > 0 ? 1 : 0;
  /** @type {ClosedSide} 閉じている側 */
  let closed = pageCount > 0 ? null : 'front';
  /** @type {Readonly<Page> | null} 表紙のページ（最初に尋ねられたときに作る） */
  let frontCoverPage = null;
  /** @type {Readonly<Page> | null} 裏表紙のページ（最初に尋ねられたときに作る） */
  let backCoverPage = null;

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

  /**
   * いまのめくり終えた枚数。
   * @param {SheetMode} mode 紙の見せ方
   * @returns {number} 閉じていれば FRONT_TURNED か backTurned、開いていれば current から求めた枚数
   */
  function turnedNow(mode) {
    if (closed === 'front') return FRONT_TURNED;
    if (closed === 'back') return backTurned(mode, pageCount);
    return turnedSheets(mode, current);
  }

  /**
   * 表紙か裏表紙のページを作る。
   * @param {string | null} title 書く題名（書かないときは null）
   * @returns {Readonly<Page>} 凍結したページ
   */
  function coverPage(title) {
    return Object.freeze({ type: PAGE_KIND.COVER, title, leather: book.cover.leather });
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
     * 閉じている側。
     * @returns {ClosedSide} 開いていれば null
     */
    get closed() {
      return closed;
    },

    /**
     * いまのめくり終えた枚数。
     * @param {SheetMode} mode 紙の見せ方
     * @returns {number} めくり終えた枚数（閉じた表紙は FRONT_TURNED、閉じた裏表紙は backTurned）
     */
    turned: turnedNow,

    /**
     * n ページ目。表紙と裏表紙のページは、1度作ったものを返し続ける。
     * @param {number} n ページ番号
     * @returns {Readonly<Page>} そのページ（FRONT_COVER と backCover は表紙のページ、ほかの 1〜pageCount の外は見返し）
     */
    pageAt(n) {
      if (n === FRONT_COVER) {
        frontCoverPage ??= coverPage(book.title);
        return frontCoverPage;
      }
      if (n === backCover(pageCount)) {
        backCoverPage ??= coverPage(null);
        return backCoverPage;
      }
      return n >= 1 && n <= pageCount ? book.pages[n - 1] : ENDPAPER_PAGE;
    },

    /**
     * 紙を何枚かめくった先のページ番号。状態は変えない。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} delta 向き × 枚数（整数。進むときは正、戻るときは負）
     * @returns {number | null} 移る先のページ番号（本の端より先なら null）
     */
    pageAfterTurn(mode, delta) {
      const turned = turnedNow(mode) + delta;
      if (turned < 0 || turned > maxTurned(mode, pageCount)) {
        return null;
      }
      return pageOfTurned(mode, turned);
    },

    /**
     * 指定のページへ動く。範囲の外は 1〜pageCount に丸める。閉じていれば開く。
     * 整数でない値では動かない。ページが1枚もない本でも動かない。
     * @param {number} page 移る先のページ番号
     * @returns {boolean} いま読んでいるページが変わるか、閉じた本が開いたら true、どちらでもなければ false
     */
    goTo(page) {
      if (pageCount === 0 || !Number.isInteger(page)) {
        return false;
      }
      const opened = closed !== null;
      closed = null;
      const moved = setCurrent(Math.min(Math.max(page, 1), pageCount));
      return opened || moved;
    },

    /**
     * めくり終えた先へ移る。FRONT_TURNED なら表紙を閉じ、backTurned なら裏表紙を閉じ、ほかは開く。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} turned めくり終えた枚数（FRONT_TURNED 以上 backTurned 以下。
     *   sheetOrder.js の stepTurned が返す値など）
     * @returns {boolean} いま読んでいるページか開閉が変わったら true
     */
    turnTo(mode, turned) {
      const before = closed;
      let next;
      if (turned === FRONT_TURNED) {
        closed = 'front';
        next = pageCount > 0 ? 1 : 0;
      } else if (turned === backTurned(mode, pageCount)) {
        closed = 'back';
        next = pageCount;
      } else {
        closed = null;
        next = pageOfTurned(mode, turned);
      }
      const moved = setCurrent(next);
      return closed !== before || moved;
    },
  };
}
