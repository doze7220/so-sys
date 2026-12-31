/**
 * @file ダイスの影と、立体に見えるダイスを描く。
 */

import { DIE_SIDES, multiply, rotate, rotationX } from './dieShape.js';

/** 見る側の傾き（上の面と手前の面が見えるように傾ける） */
const CAMERA = rotationX(0.46);

/** 読者と判定のダイスと、相手のダイスの、面・点・縁の色 */
const COLORS = Object.freeze({
  own: Object.freeze({ face: [240, 228, 200], pip: '#3a2417', one: '#9c3524', edge: 'rgba(110,76,40,.75)' }),
  foe: Object.freeze({ face: [92, 34, 26], pip: '#f0d9ae', one: '#f0d9ae', edge: 'rgba(30,8,4,.7)' }),
});

/**
 * ダイス1個を描く。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {object} options 描くもの
 * @param {number} options.x 中心の横の位置
 * @param {number} options.y 中心の縦の位置（紙に置いたときの位置）
 * @param {number} options.half 一辺の半分
 * @param {Readonly<import('./diceMotion.js').DieState>} options.die ダイスの向きと高さ
 * @param {typeof COLORS.own} options.colors 色
 * @returns {void}
 */
function drawDie(ctx, { x, y, half, die: { rotation, height }, colors }) {
  const matrix = multiply(CAMERA, rotation);
  const lifted = y - height * 0.8;

  ctx.save();
  ctx.fillStyle = `rgba(28,12,2,${0.42 / (1 + height / 34)})`;
  ctx.beginPath();
  ctx.ellipse(
    x + 4 + height * 0.35, y + half * 0.55 + height * 0.12,
    half * 1.28 + height * 0.12, half * 0.95 + height * 0.08, 0.1, 0, Math.PI * 2,
  );
  ctx.fill();

  const sides = DIE_SIDES
    .map((side) => ({ side, normal: rotate(matrix, side.normal) }))
    .filter(({ normal }) => normal[2] > 0.02)
    .sort((a, b) => a.normal[2] - b.normal[2]);
  for (const { side: { eye, across, down, pips }, normal } of sides) {
    const u = rotate(matrix, across);
    const v = rotate(matrix, down);
    const light = Math.max(0.4, Math.min(1.06,
      0.62 + 0.42 * (normal[2] * 0.75 - normal[1] * 0.42 - normal[0] * 0.3)));
    ctx.save();
    ctx.transform(u[0] * half, u[1] * half, v[0] * half, v[1] * half, x + normal[0] * half, lifted + normal[1] * half);
    ctx.beginPath();
    ctx.roundRect(-1, -1, 2, 2, 0.24);
    ctx.fillStyle = `rgb(${colors.face.map((c) => Math.round(Math.min(255, c * light))).join(',')})`;
    ctx.fill();
    ctx.lineWidth = 0.07;
    ctx.strokeStyle = colors.edge;
    ctx.stroke();
    ctx.fillStyle = eye === 1 ? colors.one : colors.pip;
    for (const [a, b] of pips) {
      ctx.beginPath();
      ctx.arc(a, b, eye === 1 ? 0.27 : 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/**
 * 置かれているダイスを描く。濃さは現れた度合い。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {object} options 描くもの
 * @param {Readonly<import('./trialPlace.js').TrialPlace>} options.place 置き方
 * @param {Readonly<import('./diceMotion.js').ActiveDice>} options.motion ダイスの様子
 * @param {'check' | 'fight'} options.kind 判定か戦闘か（戦闘は後ろの半分が相手の色）
 * @returns {void}
 */
export function drawDice(ctx, { place: { zone, spots, die }, motion: { dice, rise }, kind }) {
  ctx.save();
  ctx.globalAlpha = rise;
  dice.forEach((state, i) => {
    const spot = spots[i];
    if (!spot) return;
    drawDie(ctx, {
      x: state.u === null ? spot.x : zone.x + zone.width * state.u,
      y: state.v === null ? spot.y : zone.y + zone.height * state.v,
      half: die / 2,
      die: state,
      colors: kind === 'fight' && i >= dice.length / 2 ? COLORS.foe : COLORS.own,
    });
  });
  ctx.restore();
}
