/**
 * @file キャラクターシートの紙の大きさと、紙の中の各部と持ち物の並びとたたかいの覚えの行の位置を決める
 * （描画はしない）。
 */

import {
  CHAR_SHEET_BELONGINGS, CHAR_SHEET_BODY, CHAR_SHEET_LOG, CHAR_SHEET_NAME_ROW, CHAR_SHEET_PAPER,
  CHAR_SHEET_STAT_ROW,
} from '../core/charSheetSpec.js';

/*
 * 紙の中の位置は、このファイルだけで決める。描く側と、触れた所を調べる側（charSheetPlace.js）は、
 * 同じ結果を使う。長さの単位は、倍率1のときの CSS ピクセルで、紙の左上が 0,0。画面の位置にするには、
 * 呼ぶ側が倍率を掛けて、紙の左上を足す。
 */

/**
 * 紙の形。
 * @typedef {object} CharSheetShape
 * @property {'tall' | 'wide'} form 縦の形（数字の下に中身）か、横の形（数字の右に中身）
 * @property {number} statCount 数字の欄の数
 * @property {number} bodyHeight 中身の範囲の高さ（見出しを含む）。横の形では wideBodyHeight の値
 */

/**
 * 範囲。右と下の端は含まない。
 * @typedef {object} CharSheetRect
 * @property {number} x 左端
 * @property {number} y 上端
 * @property {number} width 幅
 * @property {number} height 高さ
 */

/**
 * 数字の行1つ。
 * @typedef {object} CharSheetStatPlace
 * @property {CharSheetRect} label 欄の名前の範囲
 * @property {CharSheetRect} number 数字の範囲
 * @property {CharSheetRect} eraser 消しゴムの触れる範囲
 * @property {CharSheetRect} pencil 鉛筆の触れる範囲
 */

/**
 * 紙の中の各部の位置。
 * @typedef {object} CharSheetParts
 * @property {{ width: number, height: number }} size 紙の大きさ
 * @property {{ rect: CharSheetRect, label: CharSheetRect, name: CharSheetRect }} nameRow 名前の行と、
 *   その中の「名前」の字の範囲と、持ち主の名前の範囲
 * @property {CharSheetStatPlace[]} stats 数字の行（欄の順。上から並ぶ）
 * @property {{ rect: CharSheetRect, heading: CharSheetRect, area: CharSheetRect }} body 中身の範囲と、
 *   その中の見出しの範囲と、見出しを除いた残り。何が入るかは、ここでは決めない
 */

/**
 * 持ち物1つの場所。
 * @typedef {object} BelongingPlace
 * @property {string} name 持ち物の名前
 * @property {number} x 名前の左端
 * @property {number} y 行の縦の中心
 * @property {number} width 列の幅（字はこの中に収まる）
 */

/**
 * 数字の行を全部合わせた高さを求める。
 * @param {number} statCount 数字の欄の数
 * @returns {number} 高さ
 */
function statsHeight(statCount) {
  return statCount * CHAR_SHEET_STAT_ROW.height;
}

/**
 * 横の形の中身の高さ（名前の行の下から、数字の行の下の端まで）を求める。
 * @param {number} statCount 数字の欄の数
 * @returns {number} 高さ
 */
export function wideBodyHeight(statCount) {
  return statsHeight(statCount);
}

/**
 * 紙の大きさを求める。紙の高さは、ここでだけ求める。
 * @param {CharSheetShape} shape 紙の形
 * @returns {{ width: number, height: number }} 大きさ
 */
export function charSheetSize({ form, statCount, bodyHeight }) {
  const { width, wideExtra, bottomMargin } = CHAR_SHEET_PAPER;
  const upper = CHAR_SHEET_NAME_ROW.height + statsHeight(statCount);
  if (form === 'wide') return { width: width + wideExtra, height: upper + bottomMargin };
  return { width, height: upper + CHAR_SHEET_BODY.gap + bodyHeight + bottomMargin };
}

/**
 * 表の面の各部の位置を求める。
 * @param {CharSheetShape} shape 紙の形
 * @returns {CharSheetParts} 位置
 */
function frontParts(shape) {
  const { form, statCount, bodyHeight } = shape;
  const size = charSheetSize(shape);
  const nameHeight = CHAR_SHEET_NAME_ROW.height;
  const { height: rowHeight, label, number, eraser, pencil } = CHAR_SHEET_STAT_ROW;
  const { headingHeight, sideMargin, gap } = CHAR_SHEET_BODY;

  /**
   * 列の横の範囲と、行の縦の位置から、範囲を作る。
   * @param {{ left: number, right: number }} column 列
   * @param {number} top 行の上端
   * @param {number} height 行の高さ
   * @returns {CharSheetRect} 範囲
   */
  const cell = ({ left, right }, top, height) => ({ x: left, y: top, width: right - left, height });

  const stats = Array.from({ length: statCount }, (unused, index) => {
    const top = nameHeight + rowHeight * index;
    return {
      label: cell(label, top, rowHeight),
      number: cell(number, top, rowHeight),
      eraser: cell(eraser, top, rowHeight),
      pencil: cell(pencil, top, rowHeight),
    };
  });

  // 横の形の中身は、数字の列（紙の縦の形の幅）の右に置く。左右の余白は、紙の右の端の側にだけ取る
  const body = form === 'wide'
    ? { x: CHAR_SHEET_PAPER.width, y: nameHeight, width: CHAR_SHEET_PAPER.wideExtra - sideMargin, height: bodyHeight }
    : { x: sideMargin, y: nameHeight + statsHeight(statCount) + gap, width: size.width - sideMargin * 2, height: bodyHeight };

  return {
    size,
    nameRow: {
      rect: { x: 0, y: 0, width: size.width, height: nameHeight },
      // 「名前」は欄の名前の列、持ち主の名前は数字の列の左の端にそろえる
      label: cell(label, 0, nameHeight),
      name: cell({ left: number.left, right: size.width - sideMargin }, 0, nameHeight),
    },
    stats,
    body: {
      rect: body,
      heading: { ...body, height: headingHeight },
      area: { ...body, y: body.y + headingHeight, height: body.height - headingHeight },
    },
  };
}

