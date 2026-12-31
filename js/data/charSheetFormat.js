/**
 * @file キャラクターシートのデータ（数字の欄の決め方、初めの持ち物、戦闘に使う欄、項目の書き直し）の形と数字の範囲を決め、検査して整える。
 */

import { isPlainObject } from './plainObject.js';

/** 数字の欄の数字の、下の端。数字の範囲はここと STAT_MAX だけで決める。 */
export const STAT_MIN = 0;
/** 数字の欄の数字の、上の端。 */
export const STAT_MAX = 99;
/** 初めの数字を決めるダイス1個の面の数（目は 1〜DIE_FACES）。 */
export const DIE_FACES = 6;

/**
 * 数字の欄の、初めの数字の決め方。初めの数字は add + ceil(dice 個のダイスの目の合計 ÷ divide)。
 * @typedef {object} StatRule
 * @property {string} name 欄の名前（空でない文字列。本の中で重ならない）
 * @property {number} add 足す数（0以上の整数）
 * @property {number} dice 振るダイスの数（0以上の整数。0 なら初めの数字はいつも add）
 * @property {number} divide ダイスの合計を割る数（1以上の整数。割り切れなければ切り上げる）
 */

/**
 * 本のキャラクターシートの決め方。欄か持ち物の、どちらかは必ず1つ以上ある。
 * @typedef {object} CharSheetRules
 * @property {StatRule[]} stats 数字の欄の並び（書いた順がシートの並び。ないときは空）
 * @property {string[]} belongings 初めの持ち物の名前の並び（ないときは空）
 * @property {FightStats} [fight] 戦闘に使う欄（戦闘のない本は、この鍵そのものを持たない）
 */

/**
 * 戦闘に使う欄の名前。2つは違う欄。
 * @typedef {object} FightStats
 * @property {string} skill 比べる欄にする、欄の名前
 * @property {string} life 減る欄にする、欄の名前
 */

/**
 * 項目が起こす、数字の書き直し1つ。
 * @typedef {object} StatChange
 * @property {string} stat 欄の名前
 * @property {number} by 増減（0でない整数で、大きさは STAT_MAX 以下）
 */

/**
 * 欄の初めの数字の、最小と最大を返す。
 * @param {Pick<StatRule, 'add'|'dice'|'divide'>} rule 欄の決め方
 * @returns {{min: number, max: number}} ダイスがすべて 1 のときと、すべて DIE_FACES のときの初めの数字
 */
export function statRange({ add, dice, divide }) {
  return { min: add + Math.ceil(dice / divide), max: add + Math.ceil((dice * DIE_FACES) / divide) };
}

/**
 * 欄の決め方（名前を除く）が正しいかを調べる。
 * 本のデータ（parseCharSheet）と文章のファイル（storyText.js）は、どちらもこれで調べる。
 * @param {{add: unknown, dice: unknown, divide: unknown}} rule 欄の決め方
 * @returns {string|null} 正しければ null、違えば理由の文
 */
export function statRuleProblem({ add, dice, divide }) {
  if (!Number.isInteger(add) || add < 0) return 'add（足す数）が 0 以上の整数ではない';
  if (!Number.isInteger(dice) || dice < 0) return 'dice（ダイスの数）が 0 以上の整数ではない';
  if (!Number.isInteger(divide) || divide < 1) return 'divide（割る数）が 1 以上の整数ではない';
  if (statRange({ add, dice, divide }).max > STAT_MAX) return `初めの数字の最大が ${STAT_MAX} を超える`;
  return null;
}

/**
 * 本のデータの sheet の値を検査して写す。raw は書き換えない。知らない項目は写さない。
 * stats と belongings は省ける（空の並びにする）。名前の長さと欄の数は調べない。
 * fight は省ける（鍵を持たせない）。書くなら、skill と life は stats にある、違う欄の名前。
 * @param {unknown} raw sheet の値（省略されていれば undefined）
 * @returns {{charSheet: CharSheetRules|null, problem: string|null}} 成功すれば charSheet
 *   （省いたか、欄も持ち物もないときは null）、形が違えば problem に理由の文
 */
