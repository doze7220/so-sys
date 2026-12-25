/**
 * @file 扉（題名、名前の欄、名前）を描く。
 */

import { PAGE_WIDTH } from '../core/pageSpec.js';
import { INK } from './inkColor.js';
import { nameFontOf } from './nameFont.js';
import { titleCells, titlePagePlace } from './titlePagePlace.js';
import { drawGlyph } from './verticalText.js';

/** 名前の枠の線の太さ（紙面の mm） */
const FRAME_LINE = 0.2;

/**
 * 1行を縦書きで描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {string} text 描く文字列
 * @param {import('./titlePagePlace.js').ColumnPlace} place 位置と字の大きさ
 * @param {(sizePx: number) => string} [fontOf] 書体の指定を作る関数（省くと本の書体）
 * @returns {void}
 */
function drawColumn(ctx, text, { cx, top, em }, fontOf) {
  titleCells(text).forEach((cell, index) => {
    drawGlyph(ctx, cell, cx, top + em * (index + 0.5), em, fontOf);
  });
}

/**
 * 扉の中身を描く（紙は呼び出し側が描く）。文字の色は呼び出し側の ctx.fillStyle を使う。
 * 位置は titlePagePlace が決める。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {object} target 描くものと場所
 * @param {import('./layout.js').Slot} target.slot ページを置く場所
 * @param {import('./layout.js').Layout} target.layout 配置
 * @param {Readonly<import('../book/bookState.js').Page>} target.page 扉（TITLE）のページ
 * @param {boolean} target.writing 名前を書いている間は true（名前を描かない）
 * @returns {void}
 */
export function drawTitlePage(ctx, { slot, layout, page, writing }) {
  const { title, label, name, frame } = titlePagePlace(layout, slot, page);

  if (title) drawColumn(ctx, page.title, title);
  drawColumn(ctx, page.ownerLabel, label);

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = FRAME_LINE * (slot.width / PAGE_WIDTH);
  ctx.strokeRect(frame.x, frame.y, frame.width, frame.height);
  ctx.restore();

  if (!writing) drawColumn(ctx, page.owner, name, nameFontOf);
}
