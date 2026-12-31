/**
 * @file ダイスの目を決める。次に出る目の指定を持つ。
 */

import { FIGHT_DICE } from '../core/trialSpec.js';
import { DIE_FACES } from '../data/charSheetFormat.js';

/**
 * ダイスの目と、その口。
 * @typedef {object} Dice
 * @property {(count: number) => number[]} roll count 個の目（1〜DIE_FACES）の並びを返す
 * @property {(eyes: ReadonlyArray<number>) => void} preset 次に出る目を指定する
 */

/**
 * ダイスを作る。
 * @param {() => number} random 0以上1未満の値を返す乱数（core/rng.js のもの）。目を決めることだけに使う
 * @returns {Dice} 新しいダイス
 */
export function createDice(random) {
  /** 指定されて、まだ出ていない目（先頭から使う）。 */
  let queued = [];

  return {
    /**
     * 目を count 個返す。指定があれば先頭から使い、使い終えたら乱数で決める（指定がある間は乱数を引かない）。
     * @param {number} count ダイスの数
     * @returns {number[]} 1〜DIE_FACES の目の並び
     */
    roll(count) {
      return Array.from({ length: count }, () => queued.shift() ?? 1 + Math.floor(random() * DIE_FACES));
    },

    /**
     * 次に出る目を指定する（確認用）。前の指定は捨てる。
     * @param {ReadonlyArray<number>} eyes 目の並び。1〜DIE_FACES の整数でない値は飛ばし、残りの FIGHT_DICE 個までを使う
     * @returns {void}
     */
    preset(eyes) {
      queued = eyes
        .filter((eye) => Number.isInteger(eye) && eye >= 1 && eye <= DIE_FACES)
        .slice(0, FIGHT_DICE);
    },
  };
}