/** 面ごとの、各部の位置の求め方。面を足すときは、ここに1行足す（裏の面はまだない） */
const FACES = Object.freeze({ front: frontParts });

/**
 * 紙の中の各部の位置を求める。
 * @param {'front'} face 面
 * @param {CharSheetShape} shape 紙の形（charSheetPlace の結果を渡せる）
 * @returns {CharSheetParts} 位置
 */
export function charSheetParts(face, shape) {
  return FACES[face](shape);
}

/**
 * たたかいの覚えの行1つの場所。
 * @typedef {object} FightLogRow
 * @property {number} index 何番目の回か（0 が1回目）
 * @property {number} x 字の左端
 * @property {number} y 行の縦の中心
 * @property {number} width 字の幅の限り（消しゴムの触れる範囲より左）
 */

/**
 * たたかいの覚えの位置を求める。入る行の数だけ、新しい回のほうから選び、古い順に上から並べる。
 * 消しゴムの触れる範囲は、最後の行の右の端で、縦は行の中心にそろえ、中身からはみ出すときは中へ寄せる。
 * @param {CharSheetRect} area 並べる範囲（CharSheetParts の body.area）
 * @param {number} count 回の数（書いている途中の回を含む）
 * @returns {{ slots: number, lines: number[], rows: FightLogRow[], eraser: CharSheetRect | null }}
 *   入る行の数、行の下の線の縦の位置（入る行の数だけ）、見せる行、最後の行の消しゴムの触れる範囲（回がなければ null）
 */
export function fightLogPlaces(area, count) {
  const { fontSize, linePitch, eraserWidth, eraserHeight } = CHAR_SHEET_LOG;
  const slots = Math.max(1, Math.floor(area.height / linePitch));
  const first = Math.max(0, count - slots);
  const rows = Array.from({ length: count - first }, (unused, i) => ({
    index: first + i,
    x: area.x,
    y: area.y + linePitch * (i + 0.5),
    width: area.width - eraserWidth,
  }));
  const lines = Array.from({ length: slots }, (unused, i) => area.y + linePitch * (i + 0.5) + fontSize * 0.66);
  const last = rows.at(-1);
  const eraser = last ? {
    x: area.x + area.width - eraserWidth,
    y: Math.max(area.y, Math.min(area.y + area.height - eraserHeight, last.y - eraserHeight / 2)),
    width: eraserWidth,
    height: eraserHeight,
  } : null;
  return { slots, lines, rows, eraser };
}

/**
 * 持ち物の並びを求める。1列のときと2列のときの字の大きさを比べ、大きいほうの並べ方にする（同じなら1列）。
 * 字の大きさは全部の持ち物で同じで、普通の字、縦に入る大きさ、いちばん長い名前が列の幅に入る大きさの、
 * いちばん小さいもの。2列のときは、左の列を上から下まで並べてから、右の列へ移る。
 * @param {CharSheetRect} area 並べる範囲（CharSheetParts の body.area）
 * @param {ReadonlyArray<string>} names 持ち物の名前
 * @returns {{ fontSize: number, columns: 1 | 2, places: BelongingPlace[] }} 字の大きさ、列の数、各持ち物の場所
 *   （names の順）
 */
export function belongingPlaces(area, names) {
  const { fontSize, linePitch, columnGap } = CHAR_SHEET_BELONGINGS;
  if (names.length === 0) return { fontSize, columns: 1, places: [] };
  const longest = Math.max(1, ...names.map((name) => Array.from(name).length));

  /**
   * 列の数を決めたときの並べ方を求める。
   * @param {1 | 2} columns 列の数
   * @returns {{ columns: 1 | 2, rows: number, width: number, size: number }} 1列の行の数、列の幅、字の大きさ
   */
  const fit = (columns) => {
    const rows = Math.ceil(names.length / columns);
    const width = (area.width - columnGap * (columns - 1)) / columns;
    const size = Math.max(0, Math.min(fontSize, (area.height / rows) * (fontSize / linePitch), width / longest));
    return { columns, rows, width, size };
  };

  const one = fit(1);
  const two = fit(2);
  const { columns, rows, width, size } = two.size > one.size ? two : one;
  const pitch = size * (linePitch / fontSize);
  return {
    fontSize: size,
    columns,
    places: names.map((name, index) => ({
      name,
      x: area.x + (width + columnGap) * Math.floor(index / rows),
      y: area.y + pitch * ((index % rows) + 0.5),
      width,
    })),
  };
}
