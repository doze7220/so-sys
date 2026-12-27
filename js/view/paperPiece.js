/**
 * @file 影、紙の色、ざらつき、縁の線を持つ小さな紙（本とは別の紙きれ）を描く。
 */

import { fillGrain } from './texture.js';

/** 紙の色（赤,緑,青。紙の色でぼかす側も使う） */
export const PIECE_RGB = '236,222,188';

/** 影の色 */
const SHADOW_COLOR = 'rgba(24,10,2,.55)';

/** 影のぼかし（CSS ピクセル） */
const SHADOW_BLUR = 16;

/** 影を下へずらす量（CSS ピクセル） */
const SHADOW_OFFSET_Y = 5;

/** 縁の線の色 */
const EDGE_COLOR = 'rgba(100,66,30,.45)';

/** 縁の線の太さ（CSS ピクセル） */
const EDGE_WIDTH = 0.8;

/**
 * 四角い紙きれを描く。濃さは呼び出し側の ctx.globalAlpha を使う。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {{ x: number, y: number, width: number, height: number }} rect 紙の範囲
 * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @param {string} [color] 紙の色（省くと PIECE_RGB）
 * @returns {void}
 */
export function drawPaperPiece(ctx, { x, y, width, height }, dpr, color = `rgb(${PIECE_RGB})`) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.save();
  // 影のぼかしとずれは座標の変換が掛からないため、dpr を掛けて画素で指定する
  ctx.shadowColor = SHADOW_COLOR;
  ctx.shadowBlur = SHADOW_BLUR * dpr;
  ctx.shadowOffsetY = SHADOW_OFFSET_Y * dpr;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  fillGrain(ctx, x, y, width, height);
  ctx.strokeStyle = EDGE_COLOR;
  ctx.lineWidth = EDGE_WIDTH;
  ctx.stroke();
  ctx.restore();
}
