/**
 * @file キャラクターシートの出入り（出た度合いと行き先）と、顔を出す動きを持つ。
 */

import { feel } from '../core/feel.js';

/**
 * 出た度合いの行き先。-1 が画面の外、0 がしまった所、1 が出きった所。
 * @typedef {-1 | 0 | 1} CharSheetGoal
 */

/**
 * 画面の外ではないシート。
 * @typedef {object} ActiveCharSheetSlide
 * @property {number} amount 出た度合い（-1 が画面の外、0 がしまった所、1 が出きった所。動きはなめらかにした後の値）
 * @property {number} rise 顔を出している高さ（CSS ピクセル。顔を出していなければ 0）。紙の位置は charSheetPlace が、
 *   出し入れと同じ道筋の上に決める
 * @property {CharSheetGoal} goal 行き先
 */

/**
 * シートの出入りの状態と、その操作の口。
 * 動かすのは操作の受け取り（input/）と main.js だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばず、時間も待たない。描き直しは呼び出し側が依頼する。
 * @typedef {object} CharSheetSlide
 * @property {Readonly<ActiveCharSheetSlide> | null} active いまの写し（すっかり隠れていれば null）
 * @property {(state: { visible: boolean, turnId: number | null }) => void} attend 毎コマ呼び、見えるかどうかと、
 *   めくっている紙の通し番号（めくっていなければ null）を知らせる
 * @property {(amount: number) => void} drag 出た度合いを、指の位置に置く
 * @property {(goal: CharSheetGoal) => void} settle 行き先へ動き始める
 * @property {() => void} nod しまってあるシートに、顔を出させる（出し入れの道筋を少し進んで戻る）
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => void} reset 動かさずに、すぐ画面の外の状態に戻す
 */

/**
 * シートの出入りの状態を作る。
 * @returns {CharSheetSlide} 画面の外の状態
 */
export function createCharSheetSlide() {
  let amount = -1;
  /** @type {CharSheetGoal} */
  let goal = -1;
  /** @type {{ from: number, elapsed: number } | null} goal へ進んでいる動き */
  let motion = null;
  /** @type {number | null} 顔を出し始めてから経った秒数（顔を出していなければ null） */
  let nodding = null;
  /** @type {number | null} 最後に知らされた、めくりの通し番号 */
  let lastTurnId = null;

  /**
   * 顔を出している高さを求める。
   * @returns {number} 高さ（CSS ピクセル）
   */
  function riseNow() {
    if (nodding === null) return 0;
    return Math.sin(Math.PI * Math.min(1, nodding / feel.charSheetNodTime)) * feel.charSheetNod;
  }

  /**
   * 行き先を変えて、いまの度合いから動き始める。同じ行き先へ動いている途中と、着いているときは何もしない。
   * 顔を出す動きは、行き先が変わるとやめる。
   * @param {CharSheetGoal} next 行き先
   * @returns {void}
   */
  function settle(next) {
    if (next === goal && (motion !== null || amount === goal)) return;
    goal = next;
    if (goal !== 0) nodding = null;
    motion = amount === goal ? null : { from: amount, elapsed: 0 };
  }

  return {
    /**
     * いまの写し。
     * @returns {Readonly<ActiveCharSheetSlide> | null} すっかり隠れていれば null
     */
    get active() {
      if (goal === -1 && amount === -1) return null;
      return Object.freeze({ amount, rise: riseNow(), goal });
    },

    /**
     * 見えないときは画面の外へ、見えるようになったらしまった所へ向かう。新しくめくり始めたときに、
     * 行き先が出きった所なら、しまう。同じめくりの途中で引き出したシートは、戻さない。
     * @param {object} state いまの様子
     * @param {boolean} state.visible シートが見える場面なら true
     * @param {number | null} state.turnId めくっている紙の通し番号（めくっていなければ null）
     * @returns {void}
     */
    attend({ visible, turnId }) {
      const turned = turnId !== null && turnId !== lastTurnId;
      if (turned) lastTurnId = turnId;
      if (!visible) settle(-1);
      else if (goal === -1 || (turned && goal === 1)) settle(0);
    },

    /**
     * 指で引いている間の度合いを置く。進んでいる動きと、顔を出す動きはやめる。画面の外へ向かう間は何もしない。
     * @param {number} next 出た度合い（0〜1 の外は丸める）
     * @returns {void}
     */
    drag(next) {
      if (goal === -1) return;
      amount = Math.min(1, Math.max(0, next));
      motion = null;
      nodding = null;
    },

    settle,

    /**
     * 顔を出す動きを始める。行き先がしまった所でなければ何もしない。戻る途中なら、着いてから顔を出す。
     * @returns {void}
     */
    nod() {
      if (goal === 0) nodding = 0;
    },

    /**
     * 動きを進める。出入りは、どの度合いから始めても feel.charSheetTime 秒で、なめらかに動いて行き先に着く。
     * 顔を出す動きは、行き先に着いている間だけ進む（指で引いて離れた所で止まっている間は、待ったまま false）。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true
     */
    advance(dt) {
      if (motion !== null) {
        motion.elapsed += dt;
        const u = motion.elapsed / feel.charSheetTime;
        if (u >= 1) {
          amount = goal;
          motion = null;
        } else {
          amount = motion.from + (goal - motion.from) * u * u * (3 - 2 * u);
        }
      }
      const arrived = motion === null && amount === goal;
      if (arrived && nodding !== null) {
        nodding += dt;
        if (nodding >= feel.charSheetNodTime) nodding = null;
      }
      return motion !== null || (arrived && nodding !== null);
    },

    /**
     * 動かさずに、画面の外の状態に戻し、覚えているめくりの通し番号もなくす。
     * @returns {void}
     */
    reset() {
      amount = -1;
      goal = -1;
      motion = null;
      nodding = null;
      lastTurnId = null;
    },
  };
}
