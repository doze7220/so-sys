/**
 * @file 放したダイスが止まる場所と、壁で跳ね返ってそこへ着くまでの道のり（位置、高さ、向き）を求める（純粋な計算）。
 */

import { feel } from '../core/feel.js';
import { faceUp, multiply } from './dieShape.js';
import { DIE_JITTER } from './trialPlace.js';

/*
 * このファイルは乱数を作らない。引数の random から引く。同じ引数と同じ乱数なら、同じ道のりになる。
 * 出る目は引数で受け取り、向きは、止まったときにその目が上になる向きから逆に求めるので、動きで目は変わらない。
 * 長さの単位は CSS ピクセル。
 */

/** ダイスの見える大きさ（一辺に対する割合。trialPlace.js の置き方の見込みと同じ値）。壁はこの半分だけ内側 */
const DIE_SEEN = Object.freeze({ width: 1.4, height: 1.75 });

/** これより遅く放したら、向きと速さを乱数で決める（px/秒） */
const SLOW_SPEED = 120;

/** 遅く放したときの、向きの幅（ラジアン。左右の向きを中心に、この半分まで）と、横と縦の速さ（px/秒） */
const SLOW_SPREAD = 0.8;
const SLOW_VELOCITY = Object.freeze({ x: 700, y: 420 });

/** 転がる距離の、放した速さに対する割合と、feel.diceFar に対する下限と上限 */
const FAR_PER_SPEED = 0.55;
const FAR_RANGE = Object.freeze({ min: 0.6, max: 1.5 });

/** 壁で折り返した先を、止まる場所の候補にする枚数（縦横とも、前後にこの枚数） */
const FOLDS = 5;

/** 候補を選ぶときの、向きの違いと距離の違いの重み */
const AIM_WEIGHT = 1.6;
const FAR_WEIGHT = 1.3;

/** 跳ねる回数と、跳ねる間隔のかたより（小さいほど、終わりの間隔が詰まる） */
const HOPS = 3.5;
const HOP_SKEW = 0.72;

/** 進み具合がこれを超えたら、高さを 0 へ寄せる */
const LANDING = 0.93;

/** 放した所のずれを、進み具合のこの逆数までで消す */
const GATHER_RATE = 7;

/** 転がる回数。一辺のこの倍の距離につき4分の1回転とし、少し減らす */
const SPIN_PITCH = 2.1;
const SPIN_RATE = 0.95;

/** 止まったときに、上を向いたままひねる角度の幅（ラジアン。0 を中心に、この半分まで） */
const TURN_RANGE = 1.2;

/**
 * ダイス1個の道のり。
 * @typedef {object} DiePath
 * @property {{ x: number, y: number }} start 壁の中へ収めた、道のりの始まり
 * @property {{ x: number, y: number }} offset 放した所の、始まりからのずれ
 * @property {{ x: number, y: number }} delta 壁で折り返す前の、止まる場所までの向きと長さ
 * @property {number[]} axis 転がる回転の軸
 * @property {number} spin 転がる間の、4分の1回転の数
 * @property {number[]} rotation 止まったときの向き
 */

/**
 * 1回の振りの道のり。
 * @typedef {object} ThrowPlan
 * @property {import('./trialPlace.js').Rect} box ダイスの中心が跳ね返る壁
 * @property {DiePath[]} paths ダイスごとの道のり
 */

/**
 * ある軸のまわりの回転を作る。
 * @param {number[]} axis 長さ 1 の軸
 * @param {number} angle ラジアン
 * @returns {number[]} 回転（dieShape.js の形）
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

/**
 * まっすぐ進んだ位置を、2つの壁の間で折り返した位置にする。
 * @param {number} value まっすぐ進んだ位置
 * @param {number} from 手前の壁
 * @param {number} length 壁の間の長さ
 * @returns {number} 折り返した位置
 */
function fold(value, from, length) {
  if (length <= 0) return from;
  const t = (((value - from) % (2 * length)) + 2 * length) % (2 * length);
  return from + (t > length ? 2 * length - t : t);
}

/**
 * 放した向きと速さを決める。遅ければ、乱数で決める。
 * @param {{ x: number, y: number }} velocity 放したときの速さ（px/秒）
 * @param {() => number} random 乱数
 * @returns {{ x: number, y: number }} 転がす速さ
 */
function thrown(velocity, random) {
  if (Math.hypot(velocity.x, velocity.y) >= SLOW_SPEED) return velocity;
  const angle = (random() - 0.5) * SLOW_SPREAD + (random() < 0.5 ? Math.PI : 0);
  return { x: Math.cos(angle) * SLOW_VELOCITY.x, y: Math.sin(angle) * SLOW_VELOCITY.y };
}

/**
 * 止まる場所と、壁で折り返した先の候補のうち、放した向きと転がる距離に近いものへの向きを求める。
 * @param {import('./trialPlace.js').Rect} box 壁
 * @param {{ x: number, y: number }} start 始まり
 * @param {{ x: number, y: number }} end 止まる場所
 * @param {number} direction 放した向き（ラジアン）
 * @param {number} far 転がる距離
 * @returns {{ x: number, y: number }} 始まりから候補まで
 */
