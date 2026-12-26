/**
 * @file 角の操作（短く押して折る・戻す、押し続けて一覧を開く）を、折り目の状態と、角と一覧の見え方の状態の変更に訳す。初めて折ったときは説明のメモを出させる。
 */

import { feel } from '../core/feel.js';

/** @typedef {import('../book/bookFolds.js').BookFolds} BookFolds */
/** @typedef {import('../view/cornerMotion.js').CornerMotion} CornerMotion */
/** @typedef {import('../view/foldList.js').FoldList} FoldList */
/** @typedef {import('../view/screenView.js').Scene} Scene */
/** @typedef {import('./foldNoteInput.js').FoldNoteInput} FoldNoteInput */

/**
 * 角に触れている間の、1回の操作の口。release か leave を1回呼んだら、その後は使わない。
 * @typedef {object} CornerGrip
 * @property {(moved: number, seconds: number) => void} release ポインタを離した。moved は触れた所から
 *   動いた距離（CSS ピクセル）、seconds は押していた秒数（イベントの timeStamp の差）
 * @property {() => boolean} leave 角の操作をやめる（引き始めるときと打ち切るときに呼ぶ）。
 *   本の状態は変えない。呼ぶ側が、そのままほかの操作に進んでよければ true（一覧がもう開いていれば
 *   false で、呼ぶ側はその指を離すまで無視する）
 */

/**
 * 角の操作の口。ポインタのイベントは受けず、turnInput.js から呼ばれる。
 * @typedef {object} CornerInput
 * @property {(scene: Scene, page: number) => CornerGrip} hold ページの角に触れた（page は BookHit.corner）。
 *   呼ぶ側は、紙と本と指と角と折り目の一覧の動きを終わらせてから hit を調べて呼ぶ
 */

/**
 * 角の操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {() => BookFolds | null} options.getFolds いまの本の折り目とシワを返す（本がない間は null）
 * @param {CornerMotion} options.corner 角の動きの状態（ここから動かす）
 * @param {FoldList} options.list 折り目の一覧の状態（ここから開く）
 * @param {FoldNoteInput} options.noteInput 説明のメモの操作（ここから出させる）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @param {(seconds: number, action: () => void) => () => void} options.wait 描かずに時間を待つ口
 *   （core/loop.js の wait。取り消す関数を返す）
 * @returns {CornerInput} 操作の口
 */
export function createCornerInput({ getFolds, corner, list, noteInput, requestDraw, wait }) {
  return {
    /**
     * ページの角に触れた。feel.foldTap 秒より短く押して、動かさずに離すと、その面の角を
     * 折るか戻す（どの折り目が変わるかは book/bookFolds.js の toggle が決める）。
     * 折り目が1つでもあれば、押している間は角を持ち上げ、feel.foldHold 秒たつと
     * 一覧を開く（角は元に戻し、折り目は変えない）。一覧が開く前に離して短いタップでなければ、
     * 角が元に戻るだけになる。折り目が1つもなければ、持ち上げも待ちもしない
     * （空の並びで一覧を開くことはない）。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {number} page 角に触れたページの番号
     * @returns {CornerGrip} この操作の口
     */
    hold(scene, page) {
      const folds = getFolds();
      /** この操作で一覧を開いたら true */
      let opened = false;
      /** @type {(() => void) | null} 一覧を待っている間の、待つのをやめる関数 */
      let stopWait = null;
      /** 持ち上げた角を戻すときの、角のページと行き先 */
      let rest = null;

      if (folds.count > 0) {
        const { page: foldedPage, flap } = folds.faceOf(scene.layout.mode, page);
        const lifted = foldedPage ?? page;
        // 欠けて見える面では、0.5〜1 の見た目が変わらないので、0.5 から持ち上げる
        let from = 0;
        if (foldedPage !== null) from = flap ? 1 : 0.5;
        const to = foldedPage === null ? feel.foldLift : from - feel.foldLift;
        corner.lift(lifted, from, to);
        rest = { page: lifted, to: foldedPage === null ? 0 : 1 };
        stopWait = wait(feel.foldHold, openList);
        requestDraw();
      }

      /**
       * 持ち上げていれば、待つのをやめて角を元に戻す。2回目からは何もしない。
       * @returns {void}
       */
      function putDown() {
        if (!rest) return;
        stopWait();
        corner.settle(rest.page, rest.to);
        rest = null;
        requestDraw();
      }

      /**
       * 押し続ける時間がたったので、角を戻して、一覧を開く。
       * @returns {void}
       */
      function openList() {
        opened = true;
        putDown();
        list.open(folds.pages);
        requestDraw();
      }

      return {
        /**
         * 角に触れた操作を離した。一覧が開いたあとは何もしない。短いタップなら、折り目を切り替えて、
         * 角を動かし始める。折り目は離した瞬間に変わり、角の動きは残りを見せるだけにする。
         * 折れたときに、説明をまだ出していなければ、説明のメモを出す。
         * @param {number} moved 触れた所から動いた距離（px）
         * @param {number} seconds 押していた秒数
         * @returns {void}
         */
        release(moved, seconds) {
          if (opened) return;
          const tapped = seconds < feel.foldTap && moved <= feel.dragStart;
          const result = tapped ? folds.toggle(scene.layout.mode, page) : null;
          if (!result) {
            putDown();
            return;
          }
          // 持ち上げた角は戻さず、いまの度合いから折り目の行き先へ動かすので、待つのだけをやめる。
          // 戻すときは、触れた面によらず、折ったページ（result.page）の角を動かす
          stopWait?.();
          rest = null;
          corner.settle(result.page, result.folded ? 1 : 0);
          if (result.folded && folds.explain()) noteInput.show();
          requestDraw();
        },

        /**
         * 角の操作をやめる。持ち上げていれば、待つのをやめて角を戻す。
         * @returns {boolean} 一覧がもう開いていれば false
         */
        leave() {
          if (opened) return false;
          putDown();
          return true;
        },
      };
    },
  };
}
