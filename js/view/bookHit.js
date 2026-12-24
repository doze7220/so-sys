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
 * @property {'stack' | 'page' | 'desk'} kind 本の厚み、ページ、机（本のないところ）のどれか
 * @property {'left' | 'right'} [side] どちら側の厚みか（kind が 'stack' のときだけ）
 * @property {number} [grabbed] ページの外の端から、つかんだ所までの枚数（kind が 'stack' のときだけ。紙がなければ 0）
 * @property {number} spineX いまの綴じ目の横の位置（CSS ピクセル）
 * @property {number} shiftDistance 本を横へずらしている幅（CSS ピクセル。ずらしていなければ 0）
 */

/**
 * 画面の位置に、本のどこが描かれているかを答える。状態は変えない。
 * 描く側と同じ bookPose の位置と枚数から答える。操作の受け取りは、配置から計算し直さず、ここに尋ねる。
 * 厚みは、縦はページの高さの範囲、横はページの外の端から外へ、厚みの幅か feel.edgeGrab の広いほうまで。
 * ページの上は、端の近くでもページとする。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book が null のときは机と答える。
 *   grabbed は寝ている紙を数えるので、紙が動いていない状態で尋ねる
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {BookHit} その位置にあるもの
 */
export function hitBook(scene, x, y) {
  // 本はまだずらせないので、ずらした幅は常に 0
  const shiftDistance = 0;
  if (!scene.book) return { kind: 'desk', spineX: scene.layout.spineX, shiftDistance };

  const { layout, left, right } = bookPose(scene);
  const { spineX, slots, pageHeight } = layout;
  const base = { spineX, shiftDistance };
  if (isOnPage(layout, x, y)) return { kind: 'page', ...base };

  const top = slots[0].y;
  if (y < top || y >= top + pageHeight) return { kind: 'desk', ...base };

  const sides = [['left', left, -1], ['right', right, 1]];
  for (const [side, pose, outward] of sides) {
    if (!pose) continue;
    const distance = (x - pose.edge) * outward;
    if (distance >= 0 && distance <= Math.max(pose.stack.thickness, feel.edgeGrab)) {
      return { kind: 'stack', side, grabbed: sheetsAt(pose.stack, pose.sheets, distance), ...base };
    }
  }
  return { kind: 'desk', ...base };
}
