/**
 * @file 説明のメモの操作（出す・時間かタップで戻す・すぐ消す）を、メモの見え方の状態の変更に訳す。
 */

import { feel } from '../core/feel.js';

/** @typedef {import('../view/foldNote.js').FoldNote} FoldNote */
/** @typedef {import('./fingerInput.js').FingerGrip} FingerGrip */

/**
 * メモの操作の口。ポインタのイベントは受けず、hold は turnInput.js から、show は cornerInput.js から呼ばれる。
 * メモの出入りは、戻すのを待つことと組にするため、note をじかに動かさず、この口を通す。
 * @typedef {object} FoldNoteInput
 * @property {() => void} show メモを出し、feel.noteStay 秒たったら戻す
 * @property {() => FingerGrip} hold 出ているメモに触れた。動かさずに離すと戻す。呼ぶ側は、紙や本の動きを
 *   終わらせずに呼ぶ（メモは本の操作と関わらない）
 * @property {() => void} reset 待つのをやめて、メモをすぐ消す（本を置き換えるときに呼ぶ。描き直しは呼び出し側が頼む）
 */

/**
 * 説明のメモの操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {FoldNote} options.note 説明のメモの状態（ここから出し入れする）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @param {(seconds: number, action: () => void) => () => void} options.wait 描かずに時間を待つ口
 *   （core/loop.js の wait。取り消す関数を返す）
 * @returns {FoldNoteInput} 操作の口
 */
export function createFoldNoteInput({ note, requestDraw, wait }) {
  /** @type {(() => void) | null} 戻すのを待っている間の、待つのをやめる関数 */
  let stopWait = null;

  /**
   * 待っていれば、待つのをやめる。
   * @returns {void}
   */
  function stopWaiting() {
    stopWait?.();
    stopWait = null;
  }

  /**
   * 待つのをやめて、メモを戻し始める。
   * @returns {void}
   */
  function dismiss() {
    stopWaiting();
    note.close();
    requestDraw();
  }

  return {
    /**
     * メモを出し始め、feel.noteStay 秒（出る動きの時間を含む）を待ち始める。
     * @returns {void}
     */
    show() {
      stopWaiting();
      note.open();
      stopWait = wait(feel.noteStay, dismiss);
      requestDraw();
    },

    /**
     * メモに触れた。feel.dragStart を超えて動かずに離すと、メモを戻す。動いたら、何もしない。
     * @returns {FingerGrip} この操作の口
     */
    hold() {
      /** feel.dragStart を超えて動いたら true */
      let moved = false;

      /**
       * 動いた距離がドラッグとみなす距離を超えたかを覚える。
       * @param {number} dx 触れた所から右へ動いた距離（px）
       * @param {number} dy 触れた所から下へ動いた距離（px）
       * @returns {void}
       */
      function track(dx, dy) {
        moved ||= Math.hypot(dx, dy) > feel.dragStart;
      }

      return {
        /**
         * メモの操作では、紙は動かない。
         * @returns {null} いつも null
         */
        get plan() {
          return null;
        },

        /**
         * メモに触れたままポインタが動いた。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        drag(dx, dy) {
          track(dx, dy);
        },

        /**
         * メモに触れた操作を離した。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        release(dx, dy) {
          track(dx, dy);
          if (!moved) dismiss();
        },

        /**
         * メモに触れた操作を打ち切る。メモは出たままで、時間がたてば戻る。
         * @returns {void}
         */
        cancel() {},
      };
    },

    /**
     * 待つのをやめて、メモを動かさずになくす。
     * @returns {void}
     */
    reset() {
      stopWaiting();
      note.reset();
    },
  };
}
