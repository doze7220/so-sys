/**
 * @file ダイスをつまむ・放す操作を、目とダイスの動きに訳し、開いている項目の判定か戦闘を、ダイスの動きの状態に知らせる。
 */

import { bookPose } from '../view/bookPose.js';
import { placedTrial } from '../view/trialPlace.js';
import { releaseSpeed } from './pullMath.js';

/** @typedef {import('../book/dice.js').Dice} Dice */
/** @typedef {import('../book/trials.js').Trials} Trials */
/** @typedef {import('../view/diceMotion.js').DiceMotion} DiceMotion */
/** @typedef {import('../view/screenView.js').Scene} Scene */
/** @typedef {import('./fingerInput.js').FingerGrip} FingerGrip */

/**
 * ダイスの操作の口。
 * @typedef {object} DiceInput
 * @property {(scene: Scene, x: number, y: number, time: number) => FingerGrip | null} hold ダイス（BookHit.dice）に
 *   触れた。指についてきて、放すと転がる。打ち切ると、振らなかったことになる。time はイベントの timeStamp。
 *   置き方が決まらなければ null
 * @property {(id: string | null) => void} attend 毎コマ、DiceMotion.advance のあとに呼び、ダイスを置ける項目の ID
 *   （紙が止まり、文が出ていて、覗いていない項目。条件は main.js の restingItem。なければ null）を知らせる
 * @property {() => void} finish 転がる途中なら、その場で止まった形にする
 */

/**
 * ダイスの操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {DiceMotion} options.motion ダイスの動きの状態（ここから置き、つまみ、放し、なくす。advance は呼び出し側が呼ぶ）
 * @param {Dice} options.dice ダイスの目（放すときに1回だけ引く）
 * @param {() => Trials | null} options.getTrials いまの本の判定と戦闘の途中を返す（本がない間は null）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @returns {DiceInput} 操作の口
 */
export function createDiceInput({ motion, dice, getTrials, requestDraw }) {
  /**
   * 転がり終えたダイスを、置かれた形にする。
   * @returns {void}
   */
  function settle() {
    if (motion.active?.phase === 'stopped') motion.rest(null);
  }

  /**
   * 転がる途中なら、その場で止まった形にする。
   * @returns {void}
   */
  function finish() {
    motion.halt();
    settle();
  }

  return {
    /**
     * ダイスをつまむ。放した速さは、直前の feel.flickWindow 秒の指の動きから、縦横それぞれに求める。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {number} x 触れた所の横の位置（CSS ピクセル）
     * @param {number} y 触れた所の縦の位置（CSS ピクセル）
     * @param {number} time 触れた時刻（イベントの timeStamp）
     * @returns {FingerGrip | null} この操作の口（紙を持たない）
     */
    hold(scene, x, y, time) {
      const place = placedTrial(scene, bookPose(scene));
      if (!place) return null;
      const { zone, spots, die } = place;
      motion.hold({ x, y, zone, spots });
      requestDraw();
      const points = [{ time, x, y }];

      return {
        plan: null,

        /**
         * つまんでいる指が動いた。
         * @param {number} dx 触れた所から横に動いた距離（px）
         * @param {number} dy 触れた所から縦に動いた距離（px）
         * @param {number} at イベントの timeStamp
         * @returns {void}
         */
        drag(dx, dy, at) {
          points.push({ time: at, x: x + dx, y: y + dy });
          motion.drag({ x: x + dx, y: y + dy, zone, spots });
        },

        /**
         * 指を放した。目を決めて、放した向きと速さで転がす。
         * @param {number} dx 触れた所から横に動いた距離（px）
         * @param {number} dy 触れた所から縦に動いた距離（px）
         * @param {number} seconds 押していた秒数
         * @param {number} at イベントの timeStamp
         * @returns {void}
         */
        release(dx, dy, seconds, at) {
          const { active } = motion;
          // 持っている間にダイスがなくなっていれば、目を引かない
          if (active?.phase !== 'held') return;
          /**
           * 1つの向きの速さを求める。
           * @param {'x' | 'y'} axis 向き
           * @param {number} end 放した位置
           * @returns {number} 速さ（px/秒）
           */
          const speed = (axis, end) => releaseSpeed(
            points.map((point) => ({ time: point.time, travel: point[axis] })),
            { time: at, travel: end },
          );
          const velocity = { x: speed('x', x + dx), y: speed('y', y + dy) };
          motion.throwTo({ velocity, eyes: dice.roll(active.dice.length), zone, spots, die });
          requestDraw();
        },

        /**
         * 打ち切る。振らなかったことにする。
         * @returns {void}
         */
        cancel() {
          motion.drop();
          requestDraw();
        },
      };
    },

    /**
     * 転がり終えていれば置かれた形にする。項目が変わったら、途中の回を終わらせてから、判定か戦闘のある項目には
     * ダイスを置き、ほかはなくす。残っている結果があれば、その目で置く。
     * @param {string | null} id 項目の ID
     * @returns {void}
     */
    attend(id) {
      settle();
      const placed = motion.active?.id ?? null;
      if (id === placed) return;
      finish();
      const view = id === null ? null : getTrials()?.of(id);
      if (!view) {
        motion.leave();
        return;
      }
      motion.arrive(id, { count: view.dice, eyes: view.last?.eyes ?? null, outcome: view.last });
      // このコマの advance はもう済んでいるので、現れる動きの続きを頼む
      requestDraw();
    },

    finish,
  };
}
