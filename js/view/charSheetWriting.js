/**
 * @file キャラクターシートか相手のメモの数字の、書いている途中の進み具合と、見せるのを待っている本の書き直しを持つ。
 */

import { feel } from '../core/feel.js';

/** @typedef {Readonly<import('../book/charSheet.js').CharSheetRow>} Row */

/**
 * 描く側が読む写し（CharSheetScene の held と writing）。
 * @typedef {object} ActiveCharSheetWriting
 * @property {ReadonlyArray<Row>} held 書き直しを見せるのを待っている欄の、書き直す前の行
 * @property {ReadonlyArray<Readonly<{ name: string, progress: number }>>} writing 書いている途中の欄の名前と、
 *   書いた割合（0〜1）
 */

/**
 * 書き直しを見せる状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js だけで、描画は active の写しを読むだけとする。
 * 操作は描画を呼ばず、時間も待たない。描き直しは呼び出し側が依頼する。
 * 数字の状態（book/charSheet.js）は、見せる前にもう変わっている。ここは見せ方だけを持つ。
 * @typedef {object} CharSheetWriting
 * @property {Readonly<ActiveCharSheetWriting>} active いまの写し
 * @property {(rows: ReadonlyArray<Row>) => void} hold 本が書き直した欄の、書き直す前の行を覚える
 *   （CharSheet.choose が返した並び。前に待っていたものは、見せずに捨てる）
 * @property {(name: string) => void} start その欄の数字を、書く動きで見せ始める。欄の待ちはやめる
 * @property {(name: string) => void} release その欄の数字を、動きなしですぐ見せる。欄の待ちはやめる
 * @property {() => boolean} play 待っている欄を、すべて書く動きにする（始めたものがあれば true）
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => void} reset 待っているものも、書いている途中のものもなくす
 */

/**
 * 書き直しを見せる状態を作る。
 * @returns {CharSheetWriting} 何も待たず、何も書いていない状態
 */
export function createCharSheetWriting() {
  /** @type {Map<string, Row>} 待っている欄の名前と、書き直す前の行 */
  const held = new Map();
  /** @type {Map<string, number>} 書いている途中の欄の名前と、書き始めてから経った秒数 */
  const writing = new Map();

  /**
   * 欄を、書き始めの状態にする。書く秒数が 0 なら、動かさずに書き終える。
   * @param {string} name 欄の名前
   * @returns {void}
   */
  function start(name) {
    held.delete(name);
    if (feel.charSheetWrite > 0) writing.set(name, 0);
    else writing.delete(name);
  }

  return {
    /**
     * いまの写し。
     * @returns {Readonly<ActiveCharSheetWriting>} 凍結した値
     */
    get active() {
      const seconds = feel.charSheetWrite;
      return Object.freeze({
        held: Object.freeze([...held.values()]),
        writing: Object.freeze([...writing].map(([name, elapsed]) => Object.freeze({
          name,
          progress: seconds > 0 ? Math.min(1, elapsed / seconds) : 1,
        }))),
      });
    },

    /**
     * 書き直す前の行を覚える。待たせる欄が書いている途中なら、その動きはやめる。
     * @param {ReadonlyArray<Row>} rows 書き直す前の行（空なら、待っていたものを捨てるだけ）
     * @returns {void}
     */
    hold(rows) {
      held.clear();
      for (const row of rows) {
        held.set(row.name, row);
        writing.delete(row.name);
      }
    },

    start,

    /**
     * 欄の待ちと、書いている途中の動きをやめる。
     * @param {string} name 欄の名前
     * @returns {void}
     */
    release(name) {
      held.delete(name);
      writing.delete(name);
    },

    /**
     * 待っている欄を、書く動きにする。
     * @returns {boolean} 待っている欄があれば true（書く秒数が 0 でも true）
     */
    play() {
      if (held.size === 0) return false;
      for (const name of [...held.keys()]) start(name);
      return true;
    },

    /**
     * 動きを進める。feel.charSheetWrite 秒たった欄は、書き終える。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ書いている欄があれば true
     */
    advance(dt) {
      for (const [name, elapsed] of writing) {
        const next = elapsed + dt;
        if (next < feel.charSheetWrite) writing.set(name, next);
        else writing.delete(name);
      }
      return writing.size > 0;
    },

    /**
     * 何も待たず、何も書いていない状態に戻す。
     * @returns {void}
     */
    reset() {
      held.clear();
      writing.clear();
    },
  };
}
