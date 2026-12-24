/**
 * @file つかんだ枚数に狙いのずれを加えて、まとめてめくる枚数を決める。
 */

import { feel } from '../core/feel.js';

/**
 * つかんだ枚数に、-r〜r（r は feel.aimSpread を整数に丸めた値）の整数を同じ確からしさで
 * 1つ足し、1〜limit に丸める。呼ぶたびに乱数を1つ引くので、1回のめくりで呼ぶのは1回だけにする。
 * @param {number} grabbed つかんだ所の枚数（整数）
 * @param {number} limit めくれる枚数の上限（1以上の整数）
 * @param {() => number} random 0以上1未満を返す乱数（core/rng.js で作る）
 * @returns {number} めくる枚数（1以上 limit 以下の整数）
 */
export function aimSheets(grabbed, limit, random) {
  const r = Math.round(feel.aimSpread);
  const offset = Math.floor(random() * (2 * r + 1)) - r;
  return Math.min(limit, Math.max(1, grabbed + offset));
}
