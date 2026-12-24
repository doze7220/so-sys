/**
 * @file 画面全体（机、本の下の影、本の厚み、各ページ、めくっている紙）を1枚のキャンバスに組み立てて描く。
 */

import { bundleFaces, maxTurned, openSheets, turnedSheets } from '../book/sheetOrder.js';
import { bookPose } from './bookPose.js';
import { createDeskView } from './deskView.js';
import { drawLeaf } from './leafView.js';
import { createPageImages } from './pageImages.js';
import { drawStack } from './stackView.js';

/** 本の下の影の色 */
const SHADOW_COLOR = 'rgba(20,8,2,.65)';

/** 本の下の影のぼかし（CSS ピクセル） */
const SHADOW_BLUR = 34;

/** 本の下の影を下へずらす量（CSS ピクセル） */
const SHADOW_OFFSET_Y = 14;

/** 綴じ目の側のすべて（無地の画像は、この側ごとにある） */
const SPINE_SIDES = Object.freeze(['left', 'right']);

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
 * @param {Pick<import('./layout.js').Layout, 'slots' | 'dpr' | 'pageHeight'>} layout 配置のうち、影に使う項目
 * @param {import('./stackView.js').Stack | undefined} leftStack 左に積まれた紙の形（左の厚みがなければ undefined）
 * @param {import('./stackView.js').Stack | undefined} rightStack 右に積まれた紙の形（右の厚みがなければ undefined）
 * @param {number} [strength] 影の濃さに掛ける割合（0〜1）
 * @returns {void}
 */
