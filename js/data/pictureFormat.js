/**
 * @file 絵のデータを、種類の表（core/pictureKind.js）に従って検査し、整える。
 */

import { PICTURE_KINDS, VALUE_TYPE } from '../core/pictureKind.js';
import { isPlainObject } from './plainObject.js';

/**
 * 整えた線1本。kind と、書かれていた値だけを持つ（省いた値は持たない。既定の値は core/pictureKind.js の表）。
 * @typedef {{kind: string, [name: string]: unknown}} Stroke
 */

/**
 * 整えた絵。
 * @typedef {object} Picture
 * @property {number} seed 線の震え、雪、かすれの位置を決める整数
 * @property {ReadonlyArray<Stroke>} strokes 描く順の線
 */

/**
 * 絵の名前ごとの絵。名前で引くときは Object.hasOwn で確かめる。
 * @typedef {{[name: string]: Picture}} Pictures
 */

/**
 * 絵のデータの間違い。
 * @typedef {object} PictureProblem
 * @property {string|null} picture 絵の名前（絵の並びそのものの間違いは null）
 * @property {number|null} stroke 何番目の線か（1から。線の間違いでなければ null）
 * @property {string} message 何が違うかの文
 */

/** 16進の色（#rgb・#rgba・#rrggbb・#rrggbbaa）の形。 */
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
/** 色の関数の中の、0以上の数の形。 */
const COLOR_NUMBER = String.raw`\s*(?:\d+(?:\.\d+)?|\.\d+)\s*`;
/** rgb(r,g,b) と rgba(r,g,b,a) の形。 */
const FUNCTION_COLOR = new RegExp(
  `^(?:rgb\\(${COLOR_NUMBER}(?:,${COLOR_NUMBER}){2}\\)|rgba\\(${COLOR_NUMBER}(?:,${COLOR_NUMBER}){3}\\))$`,
);

/**
 * 絵のデータを厳しく検査する（道具用）。raw は書き換えない。
 * 間違いが1つでもあるときの pictures は、readPictures と同じく、壊れた所を除いたものになる。
 * @param {unknown} raw 絵の名前ごとの絵（JSON として読んだ値）
 * @returns {{pictures: Pictures, problems: PictureProblem[]}} 整えた絵（凍結済み）と、見つけた間違い
 */
export function checkPictures(raw) {
  const problems = [];
  const report = (picture, stroke, message) => problems.push({ picture, stroke, message });
  if (!isPlainObject(raw)) {
    report(null, null, '絵の並びがオブジェクトではない');
    return { pictures: Object.freeze({}), problems };
  }
  return { pictures: parsePictures(raw, report), problems };
}

/**
 * 本を読むときに、絵のデータを整える。例外を出さない。
 * 知らない種類の線と壊れた線だけを飛ばし、知らない値の名前は写さない。
 * 絵がオブジェクトでないか、strokes が配列でない絵は、入れない。整数でない seed は 0 にする。
 * @param {unknown} raw 本のデータの pictures の値（ないときは undefined）
 * @returns {Pictures} 整えた絵（凍結済み）。raw がオブジェクトでなければ空
 */
export function readPictures(raw) {
  return isPlainObject(raw) ? parsePictures(raw, () => {}) : Object.freeze({});
}

/**
 * 絵の並びを整え、見つけた間違いを知らせる。
 * @param {object} raw 絵の名前ごとの絵
 * @param {(picture: string, stroke: number|null, message: string) => void} report 間違いを受け取る口
 * @returns {Pictures} 整えた絵（凍結済み）
 */
function parsePictures(raw, report) {
  const entries = [];
  for (const [name, value] of Object.entries(raw)) {
    const picture = parsePicture(value, (stroke, message) => report(name, stroke, message));
    if (picture !== null) entries.push([name, picture]);
  }
  // fromEntries は、"__proto__" という名前も、ふつうの項目として持たせる。
  return Object.freeze(Object.fromEntries(entries));
}

/**
 * 絵1つを整える。
 * @param {unknown} raw 絵の値
 * @param {(stroke: number|null, message: string) => void} report 間違いを受け取る口
 * @returns {Picture|null} 整えた絵（凍結済み）。絵の形をしていなければ null
 */
function parsePicture(raw, report) {
  if (!isPlainObject(raw)) {
    report(null, '絵がオブジェクトではない');
    return null;
  }
  for (const key of Object.keys(raw)) {
    if (key !== 'seed' && key !== 'strokes') report(null, `知らない値の名前 ${JSON.stringify(key)}`);
  }
  const { seed, strokes } = raw;
  if (!Number.isInteger(seed)) report(null, 'seed が整数ではない');
  if (!Array.isArray(strokes)) {
    report(null, 'strokes が配列ではない');
    return null;
  }
  const parsed = [];
  for (let i = 0; i < strokes.length; i += 1) {
    const stroke = parseStroke(strokes[i], (message) => report(i + 1, message));
    if (stroke !== null) parsed.push(stroke);
  }
  return Object.freeze({
    seed: Number.isInteger(seed) ? seed : 0,
    strokes: Object.freeze(parsed),
  });
}