export function parseCharSheet(raw) {
  /**
   * 検査の失敗の戻り値を作る。
   * @param {string} problem どこがどう違うかの文
   * @returns {{charSheet: null, problem: string}} 失敗の戻り値
   */
  const fail = (problem) => ({ charSheet: null, problem });
  if (raw === undefined) return { charSheet: null, problem: null };
  if (!isPlainObject(raw)) return fail('sheet がオブジェクトではない');
  const { stats = [], belongings = [], fight } = raw;
  if (!Array.isArray(stats)) return fail('sheet.stats が配列ではない');
  if (!Array.isArray(belongings)) return fail('sheet.belongings が配列ではない');

  const parsedStats = [];
  const names = new Set();
  for (let i = 0; i < stats.length; i += 1) {
    const place = `sheet.stats[${i}]`;
    if (!isPlainObject(stats[i])) return fail(`${place}: 欄がオブジェクトではない`);
    const { name, add, dice, divide } = stats[i];
    if (typeof name !== 'string' || name === '') return fail(`${place}: name が空でない文字列ではない`);
    if (names.has(name)) return fail(`${place}（${name}）: 欄の名前が重なっている`);
    names.add(name);
    const problem = statRuleProblem({ add, dice, divide });
    if (problem !== null) return fail(`${place}（${name}）: ${problem}`);
    parsedStats.push({ name, add, dice, divide });
  }

  for (let i = 0; i < belongings.length; i += 1) {
    if (typeof belongings[i] !== 'string' || belongings[i] === '') {
      return fail(`sheet.belongings[${i}] が空でない文字列ではない`);
    }
  }

  // 欄も持ち物もない sheet を null にする前に調べる（ない欄を指す fight を見逃さない）。
  if (fight !== undefined) {
    if (!isPlainObject(fight)) return fail('sheet.fight がオブジェクトではない');
    for (const key of ['skill', 'life']) {
      if (!names.has(fight[key])) return fail(`sheet.fight.${key}: 欄 ${JSON.stringify(fight[key])} がない`);
    }
    if (fight.skill === fight.life) return fail('sheet.fight: skill と life が同じ欄');
  }

  if (parsedStats.length === 0 && belongings.length === 0) return { charSheet: null, problem: null };
  const charSheet = { stats: parsedStats, belongings: [...belongings] };
  if (fight !== undefined) charSheet.fight = { skill: fight.skill, life: fight.life };
  return { charSheet, problem: null };
}

/**
 * 項目の changes の値を検査して写す。raw は書き換えない。知らない項目は写さない。
 * @param {unknown} raw changes の値（省略されていれば undefined）
 * @param {ReadonlyArray<string>} statNames 本にある欄の名前
 * @returns {{changes: StatChange[]|null, problem: string|null}} 成功すれば changes
 *   （省いたか、1つもないときは null）、形が違えば problem に理由の文
 */
export function parseChanges(raw, statNames) {
  /**
   * 検査の失敗の戻り値を作る。
   * @param {string} problem どこがどう違うかの文
   * @returns {{changes: null, problem: string}} 失敗の戻り値
   */
  const fail = (problem) => ({ changes: null, problem });
  if (raw === undefined) return { changes: null, problem: null };
  if (!Array.isArray(raw)) return fail('changes が配列ではない');

  const changes = [];
  for (let i = 0; i < raw.length; i += 1) {
    const place = `changes[${i}]`;
    if (!isPlainObject(raw[i])) return fail(`${place}: 書き直しがオブジェクトではない`);
    const { stat, by } = raw[i];
    if (!statNames.includes(stat)) return fail(`${place}: 欄 ${JSON.stringify(stat)} がない`);
    if (!Number.isInteger(by) || by === 0 || Math.abs(by) > STAT_MAX) {
      return fail(`${place}: by が 0 でない、大きさ ${STAT_MAX} 以下の整数ではない`);
    }
    changes.push({ stat, by });
  }
  return { changes: changes.length === 0 ? null : changes, problem: null };
}