function drawBookShadow(ctx, { slots, dpr, pageHeight }, leftStack, rightStack, strength = 1) {
  const left = Math.min(...slots.map((slot) => slot.x));
  const right = Math.max(...slots.map((slot) => slot.x + slot.width));
  const top = slots[0].y;
  const bottom = top + pageHeight;
  const none = { offset: 0, inset: 0 };
  const outerLeft = leftStack?.lines.at(-1) ?? none;
  const outerRight = rightStack?.lines.at(-1) ?? none;

  ctx.save();
  ctx.globalAlpha = strength;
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
 * @property {Readonly<import('./bookShift.js').ActiveShift> | null} shift 本を横へずらしている状態
 *   （ずらしていなければ null。片面のときだけ持つ）
 * @property {{ chars: number, lines: number }} grid 字数・行数
 * @property {boolean} fontLoaded 本の書体を読み終えていれば true
 * @property {Readonly<import('../book/pageTurn.js').TurnPlan> | null} plan これから引き始めるかもしれない紙（なければ null）。
 *   画像を先に作るためだけに使う。いま読んでいるページと layout の mode で作ったものだけを渡す
 */

/**
 * 画像1枚の指定。ページ番号（無地は null）と、綴じ目の側の組。
 * @typedef {[number | null, 'left' | 'right']} ImageSpec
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
 * 下に見えるページの画像の指定。
 * @param {import('./layout.js').Slot[]} slots ページを置く場所
 * @param {{ right?: number, left?: number, single?: number }} pages 場所の役割ごとのページ番号
 * @returns {ImageSpec[]} slots の順の指定
 */
function slotImages(slots, pages) {
  return slots.map(({ role, spineSide }) => [pages[role], spineSide]);
}

/**
 * めくっている紙の画像の指定。表は右が、裏は左が綴じ目になる。
 * @param {import('../book/sheetOrder.js').SheetFaces} faces 紙の表と裏のページ
 * @returns {ImageSpec[]} 表、裏の順の指定
 */
function faceImages({ front, back }) {
  return [[front, 'right'], [back, 'left']];
}

/**
 * 止まっている間に作っておくページの画像の一覧。先に使うものから並べる。
 * plan があるときは、いまのページ、plan の紙の表と裏、その下に見えるページ。
 * ないときは、いまの状態と、1枚めくった前後の状態のページ。
 * どちらも、最後に両方の綴じ目の無地を加える。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {Scene['plan']} plan これから引き始めるかもしれない紙
 * @returns {ImageSpec[]} 画像の指定（同じものが2度入ることがある）
 */
function neededImages({ mode, slots }, book, plan) {
  const { pageCount } = book;
  const turned = turnedSheets(mode, book.current);
  const limit = maxTurned(mode, pageCount);
  /**
   * めくり終えた枚数が count のときに見えるページの画像の指定。
   * @param {number} count めくり終えた枚数
   * @returns {ImageSpec[]} slots の順の指定
   */
  const at = (count) => slotImages(slots, pagesAt(mode, pageCount, count));

  const needed = plan
    ? [
      ...at(turned),
      ...faceImages(bundleFaces(mode, pageCount, plan.first, plan.end)),
      ...slotImages(slots, openSheets(mode, pageCount, plan.first, plan.end).pages),
    ]
    : [turned, turned + 1, turned - 1]
      .filter((count) => count >= 0 && count <= limit)
      .flatMap(at);
  return [...needed, ...SPINE_SIDES.map((side) => [null, side])];
}

/**
 * 画面全体の描画を作る。
 * 描画の中では本の状態を読むだけで、状態を変える口（goTo など）は呼ばない。
 * @param {HTMLCanvasElement} canvas 画面のキャンバス
 * @returns {{
 *   draw: (scene: Scene) => boolean,
 *   prepare: (scene: Scene) => boolean
 * }} draw は画面全体を描き直す（描き残しがあれば true）。prepare は次に使うページの画像を1枚作る
 */
export function createScreenView(canvas) {
  const ctx = canvas.getContext('2d');
  const desk = createDeskView();
  const images = createPageImages();

  /**
   * この1コマで置くページの画像をそろえる。
   * めくっていないときは、足りない画像をすべて作る。
   * めくっている間は、作る画像を1コマに1枚までにする。足りない分は無地で代える（同じ綴じ目の側の無地が
   * なければ、反対の側のもの）。無地がどちらの側もなければ、作る1枚を無地にする。何を作り、何で代えるかは
   * ここだけで決める。
   * @param {Scene} scene 描くもの。book は null でないこと
   * @param {ImageSpec[]} places 置く画像の指定。足りないときは、先に並べたものから作る
   * @returns {{ taken: HTMLCanvasElement[], lacking: boolean }} taken は places の順の画像。
   *   lacking は無地で代えたものがあれば true
   */
  function takeImages(scene, places) {
    /**
     * 指定の画像を返す。まだなければ作る。
     * @param {ImageSpec} place 画像の指定
     * @returns {HTMLCanvasElement} ページの画像
     */
    const get = ([number, spineSide]) => images.get(scene, number, spineSide);
    if (!scene.turn) return { taken: places.map(get), lacking: false };

    /**
     * 指定の画像があるかを答える。ある画像は「使った」ことにするため、捨てられる順も後ろへ変わる。
     * 画像は作らない。
     * @param {ImageSpec} place 画像の指定
     * @returns {boolean} 画像があれば true
     */
    const has = ([number, spineSide]) => images.keep(scene, number, spineSide);
    // 作る前に、このコマで使う画像と、ある無地を、すべて「使った」ことにする（作るときに捨てられないように）
    const missing = places.filter((place) => !has(place));
    const blanks = SPINE_SIDES.filter((side) => has([null, side]));
    if (missing.length > 0) get(blanks.length > 0 ? missing[0] : [null, missing[0][1]]);

    let lacking = false;
    const taken = places.map((place) => {
      if (has(place)) return get(place);
      lacking = true;
      const [, spineSide] = place;
      const other = SPINE_SIDES.find((side) => side !== spineSide);
      return get([null, has([null, spineSide]) ? spineSide : other]);
    });
    return { taken, lacking };
  }

  return {
    /**
     * 画面全体を描き直す。キャンバスの大きさも配置に合わせる。
     * ページは、画像を画素の整数の位置へ等倍で置く。
     * 描く順は、机、本の下の影、厚み、下に見えているページと読み終えた側の紙、めくっている紙の影、
     * めくっている紙。
     * @param {Scene} scene 描くもの。book が null のときは机だけを描く
     * @returns {boolean} 作りきれない画像を無地で代えたら true（次のコマで描き直す）
     */
    draw(scene) {
      const { layout, book } = scene;
      fitCanvas(canvas, layout);
      ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
      desk.draw(ctx, layout);
      if (!book) return false;

      // 本の位置と枚数は bookPose が求める。ここでは描くだけにする
      const pose = bookPose(scene);
      const { pages, left, right, readSide, readShade, leaf } = pose;
      const { dpr, slots, pageHeight, spineX } = pose.layout;

      // 読み終えた側の紙は本から離れることがあるので、その分の影は別に描く
      drawBookShadow(ctx, pose.layout, left.stack, readSide ? undefined : right?.stack);
      if (readSide) {
        drawBookShadow(ctx, { slots: [readSide], dpr, pageHeight }, undefined, right.stack, readShade);
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const side = {
        top: Math.round(slots[0].y * dpr),
        height: Math.round(pageHeight * dpr),
        dpr,
      };
      drawStack(ctx, left.stack, { ...side, edge: Math.round(left.edge * dpr), direction: -1 });
      if (right) {
        drawStack(ctx, right.stack, { ...side, edge: Math.round(right.edge * dpr), direction: 1 });
      }
      // ページを置く場所（読み終えた側の紙は無地）
      const placed = readSide ? [...slots, readSide] : slots;
      // 下に見えているページ、読み終えた側の無地、紙の表、紙の裏の順。画像が足りないときは、この順に作る
      const { taken, lacking } = takeImages(scene, [
        ...slotImages(slots, pages),
        ...(readSide ? [[null, readSide.spineSide]] : []),
        ...(leaf ? faceImages(leaf.faces) : []),
      ]);
      placed.forEach(({ x, y }, i) => {
        ctx.drawImage(taken[i], Math.round(x * dpr), Math.round(y * dpr));
      });
      if (leaf) {
        const spine = Math.round(spineX * dpr);
        const [front, back] = taken.slice(placed.length);
        drawLeaf(ctx, {
          progress: leaf.progress,
          speed: leaf.speed,
          sheets: leaf.sheets,
          stack: leaf.stack,
          dpr,
          front,
          back,
          spine,
          top: side.top,
          pages: {
            left: Math.round(left.edge * dpr),
            // 右の厚みがないのは片面で、そのページの右端は綴じ目と同じ位置
            right: Math.round((right?.edge ?? spineX) * dpr),
          },
          // 位置にしてから画素に丸める（画面の右の端まで出すときに、画素がずれないように）
          exit: Math.round((spineX + leaf.exit) * dpr) - spine,
        });
      }
      ctx.restore();
      return lacking;
    },

    /**
     * 次に使うページの画像（neededImages）のうち、まだないものを1枚だけ作る。
     * 無地がどちらの側もないときは、ほかの画像より先に無地を作る。
     * 画面には描かない。本がないときと、めくっている間は、何もしない。
     * @param {Scene} scene 描くもの
     * @returns {boolean} 1枚作ったら true、作るものがなければ false
     */
    prepare(scene) {
      const { layout, book, turn, plan } = scene;
      if (!book || turn) return false;

      // 作る前に、ある画像すべてを「使った」ことにする（作るときに、必要な画像が捨てられないように）
      const missing = neededImages(layout, book, plan)
        .filter(([number, spineSide]) => !images.keep(scene, number, spineSide));
      if (missing.length === 0) return false;
      const hasBlank = SPINE_SIDES.some((side) => images.keep(scene, null, side));
      const [number, spineSide] = hasBlank ? missing[0] : [null, missing[0][1]];
      images.get(scene, number, spineSide);
      return true;
    },
  };
}
