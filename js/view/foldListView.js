/**
 * @file 折り目の一覧（紙きれと、縦書きの行）を描く。
 */

import { foldListPlace } from './foldListPlace.js';
import { drawPaperPiece, PIECE_RGB } from './paperPiece.js';
import { drawGlyph } from './verticalText.js';

/** 文字の墨の色 */
const INK = '#2b1b10';

/** 続きがある側の端をぼかす幅の上限（CSS ピクセル） */
const FADE_WIDTH = 28;

/**
 * 端を紙の色でぼかす。ctx の fillStyle を変える。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} edge ぼかす端の横の位置（ここがいちばん濃い）
 * @param {number} end ぼかしが消える横の位置
 * @param {import('./foldListPlace.js').ListRect} inner 行が見える範囲
 * @returns {void}
 */
function fadeEdge(ctx, edge, end, inner) {
  const gradient = ctx.createLinearGradient(edge, 0, end, 0);
  gradient.addColorStop(0, `rgba(${PIECE_RGB},1)`);
  gradient.addColorStop(1, `rgba(${PIECE_RGB},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(Math.min(edge, end), inner.y, Math.abs(end - edge), inner.height);
}

/**
 * 折り目の一覧を描く。位置は foldListPlace が決め、開いた度合いは濃さにだけ使う。
 * ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {object} target 描くもの
 * @param {import('./layout.js').Layout} target.layout 配置
 * @param {Readonly<import('./foldList.js').ActiveList>} target.list 一覧
 * @param {number} target.pageCount 本のページ数
 * @returns {void}
 */
export function drawFoldList(ctx, { layout, list, pageCount }) {
  const { paper, inner, em, rows, scroll, overflow } = foldListPlace(layout, list, pageCount);

  ctx.save();
  ctx.globalAlpha = list.amount;
  drawPaperPiece(ctx, paper, layout.dpr);

  ctx.beginPath();
  ctx.rect(inner.x, inner.y, inner.width, inner.height);
  ctx.clip();
  ctx.fillStyle = INK;
  for (const { label, left, width } of rows) {
    if (left + width <= inner.x || left >= inner.x + inner.width) continue;
    Array.from(label).forEach((ch, index) => {
      drawGlyph(ctx, ch, left + width / 2, inner.y + em * (index + 0.5), em);
    });
  }

  // 右から左へ並ぶので、まだ送れる間は左に、送った後は右に、続きがある
  const fade = Math.min(FADE_WIDTH, inner.width / 4);
  if (scroll < overflow) fadeEdge(ctx, inner.x, inner.x + fade, inner);
  if (scroll > 0) fadeEdge(ctx, inner.x + inner.width, inner.x + inner.width - fade, inner);
  ctx.restore();
}
