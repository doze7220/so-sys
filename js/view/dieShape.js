/**
 * @file ダイス1個の立体の形（回転の 3×3 の行列、目ごとの面の向きと点の位置、目を上に向ける回転）を持つ。
 */

/*
 * 座標は、x が右、y が下、z が見る人の側。行列は行ごとに並べた9個の数。ダイスは、中心から面までを 1 とする。
 */

/**
 * 2つの回転を合わせる（b を掛けたあとに a を掛ける）。
 * @param {ReadonlyArray<number>} a 回転
 * @param {ReadonlyArray<number>} b 回転
 * @returns {number[]} 合わせた回転
 */
export function multiply(a, b) {
  return Array.from({ length: 9 }, (_, at) => {
    const row = Math.floor(at / 3);
    const column = at % 3;
    return a[row * 3] * b[column] + a[row * 3 + 1] * b[3 + column] + a[row * 3 + 2] * b[6 + column];
  });
}

/**
 * ベクトルを回す。
 * @param {ReadonlyArray<number>} matrix 回転
 * @param {ReadonlyArray<number>} vector 3つの数
 * @returns {number[]} 回したベクトル
 */
export function rotate(matrix, [x, y, z]) {
  return [0, 3, 6].map((row) => matrix[row] * x + matrix[row + 1] * y + matrix[row + 2] * z);
}

/**
 * x の軸まわりの回転を作る。
 * @param {number} angle ラジアン
 * @returns {number[]} 回転
 */
export function rotationX(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

/**
 * y の軸まわりの回転を作る。
 * @param {number} angle ラジアン
 * @returns {number[]} 回転
 */
function rotationY(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

/**
 * z の軸（見る向き）まわりの回転を作る。
 * @param {number} angle ラジアン
 * @returns {number[]} 回転
 */
function rotationZ(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/**
 * ある軸のまわりの回転を作る。
 * @param {number[]} axis 長さ 1 の軸
 * @param {number} angle ラジアン
 * @returns {number[]} 回転
 */
export function rotationAbout([x, y, z], angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ];
}

/** 点の位置の目安（面の中心から端までを 1 とする） */
const P = 0.5;

/**
 * 目ごとの面。normal は回す前の面の向き、across と down は面の上の横と縦の向き、pips は点の中心
 * （面の中心から端までを 1 とした、横と縦）。
 * @type {ReadonlyArray<Readonly<{ eye: number, normal: number[], across: number[], down: number[],
 *   pips: number[][] }>>}
 */
export const DIE_SIDES = Object.freeze([
  { eye: 1, normal: [0, 0, 1], across: [1, 0, 0], down: [0, 1, 0], pips: [[0, 0]] },
  { eye: 2, normal: [0, -1, 0], across: [1, 0, 0], down: [0, 0, 1], pips: [[-P, -P], [P, P]] },
  { eye: 3, normal: [1, 0, 0], across: [0, 1, 0], down: [0, 0, 1], pips: [[-P, -P], [0, 0], [P, P]] },
  { eye: 4, normal: [-1, 0, 0], across: [0, 1, 0], down: [0, 0, -1], pips: [[-P, -P], [P, -P], [-P, P], [P, P]] },
  {
    eye: 5, normal: [0, 1, 0], across: [1, 0, 0], down: [0, 0, -1],
    pips: [[-P, -P], [P, -P], [0, 0], [-P, P], [P, P]],
  },
  {
    eye: 6, normal: [0, 0, -1], across: [1, 0, 0], down: [0, -1, 0],
    pips: [[-P, -P], [P, -P], [-P, 0], [P, 0], [-P, P], [P, P]],
  },
].map((side) => Object.freeze(side)));

/** 目ごとの、その面を見る人の側へ向ける回転 */
const UPWARD = Object.freeze({
  1: rotationX(0),
  2: rotationX(-Math.PI / 2),
  3: rotationY(-Math.PI / 2),
  4: rotationY(Math.PI / 2),
  5: rotationX(Math.PI / 2),
  6: rotationX(Math.PI),
});

/**
 * 出た目の面を上にした向きを作る。
 * @param {number} eye 目（1〜6）
 * @param {number} turn 上を向いたまま、ひねる角度（ラジアン）
 * @returns {number[]} 回転
 */
export function faceUp(eye, turn) {
  return multiply(rotationZ(turn), UPWARD[eye]);
}
