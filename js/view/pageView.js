/**
 * @file 1ページ分を、ページの種類ごとに描き分ける。
 */

import { feel } from '../core/feel.js';
import { toKanjiDigits } from '../core/kanjiNumber.js';
import { breakLines } from '../core/lineBreak.js';
import { PAGE_KIND } from '../core/pageKind.js';
import { NUMBER_EM } from '../core/pageSpec.js';
import { drawCover } from './coverView.js';
import { INK, PAPER_HALO } from './inkColor.js';
import { FACE, faceLook } from './itemFace.js';
import { createPaperView } from './paperView.js';
import { PICTURE_BOX } from './pictureImages.js';
import { picturePagePlace, textPagePicturePlace } from './picturePlace.js';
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
 * @param {string | null} [halo] 字の後ろの縁取りの色（省くと、付けない）
 * @returns {void}
 */
function drawText(ctx, slot, scale, rows, grid, halo = null) {
  drawVerticalLines(ctx, rows, textFrame(slot, scale, grid), undefined, halo);
}

/**
 * 加工の済んだ絵を、ページの中の絵の位置（picturePlace）に置く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {HTMLCanvasElement} image 加工の済んだ絵（pictureImages の画像。絵の大きさの PICTURE_BOX 倍の正方形）
 * @param {import('./picturePlace.js').PicturePlace} place 絵の中心と大きさ
 * @returns {void}
 */
function drawPictureImage(ctx, image, { x, y, size }) {
  const side = size * PICTURE_BOX;
  ctx.drawImage(image, x - side / 2, y - side / 2, side, side);
}

/**
 * ページに描く絵と、その置き場所を答える。draw に渡す pictureImage は、この絵をこの大きさで加工したもの。
 * 絵を描くページの種類と、その位置は、ここだけで決める。
 * 見開きの絵のページと、絵を描く姿（itemFace.js の faceLook）の項目のページに描く。
 * @param {Readonly<import('../book/bookState.js').Page>} page ページ
 * @param {import('./layout.js').Slot} slot ページを置く場所
 * @param {number} scale 紙面の 1mm あたりの CSS ピクセル
 * @param {string} [face] 項目のページの姿（itemFace.js の FACE の値。省くと PLAIN）
 * @returns {{
 *   picture: import('../data/pictureFormat.js').Picture,
 *   place: import('./picturePlace.js').PicturePlace
 * } | null} 絵を描かないページは null
 */
export function pagePicture(page, slot, scale, face = FACE.PLAIN) {
  if (!page.picture) return null;
  if (page.type === PAGE_KIND.PICTURE) return { picture: page.picture, place: picturePagePlace(slot, scale) };
  if (page.type !== PAGE_KIND.ITEM || !faceLook(face).picture) return null;
  return { picture: page.picture, place: textPagePicturePlace(slot) };
}

/**
 * ページが、白い紙だけに見えるかを答える。白い紙だけのページは、ページごとの画像を作らず、
 * 無地の画像（綴じ目の側ごとに1枚）で代えられる。描き分け（createPageView の draw）で紙のほかに何かを描く種類は、
 * ここに入れない。
 * @param {Readonly<import('../book/bookState.js').Page>} page ページ
 * @returns {boolean} 白いページと、絵のない絵のページなら true
 */
export function isPlainPaper(page) {
  return page.type === PAGE_KIND.BLANK || (page.type === PAGE_KIND.PICTURE && !page.picture);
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
 *     epilogue?: string | null,
 *     pictureImage?: HTMLCanvasElement | null,
 *     face?: string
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
     * @param {HTMLCanvasElement | null} [target.pictureImage] ページに描く、加工の済んだ絵（pagePicture が
     *   答える絵）。省くか null なら、絵を描かない
     * @param {string} [target.face] 項目のページの姿（itemFace.js の FACE の値。省くと PLAIN）。
     *   項目のほかのページでは使わない
     * @returns {void}
     */
    draw(ctx, {
      slot, layout, page, grid, writing, epilogue = null, pictureImage = null, face = FACE.PLAIN,
    }) {
      if (page.type === PAGE_KIND.COVER) {
        drawCover(ctx, { slot, layout, page });
        return;
      }
      if (page.type === PAGE_KIND.ENDPAPER) {
        paper.drawEndpaper(ctx, slot, layout);
        return;
      }
      paper.drawPaper(ctx, slot, layout);
      const art = pictureImage && pagePicture(page, slot, layout.scale, face);
      if (art) {
        ctx.save();
        if (page.type === PAGE_KIND.ITEM && faceLook(face).picture === 'dim') ctx.globalAlpha = feel.pictureDim;
        drawPictureImage(ctx, pictureImage, art.place);
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = INK;
      if (page.type === PAGE_KIND.NUMBER) {
        drawNumber(ctx, slot, layout.scale, page.number);
      } else if (page.type === PAGE_KIND.TEXT) {
        drawText(ctx, slot, layout.scale, breakLines(page.text, grid.chars), grid);
      } else if (page.type === PAGE_KIND.ITEM) {
        // 番号・見出しの行の数、字の色、縁取りの付け方を変えるときは textFadeView.js もそろえる
        // （そろわないと、浮かび上がり終わったコマで見え方が飛ぶ）
        const rows = faceLook(face).text ? page.lines : page.lines.slice(0, page.headingLines ?? 1);
        // 縁取りは、絵が字の後ろに来る見せ方（片面の、絵のある項目）だけに付ける。どの姿でも同じ字の太さにする
        const halo = layout.mode === 'single' && page.picture ? PAPER_HALO : null;
        drawText(ctx, slot, layout.scale, rows, grid, halo);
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
