/**
 * @file めくっている紙の形（帯の境目ごとの、横の位置と高さ）を求める。描画はしない。
 */

import { feel } from '../core/feel.js';

/** 計算の誤差を落とすための、画素の位置と長さの丸めの細かさ（1画素を分ける数） */
const PRECISION = 1e6;

/**
 * 帯の境目1本分の形。長さはすべて画素。
 * @typedef {object} LeafStation
 * @property {number} u 紙の上で測った、綴じ目からの距離（画像の画素の整数）
 * @property {number} x 画面での、綴じ目からの横の位置（左向きが正）
 * @property {number} height 画面での紙の高さ（ページの縦の中央を基準に広がる）
 * @property {number} angle 紙の傾き（ラジアン。0 は左に寝ていて、π は右に寝ている）
 */

/**
 * めくっている紙の形を求める。
 * progress が 0 と 1 のときは、左か右に寝たページと同じ位置と高さになる。
 * feel.curl が 2 未満なら、傾きは 0〜π に収まる。
 * @param {object} leaf 紙
 * @param {number} leaf.progress 進み具合（0〜1）
 * @param {number} leaf.direction 進むとき +1、戻るとき -1
 * @param {number} leaf.width ページの画像の幅（画素）
 * @param {number} leaf.height ページの画像の高さ（画素）
 * @param {number} leaf.count 綴じ目から外の端までを分ける帯の数
 * @returns {LeafStation[]} 綴じ目から外の端の順の、count + 1 本の境目
 */
export function leafShape({ progress, direction, width, height, count }) {
  const theta = Math.PI * progress;
  const bend = feel.curl * Math.sin(theta);

  /**
   * 紙の上の位置の傾き。指が引く外の端が、先に進む。
   * @param {number} s 綴じ目からの割合（0〜1）
   * @returns {number} 傾き（ラジアン）
   */
  const angleAt = (s) => theta + direction * bend * (s - 0.5);

  /**
   * 計算の誤差を落とす（寝た紙が、画素の境目からずれないように）。
   * @param {number} value 位置か長さ（画素）
   * @returns {number} 丸めた値
   */
  const clean = (value) => Math.round(value * PRECISION) / PRECISION;

  const stations = [{ u: 0, x: 0, height, angle: angleAt(0) }];
  let across = 0;
  let up = 0;
  let previous = 0;
  for (let k = 1; k <= count; k++) {
    const u = Math.round((k * width) / count);
    const middle = angleAt((previous + u) / 2 / width);
    across += (u - previous) * Math.cos(middle);
    up += (u - previous) * Math.sin(middle);
    previous = u;

    // 持ち上がった所ほど、大きく見える
    const scale = 1 + (feel.lift * up) / width;
    stations.push({
      u,
      x: clean(across * scale),
      height: clean(height * scale),
      angle: angleAt(u / width),
    });
  }
  return stations;
}
