/**
 * @file 鉛筆で書いた数字（線を引いた前の数字と、いまの数字）と、鉛筆と消しゴムの絵を描く。
 */

import { createRng } from '../core/rng.js';
import { PENCIL } from './inkColor.js';
import { nameFontOf } from './nameFont.js';

/** いまの数字の字の大きさ */
const NUMBER_SIZE = 23;

/** 前の数字の字の大きさ（いまの数字に対する割合） */
const OLD_RATE = 0.84;

/** 前の数字の後ろの間 */
const OLD_GAP = 8;

/** 線の太さ */
const STRIKE_WIDTH = 1.2;

/** 書いている途中の鉛筆の大きさと傾き */
const WRITING_PENCIL = Object.freeze({ scale: 0.95, angle: -0.7 });

/**
 * 鉛筆の絵を描く。長さは、倍率1のとき 31。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} x 芯の先の横の位置
 * @param {number} y 芯の先の縦の位置
 * @param {number} scale 倍率
 * @param {number} angle 芯の先を中心にした傾き（ラジアン。0 なら右へ伸びる）
 * @returns {void}
 */
export function drawPencil(ctx, x, y, scale, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(60,34,14,.8)';
  ctx.fillStyle = '#c98a3a';
  ctx.beginPath();
  ctx.rect(7, -3, 22, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,230,170,.45)';
  ctx.fillRect(7, -2.4, 22, 1.8);
  ctx.fillStyle = '#ecd2a2';
  ctx.beginPath();
  ctx.moveTo(7, -3);
  ctx.lineTo(0, 0);
  ctx.lineTo(7, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#3a3532';
  ctx.beginPath();
  ctx.moveTo(2.6, -1.2);
  ctx.lineTo(0, 0);
  ctx.lineTo(2.6, 1.2);
  ctx.fill();
  ctx.fillStyle = '#9a4a36';
  ctx.fillRect(27, -3, 4, 6);
  ctx.restore();
}

/**
 * 消しゴムの絵を描く。大きさは、倍率1のとき 23×11。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} x 中心の横の位置
 * @param {number} y 中心の縦の位置
 * @param {number} scale 倍率
 * @param {number} angle 中心まわりの傾き（ラジアン）
 * @returns {void}
 */
export function drawEraser(ctx, x, y, scale, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(60,34,14,.7)';
  ctx.beginPath();
  ctx.roundRect(-10, -5.5, 20, 11, 2.5);
  ctx.fillStyle = '#efe6da';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#6f7f86';
  ctx.fillRect(-3, -5.5, 13, 11);
  ctx.strokeRect(-3, -5.5, 13, 11);
  ctx.fillStyle = 'rgba(90,80,70,.35)';
  ctx.fillRect(-10, 2, 5, 3);
  ctx.restore();
}

/**
 * 前の数字に引く、揺れた線を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} x 数字の左端
 * @param {number} y 線の高さの目安
 * @param {number} width 数字の幅
 * @param {number} seed 揺れを決める乱数の種（同じ種は同じ形）
 * @returns {void}
 */
function strike(ctx, x, y, width, seed) {
  const random = createRng(seed);
  ctx.strokeStyle = PENCIL;
  ctx.lineWidth = STRIKE_WIDTH;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 2 + random() * 2);
  ctx.quadraticCurveTo(x + width / 2, y - 2 + random() * 3, x + width + 5, y - 3 - random() * 2);
  ctx.stroke();
}

/**
 * 欄1つの数字を描く。線を引いた前の数字は、幅に入る分だけを新しいほうから選び、古い順に左から並べて、
 * その右にいまの数字を書く。書いている途中は、いまの数字を左から見せて、鉛筆を添える。
 * 字の色と書体はここで決める。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {object} options 描くもの
 * @param {number} options.x 数字を書き始める横の位置
 * @param {number} options.y 字の下端の線（ベースライン）の縦の位置
 * @param {number} options.width 数字を並べる幅
 * @param {ReadonlyArray<number>} options.crossed 線を引いた前の数字（古い順）
 * @param {number} options.value いまの数字
 * @param {number} options.seed 欄ごとに違う、線の揺れの種のもと
 * @param {number} [options.progress] 書いた割合（0〜1。省くか 1 なら、書き終えた形）
 * @returns {void}
 */
export function drawPencilNumbers(ctx, { x, y, width, crossed, value, seed, progress = 1 }) {
  const valueText = String(value);
  const valueFont = nameFontOf(NUMBER_SIZE);
  const oldFont = nameFontOf(NUMBER_SIZE * OLD_RATE);

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PENCIL;

  // 消し跡
  if (crossed.length > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(120,110,100,.10)';
    ctx.beginPath();
    ctx.ellipse(x + 30, y - 7, 30, 9, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.font = valueFont;
  const valueWidth = ctx.measureText(valueText).width;

  ctx.font = oldFont;
  let used = valueWidth;
  let start = crossed.length;
  while (start > 0) {
    used += ctx.measureText(String(crossed[start - 1])).width + OLD_GAP;
    if (used > width) break;
    start -= 1;
  }

  let px = x;
  for (let i = start; i < crossed.length; i += 1) {
    const text = String(crossed[i]);
    const textWidth = ctx.measureText(text).width;
    ctx.globalAlpha = 0.62;
    ctx.fillText(text, px, y);
    ctx.globalAlpha = 0.6;
    strike(ctx, px, y - NUMBER_SIZE * 0.27, textWidth, seed * 1000 + crossed[i] * 7 + i);
    px += textWidth + OLD_GAP;
  }

  ctx.globalAlpha = 0.92;
  ctx.font = valueFont;
  if (progress >= 1) {
    ctx.fillText(valueText, px, y);
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.rect(px - 2, y - NUMBER_SIZE * 1.2, (valueWidth + 6) * progress, NUMBER_SIZE * 1.7);
    ctx.clip();
    ctx.fillText(valueText, px, y);
    ctx.restore();
    drawPencil(
      ctx,
      px + valueWidth * progress,
      y - NUMBER_SIZE * 0.2 + Math.sin(progress * 18) * 4,
      WRITING_PENCIL.scale,
      WRITING_PENCIL.angle,
    );
  }
  ctx.restore();
}
