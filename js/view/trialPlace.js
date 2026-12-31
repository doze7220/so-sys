/**
 * @file 判定と戦闘のある項目の、ダイスの置き場所と触れられる範囲、計算の字の行、選択肢の丸、
 * 相手のメモの紙の、画面の位置と大きさを決める（描画はしない）。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { CHECK_DICE, FIGHT_DICE } from '../core/trialSpec.js';
import { coverPlace } from './charSheetPlace.js';
import { cornerReach } from './cornerPlace.js';
import { fingerEntryArea } from './fingerEntryPlace.js';
import { choiceWords, lineCenter, textFrame } from './textPlace.js';

/*
 * ダイス、計算の字、丸、メモの位置は、このファイルだけで決める。描く側（diceView.js・trialView.js・相手のメモ）と
 * 当たりの側は、この結果を使い、ほかで計算し直さない。行・角・指・シートの位置は、それぞれの持ち主に尋ねる。
 * 長さの単位は CSS ピクセル。
 */

/** ダイスの一辺の、本文の字の大きさに対する割合と、その下限（このあと、置き場所の大きさで抑える） */
const DIE_EM = 1.7;
const DIE_PREFERRED_MIN = 24;

/** ダイスの一辺の下限と上限 */
const DIE_MIN = 16;
const DIE_MAX = 56;

/** ダイスの見える大きさ（一辺に対する割合。傾きを入れた値）。転がるときの壁（dicePath.js）も、この値を使う */
export const DIE_SEEN = Object.freeze({ width: 1.4, height: 1.75 });

/** 幅に並べるときに、ダイス1個に取る幅（一辺に対する割合） */
const DIE_PITCH = 1.65;

/** ダイスの横の位置（置き場所の幅に対する割合。並べる個数ごと） */
const SPOTS = Object.freeze({ 2: Object.freeze([0.27, 0.73]), 4: Object.freeze([0.13, 0.35, 0.65, 0.87]) });

/** 4個を横に並べるときの、左右の半分の計算の字の中心と幅（置き場所の幅に対する割合） */
const HALF_CENTERS = Object.freeze([0.24, 0.76]);
const HALF_WIDTH = 0.48;

/** 止まる場所のずれの限り。横は置き場所の幅に対する割合、縦は長さ。触れられる範囲はこの分だけ広げる */
export const DIE_JITTER = Object.freeze({ x: 0.03, y: 2 });

/** 触れられる範囲の下限（縦横とも） */
const TOUCH_MIN = 44;

/** 計算の字の大きさ（本文の字の大きさに対する割合と、下限・上限。行の幅に入らなければ、描く側が縮める） */
const TEXT_RATE = 0.86;
const TEXT_MIN = 12;
const TEXT_MAX = 22;

/** 計算の字の1行の高さ（字の大きさに対する割合） */
const LINE_RATE = 1.4;

/** ダイスと計算の字の間、置き場所と周りの物との間 */
const GAP = 4;

/** 片面の置き場所の右の端と、選択肢の反応する範囲との間 */
const CHOICE_GAP = 2;

/** 片面の判定の置き場所の高さ（幅に対する割合、下限、上限）と、空きの中の位置 */
const CHECK_ZONE = Object.freeze({ rate: 1.5, min: 120, max: 220, at: 0.4 });

/** 見開きの置き場所（左のページに対する割合）と、高さの下限 */
const SPREAD_ZONE = Object.freeze({ x: 0.135, width: 0.72, y: 0.62, height: 0.265, minHeight: 120 });

/** シートが綴じ目をまたぐときの置き場所の高さの上限 */
const STRADDLE_HEIGHT = 190;

/** 丸の半径（本文の字の大きさに対する割合） */
const MARK_RADIUS = 0.75;

/** メモの基本の大きさ（形ごと） */
const MEMO_SIZE = Object.freeze({
  three: Object.freeze({ width: 172, height: 98 }),
  two: Object.freeze({ width: 200, height: 50 }),
  one: Object.freeze({ width: 290, height: 26 }),
});

