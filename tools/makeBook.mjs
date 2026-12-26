/**
 * @file 本のフォルダの文章のファイルと絵のファイルを読み、本のデータを書き出し、間違いと注意を知らせる。
 */

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { readFontChars } from '../js/data/fontChars.js';
import { compileStory } from '../js/data/storyCompile.js';
import { FONT_URL } from '../js/view/bookFont.js';

/** 本のフォルダの中の、文章のファイルの名前。 */
const STORY_FILE = 'story.txt';
/** 本のフォルダの中の、絵のファイルの名前（なくてよい）。 */
const ART_FILE = 'art.json';
/** 本のフォルダの中の、本のデータのファイルの名前。 */
const BOOK_FILE = 'book.json';
/** 知らせの重さの呼び名。 */
const LEVEL_NAMES = { error: '間違い', warning: '注意' };

makeBook(process.argv[2]);

/**
 * 本のフォルダの文章のファイルと、あれば絵のファイルから、本のデータのファイルを作る。
 * 知らせを1件1行で出し、最後の行に件数と、本のデータを書き換えたかを出す。
 * 間違いがあるとき、読めないとき、書けないときは、本のデータを変えずに、終了コードを 1 にする。
 * @param {string|undefined} folder 本のフォルダ（指定がないときは使い方を出す）
 * @returns {void}
 */
function makeBook(folder) {
  if (folder === undefined) {
    fail('使い方：node tools/makeBook.mjs <本のフォルダ>');
    return;
  }
  if (!isFolder(folder)) {
    fail(`本のフォルダ「${folder}」がない`);
    return;
  }
  const text = readText(join(folder, STORY_FILE));
  if (text === null) return;
  const art = readArt(join(folder, ART_FILE));
  if (art === undefined) return;
  const hasGlyph = readGlyphs(fileURLToPath(FONT_URL));
  if (hasGlyph === null) return;

  const { json, problems } = compileStory(text, hasGlyph, art);
  for (const problem of problems) {
    console.log(lineOf(problem));
  }
  const errors = problems.filter((problem) => problem.level === 'error').length;
  const counts = `間違い ${errors} 件、注意 ${problems.length - errors} 件。`;
  if (json === null) {
    console.log(`${counts}${BOOK_FILE} は書き換えていない。`);
    process.exitCode = 1;
    return;
  }
  const bookPath = join(folder, BOOK_FILE);
  try {
    writeFileSync(bookPath, json);
  } catch (error) {
    fail(`「${bookPath}」を書けない（${error.code ?? error.message}）`);
    return;
  }
  console.log(`${counts}${BOOK_FILE} を書き換えた。`);
}

/**
 * 場所がフォルダかを調べる。
 * @param {string} path 調べる場所
 * @returns {boolean} フォルダなら true（ないとき、調べられないときは false）
 */
function isFolder(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * 絵のファイルを JSON として読む。読めないときは理由を知らせる。
 * @param {string} path 絵のファイルの場所
 * @returns {unknown} 読んだ値。ファイルがなければ null、読めないときは undefined
 */
function readArt(path) {
  if (!existsSync(path)) return null;
  const text = readText(path);
  if (text === null) return undefined;
  try {
    return JSON.parse(text);
  } catch (error) {
    fail(`${LEVEL_NAMES.error}　${ART_FILE}：JSON として読めない（${error.message}）。${BOOK_FILE} は書き換えていない。`);
    return undefined;
  }
}

/**
 * ファイルを UTF-8 として読む。読めないときは理由を知らせる。
 * @param {string} path ファイルの場所
 * @returns {string|null} ファイルの中身（読めないときは null）
 */
function readText(path) {
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    fail(error.code === 'ENOENT'
      ? `「${path}」がない`
      : `「${path}」を読めない（${error.code ?? error.message}）`);
    return null;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail(`「${path}」が UTF-8 ではない。メモ帳の「名前を付けて保存」で、UTF-8 を選んで保存し直す`);
    return null;
  }
}

/**
 * 本の書体を読み、字があるかを返す関数を作る。読めないときは理由を知らせる。
 * @param {string} path 書体のファイルの場所
 * @returns {((ch: string) => boolean)|null} 1字を受け取り、書体に字があるかを返す関数（読めないときは null）
 */
function readGlyphs(path) {
  try {
    const chars = readFontChars(readFileSync(path), brotliDecompressSync);
    return (ch) => chars.has(ch.codePointAt(0));
  } catch (error) {
    fail(`本の書体「${path}」を読めないため、文章を調べられない（${error.message}）`);
    return null;
  }
}

/**
 * 知らせを、1行の文にする。行と項目は、指せないときは省く。
 * @param {import('../js/data/storyText.js').Problem} problem 知らせ
 * @returns {string} 「間違い　story.txt 47行目　項目のID（見出し）：…」か、
 *   絵のファイルの知らせは「間違い　art.json　絵「名前」の3番目：…」の形の文
 */
function lineOf({ level, line, item, message, picture }) {
  const parts = picture === undefined ? storyPlaceOf(line, item) : picturePlaceOf(picture);
  return `${[LEVEL_NAMES[level], ...parts].filter((part) => part !== '').join('　')}：${message}`;
}

/**
 * 文章のファイルの知らせが指す所を作る。
 * @param {number|null} line 1から数えた行
 * @param {{id: string|null, heading: string}|null} item 知らせる項目
 * @returns {string[]} ファイルと行、項目（指せないものは空）
 */
function storyPlaceOf(line, item) {
  const place = line === null ? STORY_FILE : `${STORY_FILE} ${line}行目`;
  const heading = item?.heading ? `（${item.heading}）` : '';
  return [place, `${item?.id ?? ''}${heading}`];
}

/**
 * 絵のファイルの知らせが指す所を作る。
 * @param {{name: string|null, stroke: number|null}} picture 絵の名前と、何番目の線か
 * @returns {string[]} ファイル、絵と線（指せないものは空）
 */
function picturePlaceOf({ name, stroke }) {
  const at = stroke === null ? '' : `の${stroke}番目`;
  return [ART_FILE, name === null ? '' : `絵「${name}」${at}`];
}

/**
 * 本のデータを作れないことを知らせ、終了コードを 1 にする。
 * @param {string} message 知らせる文
 * @returns {void}
 */
function fail(message) {
  console.error(message);
  process.exitCode = 1;
}
