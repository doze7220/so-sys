/**
 * @file 文字を縦書きでキャンバスに描く（1マス分と、右から左へ並ぶ行）。
 */

import { bookFontOf } from './bookFont.js';
import { BASELINE_SHIFT, glyphRuleOf } from './glyphRules.js';
import { lineCenter } from './textPlace.js';

/**
 * 1マス分の文字を描く。色は呼び出し側の ctx.fillStyle を使う。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {string} ch 1文字
 * @param {number} cx マスの中心の横の位置（CSS ピクセル）
 * @param {number} cy マスの中心の縦の位置（CSS ピクセル）
 * @param {number} em 文字の大きさ（CSS ピクセル）
 * @param {(sizePx: number) => string} [fontOf] 書体の指定を作る関数（省くと本の書体）
 * @returns {void}
 */
export function drawGlyph(ctx, ch, cx, cy, em, fontOf = bookFontOf) {
  const rule = glyphRuleOf(ch);

  ctx.save();
  ctx.font = fontOf(em);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.translate(cx + rule.dx * em, cy + rule.dy * em);
  // 後に指定した変換ほど先に字へ掛かるため、回してから反転するにはこの順にする
  if (rule.mirror) ctx.scale(-1, 1);
  if (rule.rotate) ctx.rotate(Math.PI / 2);

  if (rule.centerInk) {
    // 書体が読み込まれると墨の位置が変わるため、描くたびに測る
    const ink = ctx.measureText(ch);
    ctx.fillText(
      ch,
      (ink.actualBoundingBoxLeft - ink.actualBoundingBoxRight) / 2,
      (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2,
    );
  } else {
    ctx.fillText(ch, 0, BASELINE_SHIFT * em);
  }
  ctx.restore();
}

/**
 * 行の配列を、右から左へ縦書きで描く。frame.lines を超えた行は描かない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {ReadonlyArray<ReadonlyArray<string>>} lines 行の配列。各行は上から並べる文字の配列
 * @param {import('./textPlace.js').TextFrame} frame 並べる場所と大きさ（textFrame の値）
 * @param {(lineIndex: number, charIndex: number) => number} [alphaOf] 字ごとの濃さ（0〜1）を返す関数。
 *   引数は、何行目か（0 が右端）と、行の上から何字目か。省くと、どの字も ctx の濃さのまま描く
 * @returns {void}
 */
export function drawVerticalLines(ctx, lines, frame, alphaOf) {
  const { top, em } = frame;
  lines.slice(0, frame.lines).forEach((line, lineIndex) => {
    const cx = lineCenter(frame, lineIndex);
    line.forEach((ch, charIndex) => {
      const cy = top + em * (charIndex + 0.5);
      if (!alphaOf) {
        drawGlyph(ctx, ch, cx, cy, em);
        return;
      }
      ctx.save();
      ctx.globalAlpha *= alphaOf(lineIndex, charIndex);
      drawGlyph(ctx, ch, cx, cy, em);
      ctx.restore();
    });
  });
}
