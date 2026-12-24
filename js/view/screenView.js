/**
 * @file 画面全体（机、本の下の影、本の厚み、各ページ、めくっている紙）を1枚のキャンバスに組み立てて描く。
 */

import { maxTurned, openSheets, sheetFaces, totalSheets, turnedSheets } from '../book/sheetOrder.js';
import { createDeskView } from './deskView.js';
import { drawLeaf } from './leafView.js';
import { createPageImages } from './pageImages.js';
import { drawStack, stackLines } from './stackView.js';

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
 * 並んだページと、左右の厚みを合わせた範囲の下に、机へ落ちる影を描く。塗った面はあとで厚みとページが覆う。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('./stackView.js').Stack} leftStack 左に積まれた紙の形
 * @param {import('./stackView.js').Stack} rightStack 右に積まれた紙の形
 * @returns {void}
 */
function drawBookShadow(ctx, { slots, dpr, pageHeight }, leftStack, rightStack) {
  const left = Math.min(...slots.map((slot) => slot.x));
  const right = Math.max(...slots.map((slot) => slot.x + slot.width));
  const top = slots[0].y;
  const bottom = top + pageHeight;
  const none = { offset: 0, inset: 0 };
  const outerLeft = leftStack.lines.at(-1) ?? none;
  const outerRight = rightStack.lines.at(-1) ?? none;

  ctx.save();
  // 影のぼかしとずれは座標の変換が掛からないため、dpr を掛けて画素で指定する
  ctx.shadowColor = SHADOW_COLOR;
  ctx.shadowBlur = SHADOW_BLUR * dpr;
  ctx.shadowOffsetY = SHADOW_OFFSET_Y * dpr;
  ctx.fillStyle = '#35160f';
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right + outerRight.offset, top + outerRight.inset);
  ctx.lineTo(right + outerRight.offset, bottom - outerRight.inset);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.lineTo(left - outerLeft.offset, bottom - outerLeft.inset);
  ctx.lineTo(left - outerLeft.offset, top + outerLeft.inset);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 画面に描くもの。
 * @typedef {object} Scene
 * @property {import('./layout.js').Layout} layout 配置
 * @property {import('../book/bookState.js').BookState | null} book 本の状態（読むだけ）。null は読み込み中
 * @property {Readonly<import('../book/pageTurn.js').ActiveTurn> | null} turn めくっている紙（めくっていなければ null）
 * @property {{ chars: number, lines: number }} grid 字数・行数
 * @property {boolean} fontLoaded 本の書体を読み終えていれば true
 */

/**
 * めくり終えた枚数が turned で、めくっていないときに、場所ごとに見えるページ番号。
 * @param {import('./layout.js').Layout['mode']} mode 見開きか片面か
 * @param {number} pageCount 本のページ数
 * @param {number} turned めくり終えた枚数
 * @returns {{ right?: number, left?: number, single?: number }} 鍵は場所の役割（Slot の role）
 */
function pagesAt(mode, pageCount, turned) {
  return openSheets(mode, pageCount, turned, turned).pages;
}

/**
 * いまの状態と、そのすぐ前後の状態で使うページの画像の一覧。いまの状態のものを先に並べる。
 * 片面では、紙の無地の裏も加える。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @returns {Array<[number | null, 'left' | 'right']>} ページ番号（無地は null）と綴じ目の側の組
 */
function neededImages({ mode, slots }, book) {
  const { pageCount } = book;
  const turned = turnedSheets(mode, book.current);
  const limit = maxTurned(mode, pageCount);

  /** @type {Array<[number | null, 'left' | 'right']>} */
  const needed = [turned, turned + 1, turned - 1]
    .filter((count) => count >= 0 && count <= limit)
    .flatMap((count) => {
      const pages = pagesAt(mode, pageCount, count);
      return slots.map(({ role, spineSide }) => [pages[role], spineSide]);
    });
  // 片面の紙の裏は、表のページと逆の側が綴じ目になる
  if (mode === 'single') needed.push([null, 'left']);
  return needed;
}

