/**
 * @file 画面の大きさが変わったときに、配置をいつ作り直すかを決める。
 */

import { readScreen } from './layout.js';

/** 書き終えてから、画面の大きさを比べ直すまでに待つ秒数（端末のキーボードが閉じるのを待つ時間） */
const RELEASE_WAIT = 0.6;

/**
 * 配置の作り直しを待たせる口を作る。名前を書く間は、端末のキーボードで画面の大きさが変わるので、
 * 書き始めで hold、書き終えるか書きかけを捨てたときに release を呼ぶ。
 * @param {object} options 指定
 * @param {() => import('./layout.js').Layout} options.getLayout いまの配置（ずらしていないもの）
 * @param {() => void} options.relayout いまの画面の大きさで配置を作り直す
 * @param {(seconds: number, action: () => void) => () => void} options.wait 描かずに時間を待つ口
 *   （core/loop.js の wait）
 * @returns {{ changed: () => void, hold: () => void, release: () => void }} changed は画面の大きさの変化の知らせ
 *   （watchScreen から呼ぶ）。hold と release は、作り直しを止める始まりと終わり
 */
export function createScreenHold({ getLayout, relayout, wait }) {
  /** hold してから release するまで true */
  let held = false;
  /** @type {(() => void) | null} release のあとで待っている間の、取り消す関数 */
  let cancelWait = null;

  /**
   * 画面の大きさか devicePixelRatio か帯の余地が、いまの配置と違えば、配置を作り直す。
   * @returns {void}
   */
  function relayoutIfResized() {
    if (differs()) relayout();
  }

  /**
   * 画面の大きさか devicePixelRatio か帯の余地が、いまの配置と違うかどうか。
   * @returns {boolean} 違えば true
   */
  function differs() {
    const screen = readScreen();
    const layout = getLayout();
    return screen.width !== layout.width || screen.height !== layout.height || screen.dpr !== layout.dpr
      || screen.safeBottom !== layout.safeBottom || screen.safeRight !== layout.safeRight;
  }

  return {
    /**
     * 画面の大きさが変わった知らせを受ける。止めている間と、release のあとで待っている間は、何もしない。
     * ほかは、大きさが配置と違うときだけ作り直す。
     * @returns {void}
     */
    changed() {
      if (held || cancelWait) return;
      relayoutIfResized();
    },

    /**
     * 作り直しを止める。release のあとで待っていれば、取り消す。
     * @returns {void}
     */
    hold() {
      cancelWait?.();
      cancelWait = null;
      held = true;
    },

    /**
     * 止めるのを終える。大きさが配置と違えば、RELEASE_WAIT 秒待って比べ直し、まだ違えば作り直す。
     * 止めていないときは何もしない。
     * @returns {void}
     */
    release() {
      if (!held) return;
      held = false;
      if (!differs()) return;
      cancelWait = wait(RELEASE_WAIT, () => {
        cancelWait = null;
        relayoutIfResized();
      });
    },
  };
}
