/**
 * @file 戦闘のときのシートの置き方（選択肢への乗り具合、ずらした量、揺れ）を持つ。
 */

import { feel } from '../core/feel.js';

/*
 * シートの出入り（charSheetSlide.js）とは別に持ち、出入りの状態には手を入れない。画面の位置にするのは
 * charSheetPlace.js の charSheetPlace で、ここは度合いと量だけを持つ。
 */

/** 揺れる間に、左右に往復する回数 */
const SHAKE_CYCLES = 3;

/**
 * いつもの所から離れているか、離れようとしているシート。
 * @typedef {object} ActiveCharSheetLay
 * @property {Readonly<import('../book/bookState.js').Page>} page 乗せる項目の文のページ
 * @property {number} amount 乗った度合い（0 がいつもの所、1 が選択肢の上。動きはなめらかにした後の値）
 * @property {0 | 1} goal 行き先
 * @property {number} dx 選択肢の上の決まった位置から、右へずらした量（CSS ピクセル）
 * @property {number} dy 選択肢の上の決まった位置から、下へずらした量（CSS ピクセル）
 * @property {number} sway 揺れで、いま右へ寄っている量（CSS ピクセル）
 */

/**
 * シートの置き方の状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばず、時間も待たない。描き直しは呼び出し側が依頼する。
 * @typedef {object} CharSheetLay
 * @property {Readonly<ActiveCharSheetLay> | null} active いまの写し（いつもの所にあり、行き先もいつもの所なら null）
 * @property {(page: Readonly<import('../book/bookState.js').Page> | null) => void} attend 毎コマ呼び、
 *   選択肢の上に乗せる項目の文のページ（乗せないときは null）を知らせる
 * @property {(dx: number, dy: number) => void} place 指で、決まった位置からずらした所に置く
 * @property {() => void} shake 横に揺らす
 * @property {() => void} recenter 画面の大きさが変わったときに、ずらした量をなくし、行き先に着いた形にする
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => void} reset 動かさずに、すぐいつもの所の状態に戻す
 */

/**
 * 0〜1 の割合を、始まりと終わりがゆるやかな割合にする。
 * @param {number} u 割合
 * @returns {number} なめらかにした割合
 */
function ease(u) {
  return u * u * (3 - 2 * u);
}

/**
 * シートの置き方の状態を作る。
 * @returns {CharSheetLay} いつもの所の状態
 */
export function createCharSheetLay() {
  /** @type {Readonly<import('../book/bookState.js').Page> | null} 乗せる項目の文のページ */
  let page = null;
  let amount = 0;
  /** @type {0 | 1} */
  let goal = 0;
  let dx = 0;
  let dy = 0;
  /** @type {{ from: number, elapsed: number } | null} goal へ進んでいる動き */
  let motion = null;
  /** @type {{ dx: number, dy: number, elapsed: number } | null} ずらした量を 0 へ戻している動き */
  let homing = null;
  /** @type {number | null} 揺れ始めてから経った秒数（揺れていなければ null） */
  let shaking = null;

  /**
   * いつもの所の状態にする。
   * @returns {void}
   */
  function clear() {
    page = null;
    amount = 0;
    goal = 0;
    dx = 0;
    dy = 0;
    motion = null;
    homing = null;
    shaking = null;
  }

  /**
   * 揺れで、いま右へ寄っている量を求める。だんだん小さくなって 0 で終わる。
   * @returns {number} 量（CSS ピクセル）
   */
  function swayNow() {
    if (shaking === null) return 0;
    const u = Math.min(1, shaking / feel.charSheetShakeTime);
    return Math.sin(u * Math.PI * 2 * SHAKE_CYCLES) * (1 - u) * feel.charSheetShake;
  }

  return {
    /**
     * いまの写し。
     * @returns {Readonly<ActiveCharSheetLay> | null} いつもの所にあり、行き先もいつもの所なら null
     */
    get active() {
      if (page === null) return null;
      return Object.freeze({ page, amount, goal, dx, dy, sway: swayNow() });
    },

    /**
     * ページがあれば選択肢の上へ、なければいつもの所へ向かう。戻る間は、ページとずらした量を持ったままにする。
     * 戻る途中に乗せ直すときは、ずらした量も、同じ秒数で 0 へ動かす（紙が飛ばないように）。
     * @param {Readonly<import('../book/bookState.js').Page> | null} next 乗せる項目の文のページ
     * @returns {void}
     */
    attend(next) {
      const to = next === null ? 0 : 1;
      if (next !== null) page = next;
      if (to === goal) return;
      goal = to;
      motion = amount === goal ? null : { from: amount, elapsed: 0 };
      homing = goal === 1 && (dx !== 0 || dy !== 0) ? { dx, dy, elapsed: 0 } : null;
      if (goal === 0 && motion === null) clear();
    },

    /**
     * ずらした所に置く。度合いは、その場で 1 にする。行き先が選択肢の上でなければ何もしない。
     * @param {number} x 決まった位置から右へずらす量（CSS ピクセル）
     * @param {number} y 決まった位置から下へずらす量（CSS ピクセル）
     * @returns {void}
     */
    place(x, y) {
      if (goal !== 1) return;
      amount = 1;
      motion = null;
      homing = null;
      dx = x;
      dy = y;
    },

    /**
     * 揺らし始める。いつもの所にあるときは何もしない。
     * @returns {void}
     */
    shake() {
      if (page !== null) shaking = 0;
    },

    /**
     * ずらした量と揺れをなくし、行き先に着いた形にする。
     * @returns {void}
     */
    recenter() {
      if (goal === 0) {
        clear();
        return;
      }
      amount = 1;
      dx = 0;
      dy = 0;
      motion = null;
      homing = null;
      shaking = null;
    },

    /**
     * 動きを進める。出る動きと戻る動きは、どの度合いから始めても feel.charSheetLayTime 秒で行き先に着く。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true
     */
    advance(dt) {
      if (homing !== null) {
        homing.elapsed += dt;
        const u = Math.min(1, homing.elapsed / feel.charSheetLayTime);
        dx = homing.dx * (1 - ease(u));
        dy = homing.dy * (1 - ease(u));
        if (u >= 1) homing = null;
      }
      if (shaking !== null) {
        shaking += dt;
        if (shaking >= feel.charSheetShakeTime) shaking = null;
      }
      if (motion !== null) {
        motion.elapsed += dt;
        const u = motion.elapsed / feel.charSheetLayTime;
        if (u >= 1) {
          amount = goal;
          motion = null;
          if (goal === 0) clear();
        } else {
          amount = motion.from + (goal - motion.from) * ease(u);
        }
      }
      return motion !== null || homing !== null || shaking !== null;
    },

    reset: clear,
  };
}
