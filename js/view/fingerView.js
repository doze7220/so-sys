/**
 * @file 指しおりの指の絵を作って描く。
 */

import { FOOT_ROOM } from './layout.js';
import { createSharpSheet } from './texture.js';

/** 指の絵のまわりに残す、影のための余白（CSS ピクセル） */
const PAD = 12;

/** 輪郭の線の太さ（CSS ピクセル） */
const OUTLINE = 1.3;

/*
 * 指の形の寸法は、指の背の幅の目安 unit の倍率で表す。
 * 絵の座標は、指の先が原点で、u が根元の向き、v が太さの向き（v が負の側が、画面の右で明るい側）。
 */

/** 輪郭が軸から v の負の側へ張り出す幅（unit の倍率） */
const SIDE_LIGHT = 0.56;

/** 輪郭が軸から v の正の側へ張り出す幅（unit の倍率） */
const SIDE_DARK = 0.6;

/** 輪郭の形が崩れないように、胴に持たせる長さの下限（unit の倍率） */
const MIN_BODY = 3.2;

/** 胴の端を、長さより先へ伸ばす分（CSS ピクセル）。根元に輪郭の端が見えないようにする */
const BODY_OVERRUN = 9;

/** 関節のしわ。[u の位置, v の片側の幅]（どちらも unit の倍率） */
const CREASES = [[1.35, 0.3], [1.46, 0.22], [2.95, 0.26], [3.05, 0.18]];

/**
 * 描く指1本。長さと位置は CSS ピクセル。
 * @typedef {object} Finger
 * @property {number} page 挟んだページ
 * @property {number} x 指の中心の横の位置
 * @property {number} width 指の太さ
 * @property {number} length 指の先から根元までの長さ（抜けている度合いによらず一定）
 * @property {number} tipY いまの指の先の縦の位置。根元は tipY + length
 * @property {number} coverY 紙に隠れる境の縦の位置。これより下だけを描く
 * @property {number} alpha 濃さ（0〜1）
 * @property {boolean} above めくっている紙より上に描くなら true
 */

/**
 * 指の輪郭の道を作る。根元の端は閉じない（輪郭の線を引かないため）。
 * @param {CanvasRenderingContext2D} ctx 描く先（指の絵の座標にしておく）
 * @param {number} unit 寸法の基準
 * @param {number} body 胴の長さ
 * @returns {void}
 */
function traceOutline(ctx, unit, body) {
  const end = body + BODY_OVERRUN;
  ctx.beginPath();
  ctx.moveTo(end, -unit * SIDE_LIGHT);
  ctx.bezierCurveTo(body * 0.7, -unit * 0.5, unit * 1.9, -unit * 0.58, unit * 1.35, -unit * 0.5);
  ctx.bezierCurveTo(unit * 0.8, -unit * 0.46, unit * 0.1, -unit * 0.5, 0, 0);
  ctx.bezierCurveTo(unit * 0.1, unit * 0.5, unit * 0.8, unit * 0.5, unit * 1.35, unit * 0.52);
  ctx.bezierCurveTo(unit * 1.9, unit * SIDE_DARK, body * 0.7, unit * 0.54, end, unit * SIDE_DARK);
}

/**
 * 指の絵の座標で、肌・陰・輪郭・関節のしわ・爪を描き、根元を薄くする。
 * @param {CanvasRenderingContext2D} ctx 描く先（指の先が原点、u が根元の向きの座標にしておく）
 * @param {number} width 指の太さ
 * @param {number} length 指の先から根元までの長さ
 * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @returns {void}
 */
