/**
 * @file 巻末の一言の見え方（白いまま、間を置く、浮かび上がる途中、出きった）と、その動きを持つ。
 */

import { feel } from '../core/feel.js';

/**
 * 浮かび上がる途中の一言。
 * @typedef {object} RisingEpilogue
 * @property {string} kind 一言の種類
 * @property {number} amount 浮かび上がった度合い（0〜1。一定の速さで進む）
 */

/**
 * 一言の見え方の状態と、その操作の口。
 * 段階は、白（一言なし）、着くのを待つ（pending）、間を置く（waiting）、浮かび上がる（rising）、出きった（full）の5つ。
 * 一言の段階と進み具合は、ここだけが持つ。
 * 動かすのは main.js だけで（input/ は、main.js が渡した revealEpilogue を呼ぶ）、描画は shown と rising を読むだけとする。
 * 操作は描画を呼ばない。時間も待たない。待つことと描き直しは、呼び出し側が受け持つ。
 * 種類の言葉は、受け取った値をそのまま持つ。
 * @typedef {object} EpilogueFade
 * @property {string|null} shown 画像に入れる一言の種類（出きったときだけ種類、ほかは null）
 * @property {Readonly<RisingEpilogue>|null} rising 浮かび上がる途中の写し（途中でなければ null）
 * @property {(kind: string|null) => void} reset 本を作り直したとき。動かさずに出きった状態（kind が null なら白）にする
 * @property {(kind: string|null, renewed: boolean) => boolean} decide 選択肢を選んだとき（変わったら true）
 * @property {(open: boolean) => number|null} arrive 紙が止まっているコマで呼ぶ（待ち始めるなら、その待ちの番号）
 * @property {(ticket: number) => boolean} rise 待ち時間がたったとき（浮かび上がり始めたら true）
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 間を置いている途中と浮かび上がる途中を、すぐ出きらせる（終わらせたら true）
 */

/**
 * 一言の見え方の状態を作る。
 * @returns {EpilogueFade} 白の状態
 */
export function createEpilogueFade() {
  /** @type {'blank' | 'pending' | 'waiting' | 'rising' | 'full'} いまの段階 */
  let stage = 'blank';
  /** @type {string|null} 一言の種類（段階が blank のときだけ null） */
  let kind = null;
  /** @type {number} 浮かび上がった度合い（段階が rising のときだけ意味を持つ） */
  let amount = 0;
  /** @type {number} いちばん新しい待ちの番号 */
  let lastTicket = 0;

  /**
   * 動かさずに、出きった状態（種類がなければ白）にする。
   * @param {string|null} next 一言の種類
   * @returns {void}
   */
  function reset(next) {
    kind = next;
    stage = next === null ? 'blank' : 'full';
  }

  return {
    /**
     * 画像に入れる一言の種類。
     * @returns {string|null} 出きったときだけ種類。ほかは null
     */
    get shown() {
      return stage === 'full' ? kind : null;
    },

    /**
     * 浮かび上がる途中の、いまの写し。
     * @returns {Readonly<RisingEpilogue>|null} 途中でなければ null
     */
    get rising() {
      return stage === 'rising' ? Object.freeze({ kind, amount }) : null;
    },

    reset,

    /**
     * 選んだあとに決まっている一言を受け取る。
     * 種類がなければ白にする。今と同じ種類で、決め直しでなければ何もしない。
     * ほかは、白にして、紙が止まるのを待つ。
     * @param {string|null} next 決まっている一言の種類
     * @param {boolean} renewed 同じ種類でも、もう一度浮かび上がらせるか
     * @returns {boolean} 変わったら true
     */
    decide(next, renewed) {
      if (next === null) {
        const changed = stage !== 'blank';
        reset(null);
        return changed;
      }
      if (next === kind && !renewed) {
        return false;
      }
      kind = next;
      stage = 'pending';
      return true;
    },

    /**
     * 紙が止まったことを受け取る。紙が止まるのを待っているときだけ働く。
     * @param {boolean} open 一言のある巻末の裏が開いているか
     * @returns {number|null} 間を置き始めたら、その待ちの番号（rise に渡す）。ほかは null。
     *   開いていなければ、動かさずに出きった状態にする
     */
    arrive(open) {
      if (stage !== 'pending') {
        return null;
      }
      if (!open) {
        stage = 'full';
        return null;
      }
      stage = 'waiting';
      lastTicket += 1;
      return lastTicket;
    },

    /**
     * 浮かび上がり始める。間を置いていて、番号が同じときだけ働く（古い待ちは、後から効かない）。
     * @param {number} ticket arrive が返した番号
     * @returns {boolean} 始めたら true
     */
    rise(ticket) {
      if (stage !== 'waiting' || ticket !== lastTicket) {
        return false;
      }
      stage = 'rising';
      amount = 0;
      return true;
    },

    /**
     * 浮かび上がる動きを進める。feel.epilogueTime 秒で、一定の速さで出きる。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。出きったときと、浮かび上がる途中でない間は false
     */
    advance(dt) {
      if (stage !== 'rising') {
        return false;
      }
      amount += dt / feel.epilogueTime;
      if (amount >= 1) {
        stage = 'full';
        return false;
      }
      return true;
    },

    /**
     * 間を置いている途中と、浮かび上がる途中を、すぐ出きらせる。
     * 紙が止まるのを待っている間は何もしない（止まってから、間を置いて浮かび上がる）。
     * @returns {boolean} 終わらせたら true
     */
    finish() {
      if (stage !== 'waiting' && stage !== 'rising') {
        return false;
      }
      stage = 'full';
      return true;
    },
  };
}
