/**
 * @file 本のデータの形を検査し、エンジンが使う形に整える。
 */

import { PAGE_KIND } from '../core/pageKind.js';

/**
 * 本の1ページ。
 * @typedef {object} Page
 * @property {string} type ページの種類（PAGE_KIND の値）
 * @property {number} [number] 項目番号（NUMBER のページだけ。1以上の整数）
 * @property {string} [text] 本文（TEXT のページだけ。'\n' が段落の区切り）
 * @property {string|null} [title] 表紙に書く題名（COVER のページだけ。裏表紙と、題名がない本では null）
 * @property {string|null} [leather] 革の色 '#rrggbb'（COVER のページだけ。null は標準の色）
 */

/**
 * 表紙と裏表紙の見た目の指定。
 * @typedef {object} Cover
 * @property {string|null} leather 革の色 '#rrggbb'（指定がないときは null）
 */

/**
 * 整えた本。
 * @typedef {object} Book
 * @property {string} id 本の識別子（ページが1枚もない本を emptyBook で作ったときは空）
 * @property {string|null} title 題名（ないときは null）
 * @property {Cover} cover 表紙と裏表紙の見た目の指定
 * @property {Page[]} pages ページの並び（数は必ず偶数）
 */

/**
 * ページが1枚もない本を作る。
 * @returns {Book} 新しい本
 */
export function emptyBook() {
  return { id: '', title: null, cover: { leather: null }, pages: [] };
}

/**
 * 本のファイルの中身を検査し、本に整える。
 * ページ数が奇数のときは、末尾に白いページを1枚足す。raw は書き換えない。知らない項目は写さない。
 * @param {unknown} raw JSON として読んだ値
 * @returns {{book: Book|null, problem: string|null}} 成功すれば book、形が違えば problem に理由の文
 */
export function parseBook(raw) {
  if (!isPlainObject(raw)) {
    return fail('本のデータがオブジェクトではない');
  }
  const { id, title, cover, pages } = raw;
  if (typeof id !== 'string' || id === '') {
    return fail('id が空でない文字列ではない');
  }
  if (title !== undefined && typeof title !== 'string') {
    return fail('title が文字列ではない');
  }
  const parsedCover = parseCover(cover);
  if (parsedCover.problem !== null) {
    return fail(parsedCover.problem);
  }
  if (!Array.isArray(pages)) {
    return fail('pages が配列ではない');
  }

  const parsed = [];
  for (let i = 0; i < pages.length; i += 1) {
    const { page, problem } = parsePage(pages[i]);
    if (problem !== null) {
      return fail(`pages[${i}]（${i + 1}ページ目）: ${problem}`);
    }
    parsed.push(page);
  }
  if (parsed.length % 2 !== 0) {
    parsed.push({ type: PAGE_KIND.BLANK });
  }

  return {
    book: { id, title: title ?? null, cover: parsedCover.cover, pages: parsed },
    problem: null,
  };
}

/**
 * cover の値を検査して写す。知らない項目は写さない。
 * cover に項目を足すときは、この検査に加えて、book/bookState.js の表紙のページと、
 * view/coverView.js にも書き足す。
 * @param {unknown} raw cover の値（省略されていれば undefined）
 * @returns {{cover: Cover|null, problem: string|null}} 成功すれば cover、形が違えば problem に理由の文
 */
function parseCover(raw) {
  if (raw === undefined) {
    return { cover: { leather: null }, problem: null };
  }
  if (!isPlainObject(raw)) {
    return { cover: null, problem: 'cover がオブジェクトではない' };
  }
  const { leather } = raw;
  if (leather === undefined) {
    return { cover: { leather: null }, problem: null };
  }
  if (typeof leather !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(leather)) {
    return { cover: null, problem: 'cover.leather が #rrggbb の形の文字列ではない' };
  }
  return { cover: { leather }, problem: null };
}

/**
 * 1ページ分の値を検査して写す。本のファイルに書ける種類は、ここで扱うものだけ。
 * @param {unknown} raw ページの値
 * @returns {{page: Page|null, problem: string|null}} 成功すれば page、形が違えば problem に理由の文
 */
function parsePage(raw) {
  if (!isPlainObject(raw)) {
    return { page: null, problem: 'ページがオブジェクトではない' };
  }
  switch (raw.type) {
    case PAGE_KIND.NUMBER:
      if (!Number.isInteger(raw.number) || raw.number < 1) {
        return { page: null, problem: 'number が1以上の整数ではない' };
      }
      return { page: { type: raw.type, number: raw.number }, problem: null };
    case PAGE_KIND.TEXT:
      if (typeof raw.text !== 'string') {
        return { page: null, problem: 'text が文字列ではない' };
      }
      return { page: { type: raw.type, text: raw.text }, problem: null };
    default:
      return { page: null, problem: `type が知らない値（${JSON.stringify(raw.type)}）` };
  }
}

/**
 * 配列でも null でもないオブジェクトかを調べる。
 * @param {unknown} value 調べる値
 * @returns {boolean} オブジェクトなら true
 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 検査の失敗の戻り値を作る。
 * @param {string} problem どこがどう違うかの文
 * @returns {{book: null, problem: string}} 失敗の戻り値
 */
function fail(problem) {
  return { book: null, problem };
}
