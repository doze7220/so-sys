/**
 * @file 本の端に重なる紙の厚み（ページの外側に積まれた紙）の形を求めて描き、厚みの上の位置を枚数に訳す。
 */

import { feel } from '../core/feel.js';

/** 積まれた紙の地の色 */
const STACK_COLOR = '#d8c299';

/** 紙の端の線の色 */
const LINE_COLOR = 'rgba(86,56,28,.6)';

/** 紙の端の線の太さ（画素） */
const LINE_PIXELS = 1;

/** 厚みの幅をいっぱいまで使ったときに、外の端で上下を短くする長さ（ページの幅に対する割合） */
const INSET_RATIO = 0.012;

/** 片側の厚みに描く線の数の上限。本の紙の総数がこれを超えるときは、1本にまとめる枚数を増やす */
const MAX_LINES = 120;

/**
 * 紙の端の線1本の位置。
 * @typedef {object} StackLine
 * @property {number} offset ページの外の端から、線の外側までの横の距離（CSS ピクセル。画素の境目の値。広げる倍率を掛けたあと）
 * @property {number} inset 上下それぞれを、ページより短くする長さ（CSS ピクセル。画素の境目の値）
 */

/**
 * 片側に積まれた紙の形。
 * @typedef {object} Stack
 * @property {number} sheetWidth 紙1枚の幅（CSS ピクセル。広げる倍率を掛けたあと。紙がなければ 0）
 * @property {number} thickness 厚みの幅（CSS ピクセル。広げる倍率を掛けたあと）
 * @property {StackLine[]} lines 紙の端の線。内側から外側の順で、最後が厚みの外の端（紙がなければ空）
 */

/**
 * 片側に積まれた紙の、厚みと線の位置を求める。描画はしない。
 * 紙1枚の幅は本ごとに一定で（枚数の多い本は、総数が edgeWidth に収まる幅に縮める）、厚みは枚数に比例する。
 * 複数枚を1本の線にまとめるのは、幅を縮めたときと、本の紙の総数が MAX_LINES を超えるときだけ。
 * widen は厚みを横へ広げるだけで、まとめる枚数（線の数）と上下を短くする量は、広げる前の幅から決める
 * （広げる途中で線の数が変わらない）。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {number} sheets この側に積まれた紙の枚数。小数でもよい
 * @param {number} total 本の紙の総数
 * @param {number} [widen] 厚みを横へ広げる倍率
 * @returns {Stack} 積まれた紙の形
 */
export function stackLines({ mode, dpr, pageWidth, edgeWidth }, sheets, total, widen = 1) {
  if (sheets <= 0 || total <= 0) return { sheetWidth: 0, thickness: 0, lines: [] };

  // 片面の1ページは紙の半分なので、幅も半分にする（画面を回しても本全体の厚みが変わらない）
  const natural = (feel.sheetOffset / 100) * pageWidth / (mode === 'spread' ? 1 : 2);
  const shrunk = natural * total > edgeWidth;
  const sheetWidth = shrunk ? edgeWidth / total : natural;
  const group = Math.max(
    shrunk ? Math.ceil(feel.lineGap / sheetWidth) : 1,
    Math.ceil(total / MAX_LINES),
  );

  /**
   * 画素の境目に合わせる。
   * @param {number} value 長さ（CSS ピクセル）
   * @returns {number} 丸めた長さ（CSS ピクセル）
   */
  const snap = (value) => Math.round(value * dpr) / dpr;

  const lines = [];
  // 外の端に必ず1本置くため、外側から数える
  for (let count = sheets; count > 0; count -= group) {
    const offset = count * sheetWidth;
    lines.push({
      offset: snap(offset * widen),
      inset: snap((offset / edgeWidth) * pageWidth * INSET_RATIO),
    });
  }
  lines.reverse();

  return {
    sheetWidth: sheetWidth * widen,
    thickness: Math.min(sheets * sheetWidth, edgeWidth) * widen,
    lines,
  };
}

/**
 * 積まれた紙の上をつかんだとき、外の端から何枚分かを答える。
 * @param {Stack} stack 積まれた紙の形（stackLines の結果）
 * @param {number} sheets この側に積まれた紙の枚数（整数）
 * @param {number} distance ページの外の端から外へ向かう、つかんだ所までの距離（CSS ピクセル）
 * @returns {number} 1〜sheets の枚数。厚みより外は sheets。紙がなければ 0
 */
export function sheetsAt({ sheetWidth }, sheets, distance) {
  if (sheets <= 0) return 0;
  return Math.min(sheets, Math.max(1, Math.ceil(distance / sheetWidth)));
}

/**
 * 片側の積まれた紙を描く。座標は画素で指定する。
 * @param {CanvasRenderingContext2D} ctx 描く先（座標の変換は画素の単位）
 * @param {Stack} stack 積まれた紙の形
 * @param {object} side 描く側
 * @param {number} side.edge ページの外の端の横の位置（画素）
 * @param {-1 | 1} side.direction 外へ向かう向き（左は -1、右は 1）
 * @param {number} side.top ページの上端（画素）
 * @param {number} side.height ページの高さ（画素）
 * @param {number} side.dpr CSS ピクセル1つあたりの画面の画素数
 * @param {number} [side.taper] 上下を短くする量へ掛ける係数
 * @returns {void}
 */
export function drawStack(ctx, { lines }, { edge, direction, top, height, dpr, taper = 1 }) {
  // 1本前に描いた線の位置（画素）。まだ描いていなければ -1
  let drawn = -1;
  // 内側から順に、1本前の線からこの線までの帯だけを塗る
  for (const line of lines) {
    const offset = Math.round(line.offset * dpr);
    // 同じ位置の線が続くときは、いちばん内側（上下がいちばん長い）の1本だけを描く
    if (offset === drawn) continue;
    const inset = Math.round(line.inset * taper * dpr);
    const inner = edge + direction * Math.max(drawn, 0);
    const outer = edge + direction * offset;
    const y = top + inset;
    const length = height - 2 * inset;

    ctx.fillStyle = STACK_COLOR;
    ctx.fillRect(Math.min(inner, outer), y, Math.abs(outer - inner), length);
    ctx.fillStyle = LINE_COLOR;
    ctx.fillRect(direction < 0 ? outer : outer - LINE_PIXELS, y, LINE_PIXELS, length);
    drawn = offset;
  }
}
