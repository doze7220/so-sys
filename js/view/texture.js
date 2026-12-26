/**
 * @file 机や紙やページの絵を描くための裏のキャンバスと、ざらつきの模様を作る。
 */

import { createRng } from '../core/rng.js';

/** 裏のキャンバスの解像度の上限（CSS ピクセル1つあたりの画素数） */
const SHEET_MAX_SCALE = 1.5;

/** ざらつきのタイルの1辺（画素） */
const GRAIN_SIZE = 220;

/** ざらつきの乱数の種 */
const GRAIN_SEED = 7;

/** @type {HTMLCanvasElement | null} ざらつきのタイル（大きさや画面で変わらないので、最初の1回だけ作る） */
let grainTile = null;

/**
 * 裏のキャンバス。
 * @typedef {object} Sheet
 * @property {HTMLCanvasElement} canvas 絵を持つキャンバス
 * @property {CanvasRenderingContext2D} ctx CSS ピクセルの座標で描ける描き先
 */

/**
 * 裏のキャンバスを作る。解像度は dpr に合わせ、上限で抑える。
 * @param {number} width 幅（CSS ピクセル）
 * @param {number} height 高さ（CSS ピクセル）
 * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @returns {Sheet} 裏のキャンバス
 */
export function createSheet(width, height, dpr) {
  const scale = Math.min(dpr, SHEET_MAX_SCALE);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / width, canvas.height / height);
  return { canvas, ctx };
}

/**
 * 渡された細かさの裏のキャンバスを作る。createSheet と違い、解像度を上限で抑えない。
 * 画面の細かさを渡すと、絵を画素の整数の位置へ等倍で置けて、画面に直接描いた絵と同じ画素の位置に載る。
 * 小さい絵を作るときは、画面より粗い細かさを渡す。
 * @param {number} width 幅（CSS ピクセル）
 * @param {number} height 高さ（CSS ピクセル）
 * @param {number} dpr CSS ピクセル1つあたりの、裏のキャンバスの画素数
 * @returns {Sheet} 裏のキャンバス
 */
export function createSharpSheet(width, height, dpr) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext('2d');
  // 画面のキャンバスと同じ倍率にする（画素数から求め直すと、文字の位置がわずかにずれうる）
  ctx.scale(dpr, dpr);
  return { canvas, ctx };
}

/**
 * ざらつきのタイルを作る。
 * @returns {HTMLCanvasElement} 茶色の細かい点を、濃さを変えて敷いたタイル
 */
function createGrainTile() {
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_SIZE;
  canvas.height = GRAIN_SIZE;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  const random = createRng(GRAIN_SEED);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const v = random();
    data[i] = 70;
    data[i + 1] = 44;
    data[i + 2] = 20;
    // ところどころに濃い点を混ぜる
    data[i + 3] = v > 0.93 ? 34 : v * 17;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * 範囲にざらつきの模様を重ねる。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} x 範囲の左端
 * @param {number} y 範囲の上端
 * @param {number} width 範囲の幅
 * @param {number} height 範囲の高さ
 * @returns {void}
 */
export function fillGrain(ctx, x, y, width, height) {
  if (!grainTile) grainTile = createGrainTile();
  ctx.save();
  ctx.fillStyle = ctx.createPattern(grainTile, 'repeat');
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}
