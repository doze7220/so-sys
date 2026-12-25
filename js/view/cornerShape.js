/**
 * @file ページの角の形（欠け、端の欠けの高さ、折り返した三角、シワの線）を求める（描画はしない）。
 */

import { createRng } from '../core/rng.js';

/*
 * 座標は、d がページの外の端からの距離（内側へ向かって正）、v が上の端からの距離（下へ向かって正）。
 * size は角の1辺、amount は折れた度合い（0 が平ら、1 が折れきり）。長さの単位は、size に渡した単位と同じ。
 */

/**
 * 角の上の点 [d, v]。
 * @typedef {[number, number]} CornerPoint
 */

/** シワの形の種類の数 */
const CREASE_KINDS = 4;

/** シワの形を作る乱数の種 */
const CREASE_SEED = 37;

/** 折り目に沿う線を分ける区間の数 */
const CREASE_STEPS = 4;

/** 短いシワの本数 */
const CREASE_SHORTS = 3;

/**
 * シワの線の形を1つ作る。折り目に沿う線1本と、その角の先の側の短い線を数本。長さは角の1辺を 1 とする。
 * 角の三角（d + v が 1 以下）の中に収める（そこには文字がない）。
 * @param {() => number} random 乱数
 * @returns {CornerPoint[][]} 線の並び。先頭が折り目に沿う線
 */
function makeCreases(random) {
  const main = [];
  for (let i = 0; i <= CREASE_STEPS; i++) {
    const rate = i / CREASE_STEPS;
    // 両端はページの端に置き、途中だけを折り目の線から角の先の側へずらす
    const sag = i === 0 || i === CREASE_STEPS ? 0 : random() * 0.05;
    main.push([1 - rate - sag / 2, rate - sag / 2]);
  }

  const shorts = [];
  for (let i = 0; i < CREASE_SHORTS; i++) {
    // 折り目の線に沿う向きの位置と長さ、線からの離れ具合、傾き
    const at = (i + 0.2 + random() * 0.6) / CREASE_SHORTS;
    const half = 0.05 + random() * 0.07;
    const depth = 0.62 + random() * 0.24;
    const tilt = (random() - 0.5) * 0.08;
    const d = (1 - at) * depth;
    const v = at * depth;
    shorts.push([
      [Math.max(0, d + half * depth), Math.max(0, v - half * depth + tilt)],
      [Math.max(0, d - half * depth), Math.max(0, v + half * depth - tilt)],
    ]);
  }
  return [main, ...shorts];
}

/** シワの線の形（紙の番号を種類の数で割った余りで選ぶ）。描くときに乱数を引かないように、ここで1度だけ作る */
const CREASES = (() => {
  const random = createRng(CREASE_SEED);
  return Array.from({ length: CREASE_KINDS }, () => makeCreases(random));
})();

/**
 * 欠けの縁が折れる点の、d と v の値（τ）。
 * @param {number} size 角の1辺
 * @param {number} amount 折れた度合い
 * @returns {number} τ
 */
function notch(size, amount) {
  return size * Math.min(amount, 0.5);
}

/**
 * 外の端から d の所で、輪郭を欠かす高さを求める。欠けの縁は (size, 0)・(τ, τ)・(0, size) を結ぶ折れ線。
 * @param {number} d 外の端からの距離（0 以上）
 * @param {number} size 角の1辺
 * @param {number} amount 折れた度合い
 * @returns {number} 欠けの縁の v（d が size 以上のときと、amount が 0 のときは 0）
 */
export function cutAt(d, size, amount) {
  if (amount <= 0 || d >= size) return 0;
  const tau = notch(size, amount);
  if (d >= tau) return (tau * (size - d)) / (size - tau);
  return size + (tau - size) * (d / tau);
}

/**
 * 端の欠けの高さを求める。端の帯と外の端の線の、上の端を下げる量に使う。
 * cutAt(0) は amount が 0 をわずかに超えただけで size になるので、帯と線には使わず、
 * 0 から size まで続けて変わるこの値を使う（amount が 0 と 0.5 以上では cutAt(0) と同じ）。
 * @param {number} size 角の1辺
 * @param {number} amount 折れた度合い
 * @returns {number} 高さ
 */
export function edgeCut(size, amount) {
  return size * Math.min(1, 2 * Math.max(0, amount));
}

/**
 * 欠けの形を求める。
 * @param {number} size 角の1辺
 * @param {number} amount 折れた度合い
 * @returns {CornerPoint[]} 角の先、上の端、欠けの縁が折れる点、外の端の順の4点。
 *   2番目から4番目を結ぶと欠けの縁になる
 */
export function cutShape(size, amount) {
  const tau = notch(size, amount);
  return [[0, 0], [size, 0], [tau, tau], [0, size]];
}

/**
 * 折り返した三角の形を求める。amount が 1 で、角がちょうど内側へ折り返した形になる。
 * @param {number} size 角の1辺
 * @param {number} amount 折れた度合い
 * @param {boolean} flap 折ったページと同じ面なら true
 * @returns {CornerPoint[] | null} 上の端、三角の先、外の端の順の3点（見えないときは null）
 */
export function flapShape(size, amount, flap) {
  if (!flap || amount <= 0.5) return null;
  const tip = size * amount;
  return [[size, 0], [tip, tip], [0, size]];
}

/**
 * シワの線を求める。
 * @param {number} paper 紙の番号（0 以上の整数）
 * @param {number} size 角の1辺
 * @returns {CornerPoint[][]} 線の並び。先頭が折り目に沿う線
 */
export function creaseLines(paper, size) {
  return CREASES[paper % CREASE_KINDS]
    .map((line) => line.map(([d, v]) => [d * size, v * size]));
}
