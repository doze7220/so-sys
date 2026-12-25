/**
 * @file ページの角の大きさ・位置・反応する範囲と、どの面の角がどう見えるかを決める（描画はしない）。
 */

import { paperOf } from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';

/**
 * 面1つの角の見え方。
 * @typedef {object} PoseCorner
 * @property {number} paper 紙の番号（book/sheetOrder.js の paperOf の番号）
 * @property {number} amount 折れた度合い（0 が平ら、1 が折れきり）
 * @property {boolean} flap 折ったページと同じ面（折り返した三角が見える側）なら true
 * @property {boolean} creased シワがあれば true
 */

/**
 * 角の外の端の位置と、内側への向き。
 * @typedef {object} CornerAnchor
 * @property {number} x 角の横の位置（面の、綴じ目と反対の側の端。CSS ピクセル）
 * @property {number} y 角の縦の位置（面の上の端。CSS ピクセル）
 * @property {1 | -1} inward ページの内側が右なら +1、左なら -1
 */

/**
 * 折れる角の1辺を求める。
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {number} 長さ（CSS ピクセル）
 */
export function cornerSize({ scale }) {
  return feel.foldSize * scale;
}

/**
 * 角として反応する正方形の1辺を求める。角より小さくならず、feel.foldTouch も下回らない。
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {number} 長さ（CSS ピクセル）
 */
export function cornerReach(layout) {
  return Math.max(feel.foldReach * layout.scale, cornerSize(layout), feel.foldTouch);
}

/**
 * 面の場所から、角の位置と内側への向きを求める。
 * 角は面の上の端の、綴じ目と反対の側に置く。左右どちらの端に置くかは、ここだけで決める。
 * @param {import('./layout.js').Slot} slot 面の場所
 * @returns {CornerAnchor} 角の位置と向き
 */
export function cornerAnchor({ x, y, width, spineSide }) {
  return spineSide === 'left'
    ? { x: x + width, y, inward: -1 }
    : { x, y, inward: 1 };
}

/**
 * ある面の角の見え方を求める。状態は変えない。
 * 同じ紙の角が動いている間は、折れた度合いと折ったページを scene.corner から、
 * ほかは scene.folds から取る。
 * @param {import('./screenView.js').Scene} scene 描くもの。book と folds は null でないこと
 * @param {number} page その面のページ番号。無地の裏では、その紙の表のページ番号
 * @param {boolean} blank 片面の無地の裏なら true
 * @returns {PoseCorner | null} 角の見え方（紙の面でないとき（表紙・裏表紙・見返し）と、
 *   折れてもシワもないときは null）
 */
export function faceCorner({ book, folds, corner }, page, blank) {
  const { pageCount } = book;
  const paper = paperOf(pageCount, page);
  if (paper === null) return null;
  const moving = corner !== null && paperOf(pageCount, corner.page) === paper;
  const foldedPage = moving ? corner.page : folds.pageOn(paper);
  let amount = foldedPage === null ? 0 : 1;
  if (moving) amount = corner.amount;
  const creased = folds.isCreased(paper);
  if (amount === 0 && !creased) return null;
  return { paper, amount, flap: !blank && foldedPage === page, creased };
}
