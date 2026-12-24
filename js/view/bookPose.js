/**
 * @file 配置・本・めくり・ずらしから、本の各部をいま描く位置と、見せる厚みを求める（描画はしない）。
 * 影の範囲（机に落ちる影と、めくっている紙の影を落としてよい範囲）と、本をずらすときの動かす幅も求める。
 */

import { bundleFaces, openSheets, totalSheets } from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';
import { peekOffset, shiftLayout } from './layout.js';
import { stackLines } from './stackView.js';

/** 厚みのない側の、影の外の端（広がりがない） */
const NO_OUTER = Object.freeze({ offset: 0, inset: 0 });

/**
 * 片側の厚みの、いまの見え方。
 * @typedef {object} PoseSide
 * @property {import('./stackView.js').Stack} stack 厚みの形
 * @property {number} sheets 見せる枚数。めくっている間は小数になる
 * @property {number} edge ページの外の端の横の位置（CSS ピクセル）
 */

/**
 * 下に寝ている面1つと、その場所。
 * @typedef {object} PosePlace
 * @property {import('./layout.js').Slot} slot 面を置く場所
 * @property {number | null} page ページ番号（無地なら null）
 */

/**
 * 厚みの外の端の、ページの端からの広がり（厚みの形の、いちばん外の線の位置）。
 * @typedef {Pick<import('./stackView.js').StackLine, 'offset' | 'inset'>} ShadowOuter
 */

/**
 * 机に落ちる影1つの範囲。縦はページの高さ。長さと位置は CSS ピクセル。
 * @typedef {object} PoseShadow
 * @property {number} left 面の範囲の左の端
 * @property {number} right 面の範囲の右の端
 * @property {ShadowOuter} leftOuter 左の厚みの外の端（厚みがなければ 0 と 0）
 * @property {ShadowOuter} rightOuter 右の厚みの外の端（厚みがなければ 0 と 0）
 * @property {number} strength 影の濃さに掛ける割合（0〜1）
 */

/**
 * めくっている紙の、いまの見え方。
 * @typedef {object} PoseLeaf
 * @property {number} progress 進み具合（0〜1）
 * @property {number} speed 紙の速さ（ページの幅/秒）
 * @property {number} sheets 動いている紙の枚数
 * @property {import('../book/sheetOrder.js').SheetFaces} faces 紙の表と裏のページ
 * @property {import('./stackView.js').Stack} stack 動いている紙を重ねた厚みの形
 * @property {number} exit 紙が右へ倒れきるまでに、全体を右へずらして画面の外へ出す量（CSS ピクセル。ずらさないときは 0）。
 *   片面で本を左へずらしているとき（behind）は、読み終えた側の紙の位置まで動かす量になる
 * @property {{ left: number, right: number } | null} over 紙の影を落としてよい範囲の左右の端（CSS ピクセル）。
 *   places の範囲で、面が1つもなければ null
 */

/**
 * 本の各部の、いま描く位置と枚数。
 * @typedef {object} BookPose
 * @property {import('./layout.js').Layout} layout 本を描く配置（本をずらしているときは、slots と spineX が動いている）
 * @property {PosePlace[]} places 下に寝ている面。layout の slots の順、読み終えた側の順。
 *   面のない場所（openSheets の pages に鍵がない場所）は入れない
 * @property {PoseSide} left 左の厚み
 * @property {PoseSide | null} right 右の厚み（見せないときは null）
 * @property {import('./layout.js').Slot | null} readSide 片面で本を左へずらしたときの、読み終えた側の無地の紙の場所
 *   （右の厚みは、この紙の外の端に積まれる。ないときは null）
 * @property {PoseShadow[]} shadows 机に落ちる影。並びの順に描く
 * @property {PoseLeaf | null} leaf めくっている紙（めくっていなければ null）
 */

/**
 * 本の各部の、いま描く位置と、見せる厚みを求める。状態は変えない。
 * 画面に描く側と、つかんだ所を答える側は、どちらもこの結果を使い、枚数や位置を数え直さない。
 *
 * 厚みが急に変わって見えないように、浮いている紙の枚数は、紙の傾きに合わせて左右へ少しずつ移す
 * （紙が立っている間は、どちらにも数えない）。進み具合が 0 と 1 のときは、めくる前・めくった後に
 * 止まっているときの枚数と同じになる。
 *
 * 片面で本をずらしているとき（scene.shift）は、紙をめくるにつれて本が元の位置へ戻る。'ahead' は紙が右へ、
 * 'behind' は紙が左へ倒れきると、ずらしが効かなくなる（元の位置に戻り、厚みの幅も元になる）。
 * そのあとで shift を外しても、絵は変わらない。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @returns {BookPose} いまの位置と枚数
 */
