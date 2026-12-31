/**
 * @file 鉛筆で書いた数字（線を引いた前の数字と、いまの数字）と、鉛筆と消しゴムの絵を描き、
 * 書いている途中の字を、鉛筆を添えて左から見せる。
 */

import { createRng } from '../core/rng.js';
import { PENCIL } from './inkColor.js';
import { nameFontOf } from './nameFont.js';

/** いまの数字の字の大きさ（指定を省いたとき） */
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
 * 書いている途中の鉛筆を描く。大きさと傾きは、ここだけで決める（字も丸も、これを通して鉛筆を添える）。
 * ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} x 芯の先の横の位置
 * @param {number} y 芯の先の縦の位置
 * @returns {void}
 */
export function drawWritingPencil(ctx, x, y) {
  drawPencil(ctx, x, y, WRITING_PENCIL.scale, WRITING_PENCIL.angle);
}

/**
 * 字を左から見せて、鉛筆を添える。書いている途中の見え方は、ここだけで決める（数字も名前も、これを通して描く）。
 * progress が 1 以上なら、切り抜かずに paint を呼ぶだけで、鉛筆は描かない。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {object} area 見せる範囲と、鉛筆の位置
 * @param {number} area.left 切り抜く範囲の左端（字の左端の 2 左）
 * @param {number} area.top 切り抜く範囲の上端
 * @param {number} area.width 書き終えたときの切り抜く幅（字の幅に 6 を足した値）
 * @param {number} area.height 切り抜く範囲の高さ
 * @param {number} area.tipY 芯の先の縦の位置の目安（書く間の上下の揺れは、ここで足す）
 * @param {number} area.progress 書いた割合（0〜1）
 * @param {() => void} paint 字を描く関数。色、書体、揃え方は、呼び出し側が ctx に決めておく
 * @returns {void}
 */
export function penIn(ctx, { left, top, width, height, tipY, progress }, paint) {
  if (progress >= 1) {
    paint();
    return;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width * progress, height);
  ctx.clip();
  paint();
  ctx.restore();
  drawWritingPencil(ctx, left + 2 + (width - 6) * progress, tipY + Math.sin(progress * 18) * 4);
}

/**
 * 前の数字に引く、揺れた線を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} x 数字の左端
 * @param {number} y 線の高さの目安
 * @param {number} width 数字の幅
 * @param {number} seed 揺れを決める乱数の種（同じ種は同じ形）
 * @param {number} rate 線の太さと揺れの倍率（字の大きさに合わせる）
 * @returns {void}
 */
function strike(ctx, x, y, width, seed, rate) {
  const random = createRng(seed);
  ctx.strokeStyle = PENCIL;
  ctx.lineWidth = STRIKE_WIDTH * rate;
  ctx.beginPath();
  ctx.moveTo(x - 4 * rate, y + (2 + random() * 2) * rate);
  ctx.quadraticCurveTo(
    x + width / 2, y + (-2 + random() * 3) * rate,
    x + width + 5 * rate, y + (-3 - random() * 2) * rate,
  );
  ctx.stroke();
}

/**
 * 欄1つの数字を描く。線を引いた前の数字は、幅に入る分だけを新しいほうから選び、古い順に左から並べて、
 * その右にいまの数字を書く。書いている途中は、いまの数字を penIn で見せる。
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
 * @param {number} [options.size] いまの数字の字の大きさ（省くと NUMBER_SIZE）。前の数字、線、消し跡、間も比例する
 * @returns {void}
 */
export function drawPencilNumbers(ctx, {
  x, y, width, crossed, value, seed, progress = 1, size = NUMBER_SIZE,
}) {
  const valueText = String(value);
  const valueFont = nameFontOf(size);
  const oldFont = nameFontOf(size * OLD_RATE);
  const rate = size / NUMBER_SIZE;
  const gap = OLD_GAP * rate;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PENCIL;

  // 消し跡
  if (crossed.length > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(120,110,100,.10)';
    ctx.beginPath();
    ctx.ellipse(x + 30 * rate, y - 7 * rate, 30 * rate, 9 * rate, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.font = valueFont;
  const valueWidth = ctx.measureText(valueText).width;

  ctx.font = oldFont;
  let used = valueWidth;
  let start = crossed.length;
  while (start > 0) {
    used += ctx.measureText(String(crossed[start - 1])).width + gap;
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
    strike(ctx, px, y - size * 0.27, textWidth, seed * 1000 + crossed[i] * 7 + i, rate);
    px += textWidth + gap;
  }

  ctx.globalAlpha = 0.92;
  ctx.font = valueFont;
  penIn(ctx, {
    left: px - 2,
    top: y - size * 1.2,
    width: valueWidth + 6,
    height: size * 1.7,
    tipY: y - size * 0.2,
    progress,
  }, () => ctx.fillText(valueText, px, y));
  ctx.restore();
}
