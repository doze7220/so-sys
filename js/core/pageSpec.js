/**
 * @file 紙面の値（縦横比、余白、番号の文字の大きさ、字数・行数）を持つ。
 */

/*
 * 紙面の値はこのファイルにだけ書く。画面の大きさや向きで変えてはならない。
 * 長さの単位は mm（ページの幅を PAGE_WIDTH とする）。
 */

/** ページの幅（mm） */
export const PAGE_WIDTH = 63;

/** ページの縦横比（高さ ÷ 幅） */
export const PAGE_RATIO = 1.41;

/**
 * 本文の範囲（mm）。どの字数・行数でも変わらない。
 * 綴じ目側の余白 gutter を左右のどちらに取るかは、描く側が綴じ目の側で決める。
 * @readonly
 * @type {{ top: number, height: number, gutter: number, width: number }}
 */
export const TEXT_AREA = Object.freeze({
  /** 上の余白 */
  top: 3.8,
  /** 本文の範囲の高さ */
  height: 80.6,
  /** 綴じ目側の余白 */
  gutter: 3.5,
  /** 本文の範囲の幅 */
  width: 56.89,
});

/** 番号だけのページの、番号の文字の大きさ（mm） */
export const NUMBER_EM = 6;

/**
 * 字数・行数の組。
 * @typedef {object} Grid
 * @property {string} id 候補を指す名前
 * @property {number} chars 1行の字数
 * @property {number} lines 1ページの行数
 */

/**
 * 字数・行数の候補。
 * @readonly
 * @type {ReadonlyArray<Readonly<Grid>>}
 */
export const GRID_CANDIDATES = Object.freeze([
  Object.freeze({ id: '28x11', chars: 28, lines: 11 }),
  Object.freeze({ id: '31x13', chars: 31, lines: 13 }),
  Object.freeze({ id: '35x14', chars: 35, lines: 14 }),
  Object.freeze({ id: '40x16', chars: 40, lines: 16 }),
]);

/** 最初に使う候補の id */
export const DEFAULT_GRID_ID = '31x13';

/**
 * 候補を id で引く。
 * @param {string} id 候補の id
 * @returns {Readonly<Grid> | undefined} 見つからなければ undefined
 */
export function findGrid(id) {
  return GRID_CANDIDATES.find((grid) => grid.id === id);
}

/**
 * 字数・行数から、文字組みの寸法を求める。
 * 1行の字数が本文の高さに、行の並びが本文の幅に、ちょうど収まる大きさにする。
 * @param {{ chars: number, lines: number }} grid 字数・行数（lines は2以上）
 * @returns {{ chars: number, lines: number, em: number, pitch: number }}
 *   em は文字の大きさ（mm）、pitch は行の中心から次の行の中心までの距離（mm）
 */
export function gridMetrics(grid) {
  const { chars, lines } = grid;
  const em = TEXT_AREA.height / chars;
  const pitch = (TEXT_AREA.width - em) / (lines - 1);
  return { chars, lines, em, pitch };
}
