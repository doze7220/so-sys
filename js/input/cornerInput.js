/**
 * @file 角の操作（短く押して折る・戻す）を、折り目の状態と、角の見え方の状態の変更に訳す。
 */

import { feel } from '../core/feel.js';

/** @typedef {import('../book/bookFolds.js').BookFolds} BookFolds */
/** @typedef {import('../view/cornerMotion.js').CornerMotion} CornerMotion */
/** @typedef {import('../view/screenView.js').Scene} Scene */

/**
 * 角に触れている間の、1回の操作の口。release か leave を1回呼んだら、その後は使わない。
 * @typedef {object} CornerGrip
 * @property {(moved: number, seconds: number) => void} release ポインタを離した。moved は触れた所から
 *   動いた距離（CSS ピクセル）、seconds は押していた秒数（イベントの timeStamp の差）
 * @property {() => boolean} leave 角の操作をやめる（引き始めるときと打ち切るときに呼ぶ）。
 *   本の状態は変えない。呼ぶ側が、そのままほかの操作に進んでよければ true
 */

/**
 * 角の操作の口。ポインタのイベントは受けず、turnInput.js から呼ばれる。
 * @typedef {object} CornerInput
 * @property {(scene: Scene, page: number) => CornerGrip} hold ページの角に触れた（page は BookHit.corner）。
 *   呼ぶ側は、紙と本と指と角の動きを終わらせてから hit を調べて呼ぶ
 */

/**
 * 角の操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {() => BookFolds | null} options.getFolds いまの本の折り目とシワを返す（本がない間は null）
 * @param {CornerMotion} options.corner 角の動きの状態（ここから動かす）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @returns {CornerInput} 操作の口
 */
export function createCornerInput({ getFolds, corner, requestDraw }) {
  return {
    /**
     * ページの角に触れた。feel.foldTap 秒より短く押して、動かさずに離すと、そのページの紙を
     * 折るか戻す。それより長いか、動いていれば、何もしない。
     * @param {Scene} scene 描いているもの
     * @param {number} page 角に触れたページの番号
     * @returns {CornerGrip} この操作の口
     */
    hold(scene, page) {
      return {
        /**
         * 角に触れた操作を離した。短いタップなら、折り目を切り替えて、角を動かし始める。
         * 折り目は離した瞬間に変わり、角の動きは残りを見せるだけにする。
         * @param {number} moved 触れた所から動いた距離（px）
         * @param {number} seconds 押していた秒数
         * @returns {void}
         */
        release(moved, seconds) {
          if (seconds >= feel.foldTap || moved > feel.dragStart) return;
          const result = getFolds().toggle(page);
          if (!result) return;
          // 戻すときは、触れた面によらず、折ったページ（result.page）の角を動かす
          corner.settle(result.page, result.folded ? 1 : 0);
          requestDraw();
        },

        /**
         * 角の操作をやめる。押している間は何も動かしていないので、戻すものはない。
         * @returns {boolean} いつも true
         */
        leave() {
          return true;
        },
      };
    },
  };
}
