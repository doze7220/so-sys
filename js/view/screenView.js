/**
 * @file 画面全体（机、本の下の影、本の厚み、各ページ、ページの角、指しおりの指、浮いている紙、
 * 説明のメモ、折り目の一覧）を1枚のキャンバスに組み立てて描く。
 */

import { bundleFaces, openSheets } from '../book/sheetOrder.js';
import { bookPose } from './bookPose.js';
import { cornerAnchor, cornerSize } from './cornerPlace.js';
import { drawCorner } from './cornerView.js';
import { createDeskView } from './deskView.js';
import { createFingerView } from './fingerView.js';
import { drawFoldList } from './foldListView.js';
import { drawFoldNote } from './foldNoteView.js';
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
 * 面を置く場所の役割（Slot の role）ごとの、綴じ目の側。画像の指定は pageImage で作る。
 */
const ROLE_SPINE = Object.freeze({ right: 'left', left: 'right', single: 'right' });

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
 * 机へ落ちる影を1つ描く。塗った面はあとで厚みとページが覆う。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Pick<import('./layout.js').Layout, 'slots' | 'dpr' | 'pageHeight'>} layout 配置のうち、影に使う項目
 * @param {import('./bookPose.js').PoseShadow} shadow 影の範囲と濃さ
 * @returns {void}
 */
