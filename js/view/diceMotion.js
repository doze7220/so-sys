/**
 * @file ダイスの動きの段階（なし、置かれている）と、現れる度合い、ダイスごとの目・位置・高さ・向きを持つ。
 */

import { feel } from '../core/feel.js';
import { createRng } from '../core/rng.js';
import { DIE_SIDES, faceUp } from './dieShape.js';

/** まだ振っていないダイスの、ひねる角度の幅（ラジアン。0 を中心に、この半分まで） */
const TURN_RANGE = 1.1;

/**
 * ダイス1個の様子。
 * @typedef {object} DieState
 * @property {number} eye 上を向いている目
 * @property {ReadonlyArray<number>} rotation 向き（dieShape.js の回転）
 * @property {number | null} u 置き場所（trialPlace.js の zone）の幅に対する横の割合。null は置く所（spots）
 * @property {number | null} v 置き場所の高さに対する縦の割合。null は置く所
 * @property {number} height 浮いている高さ（CSS ピクセル）
 */

/**
 * 置かれているダイスの様子。
 * @typedef {object} ActiveDice
 * @property {string} id ダイスのある項目の ID
 * @property {number} rise 現れた度合い（0〜1）
 * @property {ReadonlyArray<Readonly<DieState>>} dice ダイス（戦闘は前の半分が読者）
 * @property {Readonly<import('../book/trials.js').CheckOutcome
 *   | import('../book/trials.js').FightOutcome> | null} outcome 出ている結果（まだ振っていなければ null）
 */

/**
 * ダイスの動きの状態と、その操作の口。
 * 段階と位置は、ここだけが持つ。動かすのは操作の受け取り（input/diceInput.js）と main.js だけで、
 * 描画は active（Scene.trial に入れた値）を読むだけとする。操作は描画を呼ばず、時間も待たない。
 * @typedef {object} DiceMotion
 * @property {Readonly<ActiveDice> | null} active いまの写し（ダイスがなければ null）
 * @property {(id: string, options: { count: number, eyes: ReadonlyArray<number> | null,
 *   outcome: ActiveDice['outcome'] }) => void} arrive 項目にダイスを置く
 * @property {() => void} leave ダイスをなくす
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（次のコマも要るなら true）
 * @property {() => void} reset 本を作り直したとき。ダイスがない状態にする
 */

/**
 * 項目の何番目のダイスかから、乱数の種を作る。開くたびに、同じ目と向きになる。
 * @param {string} id 項目の ID
 * @param {number} index 何番目のダイスか
 * @returns {number} 32ビットの種
 */
function seedOf(id, index) {
  return Array.from(`${id}#${index}`)
    .reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0, 7);
}

/**
 * ダイスの動きの状態を作る。
 * @returns {DiceMotion} ダイスがない状態
 */
export function createDiceMotion() {
  /** @type {string | null} ダイスのある項目の ID（ダイスがなければ null） */
  let current = null;
  /** 現れた度合い */
  let rise = 0;
  /** @type {ReadonlyArray<Readonly<DieState>>} */
  let dice = Object.freeze([]);
  /** @type {ActiveDice['outcome']} */
  let shown = null;

  /**
   * ダイスがない状態にする。
   * @returns {void}
   */
  function clear() {
    current = null;
    rise = 0;
    dice = Object.freeze([]);
    shown = null;
  }

  return {
    /**
     * いまの写し。
     * @returns {Readonly<ActiveDice> | null} ダイスがなければ null
     */
    get active() {
      return current === null ? null : Object.freeze({ id: current, rise, dice, outcome: shown });
    },

    /**
     * 項目にダイスを置く。目の指定がなければ、項目と何番目かで決まる目にする。
     * feel.diceRise が 0 なら、すぐ現れた形にする。
     * @param {string} id 項目の ID
     * @param {object} options 指定
     * @param {number} options.count ダイスの数
     * @param {ReadonlyArray<number> | null} options.eyes 残っている目（なければ null）
     * @param {ActiveDice['outcome']} options.outcome 残っている結果（なければ null）
     * @returns {void}
     */
    arrive(id, { count, eyes, outcome }) {
      current = id;
      shown = outcome;
      rise = feel.diceRise > 0 ? 0 : 1;
      dice = Object.freeze(Array.from({ length: count }, (_, index) => {
        const random = createRng(seedOf(id, index));
        const eye = eyes?.[index] ?? 1 + Math.floor(random() * DIE_SIDES.length);
        const rotation = Object.freeze(faceUp(eye, (random() - 0.5) * TURN_RANGE));
        return Object.freeze({ eye, rotation, u: null, v: null, height: 0 });
      }));
    },

    leave: clear,

    /**
     * 現れる動き（feel.diceRise 秒）を進める。
     * @param {number} dt 進める秒数
     * @returns {boolean} 現れる途中なら true（置かれているだけなら false）
     */
    advance(dt) {
      if (current === null || rise >= 1) return false;
      rise = feel.diceRise > 0 ? Math.min(1, rise + dt / feel.diceRise) : 1;
      return rise < 1;
    },

    reset: clear,
  };
}
