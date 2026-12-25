/**
 * @file 選択肢の右に、鉛筆の薄い線を描く。
 */

import { createRng } from '../core/rng.js';
import { choiceStrokes } from './textPlace.js';

/** 線の色（試作の鉛筆の色 #4b4744 を薄くしたもの） */
const STROKE_COLOR = 'rgba(75,71,68,.45)';

/** 線の太さ（字の大きさに対する割合） */
const STROKE_WIDTH = 0.08;

/** 線の太さの下限（CSS ピクセル） */
const STROKE_MIN_WIDTH = 1;

/** 線の揺れの形の種類の数 */
const WOBBLE_KINDS = 5;

/** 線の揺れの形を作る乱数の種 */
const WOBBLE_SEED = 53;

/** 1本の線を分ける区間の数 */
const WOBBLE_STEPS = 6;

/** 線が横に揺れる幅（字の大きさに対する割合） */
const WOBBLE_WIDTH = 0.09;

/**
 * 線の揺れの形。上の端から下の端までを WOBBLE_STEPS に分けた点ごとの、横のずれ（字の大きさに対する割合）。
 * 描くときに乱数を引かないように、ここで1度だけ作る。
 */
const WOBBLES = (() => {
  const random = createRng(WOBBLE_SEED);
  return Array.from({ length: WOBBLE_KINDS }, () => (
    Array.from({ length: WOBBLE_STEPS + 1 }, () => (random() - 0.5) * WOBBLE_WIDTH)
  ));
})();

/**
 * 選択肢1つの薄い線を描く。線の位置は textPlace.js が決め、ここでは揺れを足して描くだけにする。
 * 揺れの形は、行の番号と選択肢の番号で選ぶ（同じ線は、いつも同じ形になる）。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {object} options 描くもの
 * @param {import('./textPlace.js').TextFrame} options.frame 本文を並べる場所と大きさ（CSS ピクセル）
 * @param {Readonly<import('../book/bookState.js').Page>} options.page ページ
 * @param {number} options.index 何番目の選択肢か（page.choices の番号）
 * @param {number} options.dpr CSS ピクセル1つあたりの画面の画素数
 * @returns {void}
 */
export function drawChoiceMark(ctx, { frame, page, index, dpr }) {
  const strokes = choiceStrokes(frame, page, index);
  if (strokes.length === 0) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.strokeStyle = STROKE_COLOR;
  ctx.lineWidth = Math.max(STROKE_MIN_WIDTH, frame.em * STROKE_WIDTH);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 線は行の順に並び、同じ行の線は同じ横の位置を持つので、横の位置が変わった所で次の行に数える
  let row = page.choices[index].first - 1;
  let lineX = null;
  for (const { x, top, bottom } of strokes) {
    if (x !== lineX) {
      row += 1;
      lineX = x;
    }
    ctx.beginPath();
    WOBBLES[(row + index) % WOBBLE_KINDS].forEach((offset, i) => {
      const px = x + offset * frame.em;
      const py = top + ((bottom - top) * i) / WOBBLE_STEPS;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  ctx.restore();
}
