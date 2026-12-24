/**
 * @file 画面全体（机、本の下の影、各ページ）を1枚のキャンバスに組み立てて描く。
 */

import { createDeskView } from './deskView.js';
import { createPageView } from './pageView.js';

/** 本の下の影の色 */
const SHADOW_COLOR = 'rgba(20,8,2,.65)';

/** 本の下の影のぼかし（CSS ピクセル） */
const SHADOW_BLUR = 34;

/** 本の下の影を下へずらす量（CSS ピクセル） */
const SHADOW_OFFSET_Y = 14;

/**
 * キャンバスの画素数と表示の大きさを配置に合わせる。
 * 画素数を変えるとキャンバスが消えるため、同じ描画の中で続けて描くこと。
 * 表示の拡縮でぼやけないように、表示の大きさは画素数を dpr で割った値にする。
 * @param {HTMLCanvasElement} canvas 画面のキャンバス
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {void}
 */
function fitCanvas(canvas, { width, height, dpr }) {
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  canvas.style.width = `${pixelWidth / dpr}px`;
  canvas.style.height = `${pixelHeight / dpr}px`;
}

/**
 * 並んだページ全体の下に、机へ落ちる影を描く。塗った面はあとでページが覆う。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {void}
 */
function drawBookShadow(ctx, { slots, dpr, pageHeight }) {
  const left = Math.min(...slots.map((slot) => slot.x));
  const right = Math.max(...slots.map((slot) => slot.x + slot.width));

  ctx.save();
  // 影のぼかしとずれは座標の変換が掛からないため、dpr を掛けて画素で指定する
  ctx.shadowColor = SHADOW_COLOR;
  ctx.shadowBlur = SHADOW_BLUR * dpr;
  ctx.shadowOffsetY = SHADOW_OFFSET_Y * dpr;
  ctx.fillStyle = '#35160f';
  ctx.fillRect(left, slots[0].y, right - left, pageHeight);
  ctx.restore();
}

/**
 * 場所に映すページの番号を選ぶ。
 * @param {import('./layout.js').Slot['role']} role 場所の役割
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @returns {number} ページ番号
 */
function pageNumberFor(role, book) {
  return role === 'single' ? book.current : book.spread()[role];
}

/**
 * 画面全体の描画を作る。
 * 描画の中では本の状態を読むだけで、状態を変える口（moveSpread・movePage・goTo）は呼ばない。
 * @param {HTMLCanvasElement} canvas 画面のキャンバス
 * @returns {{
 *   draw: (scene: {
 *     layout: import('./layout.js').Layout,
 *     book: import('../book/bookState.js').BookState | null,
 *     grid: { chars: number, lines: number }
 *   }) => void
 * }} draw は画面全体を描き直す
 */
export function createScreenView(canvas) {
  const ctx = canvas.getContext('2d');
  const desk = createDeskView();
  const pages = createPageView();

  return {
    /**
     * 画面全体を描き直す。キャンバスの大きさも配置に合わせる。
     * @param {object} scene 描くもの
     * @param {import('./layout.js').Layout} scene.layout 配置
     * @param {import('../book/bookState.js').BookState | null} scene.book
     *   本の状態。null（読み込み中）のときは机だけを描く
     * @param {{ chars: number, lines: number }} scene.grid 字数・行数
     * @returns {void}
     */
    draw({ layout, book, grid }) {
      fitCanvas(canvas, layout);
      ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
      desk.draw(ctx, layout);
      if (!book) return;

      drawBookShadow(ctx, layout);
      for (const slot of layout.slots) {
        const page = book.pageAt(pageNumberFor(slot.role, book));
        pages.draw(ctx, { slot, layout, page, grid });
      }
    },
  };
}
