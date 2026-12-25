/**
 * @file 説明のメモの紙と文字の位置を決める（描画はしない）。
 */

import { cornerAnchor, cornerReach } from './cornerPlace.js';

/*
 * メモの位置は、このファイルだけで決める。描く側（foldNoteView.js）と当たりの側は、同じ結果を使う。
 * 画面の大きさは、受け取った Layout の width を使う。長さの単位は CSS ピクセル。
 */

/** メモの行（上から順） */
const LINES = Object.freeze(['角を押し続けると、', '折り目の一覧が開きます']);

/** 文字の大きさ */
const EM = 15;

/** 行の中心から次の行の中心までの距離 */
const LINE_HEIGHT = 22.5;

/** 紙の余白 */
const PADDING = 14;

/** 紙の幅（行の字は、どれも全角） */
const WIDTH = Math.max(...LINES.map((line) => Array.from(line).length)) * EM + PADDING * 2;

/** 紙の高さ */
const HEIGHT = LINES.length * LINE_HEIGHT + PADDING * 2;

/** 出きった所の、画面の上の端からの距離 */
const TOP = 8;

/** 縮めるときに、角の反応する範囲との間に空ける幅 */
const CORNER_GAP = 4;

/** 画面の外に置くときに、影まで見えなくするための余り */
const SHADOW_ROOM = 24;

/**
 * メモの行1つ。
 * @typedef {object} NoteLine
 * @property {string} text 行の文字
 * @property {number} x 行の左端
 * @property {number} y 行の縦の中心
 */

/**
 * メモの配置。
 * @typedef {object} NotePlace
 * @property {{ x: number, y: number, width: number, height: number }} paper 紙の範囲
 * @property {number} em 文字の大きさ
 * @property {NoteLine[]} lines 行
 */

/**
 * 出きったメモの大きさの倍率を求める。ふつうは 1。画面の上の端に置いた紙が、上下で角の反応する範囲と
 * 重なる画面では、画面の中央に置いて左右の角の間に収まる大きさにする。
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {number} 倍率（0〜1）
 */
function fitScale(layout) {
  const reach = cornerReach(layout);
  return layout.slots.reduce((scale, slot) => {
    const { x, y } = cornerAnchor(slot);
    if (TOP + HEIGHT <= y || TOP >= y + reach) return scale;
    const room = (Math.abs(x - layout.width / 2) - reach - CORNER_GAP) * 2;
    return Math.max(0, Math.min(scale, room / WIDTH));
  }, 1);
}

/**
 * メモの紙と文字の位置を求める。紙は画面の横の中央に置き、出た度合いに合わせて、画面の上の外から下りてくる。
 * @param {import('./layout.js').Layout} layout 本をずらす前の配置
 * @param {number} amount 出た度合い（FoldNote の active.amount。0 が画面の外、1 が出きった所）
 * @returns {NotePlace} 配置（左右の角の間がない画面では、大きさが 0）
 */
export function foldNotePlace(layout, amount) {
  const scale = fitScale(layout);
  const width = WIDTH * scale;
  const height = HEIGHT * scale;
  const x = (layout.width - width) / 2;
  const hidden = -(height + SHADOW_ROOM);
  const y = hidden + (TOP - hidden) * amount;
  return {
    paper: { x, y, width, height },
    em: EM * scale,
    lines: LINES.map((text, index) => ({
      text,
      x: x + PADDING * scale,
      y: y + (PADDING + LINE_HEIGHT * (index + 0.5)) * scale,
    })),
  };
}