/** メモを本に差し込む長さ */
const MEMO_TUCK = 14;

/** 片面で、机にこの高さ以上があれば使う形 */
const MEMO_DESK = Object.freeze({ three: 104, two: 54 });

/** 片面のメモの右の端と、ページの右の端との間 */
const MEMO_RIGHT = 16;

/** 片面で、ページに重ねるメモの下の端と、本文の範囲の上の端との間 */
const MEMO_OVER_GAP = 3;

/** 見開きのメモの上の端（ページの高さに対する割合） */
const MEMO_SPREAD_TOP = 0.07;

/** 見開きのメモの倍率（紙面の 1mm の長さをこの数で割り、下限と上限に収める） */
const MEMO_SCALE = Object.freeze({ per: 6, min: 1, max: 1.6 });

/** 左の机のメモの、上の端（ページの上の端から）、厚みとの間の余り、机が狭いとする幅 */
const MEMO_SIDE = Object.freeze({ top: 60, spare: 8, narrow: 140 });

/**
 * 画面の上の範囲。
 * @typedef {{ x: number, y: number, width: number, height: number }} Rect
 */

/**
 * 相手のメモの紙。
 * @typedef {object} MemoPlace
 * @property {Rect} paper 紙の範囲（本に差し込む分を含む）
 * @property {Rect} face 字と線を書いてよい範囲（本に隠れない所）
 * @property {'three' | 'two' | 'one'} form 行の数の形
 * @property {number} unit 形の基本の大きさに掛ける倍率
 * @property {boolean} tucked 本に差し込む形なら true（ページより先に描く）
 */

/**
 * 計算の字の置き場所。
 * @typedef {object} TextSpot
 * @property {number} x 字の中央の横の位置
 * @property {number} y 字の中央の縦の位置
 * @property {number} width 字を収める幅
 */

/**
 * 判定と戦闘の物の置き方。
 * @typedef {object} TrialPlace
 * @property {Rect} zone ダイスの置き場所
 * @property {number} die ダイス1個の一辺
 * @property {{ x: number, y: number }[]} spots ダイスを置く所（中心。戦闘は前の半分が読者）
 * @property {Rect} touch ダイスの、まとめて1つの触れられる範囲（右と下の端は含まない）
 * @property {number} textSize 計算の字の大きさ（幅に入らなければ、描く側が縮める）
 * @property {TextSpot[]} lines 計算の字の2行。判定は1行目と2行目、戦闘は読者の行と相手の行
 * @property {TextSpot} hint まだ振っていないときの、ひとことの位置
 * @property {({ x: number, y: number, radius: number } | null)[]} marks page.choices の順の、選択肢に付ける丸
 * @property {MemoPlace | null} memo 相手のメモ（判定は null）
 */

/**
 * 値を範囲に収める。
 * @param {number} value 値
 * @param {number} min 下限
 * @param {number} max 上限（下限より小さければ下限が勝つ）
 * @returns {number} 収めた値
 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * 片面の相手のメモを置く。机の高さに合わせて形を選び、机が低ければページの上の余白に重ねる。
 * @param {import('./layout.js').Slot} slot ページの場所
 * @param {number} textTop 本文の範囲の上の端
 * @returns {MemoPlace} メモ
 */
function singleMemo(slot, textTop) {
  const right = slot.x + slot.width - MEMO_RIGHT;
  const desk = slot.y;
  if (desk >= MEMO_DESK.two) {
    const form = desk >= MEMO_DESK.three ? 'three' : 'two';
    const { width, height } = MEMO_SIZE[form];
    const face = { x: right - width, y: slot.y - height, width, height };
    return { paper: { ...face, height: height + MEMO_TUCK }, face, form, unit: 1, tucked: true };
  }
  const bottom = textTop - MEMO_OVER_GAP;
  const form = bottom >= MEMO_SIZE.two.height ? 'two' : 'one';
  const unit = Math.min(1, (slot.width - MEMO_RIGHT * 2) / MEMO_SIZE[form].width);
  const width = MEMO_SIZE[form].width * unit;
  const height = MEMO_SIZE[form].height * unit;
  const paper = { x: right - width, y: bottom - height, width, height };
  return { paper, face: paper, form, unit, tucked: false };
}

