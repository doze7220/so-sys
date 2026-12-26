/**
 * @file 絵のデータを、種類の表（core/pictureKind.js）に従って1枚のキャンバスに描く。
 */

import { PICTURE_KIND, PICTURE_KINDS } from '../core/pictureKind.js';
import { createRng } from '../core/rng.js';
import { PICTURE_INK } from './inkColor.js';

/*
 * 線の震えの幅は、座標（絵の大きさ 100）の単位。乱数は座標の単位のまま引き、拡大はキャンバスの変換で行うので、
 * 画面の大きさが変わっても、線の形は変わらない。種類を足す手順は core/pictureKind.js の先頭にある。
 */

/** 折れ線の点の震えの幅 */
const LINE_POINT_SHAKE = 0.9;
/** 折れ線の点の間の曲がりの震えの幅 */
const LINE_BEND_SHAKE = 1.3;
/** 折れ線の2度目のなぞりの、濃さと太さの割合 */
const LINE_SECOND = Object.freeze({ alpha: 0.45, width: 0.7 });
/** なめらかな線の、1度目と2度目のなぞりの震えの幅 */
const CURVE_SHAKE = Object.freeze([0.3, 1]);
/** なめらかな線の2度目のなぞりの、濃さと太さの割合 */
const CURVE_SECOND = Object.freeze({ alpha: 0.4, width: 0.6 });
/** 平行線の、始まりと終わりの端の震えの幅 */
const HATCH_END_SHAKE = Object.freeze([2, 3]);
/** 平行線の右上がりの高さ（範囲の幅と slant に掛ける割合） */
const HATCH_RISE = 0.3;
/** 円・楕円の線を作る点の数 */
const RING_POINTS = 12;
/** 円・楕円の線の点を置く、半径に対する倍率（なめらかな線が内側を通る分を戻す） */
const RING_SWELL = 1.03;
/** 散った点の半径の、下限と、乱数で足す幅 */
const SNOW_RADIUS = Object.freeze({ base: 0.5, spread: 0.5 });

/**
 * 描くときの道具立て。
 * @typedef {object} Brush
 * @property {CanvasRenderingContext2D} ctx 描く先（座標の単位に変換してある）
 * @property {() => number} random 絵の seed の乱数
 * @property {number} alpha 描き始めたときの ctx の濃さ
 */

/**
 * 中心が0の震えを1つ引く。
 * @param {Brush} brush 道具立て
 * @param {number} width 震えの幅
 * @returns {number} -width/2 以上 width/2 未満の値
 */
function jitter({ random }, width) {
  return (random() - 0.5) * width;
}

/**
 * 濃さを設定する。キャンバスは 0〜1 の外の値を無視して前の値を残すので、ここで範囲に収める。
 * @param {Brush} brush 道具立て
 * @param {number} alpha 濃さ
 * @returns {void}
 */
function setAlpha({ ctx, alpha: base }, alpha) {
  ctx.globalAlpha = base * Math.min(1, Math.max(0, alpha));
}

/**
 * いまのパスを線として描く。太さが0以下の線は描かない（キャンバスは、その太さを無視して前の値を使うため）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} width 線の太さ
 * @returns {void}
 */
function strokeWith(ctx, width) {
  if (!(width > 0)) return;
  ctx.lineWidth = width;
  ctx.stroke();
}

/**
 * 線の色と端の形を設定する。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {string} color 線の色
 * @returns {void}
 */
function setLineStyle(ctx, color) {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/**
 * 折れ線を、少しずつ震わせて2度なぞる。
 * @param {Brush} brush 道具立て
 * @param {ReadonlyArray<number>} points 点の並び
 * @param {{width: number, alpha: number, shake: number, color: string}} style 描き方
 * @returns {void}
 */
function drawLine(brush, points, { width, alpha, shake, color }) {
  const { ctx } = brush;
  setLineStyle(ctx, color);
  for (let pass = 0; pass < 2; pass += 1) {
    setAlpha(brush, alpha * (pass ? LINE_SECOND.alpha : 1));
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] + jitter(brush, LINE_POINT_SHAKE * shake);
      const y = points[i + 1] + jitter(brush, LINE_POINT_SHAKE * shake);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        const bendX = (points[i - 2] + x) / 2 + jitter(brush, LINE_BEND_SHAKE * shake);
        const bendY = (points[i - 1] + y) / 2 + jitter(brush, LINE_BEND_SHAKE * shake);
        ctx.quadraticCurveTo(bendX, bendY, x, y);
      }
    }
    strokeWith(ctx, width * (pass ? LINE_SECOND.width : 1));
  }
}

/**
 * 点の並びを通る、なめらかなパスを作る。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {ReadonlyArray<number>} points 点の並び（2点以上）
 * @param {boolean} closed 閉じた形にするなら true
 * @returns {void}
 */
function smoothPath(ctx, points, closed) {
  const count = points.length / 2;
  /**
   * i 番目の点の横の座標（端の外は回り込む）。
   * @param {number} i 点の番号（-count 以上）
   * @returns {number} 横の座標
   */
  const xAt = (i) => points[((i + count) % count) * 2];
  /**
   * i 番目の点の縦の座標（端の外は回り込む）。
   * @param {number} i 点の番号（-count 以上）
   * @returns {number} 縦の座標
   */
  const yAt = (i) => points[((i + count) % count) * 2 + 1];
  ctx.beginPath();
  if (closed) {
    ctx.moveTo((xAt(0) + xAt(-1)) / 2, (yAt(0) + yAt(-1)) / 2);
    for (let i = 0; i < count; i += 1) {
      ctx.quadraticCurveTo(xAt(i), yAt(i), (xAt(i) + xAt(i + 1)) / 2, (yAt(i) + yAt(i + 1)) / 2);
    }
    return;
  }
  ctx.moveTo(points[0], points[1]);
  for (let i = 1; i < count - 1; i += 1) {
    const last = i === count - 2;
    ctx.quadraticCurveTo(
      xAt(i),
      yAt(i),
      last ? xAt(i + 1) : (xAt(i) + xAt(i + 1)) / 2,
      last ? yAt(i + 1) : (yAt(i) + yAt(i + 1)) / 2,
    );
  }
  if (count === 2) ctx.lineTo(points[2], points[3]);
}

