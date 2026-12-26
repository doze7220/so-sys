/**
 * @file ページの中の、絵の中心と大きさを決める（描画はしない）。
 */

import { TEXT_AREA } from '../core/pageSpec.js';

/*
 * 大きさは、絵の座標の 100 に当たる長さ。絵はこの外にはみ出してよい。長さは CSS ピクセル。
 */

/** 片面の文のページの、左右の余白（ページの幅に対する割合） */
const SINGLE_MARGIN_X = 0.095;
/** 片面の文のページの、上下の余白（ページの高さに対する割合） */
const SINGLE_MARGIN_Y = 0.062;
/** 片面の文のページで、右の余白にさらに足す幅（ページの幅に対する割合） */
const SINGLE_EXTRA_RIGHT = 0.01;
/** 片面の文のページの絵の大きさの上限（余白の内側の幅に対する割合） */
const SINGLE_WIDTH_RATIO = 0.82;
/** 片面の文のページの絵の大きさの上限（余白の内側の高さに対する割合） */
const SINGLE_HEIGHT_RATIO = 0.6;
/** 片面の文のページの絵の中心の高さ（余白の内側の高さに対する割合） */
const SINGLE_CENTER_Y = 0.4;

/**
 * 絵の中心と大きさ。
 * @typedef {object} PicturePlace
 * @property {number} x 中心の横の位置
 * @property {number} y 中心の縦の位置
 * @property {number} size 絵の大きさ
 */

/**
 * 見開きの絵のページの位置。ページの中央に、余白を除いた幅いっぱい。
 * @param {import('./layout.js').Slot} slot ページを置く場所
 * @param {number} scale 紙面の 1mm あたりの CSS ピクセル
 * @returns {PicturePlace} 絵の中心と大きさ
 */
export function picturePagePlace(slot, scale) {
  return {
    x: slot.x + slot.width / 2,
    y: slot.y + slot.height / 2,
    size: TEXT_AREA.width * scale,
  };
}

/**
 * 片面の文のページの位置。右端の見出しの行に重ならない大きさで、ページの上寄りに置く。
 * @param {import('./layout.js').Slot} slot ページを置く場所
 * @returns {PicturePlace} 絵の中心と大きさ
 */
export function textPagePicturePlace(slot) {
  const marginX = slot.width * SINGLE_MARGIN_X;
  const marginY = slot.height * SINGLE_MARGIN_Y;
  const width = slot.width - marginX * 2 - slot.width * SINGLE_EXTRA_RIGHT;
  const height = slot.height - marginY * 2;
  return {
    x: slot.x + marginX + width / 2,
    y: slot.y + marginY + height * SINGLE_CENTER_Y,
    size: Math.min(width * SINGLE_WIDTH_RATIO, height * SINGLE_HEIGHT_RATIO),
  };
}
