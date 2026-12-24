/**
 * @file めくっている途中の紙と、その進み具合を持ち、倒れきったらページを移す。
 */

import { feel } from '../core/feel.js';
import { turnedSheets } from './sheetOrder.js';

/** @typedef {import('./bookState.js').BookState} BookState */
/** @typedef {import('./sheetOrder.js').SheetMode} SheetMode */

/**
 * 宙に浮いている紙と、その進み具合。
 * 紙 first 以上 end 未満（番号の数え方は sheetOrder.js）が、ひとまとまりで progress の所まで動いている。
 * first 未満の紙は右に、end 以上の紙は左に寝ている。
 * @typedef {object} ActiveTurn
 * @property {SheetMode} mode 紙の見せ方
 * @property {number} direction 進むとき +1、戻るとき -1
 * @property {number} first 動いている最初の紙の番号
 * @property {number} end 動いている最後の紙の次の番号
 * @property {number} progress 進み具合。0（左に寝ている）〜1（右に倒れきった）
 */

/**
 * 手を離したあとの、倒れる動き。
 * @typedef {object} Settle
 * @property {number} from 倒れ始めの進み具合
 * @property {number} to 行き先の進み具合（0 か 1）
 * @property {number} duration 倒れきるまでの秒数
 * @property {number} elapsed 経った秒数
 * @property {boolean} turns 倒れきったときに、ページを移すなら true
 */

/**
 * めくりの状態と、その操作の口。
 * 操作は描画を呼ばない。描き直しは、true を受け取った呼び出し側が依頼する。
 * いま読んでいるページが変わるのは、倒れきったとき（advance）か finish のときだけ。
 * @typedef {object} PageTurn
 * @property {Readonly<ActiveTurn> | null} active めくっている紙の、いまの写し（読み取り専用。めくっていなければ null）
 * @property {(mode: SheetMode, direction: number) => boolean} begin 紙を1枚引き始める（端で動けないときは false）
 * @property {(progress: number) => boolean} pull 引いている紙の進み具合を置き換える（変わったら true）
 * @property {(turns: boolean) => boolean} release 手を離して、倒れる動きを始める（引いていなければ false）
 * @property {(dt: number) => boolean} advance 倒れる動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 動きをその場で終わらせる（何かを終わらせたら true）
 */

/**
 * 1冊の本の、めくりの状態を作る。
 * @param {BookState} book ページを移す先の本の状態
 * @returns {PageTurn} めくっていない状態
 */
export function createPageTurn(book) {
  /** @type {ActiveTurn | null} いま動いている紙 */
  let leaf = null;
  /** @type {number} めくり終えたときに読むページ（leaf があるときだけ意味を持つ） */
  let target = 0;
  /** @type {Settle | null} 倒れる動き（leaf があって null なら、引いている途中） */
  let settle = null;

  /**
   * 指で引いている途中かどうか。
   * @returns {boolean} 引いている途中なら true
   */
  function isPulling() {
    return leaf !== null && settle === null;
  }

  /**
   * 動いている紙をなくす。
   * @param {boolean} turns めくり終えたとして、ページを移すなら true
   * @returns {void}
   */
  function end(turns) {
    leaf = null;
    settle = null;
    if (turns) {
      book.goTo(target);
    }
  }

  /**
   * 動きをその場で終わらせる。引いている途中なら、めくる前に戻す。
   * 倒れている途中なら、倒れる先の状態にする。
   * @returns {boolean} 何かを終わらせたら true
   */
  function finish() {
    if (leaf === null) {
      return false;
    }
    end(settle !== null && settle.turns);
    return true;
  }

  return {
    /**
     * めくっている紙の、いまの写し。
     * @returns {Readonly<ActiveTurn> | null} めくっていなければ null
     */
    get active() {
      return leaf === null ? null : Object.freeze({ ...leaf });
    },

    /**
     * 紙を1枚引き始める。すでに動いている紙があれば、先に終わらせる。
     * そのため、false を返したときも、ページが移っていることがある。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} direction 進むとき +1、戻るとき -1
     * @returns {boolean} 引き始めたら true（本の端で動けないときは false）
     */
    begin(mode, direction) {
      finish();
      const next = book.pageAfterTurn(mode, direction);
      if (next === null) {
        return false;
      }
      const turned = turnedSheets(mode, book.current);
      const first = direction > 0 ? turned : turned - 1;
      leaf = { mode, direction, first, end: first + 1, progress: direction > 0 ? 0 : 1 };
      target = next;
      return true;
    },

    /**
     * 引いている紙の進み具合を置き換える。0〜1 の外は丸める。
     * @param {number} progress 進み具合
     * @returns {boolean} 引いていて、値が変わったら true
     */
    pull(progress) {
      if (!isPulling() || Number.isNaN(progress)) {
        return false;
      }
      const next = Math.min(1, Math.max(0, progress));
      if (next === leaf.progress) {
        return false;
      }
      leaf.progress = next;
      return true;
    },

    /**
     * 手を離す。紙は、めくり終わる側か元の側へ倒れ始める。
     * true を受け取った呼び出し側は、描き直しを依頼する（依頼しないと advance が呼ばれない）。
     * @param {boolean} turns めくり終わる側へ倒すなら true
     * @returns {boolean} 引いていて、倒れ始めたら true
     */
    release(turns) {
      if (!isPulling()) {
        return false;
      }
      const from = leaf.progress;
      // 進むときは 1 で、戻るときは 0 で、めくり終わる
      const to = (leaf.direction > 0) === Boolean(turns) ? 1 : 0;
      const duration = Math.max(feel.settleMin, feel.settleMax * Math.abs(to - from));
      settle = { from, to, duration, elapsed: 0, turns: Boolean(turns) };
      return true;
    },

    /**
     * 倒れる動きを進める。倒れきったら、めくり終わる場合だけ本のページを移す。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true（倒れきったとき、引いている間、めくっていない間は false）
     */
    advance(dt) {
      if (settle === null) {
        return false;
      }
      settle.elapsed += dt;
      const u = settle.elapsed / settle.duration;
      if (u >= 1) {
        end(settle.turns);
        return false;
      }
      const eased = 1 - (1 - u) ** feel.settleEase;
      leaf.progress = settle.from + (settle.to - settle.from) * eased;
      return true;
    },

    finish,
  };
}
