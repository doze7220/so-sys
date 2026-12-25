/**
 * @file 折り目の一覧の操作（送る・選ぶ・閉じる）を、一覧の見え方の状態の変更と、近くまでのめくりに訳す。
 */

import { feel } from '../core/feel.js';
import { clampListScroll } from '../view/foldListPlace.js';

/** @typedef {import('../book/pageTurn.js').PageTurn} PageTurn */
/** @typedef {import('../book/pageTurn.js').TurnPlan} TurnPlan */
/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/foldList.js').FoldList} FoldList */
/** @typedef {import('../view/screenView.js').Scene} Scene */
/** @typedef {import('./fingerInput.js').FingerGrip} FingerGrip */

/**
 * 一覧の操作の口。ポインタのイベントは受けず、turnInput.js から呼ばれる。
 * @typedef {object} FoldListInput
 * @property {(scene: Scene, hit: BookHit) => FingerGrip} hold 開いている一覧がある画面に触れた
 *   （hit は kind が 'list' のもの）。呼ぶ側は、紙と本と指と角と折り目の一覧の動きを終わらせてから
 *   hit を調べて呼ぶ
 */

/**
 * 折り目の一覧の操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {() => PageTurn | null} options.getTurn いまの本のめくりの状態を返す（本がない間は null）
 * @param {FoldList} options.list 折り目の一覧の状態（ここから送る・閉じる）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @returns {FoldListInput} 操作の口
 */
export function createFoldListInput({ getTurn, list, requestDraw }) {
  return {
    /**
     * 一覧に触れた。行に触れたときは、移る先の紙をここで1回だけ決める（呼ぶたびに結果が変わるため）。
     * - feel.dragStart を超えて動く：紙を捨てる。紙の上から始めていれば、一覧を横に送る。
     * - 動かさずに離す：行なら、一覧を閉じて、その近くまでめくる（移る紙がなければ閉じるだけ）。
     *   紙の外なら閉じるだけ。紙の上の行のない所なら、何もしない。
     * @param {Scene} scene 描いているもの。book と list は null でないこと
     * @param {BookHit} hit 触れた所（kind が 'list'）
     * @returns {FingerGrip} この操作の口
     */
    hold({ layout, book, list: shown }, { item, inside }) {
      /** 移るかもしれない紙（触れたときに1回だけ決める） */
      let plan = item === null ? null : getTurn().planNear(layout.mode, item);
      /** feel.dragStart を超えて動いたら true */
      let moved = false;

      /**
       * 動いた距離がドラッグとみなす距離を超えていたら、移るのをやめる。
       * @param {number} dx 触れた所から右へ動いた距離（px）
       * @param {number} dy 触れた所から下へ動いた距離（px）
       * @returns {void}
       */
      function track(dx, dy) {
        if (moved || Math.hypot(dx, dy) <= feel.dragStart) return;
        moved = true;
        plan = null;
      }

      return {
        /**
         * 移るかもしれない紙。
         * @returns {Readonly<TurnPlan> | null} 行に触れていないときと、捨てたあと、離したあとは null
         */
        get plan() {
          return plan;
        },

        /**
         * 一覧に触れたままポインタが動いた。指を右へ動かすと、左の続きが見える。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        drag(dx, dy) {
          track(dx, dy);
          if (!moved || !inside) return;
          const before = list.active?.scroll;
          list.scrollTo(clampListScroll(layout, shown.pages, book.pageCount, shown.scroll + dx));
          if (list.active?.scroll !== before) requestDraw();
        },

        /**
         * 一覧に触れた操作を離した。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        release(dx, dy) {
          track(dx, dy);
          const target = plan;
          plan = null;
          if (moved || (inside && item === null)) return;
          list.close();
          const turn = getTurn();
          if (target && turn.begin(target)) turn.release(true);
          requestDraw();
        },

        /**
         * 一覧に触れた操作を打ち切る。紙を捨てるだけで、一覧は開いたままにする。
         * @returns {void}
         */
        cancel() {
          plan = null;
        },
      };
    },
  };
}