/**
 * 見開きの、絵のページの上寄りのメモを置く。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('./layout.js').Slot} slot 絵のページの場所
 * @returns {MemoPlace} メモ
 */
function pictureMemo({ scale }, slot) {
  const base = MEMO_SIZE.three;
  const unit = Math.min(
    clamp(scale / MEMO_SCALE.per, MEMO_SCALE.min, MEMO_SCALE.max),
    (slot.width - MEMO_RIGHT) / base.width,
  );
  const width = base.width * unit;
  const paper = {
    x: slot.x + (slot.width - width) / 2,
    y: slot.y + slot.height * MEMO_SPREAD_TOP,
    width,
    height: base.height * unit,
  };
  return { paper, face: paper, form: 'three', unit, tucked: false };
}

/**
 * シートが綴じ目をまたぐときの、左の机に差し込むメモを置く。差し込む基準は、枚数で動かない左のページの左の端で、
 * 字は厚みがいちばん厚いときの外の端より左にだけ書く。机が狭ければ、角の範囲の下に縮めて置く。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('./layout.js').Slot} slot 絵のページ（左のページ）の場所
 * @param {number} sheetLeft シートの左の端
 * @returns {MemoPlace} メモ
 */
function sideMemo(layout, slot, sheetLeft) {
  const base = MEMO_SIZE.three;
  const outer = slot.x - layout.edgeWidth;
  const room = Math.min(base.width, outer - MEMO_SIDE.spare);
  if (room >= MEMO_SIDE.narrow) {
    const unit = room / base.width;
    const face = { x: outer - room, y: slot.y + MEMO_SIDE.top, width: room, height: base.height * unit };
    const paper = { ...face, width: slot.x + MEMO_TUCK - face.x };
    return { paper, face, form: 'three', unit, tucked: true };
  }
  const width = Math.max(0, Math.min(base.width, sheetLeft - GAP - (slot.x + GAP)));
  const unit = width / base.width;
  const paper = { x: slot.x + GAP, y: slot.y + cornerReach(layout) + GAP, width, height: base.height * unit };
  return { paper, face: paper, form: 'three', unit, tucked: false };
}

/**
 * 置き場所と、相手のメモを決める。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {{ text: import('./layout.js').Slot, picture: import('./layout.js').Slot }} slots 文と絵のページの場所
 * @param {object} options 指定
 * @param {{ chars: number, lines: number }} options.grid 字数・行数
 * @param {Readonly<import('../book/bookState.js').Page>} options.page 項目の文のページ
 * @param {'check' | 'fight'} options.kind 判定か戦闘か
 * @param {number} options.statCount シートの数字の欄の数
 * @returns {{ zone: Rect, stacked: boolean, memo: MemoPlace | null }} stacked は2個ずつ2段に並べるなら true
 */
