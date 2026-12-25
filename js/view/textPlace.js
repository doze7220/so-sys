/**
 * @file 本文の行と選択肢の、画面の位置を決める（描画はしない）。
 */

import { gridMetrics, TEXT_AREA } from '../core/pageSpec.js';

/*
 * 行から画面の位置を決めるのは、このファイルだけ。描く側（pageView.js・verticalText.js）も、触れた所を
 * 調べる側（bookHit.js）も、ここで求めた値を使い、ほかで計算し直さない。長さは CSS ピクセル。
 */

/** 薄い線を、行の中心から右へ離す距離（字の大きさに対する割合。字の右端と隣の行の間に来る） */
const STROKE_OFFSET = 0.7;

/**
 * 1ページの本文を並べる場所と大きさ。
 * @typedef {object} TextFrame
 * @property {number} right 本文の範囲の右端（最初の行の右端）
 * @property {number} top 本文の範囲の上端（各行の最初のマスの上端）
 * @property {number} height 本文の範囲の高さ
 * @property {number} em 文字の大きさ
 * @property {number} pitch 行の中心から次の行の中心までの距離
 * @property {number} lines 1ページの行数
 */

/**
 * 反応する範囲。右と下の端は含まない。
 * @typedef {object} ChoiceRect
 * @property {number} x 左端
 * @property {number} y 上端
 * @property {number} width 幅
 * @property {number} height 高さ
 */

/**
 * 選択肢に引く薄い線1本。
 * @typedef {object} ChoiceStroke
 * @property {number} x 横の位置
 * @property {number} top 上の端
 * @property {number} bottom 下の端
 */

/**
 * 本文の範囲の位置と大きさを求める。綴じ目の側には gutter の余白を取る。
 * @param {import('./layout.js').Slot} slot ページを置く場所
 * @param {number} scale 紙面の 1mm あたりの CSS ピクセル
 * @param {{ chars: number, lines: number }} grid 字数・行数
 * @returns {TextFrame} 本文を並べる場所と大きさ
 */
export function textFrame(slot, scale, grid) {
  const { lines, em, pitch } = gridMetrics(grid);
  const right = slot.spineSide === 'right'
    ? slot.x + slot.width - TEXT_AREA.gutter * scale
    : slot.x + (TEXT_AREA.gutter + TEXT_AREA.width) * scale;
  return {
    right,
    top: slot.y + TEXT_AREA.top * scale,
    height: TEXT_AREA.height * scale,
    em: em * scale,
    pitch: pitch * scale,
    lines,
  };
}

/**
 * 行の中心の横の位置を求める。行は右から左へ並ぶ。
 * @param {Pick<TextFrame, 'right' | 'em' | 'pitch'>} frame 本文を並べる場所と大きさ
 * @param {number} index 行の番号（0 が右端の行）
 * @returns {number} 行の中心の横の位置
 */
export function lineCenter({ right, em, pitch }, index) {
  return right - em / 2 - pitch * index;
}

/**
 * 選択肢ごとの反応する範囲を求める。横は、最後の行の中心の pitch 左から、最初の行の中心の pitch 右まで。
 * 縦は本文の範囲の上から下まで。選択肢の間には空いた1行があるので、隣の範囲とは端で接して重ならない。
 * 1ページの行数を超えた行は描かれないので、範囲に入れない。
 * @param {TextFrame} frame 本文を並べる場所と大きさ
 * @param {Readonly<import('../book/bookState.js').Page>} page ページ
 * @returns {(ChoiceRect | null)[]} page.choices の順の範囲。描かれる行のない選択肢は null。
 *   選択肢のないページは空の並び
 */
export function choiceRects(frame, page) {
  return (page.choices ?? []).map(({ first, end }) => {
    const last = Math.min(end, frame.lines) - 1;
    if (last < first) return null;
    const x = lineCenter(frame, last) - frame.pitch;
    const width = lineCenter(frame, first) + frame.pitch - x;
    return { x, y: frame.top, width, height: frame.height };
  });
}

/**
 * 選択肢の薄い線の位置を求める。行ごとに、空白でない字が続く所の右に1本ずつ置く。
 * 文と行き先の番号の間の空いた所には線を置かない。1ページの行数を超えた行には置かない。
 * @param {TextFrame} frame 本文を並べる場所と大きさ
 * @param {Readonly<import('../book/bookState.js').Page>} page ページ
 * @param {number} index 何番目の選択肢か（page.choices の番号）
 * @returns {ChoiceStroke[]} 行の順、行の中では上からの順の線の並び。選択肢がなければ空の並び
 */
export function choiceStrokes(frame, page, index) {
  const choice = page.choices?.[index];
  if (!choice) return [];

  const strokes = [];
  for (let row = choice.first; row < Math.min(choice.end, frame.lines); row += 1) {
    const chars = page.lines[row];
    const x = lineCenter(frame, row) + frame.em * STROKE_OFFSET;
    let start = null;
    // 行の末尾の次まで調べて、下の端まで続く所も閉じる
    for (let at = 0; at <= chars.length; at += 1) {
      const inked = at < chars.length && chars[at].trim() !== '';
      if (inked && start === null) start = at;
      if (!inked && start !== null) {
        strokes.push({ x, top: frame.top + frame.em * start, bottom: frame.top + frame.em * at });
        start = null;
      }
    }
  }
  return strokes;
}
