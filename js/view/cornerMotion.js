/**
 * @file 動いている途中の角（どのページの角が、どこまで折れているか）と、その動きを持つ。
 */

import { feel } from '../core/feel.js';

/**
 * 動いている角。
 * @typedef {object} ActiveCorner
 * @property {number} page 折った（折る）ページの番号
 * @property {number} amount 折れた度合い（0 が平ら、1 が折れきり。動きはなめらかにした後の値）
 */

/**
 * いま進んでいる動き。
 * @typedef {object} CornerStroke
 * @property {number} from 動き始めの度合い
 * @property {number} to 行き先の度合い
 * @property {number} elapsed 経った秒数
 * @property {boolean} settling 着いたら角をなくすなら true（false は、着いた姿勢で止まる）
 */

/**
 * 角の動きの状態と、その操作の口。持つ角は1つだけ。
 * 折り目の有無は book/bookFolds.js が持ち、触れて離した瞬間に変わる。ここは残りの動きだけを見せる。
 * 動かすのは操作の受け取り（input/）と main.js（step と、動きを終わらせる所）だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばない。描き直しは呼び出し側が依頼する。
 * @typedef {object} CornerMotion
 * @property {Readonly<ActiveCorner> | null} active いまの写し（読み取り専用。動かしている角がなければ null）
 * @property {(page: number, from: number, to: number) => void} lift 押している間の持ち上がりを始める
 * @property {(page: number, to: 0 | 1) => void} settle 折れきりか平らへ動かし始める
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 動きをその場で行き先にする（何かを終わらせたら true）
 * @property {() => boolean} reset 動かさずに、すぐなくす（角があったら true）
 */

/**
 * 角の動きの状態を作る。
 * @returns {CornerMotion} 角を動かしていない状態
 */
export function createCornerMotion() {
  /** @type {ActiveCorner | null} 動かしている角 */
  let corner = null;
  /** @type {CornerStroke | null} 進んでいる動き（corner があって null なら、持ち上げた姿勢で止まっている） */
  let motion = null;

  /**
   * 動きの行き先に着いた状態にする。戻し・折りの動き（settling）なら、角をなくす。
   * @returns {void}
   */
  function arrive() {
    corner.amount = motion.to;
    if (motion.settling) {
      corner = null;
    }
    motion = null;
  }

  /**
   * いまの度合いから、行き先へ動き始める。行き先にいるときは、すぐ着いた状態にする。
   * @param {number} to 行き先の度合い。corner があるときに呼ぶ
   * @param {boolean} settling 着いたら角をなくすなら true
   * @returns {void}
   */
  function toward(to, settling) {
    motion = { from: corner.amount, to, elapsed: 0, settling };
    if (corner.amount === to) {
      arrive();
    }
  }

  return {
    /**
     * 動かしている角の、いまの写し。
     * @returns {Readonly<ActiveCorner> | null} 動かしている角がなければ null
     */
    get active() {
      return corner === null ? null : Object.freeze({ ...corner });
    },

    /**
     * from から to へ動き始める。着いたら、その姿勢で止まる（角は残る）。
     * 前に動かしていた角は、どのページでも置き換える。
     * @param {number} page 折った（折る）ページの番号
     * @param {number} from 動き始めの度合い（0〜1）
     * @param {number} to 行き先の度合い（0〜1）
     * @returns {void}
     */
    lift(page, from, to) {
      corner = { page, amount: from };
      toward(to, false);
    },

    /**
     * いまの度合いから、折れきりか平らへ動き始める。着いたら角をなくす。
     * 同じページの角を動かしていなければ、行き先の反対（1 - to）から始める。
     * @param {number} page 折った（折る）ページの番号
     * @param {0 | 1} to 行き先の度合い（1 が折れきり、0 が平ら）
     * @returns {void}
     */
    settle(page, to) {
      if (corner?.page !== page) {
        corner = { page, amount: 1 - to };
      }
      toward(to, true);
    },

    /**
     * 動きを進める。持ち上がりは feel.foldHold 秒、折る・戻すは feel.foldTime 秒で、
     * どの度合いから始めても、なめらかに動いて行き先に着く。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。行き先に着いたときと、動いていない間は false
     */
    advance(dt) {
      if (motion === null) {
        return false;
      }
      motion.elapsed += dt;
      const u = motion.elapsed / (motion.settling ? feel.foldTime : feel.foldHold);
      if (u >= 1) {
        arrive();
        return false;
      }
      corner.amount = motion.from + (motion.to - motion.from) * u * u * (3 - 2 * u);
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
     * 動かさずに、すぐ角をなくす。
     * @returns {boolean} 角があったら true
     */
    reset() {
      const moving = corner !== null;
      corner = null;
      motion = null;
      return moving;
    },
  };
}
