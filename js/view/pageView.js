/**
 * @file 1ページ分を、ページの種類ごとに描き分ける。
 */

import { toKanjiDigits } from '../core/kanjiNumber.js';
import { breakLines } from '../core/lineBreak.js';
import { PAGE_KIND } from '../core/pageKind.js';
import { NUMBER_EM } from '../core/pageSpec.js';
import { drawCover } from './coverView.js';
import { INK } from './inkColor.js';
import { createPaperView } from './paperView.js';
import { textFrame } from './textPlace.js';
import { drawTitlePage } from './titlePageView.js';
import { drawGlyph, drawVerticalLines } from './verticalText.js';

/**
 * 番号だけのページの番号を、ページの中央に漢数字で縦に並べて描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./layout.js').Slot} slot ページを置く場所
 * @param {number} scale 紙面の 1mm あたりの CSS ピクセル
 * @param {number} number 項目番号
 * @returns {void}
 */
function drawNumber(ctx, slot, scale, number) {
  const digits = Array.from(toKanjiDigits(number));
  const em = NUMBER_EM * scale;
  const cx = slot.x + slot.width / 2;
  const top = slot.y + (slot.height - em * digits.length) / 2;
  digits.forEach((digit, index) => {
    drawGlyph(ctx, digit, cx, top + em * (index + 0.5), em);
  });
}

/**
 * 行の並びを、本文の範囲（textFrame）に縦書きで描く。
 * 行は受け取ったまま描き、ここでは分け直さない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./layout.js').Slot} slot ページを置く場所
 * @param {number} scale 紙面の 1mm あたりの CSS ピクセル
 * @param {ReadonlyArray<ReadonlyArray<string>>} rows 右から並べる行。各行は上から並べる文字の配列
 * @param {{ chars: number, lines: number }} grid 字数・行数
 * @returns {void}
 */
function drawText(ctx, slot, scale, rows, grid) {
  drawVerticalLines(ctx, rows, textFrame(slot, scale, grid));
}

/**
 * ページが、白い紙だけに見えるかを答える。白い紙だけのページは、ページごとの画像を作らず、
 * 無地の画像（綴じ目の側ごとに1枚）で代えられる。描き分け（createPageView の draw）で紙のほかに何かを描く種類は、
 * ここに入れない。
 * @param {Readonly<import('../book/bookState.js').Page>} page ページ
 * @returns {boolean} 白いページと、絵のページ（絵はまだ描いていない）なら true
 */
export function isPlainPaper(page) {
  return page.type === PAGE_KIND.BLANK || page.type === PAGE_KIND.PICTURE;
}

/**
 * ページの描画を作る。紙の絵は使い回すため、1度作ったものを使い続ける。
 * @returns {{
 *   draw: (ctx: CanvasRenderingContext2D, target: {
 *     slot: import('./layout.js').Slot,
 *     layout: import('./layout.js').Layout,
 *     page: Readonly<import('../book/bookState.js').Page>,
 *     grid: { chars: number, lines: number },
 *     writing: boolean,
 *     epilogue?: string | null
 *   }) => void
 * }} draw は1ページ分を slot の場所に描く
 */
export function createPageView() {
  const paper = createPaperView();

  return {
    /**
     * 1ページ分を描く。表紙と裏表紙は革の表紙の絵、見返しは見返しの絵、ほかは紙の上に中身を描く。
     * ページのデータは書き換えない。ctx の状態は元に戻す。
     * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
     * @param {object} target 描くものと場所
     * @param {import('./layout.js').Slot} target.slot ページを置く場所
     * @param {import('./layout.js').Layout} target.layout 配置
     * @param {Readonly<import('../book/bookState.js').Page>} target.page 描くページ
     * @param {{ chars: number, lines: number }} target.grid 字数・行数
     * @param {boolean} target.writing 名前を書いている間は true（扉の名前を描かない）
     * @param {string | null} [target.epilogue] 巻末のページに描く一言の種類（EPILOGUE の値）。
     *   省くか null、またはその種類の行がないページは、白い紙だけを描く
     * @returns {void}
     */
    draw(ctx, { slot, layout, page, grid, writing, epilogue = null }) {
      if (page.type === PAGE_KIND.COVER) {
        drawCover(ctx, { slot, layout, page });
        return;
      }
      if (page.type === PAGE_KIND.ENDPAPER) {
        paper.drawEndpaper(ctx, slot, layout);
        return;
      }
      paper.drawPaper(ctx, slot, layout);

      ctx.save();
      ctx.fillStyle = INK;
      if (page.type === PAGE_KIND.NUMBER) {
        drawNumber(ctx, slot, layout.scale, page.number);
      } else if (page.type === PAGE_KIND.TEXT) {
        drawText(ctx, slot, layout.scale, breakLines(page.text, grid.chars), grid);
      } else if (page.type === PAGE_KIND.ITEM) {
        drawText(ctx, slot, layout.scale, page.lines, grid);
      } else if (page.type === PAGE_KIND.TITLE) {
        drawTitlePage(ctx, { slot, layout, page, writing });
      } else if (page.type === PAGE_KIND.EPILOGUE) {
        const rows = page.epilogue[epilogue];
        if (rows) drawText(ctx, slot, layout.scale, rows, grid);
      }
      ctx.restore();
    },
  };
}
