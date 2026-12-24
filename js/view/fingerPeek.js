/**
 * @file 覗いている指のページと、持ち上がった割合を持つ。
 */

import { feel } from '../core/feel.js';

/**
 * 覗いている状態。
 * @typedef {object} ActivePeek
 * @property {number} page 覗いている指のページの番号
 * @property {number} amount 持ち上がった割合（0〜1。動きはなめらかにした後の値）
 */

/**
 * 覗きの状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js（step と、動きを終わらせる所）だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばない。描き直しは呼び出し側が依頼する。
 * @typedef {object} FingerPeek
 * @property {Readonly<ActivePeek> | null} active いまの写し（読み取り専用。覗いていなければ null）
 * @property {(page: number) => void} open 覗き始める
 * @property {() => void} close 閉じ始める
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 動きをその場で行き先にする（何かを終わらせたら true）
 * @property {() => boolean} reset 動かさずに、すぐなくす（覗いていたら true）
 */

/**
 * 覗きの状態を作る。
 * @returns {FingerPeek} 覗いていない状態
 */
export function createFingerPeek() {
  /** @type {ActivePeek | null} 覗いている状態 */
  let peek = null;
  /** @type {{ from: number, to: 0 | 1, elapsed: number } | null} 進んでいる動き（peek があって null なら、覗いたまま） */
  let motion = null;

  /**
   * 動きの行き先に着いた状態にする。行き先が 0 なら、覗いていない状態にする。
   * @returns {void}
   */
  function arrive() {
    peek.amount = motion.to;
    if (motion.to === 0) {
      peek = null;
    }
    motion = null;
  }

  /**
   * いまの割合から、行き先へ動き始める。行き先にいるときは、すぐ着いた状態にする。
   * @param {0 | 1} to 行き先の割合。peek があるときに呼ぶ
   * @returns {void}
   */
  function toward(to) {
    motion = { from: peek.amount, to, elapsed: 0 };
    if (peek.amount === to) {
      arrive();
    }
  }

  return {
    /**
     * 覗いている状態の、いまの写し。
     * @returns {Readonly<ActivePeek> | null} 覗いていなければ null
     */
    get active() {
      return peek === null ? null : Object.freeze({ ...peek });
    },

    /**
     * 割合 1 へ向けて動き始める。同じページを閉じている途中なら、いまの割合から開き直す。
     * ほかのページを覗いていたときは、割合 0 から始める。
     * @param {number} page 覗く指のページの番号
     * @returns {void}
     */
    open(page) {
      if (peek?.page !== page) {
        peek = { page, amount: 0 };
      }
      toward(1);
    },

    /**
     * いまの割合から 0 へ向けて動き始める。覗いていなければ何もしない。
     * @returns {void}
     */
    close() {
      if (peek !== null) {
        toward(0);
      }
    },

    /**
     * 動きを進める。1回の開閉は、どの割合から始めても feel.fingerPeekTime 秒で、なめらかに動いて行き先に着く。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。行き先に着いたときと、動いていない間は false
     */
    advance(dt) {
      if (motion === null) {
        return false;
      }
      motion.elapsed += dt;
      const u = motion.elapsed / feel.fingerPeekTime;
      if (u >= 1) {
        arrive();
        return false;
      }
      peek.amount = motion.from + (motion.to - motion.from) * u * u * (3 - 2 * u);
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
     * 動かさずに、すぐ覗いていない状態にする。
     * @returns {boolean} 覗いていたら true
     */
    reset() {
      const peeking = peek !== null;
      peek = null;
      motion = null;
      return peeking;
    },
  };
}
