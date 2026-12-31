/**
 * @file キャラクターシートの画面の位置と大きさ（戦闘のときに選択肢に乗る位置と、ずらせる範囲を含む）と、
 * 取ったアイテムが届く所と、触れた所がシートのどこかを決める（描画はしない）。
 */

import { CHAR_SHEET_BODY, CHAR_SHEET_STAT_ROW } from '../core/charSheetSpec.js';
import { feel } from '../core/feel.js';
import { charSheetParts, charSheetSize, fightLogPlaces, wideBodyHeight } from './charSheetParts.js';
import { cornerAnchor, cornerReach } from './cornerPlace.js';
import { fingerEntryArea } from './fingerEntryPlace.js';
import { choiceWords, textFrame } from './textPlace.js';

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

/** しまった所で紙の端が見えている長さと、ずらした紙が画面の中に残る長さの下限（指で触れられる大きさ） */
const EDGE_MIN = 44;

/** 画面の外に置くときに、影まで見えなくするための余り */
const SHADOW_ROOM = 24;

/** 選択肢に乗るシートの右の端と本文との間、上の端と選択肢の言葉との間 */
const COVER_GAP = 4;

/** 選択肢に乗るシートの倍率がこれを下回る見開きでは、綴じ目をまたぐ（数字の行の高さが 44px になる倍率） */
const COVER_UNIT = 44 / CHAR_SHEET_STAT_ROW.height;

/** 片面で、選択肢に乗るシートの左の端を、左の厚みの外の端から内へ寄せる量 */
const COVER_EDGE = 3;

/** 綴じ目をまたぐときに、左のページの左の端から、シートの左の限りまでに残す幅（ダイスの置き場所） */
const COVER_DICE_WIDTH = 80;

/** 片面で、角の範囲とシートの間に残す高さ（ダイスの置き場所の高さ 150 と、上下の間 4） */
const COVER_DICE_HEIGHT = 158;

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
 * @property {number} pictureUnit 動かない部分の画像を作る倍率。選択肢の上へ動く間も変わらない（いつもは unit）
 */

/**
 * 選択肢に乗る、決まった位置。
 * @typedef {object} CharSheetCover
 * @property {{ x: number, y: number, width: number, height: number }} paper 紙の範囲
 * @property {number} unit 倍率
 * @property {'tall'} form 紙の形（いつも縦の形）
 * @property {number} statCount 数字の欄の数
 * @property {number} bodyHeight 中身の範囲の高さ（倍率を掛ける前）
 */

/**
 * 触れた所の、シートの中の部分。
 * @typedef {object} CharSheetPart
 * @property {'none' | 'eraser' | 'pencil' | 'undo' | 'paper'} part none は帯の中の紙、undo はたたかいの覚えの
 *   最後の行の消しゴム、paper は道具でない紙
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
 * 帯の余地の上の端の縦の位置を求める。
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {number} 縦の位置（帯の余地がなければ画面の下の端）
 */
