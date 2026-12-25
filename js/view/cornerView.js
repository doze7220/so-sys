/**
 * @file ページの角（シワ、欠けの陰と縁の線、折り返した三角）を描く。
 */

import { creaseLines, cutShape, flapShape } from './cornerShape.js';

/** 陰と影の色（赤・緑・青） */
const SHADE_RGB = '30,18,8';

/** シワの暗い線の色 */
const CREASE_COLOR = 'rgba(96,64,32,.38)';

/** シワの暗い線に添える、明るい線の色 */
const CREASE_LIGHT = 'rgba(255,248,224,.55)';

/** 線の太さ（角の1辺に対する割合）。1画素より細くはしない */
const LINE_RATIO = 0.035;

/** 欠けの縁の線の色 */
const CUT_EDGE_COLOR = 'rgba(86,56,28,.7)';

/** 欠けの陰の濃さ（縁の側と、角の先の側） */
const CUT_SHADE = Object.freeze({ edge: 0.34, tip: 0.14 });

/** 折り返した三角の、紙の裏の色 */
const FLAP_COLOR = '#e4d1a8';

/** 折り返した三角の、折り目の側の陰の濃さ */
const FLAP_SHADE = 0.26;

/** 折り返した三角の輪郭の色 */
const FLAP_EDGE_COLOR = 'rgba(86,56,28,.65)';

/** 折り返した三角が下に落とす影の濃さ */
const FLAP_SHADOW = 0.45;

/** 折り返した三角の影を、内側と下へずらす量（角の1辺に対する割合） */
const FLAP_SHADOW_OFFSET = 0.07;

/** 折り返した三角の影のぼかし（角の1辺に対する割合） */
const FLAP_SHADOW_BLUR = 0.14;

/**
 * 角の上の位置を、画面の画素の位置に直す。d はページの外の端からの距離、v は上の端からの距離（どちらも画素）。
 * @typedef {(d: number, v: number) => [number, number]} CornerToScreen
 */

/**
 * 点を順に結んだ線を、いまのパスに足す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {CornerToScreen} toScreen 画面の位置に直す関数
 * @param {import('./cornerShape.js').CornerPoint[]} points 角の上の点
 * @returns {void}
 */