function zonePlace(layout, slots, { grid, page, kind, statCount }) {
  const frame = textFrame(slots.text, layout.scale, grid);
  const fight = kind === 'fight';
  const cover = fight ? coverPlace(layout, { grid, statCount, page }) : null;
  const entryTop = fingerEntryArea(layout).top;
  const cornerBottom = slots.picture.y + cornerReach(layout);

  if (layout.mode === 'single') {
    const slot = slots.text;
    const left = slot.x + GAP;
    const width = Math.max(0, choiceWords(frame, page).choicesLeft - CHOICE_GAP - left);
    const top = cornerBottom + GAP;
    if (fight) {
      const height = Math.max(0, (cover ? cover.paper.y : entryTop) - GAP - top);
      return { zone: { x: left, y: top, width, height }, stacked: true, memo: singleMemo(slot, frame.top) };
    }
    const height = clamp(width * CHECK_ZONE.rate, CHECK_ZONE.min, CHECK_ZONE.max);
    const y = cornerBottom + (entryTop - cornerBottom - height) * CHECK_ZONE.at;
    return { zone: { x: left, y, width, height }, stacked: false, memo: null };
  }

  const slot = slots.picture;
  if (cover && cover.paper.x < layout.spineX) {
    const memo = sideMemo(layout, slot, cover.paper.x);
    const x = slot.x + GAP;
    const y = (memo.tucked ? cornerBottom : memo.paper.y + memo.paper.height) + GAP;
    const height = Math.max(0, Math.min(STRADDLE_HEIGHT, entryTop - GAP - y));
    return { zone: { x, y, width: Math.max(0, cover.paper.x - GAP - x), height }, stacked: true, memo };
  }
  // 下の端は、指を挟み始められる範囲の上まで。高さが下限に届かなければ、上の端を上へ寄せる
  const wanted = Math.max(SPREAD_ZONE.minHeight, slot.height * SPREAD_ZONE.height);
  const top = slot.y + slot.height * SPREAD_ZONE.y;
  const bottom = Math.min(top + wanted, entryTop - GAP);
  const y = Math.min(top, bottom - SPREAD_ZONE.minHeight);
  const zone = {
    x: slot.x + slot.width * SPREAD_ZONE.x,
    y,
    width: slot.width * SPREAD_ZONE.width,
    height: bottom - y,
  };
  return { zone, stacked: false, memo: fight ? pictureMemo(layout, slot) : null };
}

/**
 * ダイスを置く所を全部囲み、止まる場所のずれを足した範囲を求める。縦横とも TOUCH_MIN を下回らない。
 * @param {{ x: number, y: number }[]} spots ダイスを置く所
 * @param {number} die 一辺
 * @param {number} zoneWidth 置き場所の幅
 * @returns {Rect} 触れられる範囲
 */
function touchRect(spots, die, zoneWidth) {
  const padX = (die * DIE_SEEN.width) / 2 + zoneWidth * DIE_JITTER.x;
  const padY = (die * DIE_SEEN.height) / 2 + DIE_JITTER.y;
  /**
   * 1つの向きの、始まりと長さを求める。
   * @param {number[]} centers 中心の並び
   * @param {number} pad 中心から外へ広げる長さ
   * @returns {[number, number]} 始まりと長さ
   */
  const span = (centers, pad) => {
    const from = Math.min(...centers) - pad;
    const to = Math.max(...centers) + pad;
    const length = Math.max(TOUCH_MIN, to - from);
    return [(from + to - length) / 2, length];
  };
  const [x, width] = span(spots.map((spot) => spot.x), padX);
  const [y, height] = span(spots.map((spot) => spot.y), padY);
  return { x, y, width, height };
}

/**
 * 判定と戦闘の物の置き方を求める。
 * @param {import('./layout.js').Layout} layout 本を描く配置
 * @param {{ text: import('./layout.js').Slot, picture: import('./layout.js').Slot }} slots 文と絵のページの場所
 *   （片面は、どちらも同じ）
 * @param {object} options 指定
 * @param {{ chars: number, lines: number }} options.grid 字数・行数
 * @param {Readonly<import('../book/bookState.js').Page>} options.page 項目の文のページ
 * @param {'check' | 'fight'} options.kind 判定か戦闘か
 * @param {number} options.statCount シートの数字の欄の数
 * @returns {TrialPlace | null} 置き方。ページに選択肢がなければ null
 */
