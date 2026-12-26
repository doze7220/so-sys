/**
 * @file 絵のかすれの型（模様）を作り、描いた絵をかすれさせる。
 */

import { createRng } from '../core/rng.js';

/*
 * 型は、型の濃い（不透明な）所ほど、絵から削り取る透明度の絵。起動ごとに1回だけ、何回かに分けて作り、
 * 絵ごとに切り出す場所と向きを変えて使い回す。
 */

/** かすれの効き方 */
const FADE = Object.freeze({
  /** この値以下は、欠けきる。from から to までの間で、欠けから残りに変わる。両方を大きくすると、よく欠ける */
  from: 0.3,
  /** この値以上は、すべて残る */
  to: 0.52,
  /** 大きなむら（刷りの弱い所）の効き */
  blotch: 0.5,
  /** 細かい欠けの効き */
  speck: 0.62,
  /** 残った線を濃くするために重ねる濃さ */
  darker: 0.22,
});

/** 型の1辺（画素） */
const TILE_SIZE = 1024;
/** 1回の仕事で作る型の行数 */
const TILE_ROWS = 64;
/** 型の乱数の種 */
const TILE_SEED = 99;
/** 細かい欠けの模様の、横と縦の細かさ */
const SPECK_STEP = Object.freeze({ x: 0.55, y: 0.22 });
/** 大きなむらの模様の細かさ */
const BLOTCH_STEP = 0.035;
/** 雑音の格子の1辺（2の累乗） */
const LATTICE = 256;
/** 絵の seed に足して、切り出す場所と向きの種にする数 */
const CUT_SEED_OFFSET = 501;
/** 型のうち、1枚の絵に使う範囲の1辺の割合 */
const CUT_RATIO = 0.96;

/** @type {HTMLCanvasElement | null} 型。作り始めるまでは null */
let tile = null;
/** 型の作り終えた行数 */
let tileRows = 0;
/** @type {((x: number, y: number) => number) | null} 型を作る間だけ持つ模様 */
let pattern = null;

/**
 * 0以上1未満の、なめらかに変わる雑音を重ねた模様を作る。
 * @returns {(x: number, y: number) => number} 位置の模様の値を返す関数
 */
function createPattern() {
  const random = createRng(TILE_SEED);
  const lattice = new Float32Array(LATTICE * LATTICE);
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = random();
  /**
   * 格子の点の値（端は回り込む）。
   * @param {number} i 横の番号（整数）
   * @param {number} j 縦の番号（整数）
   * @returns {number} 0以上1未満の値
   */
  const at = (i, j) => lattice[(i & (LATTICE - 1)) + (j & (LATTICE - 1)) * LATTICE];
  /**
   * 格子の値をなめらかにつないだ雑音。
   * @param {number} x 横の位置
   * @param {number} y 縦の位置
   * @returns {number} 0以上1未満の値
   */
  const valueNoise = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const a = x - xi;
    const b = y - yi;
    const u = a * a * (3 - 2 * a);
    const v = b * b * (3 - 2 * b);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v)
      + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
  return (x, y) => valueNoise(x, y) * 0.55
    + valueNoise(x * 2.1 + 9, y * 2.1 + 5) * 0.3
    + valueNoise(x * 4.3 + 3, y * 4.3 + 8) * 0.15;
}

/**
 * 型ができているかを答える。
 * @returns {boolean} できていれば true
 */
export function fadeTileReady() {
  return tileRows >= TILE_SIZE;
}

/**
 * 型を、TILE_ROWS 行だけ作り進める。できていれば何もしない。
 * @returns {void}
 */
export function workFadeTile() {
  if (fadeTileReady()) return;
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = TILE_SIZE;
    tile.height = TILE_SIZE;
    pattern = createPattern();
  }
  const ctx = tile.getContext('2d');
  const rows = Math.min(TILE_ROWS, TILE_SIZE - tileRows);
  const image = ctx.createImageData(TILE_SIZE, rows);
  let alpha = 3;
  for (let row = tileRows; row < tileRows + rows; row += 1) {
    for (let column = 0; column < TILE_SIZE; column += 1, alpha += 4) {
      const level = pattern(column * SPECK_STEP.x, row * SPECK_STEP.y) * FADE.speck
        + pattern(column * BLOTCH_STEP, row * BLOTCH_STEP) * FADE.blotch;
      const t = Math.min(1, Math.max(0, (level - FADE.from) / (FADE.to - FADE.from)));
      image.data[alpha] = 255 * (1 - t * t * (3 - 2 * t));
    }
  }
  ctx.putImageData(image, 0, tileRows);
  tileRows += rows;
  if (fadeTileReady()) pattern = null;
}

/**
 * 透明な地に絵だけを描いた正方形のキャンバスを、かすれさせる。型で削ったあと、残った線を少し濃くする。
 * 削る場所と向きは seed で決まり、キャンバスの大きさによらない。型ができてから（fadeTileReady）呼ぶ。
 * @param {HTMLCanvasElement} canvas 絵を描いたキャンバス（幅と高さが同じ）
 * @param {number} seed 絵の seed
 * @returns {void}
 */
export function fadePicture(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const side = canvas.width;
  const random = createRng(seed + CUT_SEED_OFFSET);
  const cut = TILE_SIZE * CUT_RATIO;
  const cutX = random() * (TILE_SIZE - cut);
  const cutY = random() * (TILE_SIZE - cut);
  const flipX = random() < 0.5 ? -1 : 1;
  const flipY = random() < 0.5 ? -1 : 1;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.translate(side / 2, side / 2);
  ctx.scale(flipX, flipY);
  ctx.drawImage(tile, cutX, cutY, cut, cut, -side / 2, -side / 2, side, side);
  ctx.restore();

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = FADE.darker;
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
}
