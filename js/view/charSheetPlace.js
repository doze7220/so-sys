/**
 * @file キャラクターシートの画面の位置と大きさと、取ったアイテムが届く所と、触れた所がシートのどこかを決める（描画はしない）。
 */

import { CHAR_SHEET_BODY } from '../core/charSheetSpec.js';
import { feel } from '../core/feel.js';
import { charSheetParts, charSheetSize, wideBodyHeight } from './charSheetParts.js';
import { fingerEntryArea } from './fingerEntryPlace.js';
import { textFrame } from './textPlace.js';

/*
 * シートの画面の位置は、このファイルだけで決める。描く側と当たりの側は、同じ結果を使う。
 * 画面の大きさと帯の余地は、受け取った Layout の値を使う。長さの単位は CSS ピクセル。
 * 本の操作に譲るかどうか（しまってあるときの、挟んである指）は、ここでは決めない（bookHit.js）。
 */

/** 倍率の好みは、紙面の 1mm の長さ（Layout.scale）をこの数で割った値 */
const UNIT_SCALE = 6;

/** 倍率の下限（画面に収まらない小さな窓を除く） */
const UNIT_MIN = 1;

/** 倍率の上限 */
const UNIT_MAX = 1.6;

/** 紙と、画面の端や帯や指を挟み始められる範囲との間 */
const MARGIN = 8;

/** 本の右の机に置くのに要る、紙の見える幅 */
const DESK_ROOM = 64;

/** しまった所で、紙の端が見えている長さの下限（指で触れられる大きさ） */
const EDGE_MIN = 44;

/** 画面の外に置くときに、影まで見えなくするための余り */
const SHADOW_ROOM = 24;

/** 収まりを比べるときに、浮動小数点の誤差を許す幅 */
const SLACK = 1e-6;

/**
 * シートの配置。charSheetParts の shape としても渡せる。
 * @typedef {object} CharSheetPlace
 * @property {{ x: number, y: number, width: number, height: number }} paper 紙の範囲（画面の外にはみ出すことがある）
 * @property {number} unit 紙の中の長さ（charSheetParts の単位）に掛ける倍率
 * @property {'tall' | 'wide'} form 縦の形か横の形か
 * @property {number} statCount 数字の欄の数
 * @property {number} bodyHeight 中身の範囲の高さ（倍率を掛ける前）
 * @property {number} floor 帯の余地の上の端の縦の位置。これより下の紙は、何も起きない
 * @property {number} travel しまった所から出きった所まで、紙が縦に動く長さ（1 以上）
 */

/**
 * 触れた所の、シートの中の部分。
 * @typedef {object} CharSheetPart
 * @property {'none' | 'eraser' | 'pencil' | 'paper'} part none は帯の中の紙、paper は道具でない紙
 * @property {string} [stat] 欄の名前（part が 'eraser' か 'pencil' のときだけ）
 */

/**
 * 2つの値を混ぜる。
 * @param {number} from 割合 0 の値
 * @param {number} to 割合 1 の値
 * @param {number} rate 割合（0〜1）
 * @returns {number} 混ぜた値
 */
function mix(from, to, rate) {
  return from * (1 - rate) + to * rate;
}

/**
 * 紙の倍率と形を決める。好みの倍率、次に倍率1で、縦の形（中身を縮めてよい）、横の形の順に試し、
 * 画面（帯と、上下左右の MARGIN を除く）に収まる最初のものを使う。どれも収まらないときは、
 * 縦の形を、収まる倍率まで縮める。横の形は、中身の高さが縦の形の下限に届く欄の数のときだけ使う。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {number} statCount 数字の欄の数
 * @returns {{ unit: number, form: 'tall' | 'wide', statCount: number, bodyHeight: number }} 倍率と紙の形
 */
function fitPaper({ width, height, scale, safeBottom, safeRight }, statCount) {
  const roomWidth = Math.max(0, width - safeRight - MARGIN * 2);
  const roomHeight = Math.max(0, height - safeBottom - MARGIN * 2);
  const { tallHeight, tallMinHeight } = CHAR_SHEET_BODY;
  const narrow = charSheetSize({ form: 'tall', statCount, bodyHeight: 0 });
  const wide = { form: 'wide', statCount, bodyHeight: wideBodyHeight(statCount) };
  const wideSize = charSheetSize(wide);
  const preferred = Math.min(UNIT_MAX, Math.max(UNIT_MIN, scale / UNIT_SCALE));

  for (const unit of [preferred, UNIT_MIN]) {
    const bodyHeight = Math.min(tallHeight, roomHeight / unit - narrow.height);
    if (narrow.width * unit <= roomWidth + SLACK && bodyHeight >= tallMinHeight - SLACK) {
      return { unit, form: 'tall', statCount, bodyHeight };
    }
    if (wide.bodyHeight >= tallMinHeight
      && wideSize.width * unit <= roomWidth + SLACK && wideSize.height * unit <= roomHeight + SLACK) {
      return { unit, ...wide };
    }
  }

  const unit = Math.min(UNIT_MIN, roomWidth / narrow.width, roomHeight / (narrow.height + tallMinHeight));
  const bodyHeight = unit > 0
    ? Math.min(tallHeight, Math.max(tallMinHeight, roomHeight / unit - narrow.height))
    : tallMinHeight;
  return { unit, form: 'tall', statCount, bodyHeight };
}

/**
 * しまった所の、紙の左上を求める。横は、机、本の下、ページの下の余白への重ねの順に決める。
 * どれも、出きった所より左には置かない。
 * @param {import('./layout.js').Layout} layout 本をずらす前の配置
 * @param {{ chars: number, lines: number }} grid 字数・行数
 * @param {number} floor 帯の余地の上の端
 * @param {number} outX 出きった所の左端
 * @returns {{ x: number, y: number }} 左上
 */