export function bookPose({ layout: base, book, turn, shift }) {
  const { mode, width } = base;
  const { pageCount } = book;
  const turned = book.turned(mode);
  // 宙に浮いている紙は、下に見えるページと、寝ている枚数から除く
  const first = turn?.first ?? turned;
  const end = turn?.end ?? turned;
  const { pages, stacks } = openSheets(mode, pageCount, first, end);
  const total = totalSheets(mode, pageCount);

  const floating = end - first;
  // 紙の傾きの横の成分。左に寝ていて 1、立って 0、右に寝て -1
  const lean = turn ? Math.cos(Math.PI * turn.progress) : 0;

  const ahead = shift?.side === 'ahead';
  const behind = shift?.side === 'behind';
  // めくっている紙の傾きで、ずらしを残す割合
  let keep = 1;
  if (turn) keep = behind ? (1 - lean) / 2 : (1 + lean) / 2;
  // ずらしが効いている量
  const amount = shift ? shift.amount * keep : 0;
  // 見せる側の厚みと、動いている紙の厚みを広げる倍率
  const widen = 1 + (feel.peekSpread - 1) * amount;
  const layout = shift
    ? shiftLayout(base, (behind ? -1 : 1) * shift.distance * amount)
    : base;
  const { spineX, slots } = layout;
  // 綴じ目の右の、ずらす前の画面の端までの幅。この分だけ離れたものは、画面の外になる
  const outside = width - base.spineX;
  const readSide = behind ? {
    role: 'right',
    x: spineX + outside * (1 - amount),
    y: slots[0].y,
    width: layout.pageWidth,
    height: layout.pageHeight,
    spineSide: 'left',
  } : null;

  // 面があるかは openSheets の鍵で決まる。鍵のない場所は入れない
  const places = (readSide ? [...slots, readSide] : slots)
    .filter((slot) => Object.hasOwn(pages, slot.role))
    .map((slot) => ({ slot, page: pages[slot.role] }));
  const over = places.length > 0 ? {
    left: Math.min(...places.map(({ slot }) => slot.x)),
    right: Math.max(...places.map(({ slot }) => slot.x + slot.width)),
  } : null;

  /**
   * 片側の厚みを求める。
   * @param {number} sheets 見せる枚数
   * @param {number} edge ページの外の端の横の位置
   * @param {number} [scale] 厚みを横へ広げる倍率
   * @returns {PoseSide} 厚み
   */
  const side = (sheets, edge, scale = 1) => (
    { stack: stackLines(layout, sheets, total, scale), sheets, edge }
  );

  const leftEdge = Math.min(...slots.map((slot) => slot.x));
  const rightEdge = Math.max(...slots.map((slot) => slot.x + slot.width));

  const left = side(
    stacks.left + floating * Math.max(0, lean), leftEdge, ahead ? widen : 1,
  );

  // 片面は、読み終えた側の紙を出したときだけ、右の厚みがある
  let right = null;
  if (mode === 'spread' || readSide) {
    right = side(
      stacks.right + floating * Math.max(0, -lean),
      readSide ? readSide.x + readSide.width : rightEdge,
      readSide ? widen : 1,
    );
  }
  // 片面は綴じ目の右に机が見えるため、紙を画面の外まで出す。読み終えた側の紙があるときは、その紙の上へ倒す
  let exit = 0;
  if (mode === 'single') exit = behind ? outside * (1 - shift.amount) : outside;

  /**
   * 厚みの外の端を返す。
   * @param {PoseSide | null} pose 片側の厚み
   * @returns {ShadowOuter} いちばん外の線の位置（厚みがなければ広がりなし）
   */
  const outerOf = (pose) => pose?.stack.lines.at(-1) ?? NO_OUTER;

  // 読み終えた側の紙は本から離れることがあるので、その分の影は分ける
  const shadows = [{
    left: leftEdge,
    right: rightEdge,
    leftOuter: outerOf(left),
    rightOuter: outerOf(readSide ? null : right),
    strength: 1,
  }];
  if (readSide) {
    shadows.push({
      left: readSide.x,
      right: readSide.x + readSide.width,
      leftOuter: NO_OUTER,
      rightOuter: outerOf(right),
      strength: amount,
    });
  }

  return {
    layout,
    places,
    left,
    right,
    readSide,
    shadows,
    leaf: turn && {
      progress: turn.progress,
      speed: turn.speed,
      sheets: floating,
      faces: bundleFaces(mode, pageCount, first, end),
      stack: stackLines(layout, floating, total, widen),
      exit,
      over,
    },
  };
}

/**
 * 片面で本をずらすときに、動かす幅を求める。状態は変えない。
 * 見せる側の厚み（'ahead' は残り、'behind' は読み終えた側）を feel.peekSpread 倍に広げた幅と、
 * feel.edgeGrab の広いほうが、画面の端から feel.peekMargin（mm）離れて収まる幅。
 * いま読んでいるページの、寝ている紙で求めるので、紙が動いていない状態で尋ねる。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book は null でないこと。layout はずらす前の配置
 * @param {import('./bookShift.js').ShiftSide} side ずらす向き
 * @returns {number} 動かす幅（CSS ピクセル。向きによらず 0 以上）
 */
export function peekDistance({ layout, book }, side) {
  const { mode, scale } = layout;
  const { pageCount } = book;
  const turned = book.turned(mode);
  const { stacks } = openSheets(mode, pageCount, turned, turned);
  const sheets = side === 'ahead' ? stacks.left : stacks.right;
  const { thickness } = stackLines(layout, sheets, totalSheets(mode, pageCount), feel.peekSpread);
  return peekOffset(layout, side, Math.max(thickness, feel.edgeGrab), feel.peekMargin * scale);
}
