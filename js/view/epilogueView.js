/**
 * @file 浮かび上がる途中の、巻末の一言の字を描く。
 */

import { INK } from './inkColor.js';
import { textFrame } from './textPlace.js';
import { drawVerticalLines } from './verticalText.js';

/** 字1つが濃くなりきるまでの長さ（浮かび上がり全体に対する割合） */
const GLYPH_SHARE = 0.3;

/**
 * 行の並びの字ごとの濃さを求める関数を作る。字は行の順、行の中では上から、少しずつずらして濃くする。
 * 空白は字の数に入れない。amount が 0 なら全部の字が 0、1 なら全部の字が 1 になる。
 * @param {ReadonlyArray<ReadonlyArray<string>>} rows 右から並べる行
 * @param {number} amount 浮かび上がった度合い（0〜1）
 * @returns {(lineIndex: number, charIndex: number) => number} 字の濃さ（0〜1。空白は 0）
 */
function glyphAlpha(rows, amount) {
  let count = 0;
  // 行ごと、字ごとの、何番目の字か（空白は null）
  const orders = rows.map((row) => row.map((ch) => {
    if (ch.trim() === '') return null;
    count += 1;
    return count - 1;
  }));

  return (lineIndex, charIndex) => {
    const order = orders[lineIndex][charIndex];
    if (order === null) return 0;
    // 最後の字の始まりが丸めの誤差でずれないように、順の割合を先に求める
    const start = count === 1 ? 0 : (1 - GLYPH_SHARE) * (order / (count - 1));
    const t = Math.min(1, Math.max(0, (amount - start) / GLYPH_SHARE));
    return t * t * (3 - 2 * t);
  };
}

/**
 * 浮かび上がる途中の一言の字だけを、置いてある白いページの画像の上に重ねる。
 * 字の位置は、一言の入ったページの画像（pageImages.js が作り、screenView.js が置く）と画素まで同じにする。
 * そのため、画像を置く画素の位置を原点、dpr を倍率にして、左上を 0 とした slot で本文の範囲を求める。
 * ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 画面の描き先
 * @param {object} target 描くものと場所
 * @param {import('./layout.js').Slot} target.slot 巻末の裏のページを置いた場所（CSS ピクセル）
 * @param {number} target.scale 紙面の 1mm あたりの CSS ピクセル
 * @param {number} target.dpr CSS ピクセル1つあたりの画面の画素数
 * @param {ReadonlyArray<ReadonlyArray<string>>} target.rows 一言の行（右から並べる）
 * @param {{ chars: number, lines: number }} target.grid 字数・行数
 * @param {number} target.amount 浮かび上がった度合い（0〜1）
 * @returns {void}
 */
export function drawRisingEpilogue(ctx, { slot, scale, dpr, rows, grid, amount }) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, Math.round(slot.x * dpr), Math.round(slot.y * dpr));
  ctx.fillStyle = INK;
  drawVerticalLines(
    ctx,
    rows,
    textFrame({ ...slot, x: 0, y: 0 }, scale, grid),
    glyphAlpha(rows, amount),
  );
  ctx.restore();
}
