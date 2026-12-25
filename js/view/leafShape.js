/**
 * @file 浮いている紙の形（たわみの強さと、帯の境目ごとの表と裏の横の位置と高さ）と、
 * 紙の上の位置に当たる画面の位置を求める。描画はしない。
 */

import { feel } from '../core/feel.js';

/** 計算の誤差を落とすための、画素の位置と長さの丸めの細かさ（1画素を分ける数） */
const PRECISION = 1e6;

/**
 * 帯の境目1本分の形。長さはすべて画素。
 * @typedef {object} LeafStation
 * @property {number} u 紙の上で測った、綴じ目からの距離（画像の画素の整数）
 * @property {number} x 画面での、表の面の綴じ目からの横の位置（左向きが正）
 * @property {number} backX 画面での、裏の面の綴じ目からの横の位置（左向きが正）。紙の厚みの分だけ x からずれる
 * @property {number} height 画面での紙の高さ（ページの縦の中央を基準に広がる）
 * @property {number} angle 紙の傾き（ラジアン。0 は左に寝ていて、π は右に寝ている）
 */

/**
 * 紙の速さと枚数から、たわみの強さを求める。速いほど大きく、枚数が多いほど小さい。
 * 速さの項は 1 未満、枚数の項は 1 以下なので、大きさは feel.curl 未満になる。
 * leafShape は大きさが 2 未満であることを前提にするため、feel.curl の上限は 2 より小さくする。
 * @param {number} speed 紙の速さ（ページの幅/秒。進み具合が増える向きが正）
 * @param {number} sheets 動いている紙の枚数（1以上）
 * @returns {number} たわみ（ラジアン）。符号は speed と同じで、動く向きに外の端が先に進む
 */
export function leafBend(speed, sheets) {
  const size = feel.curl
    * (1 - Math.exp(-Math.abs(speed) / feel.curlSpeed))
    * sheets ** -feel.curlStiffness;
  return Math.sign(speed) * size;
}

/**
 * 浮いている紙の形を求める。
 * progress が 0 と 1 のときは、左か右に寝たページと同じ位置と高さになる。
 * bend の大きさが 2 未満なら、傾きは 0〜π に収まる。
 * 裏の面は、厚み × 綴じ目からの割合 × sin(傾き) だけ、表の面より左にある（綴じ目では厚みがなく、
 * 寝ている紙では表と裏が同じ位置になる）。外の端の backX は、裏が見えるときの端の帯の始まりになる。
 * thickness が width の半分以下で、bend の大きさが 1.9 以下なら、表（x が増える所）と
 * 裏（backX が減る所）が同時に見えることはない。
 * @param {object} leaf 紙
 * @param {number} leaf.progress 進み具合（0〜1）
 * @param {number} leaf.bend たわみ（leafBend の値）
 * @param {number} leaf.width ページの画像の幅（画素）
 * @param {number} leaf.height ページの画像の高さ（画素）
 * @param {number} leaf.count 綴じ目から外の端までを分ける帯の数
 * @param {number} leaf.thickness 外の端での紙の厚み（画素）
 * @returns {LeafStation[]} 綴じ目から外の端の順の、count + 1 本の境目
 */
export function leafShape({ progress, bend, width, height, count, thickness }) {
  const theta = Math.PI * progress;
  // 寝ている紙はたわまない
  const curve = bend * Math.sin(theta);

  /**
   * 紙の上の位置の傾き。bend が正なら、外の端が右へ先に進む。
   * @param {number} s 綴じ目からの割合（0〜1）
   * @returns {number} 傾き（ラジアン）
   */
  const angleAt = (s) => theta + curve * (s - 0.5);

  /**
   * 計算の誤差を落とす（寝た紙が、画素の境目からずれないように）。
   * @param {number} value 位置か長さ（画素）
   * @returns {number} 丸めた値
   */
  const clean = (value) => Math.round(value * PRECISION) / PRECISION;

  const stations = [{ u: 0, x: 0, backX: 0, height, angle: angleAt(0) }];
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
    const x = clean(across * scale);
    const angle = angleAt(u / width);
    stations.push({
      u,
      x,
      backX: clean(x + thickness * (u / width) * Math.sin(angle)),
      height: clean(height * scale),
      angle,
    });
  }
  return stations;
}

/**
 * 紙の上の位置が、画面のどこに当たるかを、帯の境目の間を直線で補って求める。
 * 画面の位置にする式（綴じ目から x か backX だけ左、縦は中央から height の範囲）は、呼ぶ側が当てはめる。
 * @param {LeafStation[]} stations 帯の境目（leafShape の結果。綴じ目から外の端の順）
 * @param {number} u 紙の上で測った、綴じ目からの距離（画像の画素。小数でもよい。紙の外は端に丸める）
 * @returns {LeafStation} その位置の形
 */
export function leafPoint(stations, u) {
  const at = Math.min(stations.at(-1).u, Math.max(0, u));
  const i = Math.max(1, stations.findIndex((station) => station.u >= at));
  const inner = stations[i - 1];
  const outer = stations[i];
  const rate = (at - inner.u) / (outer.u - inner.u);
  /**
   * 前後の境目の間の値を求める。
   * @param {'x' | 'backX' | 'height' | 'angle'} key 項目
   * @returns {number} 補った値
   */
  const mix = (key) => inner[key] + (outer[key] - inner[key]) * rate;
  return { u: at, x: mix('x'), backX: mix('backX'), height: mix('height'), angle: mix('angle') };
}
