/**
 * @file 配置・本・めくりから、本の各部をいま描く位置と、見せる厚みを求める（描画はしない）。
 * 厚みを見せるために本をずらすときの、動かす幅も求める。
 */

import { bundleFaces, openSheets, totalSheets, turnedSheets } from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';
import { peekOffset } from './layout.js';
import { stackLines } from './stackView.js';

/**
 * 片側の厚みの、いまの見え方。
 * @typedef {object} PoseSide
 * @property {import('./stackView.js').Stack} stack 厚みの形
 * @property {number} sheets 見せる枚数。めくっている間は小数になる
 * @property {number} edge ページの外の端の横の位置（CSS ピクセル）
 */

/**
 * めくっている紙の、いまの見え方。
 * @typedef {object} PoseLeaf
 * @property {number} progress 進み具合（0〜1）
 * @property {number} speed 紙の速さ（ページの幅/秒）
 * @property {number} sheets 動いている紙の枚数
 * @property {import('../book/sheetOrder.js').SheetFaces} faces 紙の表と裏のページ
 * @property {import('./stackView.js').Stack} stack 動いている紙を重ねた厚みの形
 * @property {number} exit 紙が右へ倒れきるまでに、全体を右へずらして画面の外へ出す量（CSS ピクセル。ずらさないときは 0）
 */

/**
 * 本の各部の、いま描く位置と枚数。
 * @typedef {object} BookPose
 * @property {import('./layout.js').Layout} layout 本を描く配置
 * @property {import('../book/sheetOrder.js').OpenSheets['pages']} pages 下に見えているページ番号
 * @property {PoseSide} left 左の厚み
 * @property {PoseSide | null} right 右の厚み（見せないときは null）
 * @property {PoseLeaf | null} leaf めくっている紙（めくっていなければ null）
 */

/**
 * 本の各部の、いま描く位置と、見せる厚みを求める。状態は変えない。
 * 画面に描く側と、つかんだ所を答える側は、どちらもこの結果を使い、枚数や位置を数え直さない。
 *
 * 厚みが急に変わって見えないように、浮いている紙の枚数は、紙の傾きに合わせて左右へ少しずつ移す
 * （紙が立っている間は、どちらにも数えない）。進み具合が 0 と 1 のときは、めくる前・めくった後に
 * 止まっているときの枚数と同じになる。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @returns {BookPose} いまの位置と枚数
 */
export function bookPose({ layout, book, turn }) {
  const { mode, width, spineX, slots } = layout;
  const { pageCount } = book;
  const turned = turnedSheets(mode, book.current);
  // 宙に浮いている紙は、下に見えるページと、寝ている枚数から除く
  const first = turn?.first ?? turned;
  const end = turn?.end ?? turned;
  const { pages, stacks } = openSheets(mode, pageCount, first, end);
  const total = totalSheets(mode, pageCount);

  const floating = end - first;
  // 紙の傾きの横の成分。左に寝ていて 1、立って 0、右に寝て -1
  const lean = turn ? Math.cos(Math.PI * turn.progress) : 0;

  /**
   * 片側の厚みを求める。
   * @param {number} sheets 見せる枚数
   * @param {number} edge ページの外の端の横の位置
   * @returns {PoseSide} 厚み
   */
  const side = (sheets, edge) => ({ stack: stackLines(layout, sheets, total), sheets, edge });

  const leftEdge = Math.min(...slots.map((slot) => slot.x));
  const rightEdge = Math.max(...slots.map((slot) => slot.x + slot.width));

  return {
    layout,
    pages,
    left: side(stacks.left + floating * Math.max(0, lean), leftEdge),
    // 片面は、右に読み終えた側の紙の場所がない
    right: mode === 'spread' ? side(stacks.right + floating * Math.max(0, -lean), rightEdge) : null,
    leaf: turn && {
      progress: turn.progress,
      speed: turn.speed,
      sheets: floating,
      faces: bundleFaces(mode, first, end),
      stack: stackLines(layout, floating, total),
      // 片面は綴じ目の右に机が見えるため、紙を画面の外まで出す
      exit: mode === 'single' ? width - spineX : 0,
    },
  };
}

/**
 * 片面で本をずらすときに、動かす幅を求める。状態は変えない。
 * 見せる側の厚み（'ahead' は残り、'behind' は読み終えた側）を feel.peekSpread 倍に広げた幅と、
 * feel.edgeGrab の広いほうが、画面の端から feel.peekMargin（mm）離れて収まる幅。
 * いま読んでいるページの、寝ている紙で求めるので、紙が動いていない状態で尋ねる。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book は null でないこと。layout はずらす前の配置
 * @param {import('./bookShift.js').ShiftSide} side ずらす向き
 * @returns {number} 動かす幅（CSS ピクセル。向きによらず 0 以上）
 */
export function peekDistance({ layout, book }, side) {
  const { mode, scale } = layout;
  const { pageCount } = book;
  const turned = turnedSheets(mode, book.current);
  const { stacks } = openSheets(mode, pageCount, turned, turned);
  const sheets = side === 'ahead' ? stacks.left : stacks.right;
  const { thickness } = stackLines(layout, sheets, totalSheets(mode, pageCount), feel.peekSpread);
  return peekOffset(layout, side, Math.max(thickness, feel.edgeGrab), feel.peekMargin * scale);
}
