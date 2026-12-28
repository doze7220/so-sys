/**
 * @file 文章と絵のデータを読み、検査し、間違いがなければ本のデータの文字列にする。エンジンは使わない。
 */

import { checkPictures } from './pictureFormat.js';
import { isPlainObject } from './plainObject.js';
import { bookDataOf, usedPictureNames } from './storyBook.js';
import { checkStory } from './storyCheck.js';
import { readStory } from './storyText.js';

/**
 * 文章と絵のデータを、本のファイル（book.json）の中身にする。読む、検査する、変換するを、この順に呼ぶ。
 * 注意だけなら作り、間違いが1つでもあれば作らない。同じ文章と絵からは、同じ文字列ができる。
 * 本のデータの pictures には、項目が使う絵（アイテムの絵を含む）だけを、絵のファイルの順に入れる（1つもなければ pictures を書かない）。
 * @param {string} text 文章のファイルの中身
 * @param {(ch: string) => boolean} hasGlyph 1字を受け取り、本の書体に字があるかを返す関数
 * @param {unknown} [art] 絵のファイル（art.json）を JSON として読んだ値（ファイルがなければ null）
 * @returns {{json: string|null, problems: import('./storyText.js').Problem[]}}
 *   本のファイルに書く文字列（間違いがあれば null）と、行の順に並べた知らせ（行のないものが先頭）
 */
export function compileStory(text, hasGlyph, art = null) {
  const { story, problems: written } = readStory(text);
  const checked = art === null
    ? { pictures: {}, problems: [] }
    : checkPictures(art);
  // 壊れた絵を「ない」と知らせ直さないように、名前は整える前の値から取る。
  const names = isPlainObject(art) ? Object.keys(art) : [];
  const problems = [
    ...written,
    ...checked.problems.map(pictureProblemOf),
    ...checkStory(story, hasGlyph, names),
  ].sort(byLine);
  if (problems.some(isError)) {
    return { json: null, problems };
  }
  const used = usedPictureNames(story.items);
  const pictures = Object.entries(checked.pictures).filter(([name]) => used.has(name));
  return { json: jsonOf(bookDataOf(story), pictures), problems };
}

/**
 * 絵のデータの間違いを、知らせの形にする。
 * @param {import('./pictureFormat.js').PictureProblem} problem 絵のデータの間違い
 * @returns {import('./storyText.js').Problem} 行と項目のない、絵を指す知らせ
 */
function pictureProblemOf({ picture, stroke, message }) {
  return { level: 'error', line: null, item: null, message, picture: { name: picture, stroke } };
}

/**
 * 本のファイルに書く文字列を作る。2字下げの JSON の最後に pictures を足す。
 * 座標が1つ1行にならないように、絵は線1本を1行に詰めて書く。
 * @param {object} data pictures を除いた、本のファイルに書く値
 * @param {[string, import('./pictureFormat.js').Picture][]} pictures 書く絵の、名前と中身の組
 * @returns {string} 改行で終わる JSON の文字列
 */
function jsonOf(data, pictures) {
  const json = JSON.stringify(data, null, 2);
  if (pictures.length === 0) return `${json}\n`;
  const body = pictures.map(pictureJsonOf).join(',\n');
  // 最後の「改行と }」を外して、pictures を続ける。
  return `${json.slice(0, -2)},\n  "pictures": {\n${body}\n  }\n}\n`;
}

/**
 * 絵1つを、pictures の中に書く文字列にする。
 * @param {[string, import('./pictureFormat.js').Picture]} entry 名前と絵
 * @returns {string} 4字下げで始まる、名前と絵の文字列
 */
function pictureJsonOf([name, { seed, strokes }]) {
  const lines = strokes.map((stroke) => `        ${JSON.stringify(stroke)}`).join(',\n');
  const list = strokes.length === 0 ? '[]' : `[\n${lines}\n      ]`;
  return `    ${JSON.stringify(name)}: {\n      "seed": ${seed},\n      "strokes": ${list}\n    }`;
}

/**
 * 知らせを行の順に並べるための比べ方。行のないものは、1行目より前にする。
 * @param {import('./storyText.js').Problem} a 知らせ
 * @param {import('./storyText.js').Problem} b 知らせ
 * @returns {number} a が前なら負、後なら正、同じ行なら 0
 */
function byLine(a, b) {
  return (a.line ?? 0) - (b.line ?? 0);
}

/**
 * 知らせが間違いかを調べる。
 * @param {import('./storyText.js').Problem} problem 知らせ
 * @returns {boolean} 間違いなら true
 */
function isError(problem) {
  return problem.level === 'error';
}
