/**
 * @file 値が、配列でも null でもないオブジェクトかを調べる。
 */

/**
 * 配列でも null でもないオブジェクトかを調べる。
 * @param {unknown} value 調べる値
 * @returns {boolean} オブジェクトなら true
 */
export function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
