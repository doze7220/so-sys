/**
 * @file 本のフォルダの文章のファイルを読み、本のデータを書き出し、間違いと注意を知らせる。
 */

import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { readFontChars } from '../js/data/fontChars.js';
import { compileStory } from '../js/data/storyCompile.js';
import { FONT_URL } from '../js/view/bookFont.js';

/** 本のフォルダの中の、文章のファイルの名前。 */
const STORY_FILE = 'story.txt';
/** 本のフォルダの中の、本のデータのファイルの名前。 */
const BOOK_FILE = 'book.json';
/** 知らせの重さの呼び名。 */
const LEVEL_NAMES = { error: '間違い', warning: '注意' };

makeBook(process.argv[2]);

/**
 * 本のフォルダの文章のファイルから、本のデータのファイルを作る。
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
  const text = readStoryText(join(folder, STORY_FILE));
  if (text === null) return;
  const hasGlyph = readGlyphs(fileURLToPath(FONT_URL));
  if (hasGlyph === null) return;

  const { json, problems } = compileStory(text, hasGlyph);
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
 * 文章のファイルを UTF-8 として読む。読めないときは理由を知らせる。
 * @param {string} path 文章のファイルの場所
 * @returns {string|null} ファイルの中身（読めないときは null）
 */
function readStoryText(path) {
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
 * @returns {string} 「間違い　story.txt 47行目　fork（分かれ道）：…」の形の文
 */
function lineOf({ level, line, item, message }) {
  const place = line === null ? STORY_FILE : `${STORY_FILE} ${line}行目`;
  const heading = item?.heading ? `（${item.heading}）` : '';
  const name = `${item?.id ?? ''}${heading}`;
  const parts = [LEVEL_NAMES[level], place, name].filter((part) => part !== '');
  return `${parts.join('　')}：${message}`;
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
