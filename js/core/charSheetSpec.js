/**
 * @file キャラクターシートの紙面の値（紙の幅、各部の高さ、列の横の範囲、たたかいの覚えの値）と、
 * 名前の長さ・欄の数の上限を決める。
 */

// 長さの単位は、倍率1のときの CSS ピクセル。横の位置は、紙の左の端を 0 とする。
//
// 上限と幅の関係
// - 欄の名前は STAT_NAME_MAX（5字）までなら、字を 12.8 に縮めると、欄の名前の列（幅64）に収まる。
// - BELONGING_NAME_MAX（12字）の持ち物が12個あるとき、縦の形では、中身の高さが118なら、2列にして字が約11になる。
//   縦の形で中身の高さを縮めると字も小さくなり、高さ94で約9、下限の72で約6になる。
// - 横の形では、欄が5つのとき、同じ持ち物が1列で約13で収まる
//   （横の形の2列は、1列が94以下で、12字が7.8以下になるので使わない）。
// - 欄が STAT_COUNT_MAX（5欄）の紙は、横の形なら、スマートフォンの横向きの高さに収まる。

/** 欄の名前の字数の上限。 */
export const STAT_NAME_MAX = 5;
/** 数字の欄の数の上限。 */
export const STAT_COUNT_MAX = 5;
/** 持ち物の名前の字数の上限。 */
export const BELONGING_NAME_MAX = 12;

/**
 * 紙の大きさ。高さは、名前の行、欄の数の数字の行、中身（縦の形だけ。前に間を置く）、下の余白の和。
 * width は縦の形の幅、wideExtra は横の形（数字の右に中身）で足す幅。
 */
export const CHAR_SHEET_PAPER = Object.freeze({ width: 312, wideExtra: 200, bottomMargin: 10 });

/** 名前の行。高さと、「名前」の字の大きさと、名前の字の大きさ（入らなければ縮める）。 */
export const CHAR_SHEET_NAME_ROW = Object.freeze({ height: 46, labelSize: 12, nameSize: 19 });

/**
 * 数字の行。1行の高さ、欄の名前の字の大きさ（入らなければ縮める）と、
 * 列の横の範囲（欄の名前、数字、消しゴムの触れる範囲、鉛筆の触れる範囲）。
 */
export const CHAR_SHEET_STAT_ROW = Object.freeze({
  height: 46,
  labelSize: 15,
  label: Object.freeze({ left: 16, right: 80 }),
  number: Object.freeze({ left: 86, right: 206 }),
  eraser: Object.freeze({ left: 208, right: 256 }),
  pencil: Object.freeze({ left: 256, right: 312 }),
});

/**
 * 中身の範囲。見出しの高さと字の大きさと、左右の余白と、数字の行との間（縦の形）と、
 * 縦の形の中身の高さ（tallHeight から tallMinHeight まで縮めてよい）。高さは見出しを含む。
 * 横の形の中身は、名前の行の下から、数字の行の下の端まで。
 */
export const CHAR_SHEET_BODY = Object.freeze({
  headingHeight: 20,
  headingSize: 15,
  sideMargin: 16,
  gap: 4,
  tallHeight: 118,
  tallMinHeight: 72,
});

/** たたかいの覚え。普通の字の大きさと、行の間と、最後の行の消しゴムの触れる範囲。 */
export const CHAR_SHEET_LOG = Object.freeze({ fontSize: 15, linePitch: 22, eraserWidth: 48, eraserHeight: 46 });

/** 持ち物の並び。普通の字の大きさと、そのときの行の間と、2列のときの列の間。 */
export const CHAR_SHEET_BELONGINGS = Object.freeze({ fontSize: 17, linePitch: 23, columnGap: 12 });
