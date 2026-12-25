/**
 * @file 説明のメモ（紙きれと、横書きの行）を描く。
 */

import { bookFontOf } from './bookFont.js';
import { foldNotePlace } from './foldNotePlace.js';
import { drawPaperPiece } from './paperPiece.js';

/** 文字の墨の色 */
const INK = '#2b1b10';

/**
 * 説明のメモを描く。位置は foldNotePlace が決める。大きさが 0 のときは描かない。
 * ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {object} target 描くもの
 * @param {import('./layout.js').Layout} target.layout 配置
 * @param {Readonly<import('./foldNote.js').ActiveNote>} target.note メモ
 * @returns {void}
 */
export function drawFoldNote(ctx, { layout, note }) {
  const { paper, em, lines } = foldNotePlace(layout, note.amount);
  if (em <= 0) return;

  ctx.save();
  drawPaperPiece(ctx, paper, layout.dpr);
  ctx.font = bookFontOf(em);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  for (const { text, x, y } of lines) {
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}
