/**
 * @file 項目の文を消す・出す操作（上下に払う、短いタップ）を、文の出方の変更に訳す。
 */

import { feel } from '../core/feel.js';
import { openFaces } from '../view/itemFace.js';

/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/screenView.js').Scene} Scene */
/** @typedef {import('./fingerInput.js').FingerGrip} FingerGrip */

/**
 * 上下に払う操作を始めてはいけない所の並び。触れた所がどれか1つでも当てはまれば、始めない。
 * 始めてはいけない所は、ここに足し、ほかのファイルでは判断しない。
 * @type {ReadonlyArray<(hit: BookHit) => boolean>}
 */
const BLOCKED = Object.freeze([
  // 指を挟み始められる所
  (hit) => Boolean(hit.entry),
  // 浮かぶアイテムの上
  (hit) => Boolean(hit.thing),
  // ダイスの上
  (hit) => Boolean(hit.dice),
  // 相手のメモの上
  (hit) => Boolean(hit.foeMemo),
]);

/**
 * 文を消す・出す操作の口。ポインタのイベントは受けず、turnInput.js から呼ばれる。
 * @typedef {object} TextInput
 * @property {(scene: Scene, hit: BookHit, revealed: boolean) => FingerGrip | null} enter 上下に払う操作を始める
 *   （revealed は、触れたことで文が出た指なら true。その指では、上へ払っても文を消さない）。
 *   片面で、本をずらしておらず、絵のある項目のページに触れていて、始めてはいけない所でないときのほかは null
 * @property {(scene: Scene, hit: BookHit) => boolean} tap めくらずに短く触れて離した。文が出ていないページなら
 *   文を出して true（呼ぶ側は、そのタップではほかのことをしない）。本をずらしている間は呼ばない
 */

/**
 * 文を消す・出す操作を作る。
 * @param {object} options 受け取る先
 * @param {() => boolean} options.showText 開いている項目の文を出す
 * @param {() => boolean} options.hideText 開いている項目の文を消し始める
 * @returns {TextInput} 操作の口
 */
export function createTextInput({ showText, hideText }) {
  /**
   * 1回の払う操作の口を作る。払ったとみなすのは1本の指につき1回だけで、効かない段階で払っても1回に数える。
   * @param {boolean} revealed 触れたことで文が出た指なら true
   * @returns {FingerGrip} 紙を持たない操作の口（plan はいつも null）
   */
  function swipeGrip(revealed) {
    let swiped = false;

    /**
     * 払った向きに従って、文を消すか出す。
     * @param {number} dy 触れた所から縦に動いた距離（px。下が正）
     * @returns {void}
     */
    function swipe(dy) {
      swiped = true;
      if (dy > 0) showText();
      else if (!revealed) hideText();
    }

    return {
      plan: null,

      /**
       * ポインタが動いた。縦に feel.swipeStart を超えたら、払ったとみなす。
       * @param {number} dx 触れた所から横に動いた距離（px）
       * @param {number} dy 触れた所から縦に動いた距離（px）
       * @returns {void}
       */
      drag(dx, dy) {
        if (!swiped && Math.abs(dy) > feel.swipeStart) swipe(dy);
      },

      /**
       * ポインタを離した。距離が足りなくても、縦の速さが feel.flickSpeed 以上なら、払ったとみなす。
       * @param {number} dx 触れた所から横に動いた距離（px）
       * @param {number} dy 触れた所から縦に動いた距離（px）
       * @param {number} seconds 押していた秒数
       * @returns {void}
       */
      release(dx, dy, seconds) {
        if (!swiped && Math.abs(dy) / seconds >= feel.flickSpeed) swipe(dy);
      },

      /**
       * 打ち切る。払ったあとの文の動きは止めない。
       * @returns {void}
       */
      cancel() {},
    };
  }

  return {
    /**
     * 上下に払う操作を始める。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {BookHit} hit 触れた所にあるもの
     * @param {boolean} revealed 触れたことで文が出た指なら true
     * @returns {FingerGrip | null} 始めないときは null
     */
    enter(scene, hit, revealed) {
      // openFaces は、片面で、絵のある項目を開いているときだけ空でない
      if (scene.shift || hit.kind !== 'page' || openFaces(scene, scene.book.current).length === 0) return null;
      if (BLOCKED.some((blocks) => blocks(hit))) return null;
      return swipeGrip(revealed);
    },

    /**
     * 文が出ていないページを短くタップしたら、文を出す。
     * @param {Scene} scene 描いているもの
     * @param {BookHit} hit 触れた所にあるもの
     * @returns {boolean} 文が出ていないページのタップなら true（文がもう現れる途中でも true）
     */
    tap(scene, hit) {
      if (hit.kind !== 'page' || scene.textShown !== false) return false;
      showText();
      return true;
    },
  };
}
