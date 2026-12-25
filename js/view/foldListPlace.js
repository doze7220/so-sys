/**
 * @file 折り目の一覧の紙と各行の位置、送れる範囲を決める（描画はしない）。
 */

import { feel } from '../core/feel.js';
import { foldLabels } from './foldLabel.js';

/*
 * 一覧の紙と行の位置は、このファイルだけで決める。描く側（foldListView.js）と当たりの側は、同じ結果を使う。
 * 画面の大きさは、受け取った Layout の width・height を使う。長さの単位は CSS ピクセル。
 */

/** 文字の大きさの元になる、紙面の長さ（mm） */
const TEXT_MM = 3;

/** 文字の大きさの下限（CSS ピクセル。縦に入らないときは、これより小さくする） */
const TEXT_MIN = 20;

/** 文字の大きさの上限（CSS ピクセル） */
const TEXT_MAX = 26;

/** 紙の余白 */
const PADDING = 18;

/** 紙と画面の端との間の下限 */
const SCREEN_GAP = 12;

/**
 * 一覧の1行（縦書きの1列）。
 * @typedef {object} ListRow
 * @property {number} page 折ったページの番号
 * @property {string} label 行の文字
 * @property {number} left 行の左端（送った後の位置。inner の外に出ることがある）
 * @property {number} width 行の幅（指で選べる幅）
 */

/**
 * 範囲。
 * @typedef {object} ListRect
 * @property {number} x 左端
 * @property {number} y 上端
 * @property {number} width 幅
 * @property {number} height 高さ
 */

/**
 * 一覧の配置。
 * @typedef {object} ListPlace
 * @property {ListRect} paper 紙の範囲
 * @property {ListRect} inner 紙の余白の内側（行が見える範囲。文字はここで切り抜く）
 * @property {number} em 文字の大きさ
 * @property {ListRow[]} rows 行（pages と同じ順で、右から左へ並ぶ）
 * @property {number} scroll 送った距離（0〜overflow に丸めた値）
 * @property {number} overflow はみ出した幅（送れる距離の上限。すべて入るときは 0）
 */

/**
 * 一覧の紙と各行の位置を求める。紙は画面の中央に置く。1行の字が縦に入らない画面では、文字を小さくする。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {{ pages: ReadonlyArray<number>, scroll: number }} list 一覧の並びと送った距離（FoldList の active）
 * @param {number} pageCount 本のページ数
 * @returns {ListPlace} 配置
 */
export function foldListPlace({ width, height, scale }, { pages, scroll }, pageCount) {
  const labels = foldLabels(pages, pageCount);
  const length = labels.reduce((max, label) => Math.max(max, Array.from(label).length), 0);
  const room = Math.max(0, height - (SCREEN_GAP + PADDING) * 2);
  const em = Math.min(Math.max(TEXT_MM * scale, TEXT_MIN), TEXT_MAX, room / length);
  const rowWidth = Math.max(feel.listTouch, em * 2);
  const content = rowWidth * labels.length;

  const innerWidth = Math.max(0, Math.min(content, width - (SCREEN_GAP + PADDING) * 2));
  const paperWidth = innerWidth + PADDING * 2;
  const paperHeight = em * length + PADDING * 2;
  const x = Math.round((width - paperWidth) / 2);
  const y = Math.round((height - paperHeight) / 2);
  const inner = { x: x + PADDING, y: y + PADDING, width: innerWidth, height: em * length };

  const overflow = content - innerWidth;
  const shift = Math.min(overflow, Math.max(0, scroll));
  const right = inner.x + inner.width + shift;
  return {
    paper: { x, y, width: paperWidth, height: paperHeight },
    inner,
    em,
    rows: labels.map((label, index) => ({
      page: pages[index],
      label,
      left: right - rowWidth * (index + 1),
      width: rowWidth,
    })),
    scroll: shift,
    overflow,
  };
}

/**
 * 送った距離を、送れる範囲（0〜はみ出した幅）に丸める。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {ReadonlyArray<number>} pages 一覧の並び
 * @param {number} pageCount 本のページ数
 * @param {number} value 送りたい距離（px。指を右へ動かすと増える）
 * @returns {number} 丸めた距離
 */
export function clampListScroll(layout, pages, pageCount, value) {
  return foldListPlace(layout, { pages, scroll: value }, pageCount).scroll;
}