function restCorner(layout, grid, floor, outX) {
  const { slots, pageHeight, edgeWidth, width, scale, safeRight } = layout;
  const top = floor - Math.max(EDGE_MIN, feel.charSheetEdge);

  // 机。右の厚みと、そこに挟んだ指より右
  const pageRight = Math.max(...slots.map((slot) => slot.x + slot.width));
  const desk = pageRight + Math.max(edgeWidth, feel.edgeGrab) + feel.fingerTouch / 2;
  if (width - safeRight - desk >= DESK_ROOM) return { x: Math.max(desk, outX), y: top };

  const x = Math.max(fingerEntryArea(layout).right + MARGIN, outX);
  if (top >= slots[0].y + pageHeight) return { x, y: top };

  // 重ね。本文の範囲（選択肢はこの中）より下
  const frame = textFrame(slots[0], scale, grid);
  return { x, y: Math.max(top, frame.top + frame.height) };
}

/**
 * シートの画面の位置と大きさを求める。
 * @param {import('./layout.js').Layout} layout 本をずらす前の配置
 * @param {object} options 指定
 * @param {{ chars: number, lines: number }} options.grid 字数・行数
 * @param {number} options.statCount 数字の欄の数
 * @param {number} options.amount 出た度合い（-1 が画面の外、0 がしまった所、1 が出きった所）
 * @param {number} [options.rise] 顔を出す高さ（CSS ピクセル。amount が 0 のときだけ使う）。紙は出し入れと同じ
 *   道筋を、rise ÷ travel の割合だけ出きった所へ寄る（縦に rise 上がり、横も同じ割合で動く。出きった所は越えない）。
 *   同じ位置を amount で表すと amount + rise ÷ travel になる
 * @returns {CharSheetPlace} 配置
 */
export function charSheetPlace(layout, { grid, statCount, amount, rise = 0 }) {
  const { width, height, safeBottom, safeRight } = layout;
  const { unit, form, bodyHeight } = fitPaper(layout, statCount);
  const size = charSheetSize({ form, statCount, bodyHeight });
  const paperWidth = size.width * unit;
  const paperHeight = size.height * unit;

  const out = {
    x: width - safeRight - MARGIN - paperWidth,
    y: height - safeBottom - MARGIN - paperHeight,
  };
  const floor = height - (safeBottom > 0 ? safeBottom + MARGIN : 0);
  const rest = restCorner(layout, grid, floor, out.x);

  const travel = Math.max(1, rest.y - out.y);

  // 画面の外へは、横は変えずに、下へ抜ける
  const target = amount >= 0 ? out : { x: rest.x, y: height + SHADOW_ROOM };
  const rate = amount === 0 ? Math.min(1, rise / travel) : Math.abs(amount);

  return {
    paper: {
      x: mix(rest.x, target.x, rate),
      y: mix(rest.y, target.y, rate),
      width: paperWidth,
      height: paperHeight,
    },
    unit,
    form,
    statCount,
    bodyHeight,
    floor,
    travel,
  };
}

/**
 * 取ったアイテムがシートに届く所を求める。しまってあるときは名前の行の中央、出ているときは持ち物の欄の中央で、
 * その間は amount で混ぜる。
 * @param {CharSheetPlace} place charSheetPlace の結果
 * @param {number} amount 出た度合い（0 より小さければ 0、1 より大きければ 1 とする）
 * @returns {{ x: number, y: number }} 画面の位置（CSS ピクセル）
 */
export function charSheetDrop(place, amount) {
  const { paper, unit } = place;
  const { nameRow, body } = charSheetParts('front', place);
  const rate = Math.min(1, Math.max(0, amount));

  /**
   * 紙の中の範囲の中央を、画面の位置にする。
   * @param {{ x: number, y: number, width: number, height: number }} rect 紙の中の範囲
   * @returns {{ x: number, y: number }} 画面の位置
   */
  const center = ({ x, y, width, height }) => ({
    x: paper.x + (x + width / 2) * unit,
    y: paper.y + (y + height / 2) * unit,
  });

  const rest = center(nameRow.rect);
  const out = center(body.area);
  return { x: mix(rest.x, out.x, rate), y: mix(rest.y, out.y, rate) };
}

/**
 * 画面の位置が、範囲の中かどうか。右と下の端は含まない。
 * @param {{ x: number, y: number, width: number, height: number }} rect 範囲
 * @param {number} x 横の位置
 * @param {number} y 縦の位置
 * @returns {boolean} 中なら true
 */
function isInRect(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

/**
 * 画面の位置が、シートのどこかを答える。紙の外は null。帯の中（floor より下）の紙は 'none'。
 * 道具は、tools が true のとき（シートの行き先が出きった所のとき）だけ答え、ほかは 'paper' とする。
 * @param {CharSheetPlace} place charSheetPlace の結果
 * @param {object} options 指定
 * @param {ReadonlyArray<string>} options.names 数字の欄の名前（欄の順。数は place.statCount と同じ）
 * @param {boolean} options.tools 道具を答えるなら true
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {CharSheetPart | null} 触れた部分
 */
export function charSheetPartAt(place, { names, tools }, x, y) {
  const { paper, unit, floor } = place;
  if (!isInRect(paper, x, y)) return null;
  if (y >= floor) return { part: 'none' };
  if (tools) {
    const inX = (x - paper.x) / unit;
    const inY = (y - paper.y) / unit;
    const { stats } = charSheetParts('front', place);
    for (const [index, row] of stats.entries()) {
      for (const part of ['eraser', 'pencil']) {
        if (isInRect(row[part], inX, inY)) return { part, stat: names[index] };
      }
    }
  }
  return { part: 'paper' };
}
