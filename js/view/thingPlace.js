/**
 * @file ページに浮かぶアイテムの画面の位置と、触れられる範囲を決める（描画はしない）。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { THING_SPEC } from '../core/thingSpec.js';
import { cornerReach } from './cornerPlace.js';
import { fingerEntryArea } from './fingerEntryPlace.js';
import { lineCenter, textFrame } from './textPlace.js';

/*
 * アイテムの位置と触れられる範囲は、このファイルだけで決める。描く側（thingView.js）、当たりの側（bookHit.js）、
 * 取る操作（thingInput.js）は同じ結果を使い、ほかで計算し直さない。行・角・指の範囲は、それぞれの持ち主に尋ね、
 * 式を書き写さない。長さは CSS ピクセル。
 */

/**
 * アイテム1つの置き場所。
 * @typedef {object} ThingSpot
 * @property {{ x: number, y: number, width: number, height: number }} touch 触れられる範囲（右と下の端は含まない。
 *   アイテムが上下しても動かさない）
 * @property {number} x 紙に寝ているときの絵の中心の横の位置
 * @property {number} y 紙に寝ているときの絵の中心の縦の位置（THING_SPEC.hover の高さに浮くと、絵が touch の中央に来る）
 * @property {number} size 絵の座標 100 の長さ
 */

/**
 * 浮かんでいるアイテム1つ。
 * @typedef {object} FloatingThing
 * @property {number} page アイテムのある面のページ番号
 * @property {number} index ページの中で何番目のアイテムか（Page.things の番号）
 * @property {string} name 持ち物の名前
 * @property {import('../data/pictureFormat.js').Picture} picture 絵
 * @property {ThingSpot} spot 置き場所
 */

/**
 * 並べるときの、隣との中心の間隔を求める。全体が room に収まらなければ詰める。
 * @param {number} box 1つの大きさ
 * @param {number} gap 空けたい間
 * @param {number} count 並べる数
 * @param {number} room 全体を収める長さ
 * @returns {number} 間隔
 */
function stepOf(box, gap, count, room) {
  if (count < 2) return 0;
  return Math.min(box + gap, Math.max(0, room - box) / (count - 1));
}

/**
 * 片面の、触れられる範囲を並べる。横はページの左の端から、いちばん左の行の左までの空きの中央
 * （空きが box より狭ければ、幅だけを THING_SPEC.minTouch まで縮める）。縦は角の範囲の下から下へ並べ、
 * 指を挟み始められる範囲の上の端に届くなら間を詰める。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('./layout.js').Slot} slot 面の場所
 * @param {{ chars: number, lines: number }} grid 字数・行数
 * @param {Readonly<import('../book/bookState.js').Page>} page 項目のページ（things と lines を持つ）
 * @param {number} box 範囲の大きさ
 * @param {number} gap 範囲の間
 * @returns {ThingSpot['touch'][]} page.things の順の範囲
 */
function singleRects(layout, slot, grid, page, box, gap) {
  const frame = textFrame(slot, layout.scale, grid);
  const last = Math.min(page.lines.length, frame.lines) - 1;
  const space = lineCenter(frame, last) - frame.pitch - slot.x;
  const width = Math.min(box, Math.max(THING_SPEC.minTouch, space));
  const x = slot.x + (space - width) / 2;
  const top = slot.y + cornerReach(layout) + gap;
  const step = stepOf(box, gap, page.things.length, fingerEntryArea(layout).top - top);
  return page.things.map((thing, i) => ({ x, y: top + step * i, width, height: box }));
}

/**
 * 見開きの、触れられる範囲を並べる。面の横の中央に、縦の THING_SPEC.spreadCenterY を中心にして横へ並べる
 * （ページの幅に収まらなければ間を詰める）。
 * @param {import('./layout.js').Slot} slot 面の場所
 * @param {Readonly<import('../book/bookState.js').Page>} page 項目の絵のページ（things を持つ）
 * @param {number} box 範囲の大きさ
 * @param {number} gap 範囲の間
 * @returns {ThingSpot['touch'][]} page.things の順（左から右）の範囲
 */
function spreadRects(slot, page, box, gap) {
  const step = stepOf(box, gap, page.things.length, slot.width);
  const left = slot.x + (slot.width - box - step * (page.things.length - 1)) / 2;
  const y = slot.y + slot.height * THING_SPEC.spreadCenterY - box / 2;
  return page.things.map((thing, i) => ({ x: left + step * i, y, width: box, height: box }));
}

/**
 * ページのアイテムすべての置き場所を求める。取ったものがあっても残りの位置が動かないように、
 * いつも全部の分を求める。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {import('./layout.js').Slot} slot 面の場所
 * @param {{ chars: number, lines: number }} grid 字数・行数
 * @param {Readonly<import('../book/bookState.js').Page>} page アイテムのある面のページ。片面では項目のページ、
 *   見開きでは項目の絵のページ
 * @returns {ThingSpot[]} page.things の順の置き場所。アイテムがなければ空
 */
export function thingSpots(layout, slot, grid, page) {
  if (!page.things) return [];
  const { mode, scale } = layout;
  const box = Math.max(THING_SPEC.minTouch, THING_SPEC.box * scale);
  const gap = THING_SPEC.gap * scale;
  const rects = mode === 'single'
    ? singleRects(layout, slot, grid, page, box, gap)
    : spreadRects(slot, page, box, gap);
  return rects.map((touch) => ({
    touch,
    x: touch.x + touch.width / 2,
    y: touch.y + touch.height / 2 + THING_SPEC.hover * scale,
    size: touch.width * THING_SPEC.pictureRate,
  }));
}

/**
 * 浮かんでいるアイテムを並べる。アイテムのある面は、片面では項目のページ、見開きでは項目の絵のページで、
 * id が scene.things.id と同じものだけ。読み終えた側の面と、取ったものは除く。状態は変えない。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book は null でないこと
 * @param {Pick<import('./bookPose.js').BookPose, 'layout' | 'places' | 'readSide'>} pose 本の各部のいまの位置
 * @returns {FloatingThing[]} 面の順、面の中では Page.things の順の並び。scene.things がなければ空
 */
export function floatingThings({ book, grid, things }, { layout, places, readSide }) {
  if (!things) return [];
  const kind = layout.mode === 'single' ? PAGE_KIND.ITEM : PAGE_KIND.PICTURE;
  return places.flatMap(({ slot, page }) => {
    if (slot === readSide || page === null) return [];
    const content = book.pageAt(page);
    if (content.type !== kind || content.id !== things.id || !content.things) return [];
    const spots = thingSpots(layout, slot, grid, content);
    return content.things
      .map(({ name, picture }, index) => ({ page, index, name, picture, spot: spots[index] }))
      .filter(({ name }) => !things.taken.includes(name));
  });
}
