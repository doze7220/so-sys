/**
 * @file 紙1枚ごとの折り目とシワ、折り目の説明を出したかを持ち、折る・戻すの決まりを守る。
 */

import { paperOf } from './sheetOrder.js';

/**
 * 保存してあった状態。検査を通した値を渡す（ここでは検査し直さない）。
 * @typedef {object} SavedFolds
 * @property {ReadonlyArray<number>} folds 折ったページの並び（1枚の紙に1つまで）
 * @property {ReadonlyArray<number>} creases シワのある紙の番号の並び（folds の紙を含む）
 * @property {boolean} explained 折り目の説明を出したか
 */

/**
 * 折り目を切り替えた結果。
 * @typedef {object} FoldToggle
 * @property {number} page 折ったページ（戻したときは、戻す前に折れていたページ）
 * @property {boolean} folded いま折れていれば true
 */

/**
 * 折り目とシワの状態と、その操作の口。操作は描画を呼ばない。
 * 「紙」は sheetOrder.js の paperOf が返す番号で、紙の見せ方が変わっても残る。
 * 折り目とシワは、ここだけで持つ。本と組で作り、別の本には持ち越さない。
 * @typedef {object} BookFolds
 * @property {ReadonlyArray<number>} pages 折ったページ（小さい順。凍結した写し）
 * @property {ReadonlyArray<number>} creases シワのある紙の番号（小さい順。凍結した写し）
 * @property {number} count 折り目の数
 * @property {boolean} explained 折り目の説明を出したか
 * @property {(paper: number) => number | null} pageOn その紙の折ったページを返す（なければ null）
 * @property {(paper: number) => boolean} isCreased その紙にシワがあるかを返す
 * @property {(page: number) => FoldToggle | null} toggle ページの紙を折るか戻す
 * @property {() => boolean} explain 説明をまだ出していなければ、出したことにして true を返す
 */

/**
 * 保存してあった状態から、折り目とシワの状態を作る。作るときは onChange を呼ばない。
 * @param {number} pageCount 本のページ数
 * @param {SavedFolds} saved 保存してあった状態（書き換えない）
 * @param {() => void} onChange 状態が変わったときだけ呼ぶ
 * @returns {BookFolds} 新しい状態
 */
export function createBookFolds(pageCount, saved, onChange) {
  /** @type {Map<number, number>} 紙の番号 → 折ったページ */
  const folds = new Map(saved.folds.map((page) => [paperOf(pageCount, page), page]));
  /** @type {Set<number>} シワのある紙の番号 */
  const creases = new Set(saved.creases);
  let explained = saved.explained;

  /**
   * 数の並びを、小さい順の凍結した写しにする。
   * @param {Iterable<number>} values 数の集まり
   * @returns {ReadonlyArray<number>} 凍結した写し
   */
  function sorted(values) {
    return Object.freeze([...values].sort((a, b) => a - b));
  }

  return {
    /**
     * 折ったページ。
     * @returns {ReadonlyArray<number>} 小さい順の、凍結した写し
     */
    get pages() {
      return sorted(folds.values());
    },

    /**
     * シワのある紙の番号。
     * @returns {ReadonlyArray<number>} 小さい順の、凍結した写し
     */
    get creases() {
      return sorted(creases);
    },

    /**
     * 折り目の数。
     * @returns {number} 折れている紙の枚数
     */
    get count() {
      return folds.size;
    },

    /**
     * 折り目の説明を出したか。
     * @returns {boolean} 出したら true
     */
    get explained() {
      return explained;
    },

    /**
     * その紙の折ったページ。
     * @param {number} paper 紙の番号
     * @returns {number | null} 折ったページ（折れていなければ null）
     */
    pageOn(paper) {
      return folds.get(paper) ?? null;
    },

    /**
     * その紙にシワがあるか。
     * @param {number} paper 紙の番号
     * @returns {boolean} 一度でも折った紙なら true
     */
    isCreased(paper) {
      return creases.has(paper);
    },

    /**
     * ページの紙に折り目がなければ、そのページで折り、あれば（どちらの面から触れても）戻す。
     * 折ったときにシワを足し、戻してもシワは消さない。
     * @param {number} page 角に触れたページの番号
     * @returns {FoldToggle | null} 切り替えた結果。ページが範囲の外なら null（何も変えない）
     */
    toggle(page) {
      const paper = paperOf(pageCount, page);
      if (paper === null) return null;
      const foldedPage = folds.get(paper);
      if (foldedPage === undefined) {
        folds.set(paper, page);
        creases.add(paper);
      } else {
        folds.delete(paper);
      }
      onChange();
      return { page: foldedPage ?? page, folded: foldedPage === undefined };
    },

    /**
     * 折り目の説明を出したことにする。
     * @returns {boolean} まだ出していなければ true（呼び出し側は、このときだけ説明を出す）
     */
    explain() {
      if (explained) return false;
      explained = true;
      onChange();
      return true;
    },
  };
}
