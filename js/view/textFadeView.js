/**
 * @file 文の出方の途中を、置いてあるページの画像の上に重ねて描く。
 */

import { feel } from '../core/feel.js';
import { INK, PAPER_HALO } from './inkColor.js';
import { openFaces } from './itemFace.js';
import { textFrame } from './textPlace.js';
import { createSharpSheet } from './texture.js';
import { drawVerticalLines } from './verticalText.js';

/*
 * 重ねた結果は、pageView.js が描く項目のページと同じ見え方にする（amount が 0 なら重ねる前の姿、1 なら重ね終えた姿の
 * 画像と同じ）。ただし、drawing のほかの段階は番号・見出しを上に描き直すので、amount が 0 のとき、番号・見出しの字の端と
 * 縁取りだけは、重ねる前の画像とわずかに違う。
 * 番号・見出しの行の数（headingLines）、字の色、縁取りの付け方を pageView.js で変えるときは、ここもそろえる。
 */

/**
 * 透明な層に描くもの。
 * @typedef {object} LayerSource
 * @property {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @property {number} number いま開いているページの番号
 * @property {import('./layout.js').Layout} layout 配置
 * @property {'left' | 'right'} spineSide 綴じ目の側
 * @property {{ chars: number, lines: number }} grid 字数・行数
 * @property {boolean} fontLoaded 本の書体を読み終えていれば true
 */

/**
 * 番号・見出しの行の数。
 * @param {Readonly<import('../book/bookState.js').Page>} page 項目のページ
 * @returns {number} 行の数
 */
const headingCount = (page) => page.headingLines ?? 1;

/**
 * 項目の行を、ページの左上を原点にした本文の範囲へ、縁取りを付けて描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（左上が原点の CSS ピクセルの座標にしておく）
 * @param {ReadonlyArray<ReadonlyArray<string>>} rows 右から並べる行
 * @param {object} at ページの大きさと向き
 * @param {import('./layout.js').Layout} at.layout 配置
 * @param {'left' | 'right'} at.spineSide 綴じ目の側
 * @param {{ chars: number, lines: number }} at.grid 字数・行数
 * @returns {void}
 */
function drawRows(ctx, rows, { layout, spineSide, grid }) {
  const slot = { role: 'single', x: 0, y: 0, width: layout.pageWidth, height: layout.pageHeight, spineSide };
  ctx.fillStyle = INK;
  drawVerticalLines(ctx, rows, textFrame(slot, layout.scale, grid), undefined, PAPER_HALO);
}

/**
 * 文の出方の重ね描きを作る。文と選択肢だけを描いた透明な層を、いま開いているページの1枚だけ持つ。
 * 重ねるページの画像は、作らず、選ばない（imagePicker の take が返したものを受け取る）。
 * @returns {{
 *   prepare: (scene: import('./screenView.js').Scene) => boolean,
 *   draw: (ctx: CanvasRenderingContext2D, target: {
 *     book: import('../book/bookState.js').BookState,
 *     number: number,
 *     slot: import('./layout.js').Slot,
 *     layout: import('./layout.js').Layout,
 *     grid: { chars: number, lines: number },
 *     fontLoaded: boolean,
 *     motion: Readonly<import('./textFade.js').TextMotion>,
 *     image: HTMLCanvasElement
 *   }) => void
 * }} prepare は透明な層を先に作る。draw は途中の姿を重ねる
 */
