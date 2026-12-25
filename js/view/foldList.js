/**
 * @file 折り目の一覧の開閉と送り（開いた度合い、送った距離、閉じる途中か）と、その動きを持つ。
 */

import { feel } from '../core/feel.js';

/**
 * 開いている（開く途中と閉じる途中を含む）一覧。
 * @typedef {object} ActiveList
 * @property {ReadonlyArray<number>} pages 折ったページの並び（開いたときのもの）
 * @property {number} scroll 送った距離（px。0 が先頭の行を右の端に置いた所）
 * @property {number} amount 開いた度合い（0〜1。動きはなめらかにした後の値）
 * @property {boolean} closing 閉じる途中なら true（描くだけで、触れた所としては答えない）
 */

/**
 * いま進んでいる動き。行き先は、閉じる途中なら 0、ほかは 1。
 * @typedef {object} ListMotion
 * @property {number} from 動き始めの度合い
 * @property {number} to 行き先の度合い（0 か 1）
 * @property {number} elapsed 経った秒数
 */

/**
 * 一覧の状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js（step と、動きを終わらせる所）だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばない。描き直しは呼び出し側が依頼する。
 * @typedef {object} FoldList
 * @property {Readonly<ActiveList> | null} active いまの写し（読み取り専用。一覧がなければ null）
 * @property {(pages: ReadonlyArray<number>) => void} open 開き始める
 * @property {() => void} close 閉じ始める
 * @property {(value: number) => void} scrollTo 送った距離を変える
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 動きをその場で行き先にする（何かを終わらせたら true）
 * @property {() => boolean} reset 動かさずに、すぐなくす（一覧があったら true）
 */

/**
 * 一覧の状態を作る。
 * @returns {FoldList} 一覧がない状態
 */
export function createFoldList() {
  /** @type {ActiveList | null} いまの一覧 */
  let list = null;
  /** @type {ListMotion | null} 進んでいる動き（list があって null なら、開ききって止まっている） */
  let motion = null;

  /**
   * 動きの行き先に着いた状態にする。行き先が 0 なら、一覧をなくす。
   * @returns {void}
   */
  function arrive() {
    list.amount = motion.to;
    if (motion.to === 0) {
      list = null;
    }
    motion = null;
  }

  /**
   * いまの度合いから、行き先へ動き始める。行き先にいるときは、すぐ着いた状態にする。
   * @param {0 | 1} to 行き先の度合い。list があるときに呼ぶ
   * @returns {void}
   */
  function toward(to) {
    list.closing = to === 0;
    motion = { from: list.amount, to, elapsed: 0 };
    if (list.amount === to) {
      arrive();
    }
  }

  return {
    /**
     * 一覧の、いまの写し。
     * @returns {Readonly<ActiveList> | null} 一覧がなければ null
     */
    get active() {
      return list === null ? null : Object.freeze({ ...list });
    },

    /**
     * 度合い 1 へ向けて開き始める。送った距離は 0 にする。閉じる途中なら、いまの度合いから開き直す。
     * 並びは写しを持ち、開いている間に折り目が変わっても変えない。
     * @param {ReadonlyArray<number>} pages 折ったページの並び（book/bookFolds.js の pages）
     * @returns {void}
     */
    open(pages) {
      list = { pages: Object.freeze([...pages]), scroll: 0, amount: list?.amount ?? 0, closing: false };
      toward(1);
    },

    /**
     * いまの度合いから 0 へ向けて閉じ始める。一覧がないときと、閉じる途中は何もしない。
     * @returns {void}
     */
    close() {
      if (list !== null && !list.closing) {
        toward(0);
      }
    },

    /**
     * 送った距離を変える。一覧がないときと、閉じる途中は何もしない。
     * 範囲はここでは調べないので、view/foldListPlace.js の clampListScroll で丸めた値を渡す。
     * @param {number} value 送った距離（px）
     * @returns {void}
     */
    scrollTo(value) {
      if (list !== null && !list.closing) {
        list.scroll = value;
      }
    },

    /**
     * 動きを進める。1回の開閉は、どの度合いから始めても feel.listTime 秒で、なめらかに動いて行き先に着く。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。行き先に着いたときと、動いていない間は false
     */
    advance(dt) {
      if (motion === null) {
        return false;
      }
      motion.elapsed += dt;
      const u = motion.elapsed / feel.listTime;
      if (u >= 1) {
        arrive();
        return false;
      }
      list.amount = motion.from + (motion.to - motion.from) * u * u * (3 - 2 * u);
      return true;
    },

    /**
     * 動きの途中なら、その場で行き先にする。
     * @returns {boolean} 動きを終わらせたら true
     */
    finish() {
      if (motion === null) {
        return false;
      }
      arrive();
      return true;
    },

    /**
     * 動かさずに、すぐ一覧をなくす。
     * @returns {boolean} 一覧があったら true
     */
    reset() {
      const shown = list !== null;
      list = null;
      motion = null;
      return shown;
    },
  };
}
