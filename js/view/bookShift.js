/**
 * @file 片面表示で本を左右にずらしている状態と、その動きを持つ。
 */

import { feel } from '../core/feel.js';

/**
 * ずらす向き。'ahead' は残りを見る（本は右へ動く）。'behind' は読み終えた側を見る（本は左へ動く）。
 * @typedef {'ahead' | 'behind'} ShiftSide
 */

/**
 * 本をずらしている状態。
 * @typedef {object} ActiveShift
 * @property {ShiftSide} side ずらす向き
 * @property {number} distance ずらしきったときに動かす幅（CSS ピクセル）。開いたときに決め、閉じきるまで変えない
 * @property {number} amount ずらした割合（0〜1。動きはなめらかにした後の値）
 */

/**
 * いま進んでいる動き。
 * @typedef {object} ShiftMotion
 * @property {number} from 動き始めの割合
 * @property {number} to 行き先の割合（0 か 1）
 * @property {number} elapsed 経った秒数
 */

/**
 * ずらしの状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js（step と、動きを終わらせる所）だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばない。描き直しは呼び出し側が依頼する。
 * @typedef {object} BookShift
 * @property {Readonly<ActiveShift> | null} active いまの写し（読み取り専用。ずらしていなければ null）
 * @property {(side: ShiftSide, distance: number) => void} open ずらし始める
 * @property {() => void} close 元の位置へ戻し始める
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 動きをその場で行き先にする（何かを終わらせたら true）
 * @property {() => boolean} reset 動かさずに、すぐ元の位置にする（ずれていたら true）
 */

/**
 * 本のずらしの状態を作る。
 * @returns {BookShift} ずらしていない状態
 */
export function createBookShift() {
  /** @type {ActiveShift | null} ずらしている状態 */
  let shift = null;
  /** @type {ShiftMotion | null} 進んでいる動き（shift があって null なら、ずれたまま止まっている） */
  let motion = null;

  /**
   * いまの割合から、行き先へ動き始める。行き先にいるときは動かず、0 にいれば閉じきった状態にする。
   * @param {number} to 行き先の割合（0 か 1）。shift があるときに呼ぶ
   * @returns {void}
   */
  function toward(to) {
    motion = { from: shift.amount, to, elapsed: 0 };
    if (shift.amount === to) {
      arrive();
    }
  }

  /**
   * 動きの行き先に着いた状態にする。行き先が 0 なら、ずらしていない状態にする。
   * @returns {void}
   */
  function arrive() {
    shift.amount = motion.to;
    if (motion.to === 0) {
      shift = null;
    }
    motion = null;
  }

  return {
    /**
     * ずらしている状態の、いまの写し。
     * @returns {Readonly<ActiveShift> | null} ずらしていなければ null
     */
    get active() {
      return shift === null ? null : Object.freeze({ ...shift });
    },

    /**
     * 割合 1 へ向けて動き始める。閉じている途中なら、いまの割合と幅のまま開き直す（distance は使わない）。
     * 反対の向きにずれている間は何もしない（本の位置が飛ばないように、閉じきってから開く）。
     * @param {ShiftSide} side ずらす向き
     * @param {number} distance 動かす幅（CSS ピクセル。view/bookPose.js の peekDistance で求める）
     * @returns {void}
     */
    open(side, distance) {
      if (shift !== null && shift.side !== side) {
        return;
      }
      shift ??= { side, distance, amount: 0 };
      toward(1);
    },

    /**
     * いまの割合から 0 へ向けて動き始める。ずらしていなければ何もしない。
     * @returns {void}
     */
    close() {
      if (shift !== null) {
        toward(0);
      }
    },

    /**
     * 動きを進める。1回の開閉は、どの割合から始めても feel.peekTime 秒で、なめらかに動いて行き先に着く。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。行き先に着いたときと、動いていない間は false
     */
    advance(dt) {
      if (motion === null) {
        return false;
      }
      motion.elapsed += dt;
      const u = motion.elapsed / feel.peekTime;
      if (u >= 1) {
        arrive();
        return false;
      }
      shift.amount = motion.from + (motion.to - motion.from) * u * u * (3 - 2 * u);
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
     * 動かさずに、すぐずらしていない状態にする。
     * @returns {boolean} ずれていたら true
     */
    reset() {
      const shifted = shift !== null;
      shift = null;
      motion = null;
      return shifted;
    },
  };
}
