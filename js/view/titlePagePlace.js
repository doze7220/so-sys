/**
 * @file 扉の題名、名前の欄、入力欄の位置と字の大きさを決める（描画はしない）。
 */

import { PAGE_WIDTH } from '../core/pageSpec.js';
import { cornerReach } from './cornerPlace.js';

/*
 * 扉の位置は、このファイルだけで決める。描く側（titlePageView.js）、当たりの側、入力欄は、同じ結果を使う。
 * 定数の長さは紙面の mm（横はページの左端から、縦はページの上端から）。ページの幅に合わせて拡大する。
 * 返す長さの単位は CSS ピクセルで、slot と同じ座標。
 */

/** 題名の、中心の横の位置、上端、字の大きさの上限、縦に使える長さ */
const TITLE = Object.freeze({ cx: 48, top: 22, em: 6.5, length: 58 });

/** 欄に添える言葉の、中心の横の位置、上端、字の大きさの上限、縦に使える長さ */
const LABEL = Object.freeze({ cx: 33.5, top: 20, em: 2.8, length: 23 });

/** 名前の、中心の横の位置、上端、字の大きさの上限、縦に使える長さ */
const NAME = Object.freeze({ cx: 24.5, top: 8, em: 4.6, length: 35 });

/** 名前の枠の範囲 */
const FRAME = Object.freeze({ left: 20, right: 29, top: 6.5, bottom: 44 });

/** 押せる範囲（左端は、角の反応する範囲より内側にする） */
const HIT = Object.freeze({ left: 17, right: 37, top: 6, bottom: 44 });

/** 入力欄（横書き）の左右の端と上端 */
const INPUT = Object.freeze({ left: 17, right: 59, top: 7 });

/** 入力欄の文字の大きさ（mm） */
const INPUT_EM = 3.2;

/** 入力欄の文字の大きさの下限（CSS ピクセル。これより小さいと、画面が拡大する端末がある） */
const INPUT_EM_MIN = 16;

/**
 * 扉の字を、1マスに入れる単位に分ける。結合文字と異体字セレクタは、前の字と同じマスに入れる。
 * 字の大きさの計算（字数）と描画は、この分け方を使う。
 * @param {string} text 分ける文字列
 * @returns {string[]} 上から並べるマスの中身
 */
export function titleCells(text) {
  return text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
}

/**
 * 縦書き1行の位置。
 * @typedef {object} ColumnPlace
 * @property {number} cx 行の中心の横の位置
 * @property {number} top 最初のマスの上端
 * @property {number} em 字の大きさ
 */

/**
 * 扉の配置。
 * @typedef {object} TitlePlace
 * @property {ColumnPlace | null} title 題名（題名がない本では null）
 * @property {ColumnPlace} label 欄に添える言葉
 * @property {ColumnPlace} name 名前
 * @property {{ x: number, y: number, width: number, height: number }} frame 名前の枠
 * @property {{ x: number, y: number, width: number, height: number }} hit 押せる範囲
 * @property {{ x: number, y: number, width: number, em: number }} input 入力欄の左上の位置、幅、文字の大きさ
 */

/**
 * 扉の位置と字の大きさを求める。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('./layout.js').Slot} slot 扉のページを置く場所
 * @param {Readonly<import('../book/bookState.js').Page>} page 扉（TITLE）のページ
 * @returns {TitlePlace} 配置
 */
export function titlePagePlace(layout, slot, page) {
  const unit = slot.width / PAGE_WIDTH;
  /**
   * ページの左端からの横の位置を、slot と同じ座標にする。
   * @param {number} mm 紙面の横の位置（mm）
   * @returns {number} 横の位置（CSS ピクセル）
   */
  const atX = (mm) => slot.x + mm * unit;
  /**
   * ページの上端からの縦の位置を、slot と同じ座標にする。
   * @param {number} mm 紙面の縦の位置（mm）
   * @returns {number} 縦の位置（CSS ピクセル）
   */
  const atY = (mm) => slot.y + mm * unit;
  /**
   * 縦書き1行の定数と文字列から、行の位置と字の大きさを求める。
   * @param {{ cx: number, top: number, em: number, length: number }} spec 中心の横の位置、上端、字の大きさの上限、縦に使える長さ（すべて mm）
   * @param {string} text 行に入れる文字列
   * @returns {ColumnPlace} 行の位置と字の大きさ（CSS ピクセル）
   */
  const column = ({ cx, top, em, length }, text) => ({
    cx: atX(cx),
    top: atY(top),
    em: Math.min(em, length / titleCells(text).length) * unit,
  });
  /**
   * 4つの端の位置から、矩形を作る（引数は幅・高さではなく端の位置）。
   * @param {number} left 左端の横の位置（CSS ピクセル）
   * @param {number} right 右端の横の位置（CSS ピクセル）
   * @param {number} top 上端の縦の位置（CSS ピクセル）
   * @param {number} bottom 下端の縦の位置（CSS ピクセル）
   * @returns {{ x: number, y: number, width: number, height: number }} 左上の位置と大きさ（CSS ピクセル）
   */
  const rect = (left, right, top, bottom) => ({
    x: left, y: top, width: right - left, height: bottom - top,
  });
  // 角の反応する範囲は CSS ピクセルの下限を持つので、小さい画面では mm の位置より内側になる
  const hitLeft = Math.max(atX(HIT.left), slot.x + cornerReach(layout));

  return {
    title: page.title === null ? null : column(TITLE, page.title),
    label: column(LABEL, page.ownerLabel),
    name: column(NAME, page.owner),
    frame: rect(atX(FRAME.left), atX(FRAME.right), atY(FRAME.top), atY(FRAME.bottom)),
    hit: rect(hitLeft, atX(HIT.right), atY(HIT.top), atY(HIT.bottom)),
    input: {
      x: atX(INPUT.left),
      y: atY(INPUT.top),
      width: (INPUT.right - INPUT.left) * unit,
      em: Math.max(INPUT_EM_MIN, INPUT_EM * unit),
    },
  };
}
