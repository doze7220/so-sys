/**
 * @file 指しおりの指を挟み始められる画面の範囲を決める（描画はしない）。
 */

import { feel } from '../core/feel.js';

/*
 * 範囲の式は、ここにだけ書く。当たり（bookHit.js）と、キャラシートを指の邪魔にならない所へ置く
 * charSheetPlace.js が、同じ結果を使う。bookHit.js は charSheetPlace.js を呼ぶので、bookHit.js には置けない。
 */

/**
 * 指を挟み始められる範囲。4つの端は、どれも範囲に含む。
 * @typedef {object} FingerEntryArea
 * @property {number} left 左の端（CSS ピクセル）
 * @property {number} right 右の端（CSS ピクセル）
 * @property {number} top 上の端（CSS ピクセル）
 * @property {number} bottom 下の端（CSS ピクセル）
 */

/**
 * 指を挟み始められる範囲を求める。横は、いちばん左のページの左の端から feel.fingerZone（ページの幅の倍率）、
 * 縦は、ページの下の端の feel.fingerReach（mm）上から、画面の下の端まで。
 * 挟めない状況（本をずらしている間、閉じた本、めくっている間）は、呼ぶ側が除く。
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {FingerEntryArea} 範囲
 */
export function fingerEntryArea({ slots, pageWidth, pageHeight, scale, height }) {
  const left = Math.min(...slots.map((slot) => slot.x));
  return {
    left,
    right: left + feel.fingerZone * pageWidth,
    top: slots[0].y + pageHeight - feel.fingerReach * scale,
    bottom: height,
  };
}