function drawBookShadow(ctx, { slots, dpr, pageHeight }, shadow) {
  const { left, right, leftOuter, rightOuter, strength } = shadow;
  const top = slots[0].y;
  const bottom = top + pageHeight;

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
  ctx.lineTo(right + rightOuter.offset, top + rightOuter.inset);
  ctx.lineTo(right + rightOuter.offset, bottom - rightOuter.inset);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.lineTo(left - leftOuter.offset, bottom - leftOuter.inset);
  ctx.lineTo(left - leftOuter.offset, top + leftOuter.inset);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 画面に描くもの。
 * @typedef {object} Scene
 * @property {import('./layout.js').Layout} layout 配置
 * @property {import('../book/bookState.js').BookState | null} book 本の状態（読むだけ）。null は読み込み中
 * @property {ReadonlyArray<Readonly<import('../book/pageTurn.js').ActiveTurn>>} leaves 浮いている紙
 *   （PageTurn の leaves。紙の番号の小さい順。めくっていなければ空。本がなければ空）
 * @property {Readonly<import('./bookShift.js').ActiveShift> | null} shift 本を横へずらしている状態
 *   （ずらしていなければ null。片面のときだけ持つ）
 * @property {Readonly<import('./fingerSlide.js').ActiveSlide> | null} slide 出し入れしている指（していなければ null）
 * @property {Readonly<import('./fingerPeek.js').ActivePeek> | null} peek 覗いている指（覗いていなければ null）
 * @property {ReadonlyArray<number>} fingers 指を挟んだページの番号（本がなければ空の並び）
 * @property {import('../book/bookFolds.js').BookFolds | null} folds 折り目とシワの状態（読むだけ。本がなければ null）
 * @property {Readonly<import('./cornerMotion.js').ActiveCorner> | null} corner 動いている途中の角（なければ null）
 * @property {Readonly<import('./foldList.js').ActiveList> | null} list 折り目の一覧（なければ null）
 * @property {Readonly<import('./foldNote.js').ActiveNote> | null} note 説明のメモ（なければ null）
 * @property {{ chars: number, lines: number }} grid 字数・行数
 * @property {boolean} fontLoaded 本の書体を読み終えていれば true
 * @property {boolean} nameFontLoaded 名前の書体を読み終えていれば true
 * @property {boolean} writing 名前を書いている間は true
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
 * @returns {{ right?: number | null, left?: number, single?: number }} 鍵は場所の役割（Slot の role）
 */
function pagesAt(mode, pageCount, turned) {
  return openSheets(mode, pageCount, turned, turned).pages;
}

/**
 * 寝ている面の画像の指定。
 * @param {string} role 面を置く場所の役割（Slot の role）
 * @param {number | null} page ページ番号（無地は null）
 * @returns {ImageSpec} 指定
 */
function pageImage(role, page) {
  return [page, ROLE_SPINE[role]];
}

/**
 * 場所ごとのページ番号から、下に見える面の画像の指定を作る。面のない場所（鍵のない場所）は入らない。
 * @param {{ right?: number | null, left?: number, single?: number }} pages 場所の役割ごとのページ番号
 * @returns {ImageSpec[]} pages の鍵の順の指定
 */
function openImages(pages) {
  return Object.entries(pages).map(([role, page]) => pageImage(role, page));
}

/**
 * 浮いている紙の画像の指定。表は右が、裏は左が綴じ目になる。
 * @param {import('../book/sheetOrder.js').SheetFaces} faces 紙の表と裏のページ
 * @returns {ImageSpec[]} 表、裏の順の指定
 */
function faceImages({ front, back }) {
  return [[front, 'right'], [back, 'left']];
}

/**
 * 止まっている間に作っておくページの画像の一覧。先に使うものから並べる。
 * plan があるときは、いまのページ、plan の紙の表と裏、その下に見えるページ。
 * ないときは、いまの状態と、紙か板を1つめくった前後の状態のページと、その間で動く紙の表と裏。
 * どちらも、最後に両方の綴じ目の無地を加える。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {Scene['plan']} plan これから引き始めるかもしれない紙
 * @returns {ImageSpec[]} 画像の指定（同じものが2度入ることがある）
 */
function neededImages({ mode }, book, plan) {
  const { pageCount } = book;
  const turned = book.turned(mode);
  /**
   * めくり終えた枚数が count のときに見えるページの画像の指定。
   * @param {number} count めくり終えた枚数
   * @returns {ImageSpec[]} 下に見える面の指定
   */
  const at = (count) => openImages(pagesAt(mode, pageCount, count));
  /**
   * その向きへ1つめくった先の、下に見える面と、めくる紙の表と裏の画像の指定。
   * @param {1 | -1} direction 進むとき +1、戻るとき -1
   * @returns {ImageSpec[]} 画像の指定（その向きに何もなければ空）
   */
  const beside = (direction) => {
    const next = book.nextTurned(mode, direction);
    if (next === null) return [];
    const faces = bundleFaces(mode, pageCount, Math.min(turned, next), Math.max(turned, next));
    return [...at(next), ...faceImages(faces)];
  };

  const needed = plan
    ? [
      ...at(turned),
      ...faceImages(bundleFaces(mode, pageCount, plan.first, plan.end)),
      ...openImages(openSheets(mode, pageCount, plan.first, plan.end).pages),
    ]
    : [...at(turned), ...beside(1), ...beside(-1)];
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
  const fingerView = createFingerView();

  /**
   * 指を描く。指の位置は CSS ピクセルなので、その座標にして描き、ctx の状態は元に戻す。
   * @param {import('./bookPose.js').PoseFinger[]} fingers 指
   * @param {number | null} on 描く指が乗っている紙の first（どの紙にも乗っていない指を描くときは null）
   * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
   * @returns {void}
   */
  function drawFingers(fingers, on, dpr) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const finger of fingers) {
      if (finger.on === on) fingerView.draw(ctx, finger, dpr);
    }
    ctx.restore();
  }

  /**
   * 下に寝ている面の角を描く。面の画像を置いたあとに、画素の座標で呼ぶ。
   * @param {import('./bookPose.js').PosePlace[]} places 下に寝ている面
   * @param {import('./layout.js').Layout} layout 本を描く配置
   * @returns {void}
   */
  function drawPlaceCorners(places, layout) {
    const { dpr } = layout;
    const size = cornerSize(layout) * dpr;
    for (const { slot, corner } of places) {
      if (!corner) continue;
      const anchor = cornerAnchor(slot);
      // ページの画像の端と画素がずれないように、画像を置く位置を丸めてから、面の中の位置を足す
      const x = Math.round(slot.x * dpr) + Math.round((anchor.x - slot.x) * dpr);
      const y = Math.round(anchor.y * dpr);
      drawCorner(ctx, corner, (d, v) => [x + anchor.inward * d, y + v], size);
    }
  }

  /**
   * この1コマで置くページの画像をそろえる。
   * 浮いている紙（めくっている紙か、覗いて持ち上げた紙）がないときは、足りない画像をすべて作る。
   * 浮いている紙がある間は、作る画像を1コマに1枚までにする。足りない分は無地で代える（同じ綴じ目の側の無地が
   * なければ、反対の側のもの）。無地がどちらの側もなければ、作る1枚を無地にする。何を作り、何で代えるかは
   * ここだけで決める。
   * @param {Scene} scene 描くもの。book は null でないこと
   * @param {ImageSpec[]} places 置く画像の指定。足りないときは、先に並べたものから作る
   * @param {boolean} floating 浮いている紙があれば true（BookPose の leaves が空でない）
   * @returns {{ taken: HTMLCanvasElement[], lacking: boolean }} taken は places の順の画像。
   *   lacking は無地で代えたものがあれば true
   */
  function takeImages(scene, places, floating) {
    /**
     * 指定の画像を返す。まだなければ作る。
     * @param {ImageSpec} place 画像の指定
     * @returns {HTMLCanvasElement} ページの画像
     */
    const get = ([number, spineSide]) => images.get(scene, number, spineSide);
    if (!floating) return { taken: places.map(get), lacking: false };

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
     * 描く順は、机、本の下の影、厚み、下に見えているページと読み終えた側の紙、それらの角、寝ている紙に挟んだ指、
     * 浮いている紙（BookPose の leaves の順に、紙ごとの影、紙、その紙の表に乗っている指）、説明のメモ、
     * 折り目の一覧。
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
      const { places, left, right, shadows, leaves } = pose;
      const { dpr, slots, pageHeight, spineX } = pose.layout;

      for (const shadow of shadows) drawBookShadow(ctx, pose.layout, shadow);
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
      // 下に寝ている面（places の順）、紙ごとの表と裏（leaves の順）。画像が足りないときは、この順に作る
      const { taken, lacking } = takeImages(scene, [
        ...places.map(({ slot, page }) => pageImage(slot.role, page)),
        ...leaves.flatMap((leaf) => faceImages(leaf.faces)),
      ], leaves.length > 0);
      places.forEach(({ slot: { x, y } }, i) => {
        ctx.drawImage(taken[i], Math.round(x * dpr), Math.round(y * dpr));
      });
      drawPlaceCorners(places, pose.layout);
      drawFingers(pose.fingers, null, dpr);
      const spine = Math.round(spineX * dpr);
      leaves.forEach((leaf, i) => {
        const [front, back] = taken.slice(places.length + 2 * i);
        drawLeaf(ctx, {
          progress: leaf.progress,
          speed: leaf.speed,
          sheets: leaf.sheets,
          rigid: leaf.rigid,
          stack: leaf.stack,
          dpr,
          front,
          back,
          corners: leaf.corners,
          backed: leaf.backed,
          cornerSize: cornerSize(pose.layout) * dpr,
          spine,
          top: side.top,
          over: leaf.over && {
            left: Math.round(leaf.over.left * dpr),
            right: Math.round(leaf.over.right * dpr),
          },
          // 位置にしてから画素に丸める（画面の右の端まで出すときに、画素がずれないように）
          exit: Math.round((spineX + leaf.exit) * dpr) - spine,
        });
        drawFingers(pose.fingers, leaf.first, dpr);
      });
      ctx.restore();
      // メモと一覧は本の上に出るので、最後に、一覧を手前にして描く。本のずらしに合わせないため、ずらす前の配置を渡す
      if (scene.note) drawFoldNote(ctx, { layout, note: scene.note });
      if (scene.list) drawFoldList(ctx, { layout, list: scene.list, pageCount: book.pageCount });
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
      const { layout, book, leaves, plan } = scene;
      if (!book || leaves.length > 0) return false;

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