/**
 * 線1本を整える。
 * @param {unknown} raw 線の値
 * @param {(message: string) => void} report 間違いを受け取る口
 * @returns {Stroke|null} 整えた線（凍結済み）。知らない種類か、壊れた線は null
 */
function parseStroke(raw, report) {
  if (!isPlainObject(raw)) {
    report('線がオブジェクトではない');
    return null;
  }
  if (typeof raw.kind !== 'string' || !Object.hasOwn(PICTURE_KINDS, raw.kind)) {
    report(`知らない種類 ${JSON.stringify(raw.kind) ?? '（kind がない）'}`);
    return null;
  }
  const { required, optional } = PICTURE_KINDS[raw.kind];
  let broken = false;
  for (const name of Object.keys(required)) {
    if (!Object.hasOwn(raw, name)) {
      report(`${name} がない`);
      broken = true;
    }
  }
  const entries = [['kind', raw.kind]];
  for (const [name, value] of Object.entries(raw)) {
    if (name === 'kind') continue;
    const valueRule = Object.hasOwn(required, name) ? required[name]
      : Object.hasOwn(optional, name) ? optional[name] : null;
    if (valueRule === null) {
      report(`知らない値の名前 ${JSON.stringify(name)}`);
      continue;
    }
    const problem = valueProblem(value, valueRule);
    if (problem !== null) {
      report(`${name} ${problem}`);
      broken = true;
      continue;
    }
    entries.push([name, copyValue(value, valueRule)]);
  }
  return broken ? null : Object.freeze(Object.fromEntries(entries));
}

/**
 * 値が、決まりに合うかを調べる。
 * @param {unknown} value 調べる値
 * @param {import('../core/pictureKind.js').ValueRule} valueRule 値の決まり
 * @returns {string|null} 合えば null、合わなければ、値の名前の後に続ける理由の文
 */
function valueProblem(value, valueRule) {
  switch (valueRule.type) {
    case VALUE_TYPE.NUMBER:
      if (!Number.isFinite(value)) return 'が数ではない';
      if (valueRule.integer && !Number.isInteger(value)) return 'が整数ではない';
      if (valueRule.min !== undefined && value < valueRule.min) return `が ${valueRule.min} より小さい`;
      if (valueRule.above !== undefined && value <= valueRule.above) return `が ${valueRule.above} 以下`;
      return null;
    case VALUE_TYPE.POINTS:
      if (!Array.isArray(value)) return 'が配列ではない';
      // Array.from は、抜けた要素も undefined として調べる。
      if (!Array.from(value).every(Number.isFinite)) return 'に数でない座標がある';
      if (value.length % 2 !== 0) return 'の座標の数が奇数';
      if (value.length < valueRule.minPoints * 2) return `の点が ${valueRule.minPoints} つに足りない`;
      return null;
    case VALUE_TYPE.COLOR:
      return isColor(value) ? null : 'が色ではない';
    case VALUE_TYPE.FLAG:
      return typeof value === 'boolean' ? null : 'が true でも false でもない';
    case VALUE_TYPE.STOPS:
      if (!Array.isArray(value) || value.length < 2) return 'が2段以上の配列ではない';
      return Array.from(value).every(isStop) ? null : 'に [位置（0〜1）, 色] でない段がある';
    default:
      return 'の型を調べられない';
  }
}

/**
 * 値が色の文字列かを調べる。キャンバスが読めない色は、色の段で例外になる。
 * @param {unknown} value 調べる値
 * @returns {boolean} 色なら true
 */
function isColor(value) {
  return typeof value === 'string' && (HEX_COLOR.test(value) || FUNCTION_COLOR.test(value));
}

/**
 * 値が色の段1つかを調べる。
 * @param {unknown} stop 調べる値
 * @returns {boolean} [位置（0〜1）, 色] なら true
 */
function isStop(stop) {
  return Array.isArray(stop) && stop.length === 2
    && Number.isFinite(stop[0]) && stop[0] >= 0 && stop[0] <= 1
    && isColor(stop[1]);
}

/**
 * 検査を通った値を、凍結した写しにする。
 * @param {unknown} value 検査を通った値
 * @param {import('../core/pictureKind.js').ValueRule} valueRule 値の決まり
 * @returns {unknown} 写し（配列でない値はそのまま）
 */
function copyValue(value, valueRule) {
  if (valueRule.type === VALUE_TYPE.POINTS) return Object.freeze([...value]);
  if (valueRule.type === VALUE_TYPE.STOPS) return Object.freeze(value.map((stop) => Object.freeze([...stop])));
  return value;
}
