/**
 * @file 本ごとの、端末に残す記録の形と版を決め、読んだ値を検査し、書き、消す。
 */

import { readStored, removeStored, writeStored } from '../core/storage.js';
import { cleanOwnerName } from '../data/ownerName.js';
import { paperOf, totalSheets } from './sheetOrder.js';

/** @typedef {import('./bookState.js').BookState} BookState */
/** @typedef {import('./bookFolds.js').BookFolds} BookFolds */
/** @typedef {import('./bookFolds.js').SavedFolds} SavedFolds */

/*
 * 記録は、本1冊につき1つ。名前は 'book:<本の id>'、形は { v, page, folds, creases, explained, owner? }。
 * owner は本の持ち主の名前で、名前がないときは項目そのものを持たない。
 * 版の決まり：後から項目を足すときは、版を変えず、ない項目は最初の値とする。
 * 今ある項目の意味を変えるときだけ、版を上げる。
 * 項目を足すときは、型 SavedRecord、parseRecord、save、renewedRecord に書き足す。
 */

/** 記録の版 */
const VERSION = 1;

/**
 * 検査を通した記録。folds・creases・explained は、そのまま createBookFolds に渡せる。
 * @typedef {SavedFolds & { page: number, owner?: string }} SavedRecord
 *   page は、次に表紙をめくると開くページ（BookState の resume）。
 *   owner は、そろえた持ち主の名前（cleanOwnerName の結果）。名前がなければ持たない
 */

/**
 * 本1冊の記録の口。
 * @typedef {object} BookRecord
 * @property {Readonly<SavedRecord>} saved 作るときに読んで検査した記録（save しても変わらない）
 * @property {(book: BookState, folds: BookFolds, owner?: string) => void} save いまの状態を記録の形にして書く
 * @property {() => void} remove この本の記録を消す
 */

/**
 * 本の記録の口を作る。記録は、ここで1回だけ読む。
 * id が空の本では、読まず、書かず、消さない。
 * @param {string} id 本の識別子
 * @param {number} pageCount 本のページ数
 * @returns {BookRecord} 記録の口
 */
export function createBookRecord(id, pageCount) {
  const key = id === '' ? null : `book:${id}`;
  const saved = parseRecord(key === null ? null : readStored(key), pageCount);

  return {
    saved,

    /**
     * いまの状態を書く。書けなくても何もしない。
     * @param {BookState} book この本の状態（読むだけで変えない）
     * @param {BookFolds} folds この本の折り目の状態（読むだけで変えない）
     * @param {string} [owner] そろえた持ち主の名前。記録全体を書き直すので、名前があれば毎回渡す（省くか空の文字列なら、端末の名前は消える）
     * @returns {void}
     */
    save(book, folds, owner = '') {
      if (key === null) return;
      writeStored(key, {
        v: VERSION,
        page: book.resume,
        folds: folds.pages,
        creases: folds.creases,
        explained: folds.explained,
        ...(owner === '' ? {} : { owner }),
      });
    },

    /**
     * この本の記録を消す。
     * @returns {void}
     */
    remove() {
      if (key !== null) removeStored(key);
    },
  };
}

/**
 * 持ち主の名前を違う名前にしたときの記録の値を作る。端末には書かない。
 * 名前と、説明を出したかだけを引き継ぎ、続きのページは 1、折り目とシワは空にする。
 * @param {string} owner そろえた持ち主の名前（cleanOwnerName の結果）。空の文字列は名前なし
 * @param {boolean} explained 折り目の説明を出したか
 * @returns {Readonly<SavedRecord>} 凍結した記録
 */
export function renewedRecord(owner, explained) {
  return Object.freeze({
    page: 1,
    folds: Object.freeze([]),
    creases: Object.freeze([]),
    explained,
    ...(owner === '' ? {} : { owner }),
  });
}

/**
 * 読んだ値を検査して、記録にする。版が違う値は、記録がないものとする。
 * @param {unknown} raw 端末から読んだ値（なければ null）
 * @param {number} pageCount 本のページ数
 * @returns {Readonly<SavedRecord>} 凍結した記録（使えない値は、最初の値に置き換える）
 */
function parseRecord(raw, pageCount) {
  const record = typeof raw === 'object' && raw !== null && raw.v === VERSION ? raw : {};
  const { page, folds, creases, explained, owner } = record;
  // そろえ直して変わる名前は、壊れた値として使わない
  const named = typeof owner === 'string' && owner !== '' && cleanOwnerName(owner) === owner;

  /** @type {Map<number, number>} 紙の番号 → 折ったページ（同じ紙は、先にあるほうを残す） */
  const folded = new Map();
  for (const foldedPage of Array.isArray(folds) ? folds : []) {
    const paper = paperOf(pageCount, foldedPage);
    if (paper !== null && !folded.has(paper)) folded.set(paper, foldedPage);
  }

  const paperCount = totalSheets('spread', pageCount);
  const creased = new Set((Array.isArray(creases) ? creases : [])
    .filter((paper) => Number.isInteger(paper) && paper >= 0 && paper < paperCount));
  for (const paper of folded.keys()) creased.add(paper);

  return Object.freeze({
    page: paperOf(pageCount, page) === null ? 1 : page,
    folds: Object.freeze([...folded.values()]),
    creases: Object.freeze([...creased]),
    explained: explained === true,
    ...(named ? { owner } : {}),
  });
}
