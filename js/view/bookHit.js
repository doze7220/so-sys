/**
 * @file 画面の位置に、本のどこが描かれているかを答える。
 */

import { feel } from '../core/feel.js';
import { bookPose } from './bookPose.js';
import { isOnPage } from './layout.js';
import { sheetsAt } from './stackView.js';

/**
 * 画面の位置にあるもの。
 * @typedef {object} BookHit
 * @property {'stack' | 'page' | 'cover' | 'desk'} kind 本の厚み、ページ、閉じた本の表紙か裏表紙、
 *   机（本のないところ）のどれか
 * @property {'left' | 'right'} [side] どちら側の厚みか（kind が 'stack' のときだけ）
 * @property {number} [grabbed] ページの外の端から、つかんだ所までの枚数（kind が 'stack' のときだけ。紙がなければ 0）
 * @property {boolean} [atSpine] 片面で、ページの右の端から feel.spineTap 以内なら true（kind が 'page' のときだけ）
 * @property {number} spineX いまの綴じ目の横の位置（CSS ピクセル）
 * @property {number} shiftDistance 本を横へずらしている幅（CSS ピクセル。ずらしていなければ 0）
 */

/**
 * 画面の位置に、本のどこが描かれているかを答える。状態は変えない。
 * 描く側と同じ bookPose の位置と枚数から答える。操作の受け取りは、配置から計算し直さず、ここに尋ねる。
 * 厚みは、縦はページの高さの範囲、横はページの外の端から外へ、厚みの幅か feel.edgeGrab の広いほうまで。
 * ページの上は、端の近くでもページとする。
 * 片面で本を左へずらしている間の厚みは、右（読み終えた側）だけで、左の厚みの所と、読み終えた側の無地の紙の上は
 * 机と答える。
 * 閉じている本は、表紙か裏表紙の上なら 'cover'、ほかは厚みの上も含めて机と答える。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book が null のときは机と答える。
 *   grabbed は寝ている紙を数えるので、紙が動いていない状態で尋ねる
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {BookHit} その位置にあるもの
 */
export function hitBook(scene, x, y) {
  if (!scene.book) return { kind: 'desk', spineX: scene.layout.spineX, shiftDistance: 0 };

  const { layout, places, left, right, readSide } = bookPose(scene);
  const { mode, spineX, slots, pageHeight } = layout;
  const base = { spineX, shiftDistance: Math.abs(spineX - scene.layout.spineX) };
  if (scene.book.closed) {
    // 片面の裏表紙は読み終えた側の場所にあるので、すべての面で調べる
    const covers = places.map(({ slot }) => slot);
    return { kind: isOnPage({ ...layout, slots: covers }, x, y) ? 'cover' : 'desk', ...base };
  }
  // 読み終えた側の紙は、ページとしては答えない
  const pageSlots = places.map(({ slot }) => slot).filter((slot) => slot !== readSide);
  if (isOnPage({ ...layout, slots: pageSlots }, x, y)) {
    const atSpine = mode === 'single' && x >= slots[0].x + slots[0].width - feel.spineTap;
    return { kind: 'page', atSpine, ...base };
  }

  const top = slots[0].y;
  if (y < top || y >= top + pageHeight) return { kind: 'desk', ...base };

  const sides = [['left', readSide ? null : left, -1], ['right', right, 1]];
  for (const [side, pose, outward] of sides) {
    if (!pose) continue;
    const distance = (x - pose.edge) * outward;
    if (distance >= 0 && distance <= Math.max(pose.stack.thickness, feel.edgeGrab)) {
      return { kind: 'stack', side, grabbed: sheetsAt(pose.stack, pose.sheets, distance), ...base };
    }
  }
  return { kind: 'desk', ...base };
}
