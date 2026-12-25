/**
 * @file 説明のメモの出入り（出た度合い）と、その動きを持つ。
 */

import { feel } from '../core/feel.js';

/**
 * 出ている（出る途中と戻る途中を含む）メモ。
 * @typedef {object} ActiveNote
 * @property {number} amount 出た度合い（0 が画面の外、1 が出きった所。動きはなめらかにした後の値）
 */

/**
 * いま進んでいる動き。
 * @typedef {object} NoteMotion
 * @property {number} from 動き始めの度合い
 * @property {0 | 1} to 行き先の度合い
 * @property {number} elapsed 経った秒数
 */

/**
 * メモの状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js（step と、本を置き換える所）だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばない。描き直しは呼び出し側が依頼する。
 * 本の操作と関わらないので、動きをその場で終わらせる口（finish）は持たない。
 * @typedef {object} FoldNote
 * @property {Readonly<ActiveNote> | null} active いまの写し（読み取り専用。メモがなければ null）
 * @property {() => void} open 出し始める
 * @property {() => void} close 戻し始める
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} reset 動かさずに、すぐなくす（メモがあったら true）
 */

/**
 * メモの状態を作る。
 * @returns {FoldNote} メモがない状態
 */
export function createFoldNote() {
  /** @type {number | null} 出た度合い（メモがなければ null） */
  let amount = null;
  /** @type {NoteMotion | null} 進んでいる動き（amount があって null なら、出きって止まっている） */
  let motion = null;

  /**
   * 動きの行き先に着いた状態にする。行き先が 0 なら、メモをなくす。
   * @returns {void}
   */
  function arrive() {
    amount = motion.to === 0 ? null : motion.to;
    motion = null;
  }

  /**
   * いまの度合いから、行き先へ動き始める。行き先にいるときは、すぐ着いた状態にする。
   * @param {0 | 1} to 行き先の度合い。amount が null でないときに呼ぶ
   * @returns {void}
   */
  function toward(to) {
    motion = { from: amount, to, elapsed: 0 };
    if (amount === to) {
      arrive();
    }
  }

  return {
    /**
     * メモの、いまの写し。
     * @returns {Readonly<ActiveNote> | null} メモがなければ null
     */
    get active() {
      return amount === null ? null : Object.freeze({ amount });
    },

    /**
     * 度合い 1 へ向けて出し始める。戻る途中なら、いまの度合いから出し直す。
     * @returns {void}
     */
    open() {
      amount ??= 0;
      toward(1);
    },

    /**
     * いまの度合いから 0 へ向けて戻し始める。メモがないときと、戻る途中は何もしない。
     * @returns {void}
     */
    close() {
      if (amount !== null && motion?.to !== 0) {
        toward(0);
      }
    },

    /**
     * 動きを進める。出入りは、どの度合いから始めても feel.noteTime 秒で、なめらかに動いて行き先に着く。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。行き先に着いたときと、動いていない間は false
     */
    advance(dt) {
      if (motion === null) {
        return false;
      }
      motion.elapsed += dt;
      const u = motion.elapsed / feel.noteTime;
      if (u >= 1) {
        arrive();
        return false;
      }
      amount = motion.from + (motion.to - motion.from) * u * u * (3 - 2 * u);
      return true;
    },

    /**
     * 動かさずに、すぐメモをなくす。
     * @returns {boolean} メモがあったら true
     */
    reset() {
      const shown = amount !== null;
      amount = null;
      motion = null;
      return shown;
    },
  };
}