function aim(box, start, end, direction, far) {
  let best = null;
  for (let kx = -FOLDS; kx <= FOLDS; kx += 1) {
    for (let ky = -FOLDS; ky <= FOLDS; ky += 1) {
      const inX = end.x - box.x;
      const inY = end.y - box.y;
      const x = box.x + kx * box.width + (kx % 2 ? box.width - inX : inX) - start.x;
      const y = box.y + ky * box.height + (ky % 2 ? box.height - inY : inY) - start.y;
      let turned = Math.abs(Math.atan2(y, x) - direction);
      if (turned > Math.PI) turned = Math.PI * 2 - turned;
      const cost = turned * AIM_WEIGHT + (Math.abs(Math.hypot(x, y) - far) / far) * FAR_WEIGHT;
      if (!best || cost < best.cost) best = { cost, x, y };
    }
  }
  return { x: best.x, y: best.y };
}

/**
 * 放したときに、ダイスごとの止まる場所と道のりを決める。
 * 止まる場所は、置く所から DIE_JITTER の範囲でずらした所。
 * @param {object} options 指定
 * @param {ReadonlyArray<{ x: number, y: number }>} options.starts 放したときのダイスの中心
 * @param {ReadonlyArray<{ x: number, y: number }>} options.spots ダイスを置く所
 * @param {ReadonlyArray<number>} options.eyes 出る目
 * @param {import('./trialPlace.js').Rect} options.zone ダイスの置き場所
 * @param {number} options.die ダイス1個の一辺
 * @param {{ x: number, y: number }} options.velocity 放したときの速さ（px/秒）
 * @param {() => number} options.random 0以上1未満の値を返す乱数
 * @returns {ThrowPlan} 道のり
 */
export function planThrow({ starts, spots, eyes, zone, die, velocity, random }) {
  const { x: vx, y: vy } = thrown(velocity, random);
  const direction = Math.atan2(vy, vx);
  const far = Math.max(feel.diceFar * FAR_RANGE.min,
    Math.min(feel.diceFar * FAR_RANGE.max, Math.hypot(vx, vy) * FAR_PER_SPEED));
  const ends = starts.map((_, i) => ({
    x: spots[i].x + (random() * 2 - 1) * zone.width * DIE_JITTER.x,
    y: spots[i].y + (random() * 2 - 1) * DIE_JITTER.y,
  }));

  // 壁は、止まる場所を必ず中に含める（外にあると、折り返した別の所に止まる）
  const halfWidth = (die * DIE_SEEN.width) / 2;
  const halfHeight = (die * DIE_SEEN.height) / 2;
  const left = Math.min(zone.x + halfWidth, ...ends.map(({ x }) => x));
  const right = Math.max(zone.x + zone.width - halfWidth, ...ends.map(({ x }) => x));
  const top = Math.min(zone.y + halfHeight, ...ends.map(({ y }) => y));
  const bottom = Math.max(zone.y + zone.height - halfHeight, ...ends.map(({ y }) => y));
  const box = { x: left, y: top, width: right - left, height: bottom - top };

  const paths = starts.map((from, i) => {
    const start = {
      x: Math.max(left, Math.min(right, from.x)),
      y: Math.max(top, Math.min(bottom, from.y)),
    };
    const delta = aim(box, start, ends[i], direction, far);
    const length = Math.hypot(delta.x, delta.y);
    return {
      start,
      offset: { x: from.x - start.x, y: from.y - start.y },
      delta,
      axis: length > 0 ? [-delta.y / length, delta.x / length, 0] : [1, 0, 0],
      spin: Math.round(length / (die * SPIN_PITCH)) * SPIN_RATE,
      rotation: faceUp(eyes[i], (random() - 0.5) * TURN_RANGE),
    };
  });
  return { box, paths };
}

/**
 * 放してから seconds 秒の、ダイス1個の位置、高さ、向きを求める。止まるまでの秒数は、
 * feel.diceTime に、何番目かの分の feel.diceSpread を足した値。
 * @param {ThrowPlan} plan planThrow の値
 * @param {number} index 何番目のダイスか
 * @param {number} seconds 放してからの秒数（Infinity なら止まった形）
 * @returns {{ x: number, y: number, height: number, rotation: number[], done: boolean }} done は止まっていれば true
 */
export function pathAt({ box, paths }, index, seconds) {
  const { start, offset, delta, axis, spin, rotation } = paths[index];
  const u = Math.min(1, seconds / (feel.diceTime + (index / paths.length) * feel.diceSpread));
  const eased = 1 - (1 - u) ** feel.diceEase;
  const rest = 1 - eased;
  const scatter = Math.max(0, 1 - u * GATHER_RATE);
  let height = Math.abs(Math.cos(u ** HOP_SKEW * Math.PI * HOPS)) * feel.diceHop * rest ** 1.15;
  if (u > LANDING) height *= (1 - u) / (1 - LANDING);
  return {
    x: fold(start.x + delta.x * eased, box.x, box.width) + offset.x * scatter,
    y: fold(start.y + delta.y * eased, box.y, box.height) + offset.y * scatter,
    height,
    rotation: u < 1 ? multiply(rotationAbout(axis, -rest * spin * Math.PI * 0.5), rotation) : rotation,
    done: u >= 1,
  };
}
