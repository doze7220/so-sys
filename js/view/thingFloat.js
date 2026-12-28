/**
 * @file 開いている項目のアイテムが浮かぶ段階（なし、間を置く、浮かび上がる、浮かんでいる）と、上下の動きを持つ。
 */

import { feel } from '../core/feel.js';
import { THING_SPEC } from '../core/thingSpec.js';

/**
 * 浮かび上がる途中か、浮かんでいるアイテムの様子。
 * @typedef {object} ActiveFloat
 * @property {string} id アイテムのある項目の ID
 * @property {number} amount 浮かび上がった度合い（0〜1。一定の速さで進む）
 * @property {number} lift 紙からの高さ（mm）
 */

/**
 * アイテムの浮かぶ段階と、その操作の口。
 * 段階と進み具合は、ここだけが持つ。どの項目で浮かぶかは、呼び出し側（main.js の arriveThings）が決める。
 * 動かすのは main.js だけで、描画は active（Scene.things に入れた値）を読むだけとする。
 * 操作は描画を呼ばない。時間も待たない。待つことと描き直しは、呼び出し側が受け持つ。
 * @typedef {object} ThingFloat
 * @property {Readonly<ActiveFloat>|null} active 浮かび上がる途中と、浮かんでいる間の写し（ほかは null）
 * @property {(id: string|null) => number|null} arrive 毎コマ呼ぶ（間を置き始めたら、その待ちの番号）
 * @property {(ticket: number) => boolean} rise 待ち時間がたったとき（浮かび上がり始めたら true）
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（次のコマも要るなら true）
 * @property {() => void} reset 本を作り直したとき。浮かんでいない状態にする
 */

/**
 * アイテムの浮かぶ段階を作る。
 * @returns {ThingFloat} 浮かんでいない状態
 */
export function createThingFloat() {
  /** @type {'none' | 'waiting' | 'rising' | 'floating'} いまの段階 */
  let stage = 'none';
  /** @type {string|null} 浮かぶ項目の ID（段階が none のときだけ null） */
  let current = null;
  /** @type {number} 浮かび上がった度合い */
  let amount = 0;
  /** @type {number} 浮かび上がり始めてからの秒数（上下の動きの位置を決める） */
  let elapsed = 0;
  /** @type {number} いちばん新しい待ちの番号。間を置き始めるたびに増やすので、前の番号は効かなくなる */
  let lastTicket = 0;

  return {
    /**
     * いまの写し。上下の大きさは、使うたびに feel から読む。
     * @returns {Readonly<ActiveFloat>|null} なしと、間を置いている間は null
     */
    get active() {
      if (stage !== 'rising' && stage !== 'floating') return null;
      const sway = feel.thingSway * Math.sin((2 * Math.PI * elapsed) / feel.thingSwayTime);
      return Object.freeze({ id: current, amount, lift: amount * (THING_SPEC.hover + sway) });
    },

    /**
     * 浮かぶ項目を受け取る。null か違う ID なら、すぐなしにして、前の番号を無効にする。
     * 新しい ID なら間を置き始める。同じ ID なら何もしない。
     * @param {string|null} id 浮かぶ条件のそろった項目の ID（そろっていなければ null）
     * @returns {number|null} 間を置き始めたら、その待ちの番号（rise に渡す）。ほかは null
     */
    arrive(id) {
      if (id === current) return null;
      current = id;
      if (id === null) {
        stage = 'none';
        return null;
      }
      stage = 'waiting';
      lastTicket += 1;
      return lastTicket;
    },

    /**
     * 浮かび上がり始める。間を置いていて、番号がいちばん新しいときだけ働く。
     * @param {number} ticket arrive が返した番号
     * @returns {boolean} 始めたら true
     */
    rise(ticket) {
      if (stage !== 'waiting' || ticket !== lastTicket) return false;
      stage = 'rising';
      amount = 0;
      elapsed = 0;
      return true;
    },

    /**
     * 浮かび上がる動き（feel.thingRise 秒。0ですぐ）と、上下の動きを進める。
     * @param {number} dt 進める秒数
     * @returns {boolean} 浮かび上がる途中か、feel.thingSway が0より大きくて浮かんでいる間だけ true
     *   （上下しないなら、描き続けない）
     */
    advance(dt) {
      if (stage !== 'rising' && stage !== 'floating') return false;
      elapsed += dt;
      if (stage === 'rising') {
        amount = feel.thingRise > 0 ? Math.min(1, amount + dt / feel.thingRise) : 1;
        if (amount < 1) return true;
        stage = 'floating';
      }
      return feel.thingSway > 0;
    },

    /**
     * 浮かんでいない状態にする。
     * @returns {void}
     */
    reset() {
      stage = 'none';
      current = null;
    },
  };
}