/**
 * 画面全体の描画を作る。
 * 描画の中では本の状態を読むだけで、状態を変える口（goTo など）は呼ばない。
 * @param {HTMLCanvasElement} canvas 画面のキャンバス
 * @returns {{
 *   draw: (scene: Scene) => void,
 *   prepare: (scene: Scene) => boolean
 * }} draw は画面全体を描き直す。prepare は次に使うページの画像を1枚作る
 */
export function createScreenView(canvas) {
  const ctx = canvas.getContext('2d');
  const desk = createDeskView();
  const images = createPageImages();

  return {
    /**
     * 画面全体を描き直す。キャンバスの大きさも配置に合わせる。
     * ページは、画像を画素の整数の位置へ等倍で置く。
     * 描く順は、机、本の下の影、厚み、下に見えているページ、めくっている紙の影、めくっている紙。
     * @param {Scene} scene 描くもの。book が null のときは机だけを描く
     * @returns {void}
     */
    draw(scene) {
      const { layout, book, turn } = scene;
      fitCanvas(canvas, layout);
      ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
      desk.draw(ctx, layout);
      if (!book) return;

      const { mode, dpr, slots, pageHeight } = layout;
      const turned = turnedSheets(mode, book.current);
      // 宙に浮いている紙は、下に見えるページと、左右の厚みから除く
      const { pages, stacks } = openSheets(mode, book.pageCount, turn?.first ?? turned, turn?.end ?? turned);
      const total = totalSheets(mode, book.pageCount);
      const leftStack = stackLines(layout, stacks.left, total);
      const rightStack = stackLines(layout, stacks.right, total);

      drawBookShadow(ctx, layout, leftStack, rightStack);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const side = {
        top: Math.round(slots[0].y * dpr),
        height: Math.round(pageHeight * dpr),
        dpr,
      };
      const leftEdge = Math.min(...slots.map((slot) => slot.x));
      const rightEdge = Math.max(...slots.map((slot) => slot.x + slot.width));
      drawStack(ctx, leftStack, { ...side, edge: Math.round(leftEdge * dpr), direction: -1 });
      drawStack(ctx, rightStack, { ...side, edge: Math.round(rightEdge * dpr), direction: 1 });
      for (const { role, x, y, spineSide } of slots) {
        const image = images.get(scene, pages[role], spineSide);
        ctx.drawImage(image, Math.round(x * dpr), Math.round(y * dpr));
      }
      if (turn) {
        const faces = sheetFaces(mode, turn.first);
        const spine = Math.round(layout.spineX * dpr);
        drawLeaf(ctx, {
          progress: turn.progress,
          speed: turn.speed,
          sheets: turn.end - turn.first,
          front: images.get(scene, faces.front, 'right'),
          back: images.get(scene, faces.back, 'left'),
          spine,
          top: side.top,
          pages: { left: Math.round(leftEdge * dpr), right: Math.round(rightEdge * dpr) },
          // 片面は綴じ目の右に机が見えるため、紙を画面の外まで出す
          exit: mode === 'single' ? canvas.width - spine : 0,
        });
      }
      ctx.restore();
    },

    /**
     * いまと、すぐ前後の状態で使うページの画像のうち、まだないものを1枚だけ作る。
     * 画面には描かない。本がないときと、めくっている間は、何もしない。
     * @param {Scene} scene 描くもの
     * @returns {boolean} 1枚作ったら true、作るものがなければ false
     */
    prepare(scene) {
      const { layout, book, turn } = scene;
      if (!book || turn) return false;

      // 作る前に、ある画像すべてを「使った」ことにする（作るときに、必要な画像が捨てられないように）
      const missing = neededImages(layout, book)
        .filter(([number, spineSide]) => !images.keep(scene, number, spineSide));
      if (missing.length === 0) return false;
      const [number, spineSide] = missing[0];
      images.get(scene, number, spineSide);
      return true;
    },
  };
}
