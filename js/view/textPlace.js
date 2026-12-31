/**
 * @file 本文の行と選択肢と、選択肢の言葉の範囲の、画面の位置を決める（描画はしない）。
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
 * 本文と選択肢の、字のある範囲。
 * @typedef {object} ChoiceWords
 * @property {number} bodyLeft 本文（番号と見出しを含み、選択肢より前の行）のうち、いちばん左の行の字の左の端
 * @property {number} bottom 選択肢の言葉（行き先の番号を除く）の、いちばん下の端。言葉がなければ本文の範囲の上の端
 * @property {number} choicesLeft 選択肢の反応する範囲（choiceRects）の、いちばん左の端
 * @property {(ChoiceRect | null)[]} ranges page.choices の順の、言葉の上の端から行き先の番号の下の端までの範囲。
 *   描かれる行のない選択肢は null
 */

/**
 * 行の中で、空白でない字が続く所を求める。
 * @param {ReadonlyArray<string>} chars 行の字
 * @returns {{ start: number, end: number }[]} 上からの順の、始まりの番号と、終わりの次の番号
 */
function inkRuns(chars) {
  const runs = [];
  let start = null;
  // 行の末尾の次まで調べて、下の端まで続く所も閉じる
  for (let at = 0; at <= chars.length; at += 1) {
    const inked = at < chars.length && chars[at].trim() !== '';
    if (inked && start === null) start = at;
    if (!inked && start !== null) {
      runs.push({ start, end: at });
      start = null;
    }
  }
  return runs;
}

/**
 * 本文の左の端と、選択肢の言葉の範囲を求める。行き先の番号は、選択肢の最後の行の、下の端で終わり、
 * 行の下の半分から始まる字の続きとする（data/itemLayout.js の置き方）。
 * @param {TextFrame} frame 本文を並べる場所と大きさ
 * @param {Readonly<import('../book/bookState.js').Page>} page 選択肢が1つ以上ある、項目の文のページ
 * @returns {ChoiceWords} 範囲
 */
export function choiceWords(frame, page) {
  const chars = Math.round(frame.height / frame.em);
  const bodyRows = page.lines.slice(0, Math.min(page.choices[0].first, frame.lines));
  const lastBody = bodyRows.reduce((found, row, index) => (inkRuns(row).length > 0 ? index : found), 0);
  let bottom = frame.top;

  const ranges = page.choices.map(({ first, end }) => {
    const last = Math.min(end, frame.lines) - 1;
    if (last < first) return null;
    let top = chars;
    let low = 0;
    for (let row = first; row <= last; row += 1) {
      const runs = inkRuns(page.lines[row]);
      if (runs.length === 0) continue;
      top = Math.min(top, runs[0].start);
      low = Math.max(low, runs[runs.length - 1].end);
      const tail = runs[runs.length - 1];
      const numbered = row === end - 1 && tail.end === chars && tail.start > chars / 2;
      const words = numbered ? runs.slice(0, -1) : runs;
      if (words.length > 0) bottom = Math.max(bottom, frame.top + frame.em * words[words.length - 1].end);
    }
    const x = lineCenter(frame, last) - frame.em / 2;
    return {
      x,
      y: frame.top + frame.em * top,
      width: lineCenter(frame, first) + frame.em / 2 - x,
      height: frame.em * Math.max(0, low - top),
    };
  });

  return {
    bodyLeft: lineCenter(frame, lastBody) - frame.em / 2,
    bottom,
    choicesLeft: Math.min(...choiceRects(frame, page).filter((rect) => rect !== null).map((rect) => rect.x)),
    ranges,
  };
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
    const x = lineCenter(frame, row) + frame.em * STROKE_OFFSET;
    for (const { start, end } of inkRuns(page.lines[row])) {
      strokes.push({ x, top: frame.top + frame.em * start, bottom: frame.top + frame.em * end });
    }
  }
  return strokes;
}
