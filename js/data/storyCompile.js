/**
 * @file 文章を読み、検査し、間違いがなければ本のデータの文字列にする。エンジンは使わない。
 */

import { bookDataOf } from './storyBook.js';
import { checkStory } from './storyCheck.js';
import { readStory } from './storyText.js';

/**
 * 文章を、本のファイル（book.json）の中身にする。読む、検査する、変換するを、この順に呼ぶ。
 * 注意だけなら作り、間違いが1つでもあれば作らない。同じ文章からは、同じ文字列ができる。
 * @param {string} text 文章のファイルの中身
 * @param {(ch: string) => boolean} hasGlyph 1字を受け取り、本の書体に字があるかを返す関数
 * @returns {{json: string|null, problems: import('./storyText.js').Problem[]}}
 *   本のファイルに書く文字列（間違いがあれば null）と、行の順に並べた知らせ（行のないものが先頭）
 */
export function compileStory(text, hasGlyph) {
  const { story, problems: written } = readStory(text);
  const problems = [...written, ...checkStory(story, hasGlyph)].sort(byLine);
  const json = problems.some(isError)
    ? null
    : `${JSON.stringify(bookDataOf(story), null, 2)}\n`;
  return { json, problems };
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