export function createTextFadeView() {
  /** @type {{ book: object, key: string, canvas: HTMLCanvasElement } | null} 持っている透明な層 */
  let layer = null;

  /**
   * 持っている層を捨てて、記憶を返す。
   * @returns {void}
   */
  function discard() {
    if (layer) layer.canvas.width = 0;
    layer = null;
  }

  /**
   * ページ・配置・書体に合う層の鍵。
   * @param {LayerSource} source 層に描くもの
   * @returns {string} 鍵
   */
  const keyOf = ({ number, layout: { pageWidth, pageHeight, dpr }, spineSide, grid, fontLoaded }) => (
    `${number}:${pageWidth}x${pageHeight}@${dpr}:${spineSide}:${grid.chars}x${grid.lines}:${fontLoaded}`
  );

  /**
   * 透明な層を返す。持っている層が合わなければ、作り直す。
   * @param {LayerSource} source 層に描くもの
   * @returns {HTMLCanvasElement} 文と選択肢だけを描いた層（番号・見出しの行は空けておく）
   */
  function layerOf(source) {
    const { book, number, layout } = source;
    const key = keyOf(source);
    if (layer && layer.book === book && layer.key === key) return layer.canvas;
    discard();
    const { canvas, ctx } = createSharpSheet(layout.pageWidth, layout.pageHeight, layout.dpr);
    const page = book.pageAt(number);
    const count = headingCount(page);
    // 行の位置がずれないように、番号・見出しの行は、空の行にして残す
    drawRows(ctx, page.lines.map((line, i) => (i < count ? [] : line)), source);
    layer = { book, key, canvas };
    return canvas;
  }

  return {
    /**
     * 片面の、絵のある項目を開いていれば、その透明な層を作っておく。開いていなければ、持っている層を捨てる。
     * 本がないときと、浮いている紙があるときは、何もしない。
     * @param {import('./screenView.js').Scene} scene 描くもの
     * @returns {boolean} 層を作ったら true
     */
    prepare(scene) {
      const { layout, book, leaves, grid, fontLoaded } = scene;
      if (!book || leaves.length > 0) return false;
      const number = book.current;
      if (openFaces(scene, number).length === 0) {
        discard();
        return false;
      }
      const held = layer?.canvas;
      return layerOf({ book, number, layout, spineSide: layout.slots[0].spineSide, grid, fontLoaded }) !== held;
    },

    /**
     * 途中の姿を、面の画像の上に重ねる。画素の座標で呼び、ctx の状態は元に戻す。
     * drawing は、絵だけの姿の画像を amount の濃さで重ねる。ほかの段階は、順に、無地の画像で絵を薄くし、
     * 番号・見出しを描き直し、文と選択肢の層を amount の濃さで lift だけ上へずらして重ねる（ページの範囲の外へは
     * はみ出させない）。
     * @param {CanvasRenderingContext2D} ctx 画面の描き先
     * @param {object} target 描くものと場所
     * @param {import('../book/bookState.js').BookState} target.book 本の状態（読むだけ）
     * @param {number} target.number いま開いているページの番号
     * @param {import('./layout.js').Slot} target.slot そのページを置いた場所（CSS ピクセル）
     * @param {import('./layout.js').Layout} target.layout 配置
     * @param {{ chars: number, lines: number }} target.grid 字数・行数
     * @param {boolean} target.fontLoaded 本の書体を読み終えていれば true
     * @param {Readonly<import('./textFade.js').TextMotion>} target.motion 途中の段階と進み具合
     * @param {HTMLCanvasElement} target.image 重ねるページの画像（drawing は絵だけの姿、ほかは面と同じ側の無地）
     * @returns {void}
     */
    draw(ctx, { book, number, slot, layout, grid, fontLoaded, motion, image }) {
      const { dpr, scale, pageWidth, pageHeight } = layout;
      const { spineSide } = slot;
      // ページの画像と画素までそろえる（screenView.js が画像を置く位置と大きさの丸め方と同じ）
      const x = Math.round(slot.x * dpr);
      const y = Math.round(slot.y * dpr);
      const width = Math.max(1, Math.round(pageWidth * dpr));
      const height = Math.max(1, Math.round(pageHeight * dpr));

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (motion.stage === 'drawing') {
        ctx.globalAlpha = motion.amount;
        ctx.drawImage(image, x, y, width, height);
        ctx.restore();
        return;
      }
      ctx.globalAlpha = (1 - feel.pictureDim) * motion.amount;
      ctx.drawImage(image, x, y, width, height);

      // 上で薄くなった番号・見出しは、元の濃さで描き直す（位置はずらさない）
      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, x, y);
      const page = book.pageAt(number);
      drawRows(ctx, page.lines.slice(0, headingCount(page)), { layout, spineSide, grid });

      const body = layerOf({ book, number, layout, spineSide, grid, fontLoaded });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // 上へずらした文が、ページの上の端を越えて机の上に出ないようにする
      ctx.beginPath();
      ctx.rect(x, y, width, height);
      ctx.clip();
      ctx.globalAlpha = motion.amount;
      ctx.drawImage(body, x, y - Math.round(motion.lift * scale * dpr));
      ctx.restore();
    },
  };
}