export function trialPlace(layout, slots, { grid, page, kind, statCount }) {
  if (!page.choices?.length) return null;
  const { zone, stacked, memo } = zonePlace(layout, slots, { grid, page, kind, statCount });
  const frame = textFrame(slots.text, layout.scale, grid);

  const count = kind === 'fight' ? FIGHT_DICE : CHECK_DICE;
  const rows = stacked ? 2 : 1;
  const columns = count / rows;
  const textSize = clamp(frame.em * TEXT_RATE, TEXT_MIN, TEXT_MAX);
  const lineHeight = textSize * LINE_RATE;
  const textHeight = lineHeight * (kind === 'check' ? 2 : 1);
  const rowHeight = zone.height / rows;
  const die = clamp(Math.min(
    Math.max(frame.em * DIE_EM, DIE_PREFERRED_MIN),
    zone.width / (columns * DIE_PITCH),
    (rowHeight - textHeight - GAP) / DIE_SEEN.height,
  ), DIE_MIN, DIE_MAX);
  const seen = die * DIE_SEEN.height;
  // ダイスと字をまとめて、段の縦の中央に置く
  const rowY = (row) => zone.y + rowHeight * row + (rowHeight - seen - GAP - textHeight) / 2 + seen / 2;
  const textY = (row, line) => rowY(row) + seen / 2 + GAP + lineHeight * (line + 0.5);

  const spots = Array.from({ length: count }, (_, i) => ({
    x: zone.x + zone.width * SPOTS[columns][i % columns],
    y: rowY(Math.floor(i / columns)),
  }));

  const center = zone.x + zone.width / 2;
  let lines;
  if (kind === 'check') {
    lines = [0, 1].map((line) => ({ x: center, y: textY(0, line), width: zone.width }));
  } else if (stacked) {
    lines = [0, 1].map((row) => ({ x: center, y: textY(row, 0), width: zone.width }));
  } else {
    lines = HALF_CENTERS.map((at) => ({
      x: zone.x + zone.width * at, y: textY(0, 0), width: zone.width * HALF_WIDTH,
    }));
  }

  const { ranges } = choiceWords(frame, page);
  const marks = page.choices.map(({ first }, i) => ranges[i] && {
    // 言葉の上の、2字下げの所
    x: lineCenter(frame, first), y: ranges[i].y - frame.em, radius: frame.em * MARK_RADIUS,
  });

  return {
    zone,
    die,
    spots,
    touch: touchRect(spots, die, zone.width),
    textSize,
    lines,
    hint: { x: center, y: textY(rows - 1, 0), width: zone.width },
    marks,
    memo,
  };
}

/**
 * いま見えている面（読み終えた側を除く）から、項目の文と絵のページを探して、判定と戦闘の物の置き方を求める。
 * 状態は変えない。
 * 本をずらしている間は、pose の layout にずらした後の配置を渡すこと（中で coverPlace に渡るが、片面の計算は横の平行移動で結果が
 * 変わらないので差し支えない）。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book は null でないこと
 * @param {Pick<import('./bookPose.js').BookPose, 'layout' | 'places' | 'readSide'>} pose 本の各部のいまの位置
 * @returns {(TrialPlace & { page: Readonly<import('../book/bookState.js').Page> }) | null} 置き方と、項目の
 *   文のページ。scene.trial がないか、項目のページが見えていなければ null
 */
export function placedTrial({ book, grid, trial }, { layout, places, readSide }) {
  if (!trial) return null;
  let text = null;
  let picture = null;
  let page = null;
  for (const place of places) {
    if (place.slot === readSide || place.page === null) continue;
    const content = book.pageAt(place.page);
    if (content.id !== trial.id) continue;
    if (content.type === PAGE_KIND.ITEM) {
      text = place.slot;
      page = content;
    } else if (content.type === PAGE_KIND.PICTURE) {
      picture = place.slot;
    }
  }
  if (layout.mode === 'single') picture = text;
  if (!text || !picture) return null;
  const placed = trialPlace(layout, { text, picture }, {
    grid, page, kind: trial.view.kind, statCount: trial.statCount,
  });
  return placed && { ...placed, page };
}
