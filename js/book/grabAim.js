/**
 * @file 狙いのずれを決め、つかんだ枚数に加えて、まとめてめくる枚数を決める。
 */

import { feel } from '../core/feel.js';

/**
 * 狙いのずれ。-r〜r（r は feel.aimSpread を整数に丸めた値）の整数を、同じ確からしさで1つ返す。
 * 呼ぶたびに乱数を1つ引く。
 * @param {() => number} random 0以上1未満を返す乱数（core/rng.js で作る）
 * @returns {number} ずらす枚数（-r 以上 r 以下の整数）
 */
export function aimOffset(random) {
  const r = Math.round(feel.aimSpread);
  return Math.floor(random() * (2 * r + 1)) - r;
}

/**
 * つかんだ枚数に狙いのずれ（aimOffset）を足し、1〜limit に丸める。
 * 呼ぶたびに乱数を1つ引くので、1回のめくりで呼ぶのは1回だけにする。
 * @param {number} grabbed つかんだ所の枚数（整数）
 * @param {number} limit めくれる枚数の上限（1以上の整数）
 * @param {() => number} random 0以上1未満を返す乱数（core/rng.js で作る）
 * @returns {number} めくる枚数（1以上 limit 以下の整数）
 */
export function aimSheets(grabbed, limit, random) {
  return Math.min(limit, Math.max(1, grabbed + aimOffset(random)));
}
