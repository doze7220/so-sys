/**
 * @file 本の端に重なる紙の厚み（ページの外側に積まれた紙）を描く。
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

/**
 * 紙の端の線1本の位置。
 * @typedef {object} StackLine
 * @property {number} offset ページの外の端から、線の外側までの横の距離（CSS ピクセル。画素の境目の値）
 * @property {number} inset 上下それぞれを、ページより短くする長さ（CSS ピクセル。画素の境目の値）
 */

/**
 * 片側に積まれた紙の形。
 * @typedef {object} Stack
 * @property {number} sheetWidth 紙1枚の幅（CSS ピクセル。紙がなければ 0）
 * @property {number} thickness 厚みの幅（CSS ピクセル）
 * @property {StackLine[]} lines 紙の端の線。内側から外側の順で、最後が厚みの外の端（紙がなければ空）
 */

/**
 * 片側に積まれた紙の、厚みと線の位置を求める。描画はしない。
 * 紙1枚の幅は本ごとに一定で（枚数の多い本は、総数が edgeWidth に収まる幅に縮める）、厚みは枚数に比例する。
 * 縮めたときだけ、複数枚を1本の線にまとめる。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {number} sheets この側に積まれた紙の枚数
 * @param {number} total 本の紙の総数
 * @returns {Stack} 積まれた紙の形
 */
export function stackLines({ mode, dpr, pageWidth, edgeWidth }, sheets, total) {
  if (sheets <= 0 || total <= 0) return { sheetWidth: 0, thickness: 0, lines: [] };

  // 片面の1ページは紙の半分なので、幅も半分にする（画面を回しても本全体の厚みが変わらない）
  const natural = (feel.sheetOffset / 100) * pageWidth / (mode === 'spread' ? 1 : 2);
  const shrunk = natural * total > edgeWidth;
  const sheetWidth = shrunk ? edgeWidth / total : natural;
  const group = shrunk ? Math.ceil(feel.lineGap / sheetWidth) : 1;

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
      offset: snap(offset),
      inset: snap((offset / edgeWidth) * pageWidth * INSET_RATIO),
    });
  }
  lines.reverse();

  return { sheetWidth, thickness: Math.min(sheets * sheetWidth, edgeWidth), lines };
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
 * @returns {void}
 */
export function drawStack(ctx, { lines }, { edge, direction, top, height, dpr }) {
  // 外側の紙ほど下にあるので先に塗り、内側の紙を重ねる
  for (let i = lines.length - 1; i >= 0; i--) {
    const offset = Math.round(lines[i].offset * dpr);
    const inset = Math.round(lines[i].inset * dpr);
    const outer = edge + direction * offset;
    const y = top + inset;
    const length = height - 2 * inset;

    ctx.fillStyle = STACK_COLOR;
    ctx.fillRect(Math.min(edge, outer), y, offset, length);
    ctx.fillStyle = LINE_COLOR;
    ctx.fillRect(direction < 0 ? outer : outer - LINE_PIXELS, y, LINE_PIXELS, length);
  }
}