/**
 * なめらかな線を、震わせて2度なぞる。
 * @param {Brush} brush 道具立て
 * @param {ReadonlyArray<number>} points 点の並び
 * @param {{width: number, alpha: number, shake: number, color: string, closed: boolean}} style 描き方
 * @returns {void}
 */
function drawCurve(brush, points, { width, alpha, shake, color, closed }) {
  const { ctx } = brush;
  setLineStyle(ctx, color);
  for (let pass = 0; pass < 2; pass += 1) {
    setAlpha(brush, alpha * (pass ? CURVE_SECOND.alpha : 1));
    const amount = CURVE_SHAKE[pass] * shake;
    smoothPath(ctx, points.map((value) => value + jitter(brush, amount)), closed);
    strokeWith(ctx, width * (pass ? CURVE_SECOND.width : 1));
  }
}

/**
 * 種類ごとの描き方。鍵は PICTURE_KIND の値。値は、表の既定の値を補ってある。
 * @type {Readonly<{[kind: string]: (brush: Brush, stroke: object) => void}>}
 */
const PAINTERS = Object.freeze({
  [PICTURE_KIND.LINE]: (brush, stroke) => drawLine(brush, stroke.points, stroke),

  [PICTURE_KIND.CURVE]: (brush, stroke) => drawCurve(brush, stroke.points, stroke),

  [PICTURE_KIND.FILL]: (brush, { points, alpha, smooth, color }) => {
    const { ctx } = brush;
    ctx.fillStyle = color;
    setAlpha(brush, alpha);
    if (smooth) {
      smoothPath(ctx, points, true);
    } else {
      ctx.beginPath();
      ctx.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    }
    ctx.fill();
  },

  [PICTURE_KIND.HATCH]: (brush, stroke) => {
    const { x, y, spanX, spanY, step, slant, shake } = stroke;
    for (let offset = 0; offset < spanY; offset += step) {
      const fromX = x + jitter(brush, HATCH_END_SHAKE[0] * shake);
      const toX = x + spanX + jitter(brush, HATCH_END_SHAKE[1] * shake);
      drawLine(brush, [fromX, y + offset, toX, y + offset - spanX * slant * HATCH_RISE], stroke);
    }
  },

  [PICTURE_KIND.RING]: (brush, stroke) => {
    const { x, y, rx, ry } = stroke;
    const points = [];
    for (let i = 0; i < RING_POINTS; i += 1) {
      const angle = (i / RING_POINTS) * Math.PI * 2;
      points.push(x + Math.cos(angle) * rx * RING_SWELL, y + Math.sin(angle) * ry * RING_SWELL);
    }
    // ring の表に shake はない（震えの倍率は 1）
    drawCurve(brush, points, { ...stroke, shake: 1, closed: true });
  },

  [PICTURE_KIND.DOT]: (brush, { x, y, rx, ry, alpha, color }) => {
    const { ctx } = brush;
    ctx.fillStyle = color;
    setAlpha(brush, alpha);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  },

  [PICTURE_KIND.SNOW]: (brush, { x, y, spanX, spanY, count, alpha, color }) => {
    const { ctx, random } = brush;
    ctx.fillStyle = color;
    setAlpha(brush, alpha);
    for (let i = 0; i < count; i += 1) {
      const cx = x + random() * spanX;
      const cy = y + random() * spanY;
      const rx = SNOW_RADIUS.base + random() * SNOW_RADIUS.spread;
      const ry = SNOW_RADIUS.base + random() * SNOW_RADIUS.spread;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  [PICTURE_KIND.GLOW]: ({ ctx }, { x, y, inner, outer, rx, ry, stops }) => {
    const gradient = ctx.createRadialGradient(x, y, inner, x, y, outer);
    for (const [position, color] of stops) gradient.addColorStop(position, color);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  },
});

/**
 * 省いた値を、種類の表の既定の値で補う。色を省いた線は、絵の墨にする。
 * @param {import('../data/pictureFormat.js').Stroke} stroke 線1本（検査を通ったもの）
 * @returns {object} 値のそろった線
 */
function withDefaults(stroke) {
  const filled = { ...stroke };
  for (const [name, { value }] of Object.entries(PICTURE_KINDS[stroke.kind].optional)) {
    filled[name] ??= name === 'color' ? PICTURE_INK : value;
  }
  return filled;
}

/**
 * 絵を描く。知らない種類の線は飛ばす。線の震えと散った点の位置は絵の seed で決まり、大きさによらない。
 * 1本ごとに ctx の状態を元に戻すので、前の線の描き方は次の線に残らない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('../data/pictureFormat.js').Picture} picture 絵
 * @param {number} x 絵の中心の横の位置
 * @param {number} y 絵の中心の縦の位置
 * @param {number} size 絵の大きさ（座標の 100 に当たる長さ）
 * @returns {void}
 */
export function drawPicture(ctx, picture, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  const brush = { ctx, random: createRng(picture.seed), alpha: ctx.globalAlpha };
  for (const stroke of picture.strokes) {
    if (!Object.hasOwn(PAINTERS, stroke.kind)) continue;
    ctx.save();
    PAINTERS[stroke.kind](brush, withDefaults(stroke));
    ctx.restore();
  }
  ctx.restore();
}
