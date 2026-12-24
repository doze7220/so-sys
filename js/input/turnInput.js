/**
 * @file 指とマウスの操作を受け取り、紙をめくる操作に訳す。
 */

import { feel } from '../core/feel.js';
import { isOnPage } from '../view/layout.js';
import { gripLength, pullProgress, pullRatio, releaseSpeed, releaseTurns } from './pullMath.js';

/** @typedef {import('../book/pageTurn.js').PageTurn} PageTurn */
/** @typedef {import('../view/layout.js').Layout} Layout */

/**
 * 引いている紙と、引き具合を求めるための値。
 * @typedef {object} Pull
 * @property {PageTurn} turn 引いている紙を持つめくりの状態
 * @property {'spread' | 'single'} mode 紙の見せ方
 * @property {number} direction 進むとき +1、戻るとき -1
 * @property {number} grip gripLength の値（px）
 */

/**
 * いま使っている指（マウスを含む）。離すまで持つ。
 * @typedef {object} Finger
 * @property {number} id pointerId
 * @property {boolean} ignored 離すまで無視するなら true
 * @property {Layout} layout 触れたときの配置
 * @property {number} x0 触れた所の横の位置（px）
 * @property {number} y0 触れた所の縦の位置（px）
 * @property {Array<{ time: number, x: number }>} points 指が通った点（時刻はイベントの timeStamp）
 * @property {Pull | null} pull 引き始めるまでは null
 */

/**
 * キャンバスの上の指とマウスで、紙を1枚ずつめくれるようにする。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {HTMLCanvasElement} options.canvas 操作を受けるキャンバス
 * @param {() => Layout} options.getLayout いまの配置を返す
 * @param {() => PageTurn | null} options.getTurn いまの本のめくりの状態を返す（本がない間は null）
 * @param {() => void} options.requestDraw 描き直しを頼む（紙かページが変わったときだけ呼ぶ）
 * @returns {{ cancel: () => void }} cancel は、いまの指を離すまで無視する。
 *   画面の大きさが変わるときと、この操作のほかでページが動くときは、呼ぶ側が先に cancel を呼び、
 *   続けて PageTurn の finish を呼ぶ（cancel は紙を動かさない）
 */
export function attachTurnInput({ canvas, getLayout, getTurn, requestDraw }) {
  /** @type {Finger | null} */
  let finger = null;

  /**
   * ドラッグとみなす距離を超えた指で、紙を引き始める。引けないときは、その指を離すまで無視する。
   * @param {Finger} active いまの指
   * @param {number} dx 触れた所から横に動いた距離（px）
   * @param {number} dy 触れた所から縦に動いた距離（px）
   * @returns {void}
   */
  function startPull(active, dx, dy) {
    const { layout, x0 } = active;
    const { mode, spineX, pageWidth } = layout;
    const direction = dx > 0 ? 1 : -1;
    // 見開きは、左の紙は右へ（進む）、右の紙は左へ（戻る）だけ引ける
    const reversed = mode === 'spread' && direction !== (x0 < spineX ? 1 : -1);
    const turn = getTurn();
    const vertical = Math.abs(dy) >= Math.abs(dx);
    const plan = vertical || reversed || !turn ? null : turn.plan(mode, direction);
    if (!plan || !turn.begin(plan)) {
      active.ignored = true;
      return;
    }
    const grip = gripLength({ mode, direction, x: x0, spineX, pageWidth });
    active.pull = { turn, mode, direction, grip };
  }

  /**
   * 指を使い終える。引いていれば手を離して、紙を倒し始める。
   * @param {(pull: Pull) => boolean} decide 引いている紙を、めくり終わる側へ倒すなら true を返す
   * @returns {void}
   */
  function end(decide) {
    const { ignored, pull } = finger;
    finger = null;
    // 描き直しを頼まないと倒れる動きが進まず、紙が途中で止まる
    if (!ignored && pull && pull.turn.release(decide(pull))) requestDraw();
  }

  /**
   * いまの指のイベントかどうか。
   * @param {PointerEvent} event イベント
   * @returns {boolean} いまの指なら true
   */
  function isCurrent(event) {
    return finger !== null && finger.id === event.pointerId;
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (finger !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const turn = getTurn();
    if (turn && turn.finish()) requestDraw();
    canvas.setPointerCapture(event.pointerId);

    const layout = getLayout();
    const { offsetX: x, offsetY: y } = event;
    finger = {
      id: event.pointerId,
      ignored: !turn || !isOnPage(layout, x, y),
      layout,
      x0: x,
      y0: y,
      points: [{ time: event.timeStamp, x }],
      pull: null,
    };
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!isCurrent(event) || finger.ignored) return;

    const x = event.offsetX;
    finger.points.push({ time: event.timeStamp, x });
    if (!finger.pull) {
      const dx = x - finger.x0;
      const dy = event.offsetY - finger.y0;
      if (Math.hypot(dx, dy) <= feel.dragStart) return;
      startPull(finger, dx, dy);
      if (!finger.pull) return;
    }

    const { turn, mode, direction, grip } = finger.pull;
    const ratio = pullRatio(mode, direction * (x - finger.x0), grip);
    if (turn.pull(pullProgress(mode, direction, ratio))) requestDraw();
  });

  canvas.addEventListener('pointerup', (event) => {
    if (!isCurrent(event)) return;

    const { points, x0 } = finger;
    end(({ mode, direction, grip }) => {
      /**
       * 指が通った点を、めくる向きに動いた距離に直す。
       * @param {{ time: number, x: number }} point 指が通った点
       * @returns {import('./pullMath.js').PullSample} 時刻と距離
       */
      const toSample = ({ time, x }) => ({ time, travel: direction * (x - x0) });
      const release = toSample({ time: event.timeStamp, x: event.offsetX });
      const speed = releaseSpeed(points.map(toSample), release);
      return releaseTurns(speed, pullRatio(mode, release.travel, grip));
    });
  });

  /**
   * 指を離さずに操作が打ち切られたときは、引いている紙を元へ戻す。
   * @param {PointerEvent} event イベント
   * @returns {void}
   */
  function abort(event) {
    if (isCurrent(event)) end(() => false);
  }

  canvas.addEventListener('pointercancel', abort);
  canvas.addEventListener('lostpointercapture', abort);

  return {
    /**
     * いまの指を、離すまで無視する。指を使っていなければ何もしない。
     * @returns {void}
     */
    cancel() {
      if (finger !== null) finger.ignored = true;
    },
  };
}
