/**
 * @file 出し入れしている指（1本だけ）の位置と、その動きを持つ。
 */

import { feel } from '../core/feel.js';

/** 本数の上限を超えた指が入る割合の上限（これに近づくほど重くなる） */
const REFUSED_DEPTH = 0.3;

/**
 * 出し入れしている指の状態。
 * @typedef {object} ActiveSlide
 * @property {number} page 指を挟むページ（挟んであるページ）の番号
 * @property {number} out 抜けている度合い。0（挟まった位置）〜1（すっかり外）
 * @property {number} dx 触れた所に合わせるための、横のずれ（px）
 */

/**
 * 出し入れの状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js（step と、動きを終わらせる所）だけで、描画は active を読むだけとする。
 * 本の状態（挟んだ指）には触れない。挟む・抜くは input/ が離した瞬間に決め、ここは残りの動きだけを続ける。
 * 操作は描画を呼ばない。描き直しは呼び出し側が依頼する。
 * travel は out の 0 と 1 の間の長さ（px。view/bookPose.js の fingerTravel で求める）。
 * @typedef {object} FingerSlide
 * @property {Readonly<ActiveSlide> | null} active いまの写し（読み取り専用。出し入れしていなければ null）
 * @property {(start: { page: number, travel: number, dx: number, refused: boolean }) => void} enter 外から入れ始める
 * @property {(start: { page: number, travel: number }) => void} pull 挟まった位置から抜き始める
 * @property {(distance: number) => void} drag 指を、操作の向きに動いた距離の所へ置く
 * @property {(to: 0 | 1) => void} settle 0 か 1 へ向けて動き始める
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 動きをその場で行き先にする（何かを終わらせたら true）
 * @property {() => boolean} reset 動かさずに、すぐなくす（出し入れしていたら true）
 */

/**
 * 指の出し入れの状態を作る。
 * @returns {FingerSlide} 出し入れしていない状態
 */
export function createFingerSlide() {
  /** @type {ActiveSlide | null} 出し入れしている指 */
  let slide = null;
  /** 操作に使う値（slide があるときだけ意味を持つ） */
  let grip = { travel: 0, entering: false, refused: false };
  /** @type {{ out: number, dx: number, to: 0 | 1, elapsed: number } | null} 進んでいる動き（out と dx は動き始めの値） */
  let motion = null;

  /**
   * 出し入れを始める。前の指が残っていれば、置き換える。
   * @param {ActiveSlide} state 始める指の状態
   * @param {{ travel: number, entering: boolean, refused: boolean }} how 操作に使う値
   * @returns {void}
   */
  function begin(state, how) {
    slide = state;
    grip = how;
    motion = null;
  }

  /**
   * 動きの行き先に着いた状態にする。着いた指は、出し入れしていない状態になる。
   * @returns {void}
   */
  function arrive() {
    slide = null;
    motion = null;
  }

  return {
    /**
     * 出し入れしている指の、いまの写し。
     * @returns {Readonly<ActiveSlide> | null} 出し入れしていなければ null
     */
    get active() {
      return slide === null ? null : Object.freeze({ ...slide });
    },

    /**
     * すっかり外（out が 1）から、入れ始める。
     * @param {object} start 始め方
     * @param {number} start.page 挟もうとするページの番号
     * @param {number} start.travel out の 0 と 1 の間の長さ（px）
     * @param {number} start.dx 触れた所に合わせる横のずれ（px）
     * @param {boolean} start.refused 本数の上限で挟めない指なら true（浅くしか入らない）
     * @returns {void}
     */
    enter({ page, travel, dx, refused }) {
      begin({ page, out: 1, dx }, { travel, entering: true, refused });
    },

    /**
     * 挟まった位置（out が 0）から、抜き始める。
     * @param {object} start 始め方
     * @param {number} start.page 指を挟んであるページの番号
     * @param {number} start.travel out の 0 と 1 の間の長さ（px）
     * @returns {void}
     */
    pull({ page, travel }) {
      begin({ page, out: 0, dx: 0 }, { travel, entering: false, refused: false });
    },

    /**
     * 指を、操作の向き（入れるときは上、抜くときは下）に動いた距離の所へ置く。
     * 挟めない指は、入る割合が REFUSED_DEPTH に近づくほど重くなり、それより深く入らない。
     * 出し入れしていないときと、settle で動き始めたあとは何もしない。
     * @param {number} distance 始めた所からの距離（px。0 未満は 0 とみなす）
     * @returns {void}
     */
    drag(distance) {
      if (slide === null || motion !== null) return;
      const moved = Math.max(0, distance) / grip.travel;
      if (!grip.entering) {
        slide.out = Math.min(1, moved);
        return;
      }
      const depth = grip.refused
        ? REFUSED_DEPTH * (1 - Math.exp(-moved / REFUSED_DEPTH))
        : Math.min(1, moved);
      slide.out = 1 - depth;
    },

    /**
     * いまの位置から、out を to へ、dx を 0 へ動かし始める。着くと、出し入れしていない状態になる。
     * 出し入れしていなければ何もしない。
     * @param {0 | 1} to 行き先（0 は挟まった位置、1 はすっかり外）
     * @returns {void}
     */
    settle(to) {
      if (slide === null) return;
      if (slide.out === to && slide.dx === 0) {
        arrive();
        return;
      }
      motion = { out: slide.out, dx: slide.dx, to, elapsed: 0 };
    },

    /**
     * 動きを進める。どの位置から始めても feel.fingerTime 秒で、なめらかに動いて行き先に着く。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。行き先に着いたときと、動いていない間は false
     */
    advance(dt) {
      if (motion === null) return false;
      motion.elapsed += dt;
      const u = motion.elapsed / feel.fingerTime;
      if (u >= 1) {
        arrive();
        return false;
      }
      const eased = u * u * (3 - 2 * u);
      slide.out = motion.out + (motion.to - motion.out) * eased;
      slide.dx = motion.dx * (1 - eased);
      return true;
    },

    /**
     * 動きの途中なら、その場で行き先にする。
     * @returns {boolean} 動きを終わらせたら true
     */
    finish() {
      if (motion === null) return false;
      arrive();
      return true;
    },

    /**
     * 動かさずに、すぐ出し入れしていない状態にする。
     * @returns {boolean} 出し入れしていたら true
     */
    reset() {
      const sliding = slide !== null;
      arrive();
      return sliding;
    },
  };
}