function floorOf({ height, safeBottom }) {
  return height - (safeBottom > 0 ? safeBottom + MARGIN : 0);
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
 * 戦闘のときに、シートが選択肢に乗る位置と大きさを求める。右の端は本文の左の端の左、下の端は本文の範囲の下の端、
 * 上の端は選択肢の言葉の下の端より下にする。倍率は、好みの倍率、幅に入る倍率、中身を下限にして高さに入る倍率の、
 * いちばん小さいもの。幅の左の限りは、片面は左の厚み、見開きは綴じ目。片面では、角の範囲との間にダイスの
 * 置き場所が残るように、中身の高さも縮める。見開きで倍率が COVER_UNIT を下回るときは、左のページへ綴じ目をまたぎ、
 * それでも下回るときだけ、下の端を画面の下の端（帯の余地を除く）まで下げてよい。
 * @param {import('./layout.js').Layout} layout 本をずらす前の配置
 * @param {object} options 指定
 * @param {{ chars: number, lines: number }} options.grid 字数・行数
 * @param {number} options.statCount 数字の欄の数
 * @param {Readonly<import('../book/bookState.js').Page>} options.page 乗せる項目の文のページ（面は layout.slots[0]）
 * @returns {CharSheetCover | null} 位置。ページに選択肢がなければ null
 */
export function coverPlace(layout, { grid, statCount, page }) {
  if (!page.choices?.length) return null;
  const { mode, height, scale, safeBottom, spineX, slots, edgeWidth } = layout;
  const frame = textFrame(slots[0], scale, grid);
  const words = choiceWords(frame, page);
  const right = words.bodyLeft - COVER_GAP;
  const topLimit = words.bottom + COVER_GAP;
  const textBottom = frame.top + frame.height;
  const { tallHeight, tallMinHeight } = CHAR_SHEET_BODY;
  const narrow = charSheetSize({ form: 'tall', statCount, bodyHeight: 0 });
  const minHeight = narrow.height + tallMinHeight;
  const preferred = Math.min(UNIT_MAX, Math.max(UNIT_MIN, scale / UNIT_SCALE));

  /**
   * 左の限りと下の端に収まる倍率を求める。
   * @param {number} left 左の限り
   * @param {number} bottom 下の端
   * @param {number} most 倍率の上限
   * @returns {number} 倍率（0 以上）
   */
  const fit = (left, bottom, most) => Math.max(0,
    Math.min(most, (right - left) / narrow.width, (bottom - topLimit) / minHeight));

  let bottom = textBottom;
  let unit = fit(mode === 'single' ? slots[0].x - edgeWidth + COVER_EDGE : spineX, bottom, preferred);
  if (mode === 'spread' && unit < COVER_UNIT - SLACK) {
    const left = slots.find((slot) => slot.role === 'left').x + COVER_DICE_WIDTH;
    unit = fit(left, bottom, preferred);
    if (unit < COVER_UNIT - SLACK) {
      unit = fit(left, height - safeBottom - MARGIN, COVER_UNIT);
      bottom = Math.max(textBottom, topLimit + minHeight * unit);
    }
  }

  let room = unit > 0 ? (bottom - topLimit) / unit - narrow.height : tallMinHeight;
  if (mode === 'single' && unit > 0) {
    const diceTop = cornerAnchor(slots[0]).y + cornerReach(layout);
    room = Math.min(room, (bottom - diceTop - COVER_DICE_HEIGHT) / unit - narrow.height);
  }
  const bodyHeight = Math.min(tallHeight, Math.max(tallMinHeight, room));
  const width = narrow.width * unit;
  const paperHeight = (narrow.height + bodyHeight) * unit;
  return {
    paper: { x: right - width, y: bottom - paperHeight, width, height: paperHeight },
    unit,
    form: 'tall',
    statCount,
    bodyHeight,
  };
}

/**
 * 選択肢に乗るシートをずらす量を、紙が画面に残る範囲に収める。画面（右の帯の余地と、帯の上の端より下を除く）の
 * 中に、縦横とも EDGE_MIN 以上が残る。指でずらす量は、ここを通してから charSheetLay.place に渡す。
 * @param {import('./layout.js').Layout} layout 本をずらす前の配置
 * @param {CharSheetCover} cover coverPlace の結果
 * @param {number} dx 決まった位置から右へずらす量（CSS ピクセル）
 * @param {number} dy 決まった位置から下へずらす量（CSS ピクセル）
 * @returns {{ dx: number, dy: number }} 範囲に収めた量
 */
export function clampLay(layout, { paper }, dx, dy) {
  const right = layout.width - layout.safeRight - EDGE_MIN;
  const x = Math.min(right, Math.max(EDGE_MIN - paper.width, paper.x + dx));
  const y = Math.min(floorOf(layout) - EDGE_MIN, Math.max(EDGE_MIN - paper.height, paper.y + dy));
  return { dx: x - paper.x, dy: y - paper.y };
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
 * @param {Readonly<import('./charSheetLay.js').ActiveCharSheetLay> | null} [options.lay] 戦闘のときの置き方。
 *   あれば、いつもの所の配置と、coverPlace の位置にずらした量を足した所を、度合いで混ぜて、横の揺れを足す。
 *   紙の形と中身の高さは coverPlace のもので、倍率は混ぜる
 * @returns {CharSheetPlace} 配置
 */
export function charSheetPlace(layout, { grid, statCount, amount, rise = 0, lay = null }) {
  const { width, height, safeBottom, safeRight } = layout;
  const { unit, form, bodyHeight } = fitPaper(layout, statCount);
  const size = charSheetSize({ form, statCount, bodyHeight });
  const paperWidth = size.width * unit;
  const paperHeight = size.height * unit;

  const out = {
    x: width - safeRight - MARGIN - paperWidth,
    y: height - safeBottom - MARGIN - paperHeight,
  };
  const floor = floorOf(layout);
  const rest = restCorner(layout, grid, floor, out.x);

  const travel = Math.max(1, rest.y - out.y);

  // 画面の外へは、横は変えずに、下へ抜ける
  const target = amount >= 0 ? out : { x: rest.x, y: height + SHADOW_ROOM };
  const rate = amount === 0 ? Math.min(1, rise / travel) : Math.abs(amount);

  const usual = {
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
    pictureUnit: unit,
  };
  const cover = lay && coverPlace(layout, { grid, statCount, page: lay.page });
  if (!cover) return usual;

  const mixed = mix(unit, cover.unit, lay.amount);
  const coverSize = charSheetSize(cover);
  return {
    ...usual,
    paper: {
      x: mix(usual.paper.x, cover.paper.x + lay.dx, lay.amount) + lay.sway,
      y: mix(usual.paper.y, cover.paper.y + lay.dy, lay.amount),
      width: coverSize.width * mixed,
      height: coverSize.height * mixed,
    },
    unit: mixed,
    form: cover.form,
    bodyHeight: cover.bodyHeight,
    pictureUnit: cover.unit,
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
 * @param {number} [options.undoRows] たたかいの覚えの最後の行を消せるときの、回の数（消せなければ 0）
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {CharSheetPart | null} 触れた部分
 */
export function charSheetPartAt(place, { names, tools, undoRows = 0 }, x, y) {
  const { paper, unit, floor } = place;
  if (!isInRect(paper, x, y)) return null;
  if (y >= floor) return { part: 'none' };
  if (tools) {
    const inX = (x - paper.x) / unit;
    const inY = (y - paper.y) / unit;
    const { stats, body } = charSheetParts('front', place);
    for (const [index, row] of stats.entries()) {
      for (const part of ['eraser', 'pencil']) {
        if (isInRect(row[part], inX, inY)) return { part, stat: names[index] };
      }
    }
    const { eraser } = fightLogPlaces(body.area, undoRows);
    if (eraser && isInRect(eraser, inX, inY)) return { part: 'undo' };
  }
  return { part: 'paper' };
}
