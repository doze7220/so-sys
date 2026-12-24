/**
 * @file 指しおりの操作（挟む・移る・覗く・抜く）を、本の状態と、指の見え方の状態の変更に訳す。
 */

import { feel } from '../core/feel.js';
import { fingerTravel } from '../view/bookPose.js';

/** @typedef {import('../book/bookFingers.js').BookFingers} BookFingers */
/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/fingerSlide.js').FingerSlide} FingerSlide */
/** @typedef {import('../view/screenView.js').Scene} Scene */

/**
 * 指しおりの操作を受け持っている間の、1回の操作の口。dx と dy は、触れた所から動いた距離
 * （CSS ピクセル。右と下が正）。release か cancel を1回呼んだら、その後は使わない。
 * @typedef {object} FingerGrip
 * @property {(dx: number, dy: number) => void} drag ポインタが動いた
 * @property {(dx: number, dy: number) => void} release ポインタを離した。挟む・抜くはここで決まる
 * @property {() => void} cancel 打ち切る。本の状態は変えず、出し入れしている指を始める前へ戻す
 */

/**
 * 指しおりの操作の口。ポインタのイベントは受けず、turnInput.js から呼ばれる。
 * @typedef {object} FingerInput
 * @property {(scene: Scene, hit: BookHit) => FingerGrip} hold 挟んである指に触れた。下へ引くと抜ける。
 *   呼ぶ側は、紙と本と指の動きを終わらせてから hit を調べる（抜いたあと動いている指に触れないため）
 * @property {(scene: Scene, hit: BookHit, x: number) => FingerGrip | null} enter 指を挟み始める
 *   （hit は entry があるもの、x は触れた所の横の位置）。閉じた本と、もう指がある所では null
 */

/**
 * 指しおりの操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {() => BookFingers | null} options.getFingers いまの本に挟んだ指を返す（本がない間は null）
 * @param {FingerSlide} options.slide 指の出し入れの状態（ここから動かす）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @returns {FingerInput} 操作の口
 */
export function createFingerInput({ getFingers, slide, requestDraw }) {
  /**
   * 出し入れしている指を動かして、位置が変わったら描き直しを頼む。
   * @param {number} distance 始めた所から、操作の向きに動いた距離（px）
   * @returns {void}
   */
  function move(distance) {
    const before = slide.active?.out;
    slide.drag(distance);
    if (slide.active?.out !== before) requestDraw();
  }

  /**
   * 出し入れの残りの動きを始めて、描き直しを頼む。
   * @param {0 | 1} to 行き先（0 は挟まった位置、1 はすっかり外）
   * @returns {void}
   */
  function settle(to) {
    slide.settle(to);
    requestDraw();
  }

  return {
    /**
     * 挟んである指に触れた。feel.dragStart を超えて下へ（縦が横より大きく）動いたら抜き始め、
     * 下へ feel.fingerPull 以上の所で離すと抜く。先にほかの向きへ動いたら、離すまで何もしない。
     * @param {Scene} scene 描いているもの
     * @param {BookHit} hit 触れた指（kind が 'finger'）
     * @returns {FingerGrip} この操作の口
     */
    hold(scene, { page }) {
      /** @type {'waiting' | 'pulling' | 'ignored'} */
      let phase = 'waiting';

      return {
        /**
         * 抜く操作のポインタが動いた。抜くか無視するかをここで決め、抜いている間は指を下へ動かす。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        drag(dx, dy) {
          if (phase === 'waiting') {
            if (Math.hypot(dx, dy) <= feel.dragStart) return;
            if (dy <= Math.abs(dx)) {
              phase = 'ignored';
              return;
            }
            phase = 'pulling';
            slide.pull({ page, travel: fingerTravel(scene.layout) });
            requestDraw();
          }
          if (phase === 'pulling') move(dy);
        },

        /**
         * 抜く操作の指を離した。抜いている間で、下へ feel.fingerPull 以上なら指を抜き、足りなければ挟まった位置へ戻す。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        release(dx, dy) {
          if (phase !== 'pulling') return;
          if (dy < feel.fingerPull) {
            settle(0);
            return;
          }
          getFingers().remove(page);
          settle(1);
        },

        /**
         * 抜く操作を打ち切る。指を抜いている間なら、挟まった位置（0）へ戻す。
         * @returns {void}
         */
        cancel() {
          if (phase === 'pulling') settle(0);
        },
      };
    },

    /**
     * いま読んでいるページに、指を挟み始める。上へ feel.fingerEnter 以上の所で離すと挟まる。
     * 本数の上限に達しているときは、浅くしか入らず、挟まらない。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {BookHit} hit 触れた所（entry があるもの）
     * @param {number} x 触れた所の横の位置（CSS ピクセル）
     * @returns {FingerGrip | null} この操作の口（閉じた本と、もう指がある所では null）
     */
    enter(scene, { entry }, x) {
      const { layout, book } = scene;
      const { mode } = layout;
      const room = getFingers().room(mode);
      if (room === 'none') return null;
      slide.enter({
        page: book.current,
        travel: fingerTravel(layout),
        dx: x - entry.x,
        refused: room === 'full',
      });
      requestDraw();

      return {
        /**
         * 挟む操作のポインタが動いた。上へ動いた距離だけ、指を入れる向きに動かす。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        drag(dx, dy) {
          move(-dy);
        },

        /**
         * 挟む操作の指を離した。上へ feel.fingerEnter 以上で挟めたら挟まった位置へ、そうでなければ外へ動かす。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        release(dx, dy) {
          settle(-dy >= feel.fingerEnter && getFingers().insert(mode) ? 0 : 1);
        },

        /**
         * 挟む操作を打ち切る。指はすっかり外（1）へ戻す。
         * @returns {void}
         */
        cancel() {
          settle(1);
        },
      };
    },
  };
}