function trace(ctx, toScreen, points) {
  points.forEach(([d, v], i) => {
    const [x, y] = toScreen(d, v);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
}

/**
 * 2点の間の、陰のグラデーションを作る。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {CornerToScreen} toScreen 画面の位置に直す関数
 * @param {import('./cornerShape.js').CornerPoint} from 始まりの点
 * @param {import('./cornerShape.js').CornerPoint} to 終わりの点
 * @param {number} fromAlpha 始まりの濃さ
 * @param {number} toAlpha 終わりの濃さ
 * @returns {CanvasGradient} グラデーション
 */
function shadeBetween(ctx, toScreen, from, to, fromAlpha, toAlpha) {
  const gradient = ctx.createLinearGradient(...toScreen(...from), ...toScreen(...to));
  gradient.addColorStop(0, `rgba(${SHADE_RGB},${fromAlpha})`);
  gradient.addColorStop(1, `rgba(${SHADE_RGB},${toAlpha})`);
  return gradient;
}

/**
 * シワを描く。欠けた所には描かない（下の紙にシワはない）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./cornerPlace.js').PoseCorner} corner 角の見え方
 * @param {CornerToScreen} toScreen 画面の位置に直す関数
 * @param {number} size 角の1辺（画素）
 * @returns {void}
 */
function drawCreases(ctx, { paper, amount }, toScreen, size) {
  const width = Math.max(1, size * LINE_RATIO);
  const lines = creaseLines(paper, size);

  ctx.save();
  if (amount > 0) {
    // 角の正方形から欠けの形を除いた範囲で切り抜く
    ctx.beginPath();
    trace(ctx, toScreen, [[0, 0], [size, 0], [size, size], [0, size]]);
    ctx.closePath();
    trace(ctx, toScreen, cutShape(size, amount));
    ctx.closePath();
    ctx.clip('evenodd');
  }
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  // 明るい線を下へずらして先に描き、紙の起伏に見せる
  for (const [color, shift] of [[CREASE_LIGHT, width], [CREASE_COLOR, 0]]) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const line of lines) {
      trace(ctx, (d, v) => toScreen(d, v + shift), line);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 欠けの陰と、縁の線を描く。欠けからのぞく下の紙は、そのページの絵の角に陰を重ねたもの。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} amount 折れた度合い（0 より大きい）
 * @param {CornerToScreen} toScreen 画面の位置に直す関数
 * @param {number} size 角の1辺（画素）
 * @returns {void}
 */
function drawCut(ctx, amount, toScreen, size) {
  const shape = cutShape(size, amount);
  const [tip, , inner] = shape;

  ctx.save();
  ctx.fillStyle = shadeBetween(ctx, toScreen, inner, tip, CUT_SHADE.edge, CUT_SHADE.tip);
  ctx.beginPath();
  trace(ctx, toScreen, shape);
  ctx.closePath();
  ctx.fill();

  // 持ち上がり始めは縁がページの端に重なるので、線を少しずつ濃くする
  ctx.globalAlpha *= Math.min(1, amount * 4);
  ctx.strokeStyle = CUT_EDGE_COLOR;
  ctx.lineWidth = Math.max(1, size * LINE_RATIO);
  ctx.beginPath();
  trace(ctx, toScreen, shape.slice(1));
  ctx.stroke();
  ctx.restore();
}

/**
 * 折り返した三角を、下に落ちる影、紙の裏の色、折り目の側の陰、輪郭の順に描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./cornerShape.js').CornerPoint[]} shape 三角の3点（flapShape の結果）
 * @param {CornerToScreen} toScreen 画面の位置に直す関数
 * @param {number} size 角の1辺（画素）
 * @returns {void}
 */
function drawFlap(ctx, shape, toScreen, size) {
  const [top, tip, side] = shape;
  const fold = [(top[0] + side[0]) / 2, (top[1] + side[1]) / 2];
  const [x, y] = toScreen(0, 0);
  const offset = size * FLAP_SHADOW_OFFSET;
  const [shadowX, shadowY] = toScreen(offset, offset);

  ctx.save();
  ctx.beginPath();
  trace(ctx, toScreen, shape);
  ctx.closePath();

  ctx.save();
  // 影のずれは座標の変換が掛からないので、画素で指定する
  ctx.shadowColor = `rgba(${SHADE_RGB},${FLAP_SHADOW})`;
  ctx.shadowOffsetX = shadowX - x;
  ctx.shadowOffsetY = shadowY - y;
  ctx.shadowBlur = size * FLAP_SHADOW_BLUR;
  ctx.fillStyle = FLAP_COLOR;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = shadeBetween(ctx, toScreen, fold, tip, FLAP_SHADE, 0);
  ctx.fill();
  ctx.strokeStyle = FLAP_EDGE_COLOR;
  ctx.lineWidth = Math.max(1, size * LINE_RATIO);
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/**
 * ページの角を1つ描く。ページの絵を描いたあとに呼ぶ。描く順は、シワ、欠けの陰と縁の線、折り返した三角。
 * 寝ているページも浮いている紙も、toScreen を変えるだけで同じ描き方になる。
 * @param {CanvasRenderingContext2D} ctx 描く先（座標の変換は画素の単位）
 * @param {import('./cornerPlace.js').PoseCorner} corner 角の見え方
 * @param {CornerToScreen} toScreen 角の上の位置を、画面の画素の位置に直す関数
 * @param {number} size 角の1辺（画素）
 * @returns {void}
 */
export function drawCorner(ctx, corner, toScreen, size) {
  const { amount, flap, creased } = corner;
  if (creased) drawCreases(ctx, corner, toScreen, size);
  if (amount <= 0) return;
  drawCut(ctx, amount, toScreen, size);
  const shape = flapShape(size, amount, flap);
  if (shape) drawFlap(ctx, shape, toScreen, size);
}
