/**
 * @file 項目の判定（check）と戦闘（fight）の形と数の範囲を決め、検査して整える。
 */

import { STAT_MAX, STAT_MIN } from './charSheetFormat.js';
import { isPlainObject } from './plainObject.js';

/**
 * 項目の判定。
 * @typedef {object} CheckRule
 * @property {string} stat 判定に使う欄の名前
 * @property {number} cost 判定で減る数（STAT_MIN〜STAT_MAX の整数。0 なら減らない）
 */

/**
 * 項目の戦闘の相手。
 * @typedef {object} FightRule
 * @property {string} name 相手の名前（空でない文字列。長さは調べない）
 * @property {number} skill 相手の比べる数（STAT_MIN〜STAT_MAX の整数）
 * @property {number} life 相手の減る数（1〜STAT_MAX の整数）
 */

/**
 * 値が、下の端から STAT_MAX までの整数かを返す。
 * @param {unknown} value 調べる値
 * @param {number} min 下の端
 * @returns {boolean} 範囲の中の整数なら true
 */
function isStatNumber(value, min) {
  return Number.isInteger(value) && value >= min && value <= STAT_MAX;
}

/**
 * 項目の check の値を検査して写す。raw は書き換えない。知らない項目は写さない。
 * @param {unknown} raw check の値（省略されていれば undefined）
 * @param {ReadonlyArray<string>} statNames 本にある欄の名前
 * @returns {{check: CheckRule|null, problem: string|null}} 成功すれば check
 *   （省いたときは null）、形が違えば problem に理由の文
 */
export function parseCheck(raw, statNames) {
  /**
   * 検査の失敗の戻り値を作る。
   * @param {string} problem どこがどう違うかの文
   * @returns {{check: null, problem: string}} 失敗の戻り値
   */
  const fail = (problem) => ({ check: null, problem });
  if (raw === undefined) return { check: null, problem: null };
  if (!isPlainObject(raw)) return fail('check がオブジェクトではない');
  const { stat, cost } = raw;
  if (!statNames.includes(stat)) return fail(`check: 欄 ${JSON.stringify(stat)} がない`);
  if (!isStatNumber(cost, STAT_MIN)) return fail(`check: cost が ${STAT_MIN}〜${STAT_MAX} の整数ではない`);
  return { check: { stat, cost }, problem: null };
}

/**
 * 項目の fight の値を検査して写す。raw は書き換えない。知らない項目は写さない。
 * 本に戦闘の欄（sheet.fight）があるかは、ここでは調べない（data/bookFormat.js が調べる）。
 * @param {unknown} raw fight の値（省略されていれば undefined）
 * @returns {{fight: FightRule|null, problem: string|null}} 成功すれば fight
 *   （省いたときは null）、形が違えば problem に理由の文
 */
export function parseFight(raw) {
  /**
   * 検査の失敗の戻り値を作る。
   * @param {string} problem どこがどう違うかの文
   * @returns {{fight: null, problem: string}} 失敗の戻り値
   */
  const fail = (problem) => ({ fight: null, problem });
  if (raw === undefined) return { fight: null, problem: null };
  if (!isPlainObject(raw)) return fail('fight がオブジェクトではない');
  const { name, skill, life } = raw;
  if (typeof name !== 'string' || name === '') return fail('fight: name が空でない文字列ではない');
  if (!isStatNumber(skill, STAT_MIN)) return fail(`fight: skill が ${STAT_MIN}〜${STAT_MAX} の整数ではない`);
  if (!isStatNumber(life, 1)) return fail(`fight: life が 1〜${STAT_MAX} の整数ではない`);
  return { fight: { name, skill, life }, problem: null };
}