function paintFinger(ctx, width, length, dpr) {
  const unit = width / (SIDE_LIGHT + SIDE_DARK);
  const body = Math.max(length, unit * MIN_BODY);

  // 影の長さは座標の倍率を受けないので、dpr を掛ける
  ctx.save();
  ctx.shadowColor = 'rgba(20,8,2,.55)';
  ctx.shadowBlur = 7 * dpr;
  ctx.shadowOffsetY = 4 * dpr;
  traceOutline(ctx, unit, body);
  ctx.fillStyle = '#deb288';
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceOutline(ctx, unit, body);
  ctx.clip();
  const shade = ctx.createLinearGradient(0, -unit * 0.55, 0, unit * 0.6);
  shade.addColorStop(0, 'rgba(255,230,192,.6)');
  shade.addColorStop(0.45, 'rgba(255,220,180,0)');
  shade.addColorStop(1, 'rgba(120,62,28,.58)');
  ctx.fillStyle = shade;
  ctx.fillRect(-2, -unit, body + BODY_OVERRUN + 4, unit * 2);
  ctx.restore();

  traceOutline(ctx, unit, body);
  ctx.strokeStyle = 'rgba(92,50,26,.9)';
  ctx.lineWidth = OUTLINE;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(110,60,32,.6)';
  ctx.lineWidth = 1;
  for (const [at, half] of CREASES) {
    ctx.beginPath();
    ctx.moveTo(unit * at, -unit * half);
    ctx.quadraticCurveTo(unit * at + 3, 0, unit * at, unit * half);
    ctx.stroke();
  }

  // 爪
  ctx.beginPath();
  ctx.ellipse(unit * 0.46, -unit * 0.03, unit * 0.35, unit * 0.29, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f0d2b4';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,.7)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(unit * 0.72, -unit * 0.03, unit * 0.16, 1.9, 4.4);
  ctx.stroke();

  // 根元は FOOT_ROOM の長さで薄くなり、length の所で消える
  const fade = ctx.createLinearGradient(length - FOOT_ROOM, 0, length, 0);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(-PAD, -(width / 2 + PAD), length + PAD, width + PAD * 2);
}

/**
 * 指の絵を1枚作る。先が上を向き、指の先は上の端から PAD の所、中心は横の中央に置く。
 * @param {number} width 指の太さ
 * @param {number} length 指の先から根元までの長さ
 * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @returns {HTMLCanvasElement} 指の絵
 */
function createPicture(width, length, dpr) {
  const { canvas, ctx } = createSharpSheet(width + PAD * 2, length + PAD, dpr);
  const unit = width / (SIDE_LIGHT + SIDE_DARK);
  // 輪郭の線の外側の端が、指の先の位置（coverY で切られる側）からはみ出さないようにする
  ctx.translate(width / 2 + PAD, PAD + OUTLINE / 2);
  ctx.rotate(Math.PI / 2);
  // 輪郭は左右で張り出しが違うので、中心をそろえる
  ctx.translate(0, -(unit * (SIDE_DARK - SIDE_LIGHT)) / 2);
  paintFinger(ctx, width, length - OUTLINE / 2, dpr);
  return canvas;
}

/**
 * 指の絵を描く部品を作る。絵は、太さ・長さ・dpr が変わったときだけ作り直す。
 * @returns {{ draw: (ctx: CanvasRenderingContext2D, finger: Finger, dpr: number) => void }} 指を描く部品
 */
export function createFingerView() {
  /** @type {HTMLCanvasElement | null} 描いておいた指 */
  let picture = null;
  /** picture を作ったときの太さ・長さ・dpr */
  let builtFor = '';

  return {
    /**
     * 指を1本描く。coverY より下だけを描く。ctx の状態は元に戻す。
     * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
     * @param {Finger} finger 描く指
     * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
     * @returns {void}
     */
    draw(ctx, finger, dpr) {
      const { x, width, length, tipY, coverY, alpha } = finger;
      // 絵の下の端は根元。影も含めて、ここより下には何もない
      const shown = tipY + length - coverY;
      if (alpha <= 0 || shown <= 0) return;

      const condition = `${width}x${length}@${dpr}`;
      if (!picture || condition !== builtFor) {
        picture = createPicture(width, length, dpr);
        builtFor = condition;
      }

      const left = x - width / 2 - PAD;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, coverY, width + PAD * 2, shown);
      ctx.clip();
      ctx.globalAlpha *= alpha;
      // 画素数の丸めで絵が伸び縮みしないように、絵の画素数から大きさを戻す
      ctx.drawImage(picture, left, tipY - PAD, picture.width / dpr, picture.height / dpr);
      ctx.restore();
    },
  };
}
