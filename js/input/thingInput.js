/**
 * @file アイテムを取る操作を、本の状態の変更と、取ったあとの動きに訳す。
 */

import { feel } from '../core/feel.js';

/** @typedef {import('../view/bookHit.js').ThingHit} ThingHit */
/** @typedef {import('../view/charSheetSlide.js').CharSheetSlide} CharSheetSlide */
/** @typedef {import('../view/thingFlight.js').ThingFlight} ThingFlight */
/** @typedef {import('../view/thingFloat.js').ThingFloat} ThingFloat */

/**
 * アイテム1つの操作の口（形は choiceInput.js の ChoiceGrip と同じ）。
 * @typedef {object} ThingGrip
 * @property {(moved: number) => void} release ポインタを離した。moved は触れた所から動いた距離（CSS ピクセル）
 * @property {() => void} leave 取るのをやめる（引き始めるときと打ち切るときに呼ぶ）。本の状態は変えない
 */

/**
 * アイテムを取る操作の口。ポインタのイベントは受けず、hold は turnInput.js から、attend は main.js から呼ばれる。
 * @typedef {object} ThingInput
 * @property {(thing: ThingHit, scale: number) => ThingGrip} hold 浮かぶアイテムに触れた。scale は、
 *   触れたときの配置の、紙面の 1mm の長さ（CSS ピクセル）
 * @property {() => void} attend 毎コマ、取ったあとの動きを進めたあと、シートの出入りを進める前に呼ぶ
 */

/**
 * アイテムを取る操作を作る。
 * @param {object} options 受け取る先
 * @param {(id: string, name: string) => boolean} options.take アイテムを取る（取れたら true）
 * @param {ThingFloat} options.float 浮かぶ状態（いまの高さを読むだけ）
 * @param {ThingFlight} options.flight 取ったあとの動き（ここから始め、届いたものを片付ける）
 * @param {CharSheetSlide} options.slide シートの出入りの状態（届いたら顔を出させる）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @returns {ThingInput} 操作の口
 */
export function createThingInput({ take, float, flight, slide, requestDraw }) {
  return {
    /**
     * 浮かぶアイテムに触れた。
     * @param {ThingHit} thing 触れたアイテム
     * @param {number} scale 紙面の 1mm の長さ（CSS ピクセル）
     * @returns {ThingGrip} この操作の口
     */
    hold(thing, scale) {
      return {
        /**
         * 動かさずに離したら取り、いま見えている位置から、シートへ動かし始める。
         * @param {number} moved 触れた所から動いた距離（CSS ピクセル）
         * @returns {void}
         */
        release(moved) {
          if (moved > feel.dragStart) return;
          const lift = float.active?.lift ?? 0;
          if (!take(thing.id, thing.name)) return;
          const { x, y, size } = thing.spot;
          flight.start({ name: thing.name, picture: thing.picture, from: { x, y: y - lift * scale, size } });
          requestDraw();
        },

        /**
         * 取るのをやめる。持っている状態はないので、何もしない。
         * @returns {void}
         */
        leave() {},
      };
    },

    /**
     * 届いたアイテムを片付ける。シートが出きっていれば書き足す動きに移し、しまってあれば顔を出させる
     * （顔を出すのは、行き先がしまった所のときだけ。slide.nod が決める）。
     * @returns {void}
     */
    attend() {
      if (flight.land(slide.active?.goal === 1)) slide.nod();
    },
  };
}
