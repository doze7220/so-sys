/**
 * @file 本を読んでいる状態（いま読んでいるページ、本の開閉、次に表紙をめくると開くページ）を持ち、移動の規則を守る。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import {
  backCover, backTurned, FRONT_COVER, FRONT_TURNED, pageOfTurned, stepTurned, turnedSheets,
} from './sheetOrder.js';
import { firstPage } from '../data/bookPages.js';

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
 * @property {number} resume 次に表紙をめくると開くページ（読み取り専用。開いている間は current と同じ。
 *   閉じている間は、作るときに渡した続きのページ。渡していないときと、一度閉じたあとは、
 *   本の最初に開くページ（data/bookPages.js の firstPage）。ページが1枚もない本では 0）
 * @property {(mode: SheetMode, direction: 1 | -1) => number | null} nextTurned
 *   紙か板を1つめくった先の、めくり終えた枚数を返す（その向きに何もなければ null）
 * @property {(mode: SheetMode) => number} turned いまのめくり終えた枚数を返す（閉じているときは板の外側の値）
 * @property {(n: number) => Readonly<Page>} pageAt n ページ目を返す（表紙と裏表紙の番号は表紙のページ、ほかの範囲の外は見返し）
 * @property {(page: number) => boolean} goTo 指定のページへ動く（閉じていれば開く）
 * @property {(mode: SheetMode, turned: number, page?: number | null) => boolean} turnTo めくり終えた先へ移る
 */

/**
 * 表紙を閉じた状態を作る。表紙をめくると resume のページから読む。
 * ページ番号は1から数える。0 は表紙の裏、pageCount + 1 は裏表紙の裏を表す。
 * 表紙と裏表紙の面の番号は、sheetOrder.js の FRONT_COVER と backCover。
 * @param {Book} book 整えた本（ページ数は偶数。書き換えない）
 * @param {object} [options] 作るときに渡すもの
 * @param {number | null} [options.resume] 続きのページ（最初に表紙をめくったときに開くページ）。
 *   省くか、1〜pageCount の整数でなければ（null を含む）、firstPage(book)
 * @param {() => void} [options.onChange] goTo か turnTo で、読んでいるページか開閉が変わったあとに呼ぶ
 * @returns {BookState} 新しい状態
 */
export function createBookState(book, { resume = null, onChange = () => {} } = {}) {
  const pageCount = book.pages.length;
  let current = pageCount > 0 ? 1 : 0;
  /**
   * @type {number} 閉じている間の、次に表紙をめくると開くページ。current とは別に持つ
   *   （閉じた表紙の current は 1 なので、current からは求められない）
   */
  let closedResume = Number.isInteger(resume) && resume >= 1 && resume <= pageCount ? resume : firstPage(book);
  /** @type {ClosedSide} 閉じている側 */
  let closed = 'front';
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
   * 次に表紙をめくると開くページ。
   * @returns {number} ページ番号（ページが1枚もない本では 0）
   */
  function resumeNow() {
    if (pageCount === 0) return 0;
    return closed === null ? current : closedResume;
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
     * 次に表紙をめくると開くページ。
     * @returns {number} ページ番号（開いている間は current と同じ。ページが1枚もない本では 0）
     */
    get resume() {
      return resumeNow();
    },

    /**
     * いまのめくり終えた枚数。
     * @param {SheetMode} mode 紙の見せ方
     * @returns {number} めくり終えた枚数（閉じた表紙は FRONT_TURNED、閉じた裏表紙は backTurned）
     */
    turned: turnedNow,

    /**
     * いまの状態から、紙か板を1つめくった先の、めくり終えた枚数。状態は変えない。
     * 閉じた表紙から進むときは、resume のページを開く所まで（表紙の板と、間の紙が一緒にめくれる）。
     * めくる側と、先に画像を作る側が同じ先を見るように、いまの状態の「1つ先」はここで尋ねる。
     * @param {SheetMode} mode 紙の見せ方
     * @param {1 | -1} direction 進むとき +1、戻るとき -1
     * @returns {number | null} めくった先の枚数（その向きに何もなければ null）
     */
    nextTurned(mode, direction) {
      if (closed === 'front' && direction > 0 && pageCount > 0) {
        return turnedSheets(mode, resumeNow());
      }
      return stepTurned(mode, pageCount, turnedNow(mode), direction);
    },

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
      const changed = opened || moved;
      if (changed) onChange();
      return changed;
    },

    /**
     * めくり終えた先へ移る。FRONT_TURNED なら表紙を閉じ、backTurned なら裏表紙を閉じ、ほかは開く。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} turned めくり終えた枚数（FRONT_TURNED 以上 backTurned 以下。
     *   sheetOrder.js の stepTurned が返す値など）
     * @param {number | null} [page] 移った先で読むページ（1〜pageCount の整数。決めないときは null）。
     *   開いた先で、その枚数で開けているページのときだけ使う。ほかは枚数から決める
     *   （右と左のページは同じ枚数なので、枚数だけでは決まらない指定のページを、読んでいるページとして残す）
     * @returns {boolean} いま読んでいるページか開閉が変わったら true
     */
    turnTo(mode, turned, page = null) {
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
        next = page !== null && turnedSheets(mode, page) === turned
          ? page
          : pageOfTurned(mode, turned);
      }
      // 閉じたら、次に表紙をめくると最初に開くページから読む
      if (closed !== null) closedResume = firstPage(book);
      const moved = setCurrent(next);
      const changed = closed !== before || moved;
      if (changed) onChange();
      return changed;
    },
  };
}
