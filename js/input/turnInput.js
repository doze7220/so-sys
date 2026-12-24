/**
 * @file 指とマウスの操作を受け取り、紙をめくる操作に訳す。
 */

import { feel } from '../core/feel.js';
import { hitBook } from '../view/bookHit.js';
import { gripLength, pullPath, pullProgress, pullRatio, releaseSpeed, releaseTurns } from './pullMath.js';

/** @typedef {import('../book/pageTurn.js').PageTurn} PageTurn */
/** @typedef {import('../book/pageTurn.js').TurnPlan} TurnPlan */
/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/layout.js').Layout} Layout */
/** @typedef {import('../view/screenView.js').Scene} Scene */

/**
 * 引いている紙と、引き具合を求めるための値。
 * @typedef {object} Pull
 * @property {PageTurn} turn 引いている紙を持つめくりの状態
 * @property {import('./pullMath.js').PullPath} path 紙の通り道
 * @property {number} direction 進むとき +1、戻るとき -1
 * @property {number} grip gripLength の値（px）
 */

/**
 * いま使っている指（マウスを含む）。離すまで持つ。
 * @typedef {object} Finger
 * @property {number} id pointerId
 * @property {boolean} ignored 離すまで無視するなら true
 * @property {Layout} layout 触れたときの配置
 * @property {BookHit | null} hit 触れた所にあるもの（本がなければ null）
 * @property {Readonly<TurnPlan> | null} plan 厚みをつかんで決めた、まだ引き始めていない紙。
 *   触れたときに1回だけ決め、引き始めたとき、指を離したとき、指を無視させたときに null にする
 * @property {number} x0 触れた所の横の位置（px）
 * @property {number} y0 触れた所の縦の位置（px）
 * @property {Array<{ time: number, x: number }>} points 指が通った点（時刻はイベントの timeStamp）
 * @property {Pull | null} pull 引き始めるまでは null
 */

/**
 * キャンバスの上の指とマウスで、紙をめくれるようにする。ページを引くと1枚、本の厚みを引くと
 * つかんだ所までの紙がまとめてめくれる。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {HTMLCanvasElement} options.canvas 操作を受けるキャンバス
 * @param {() => Scene} options.getScene いま画面に描いているものを返す
 * @param {() => PageTurn | null} options.getTurn いまの本のめくりの状態を返す（本がない間は null）
 * @param {() => void} options.requestDraw 描き直しを頼む（紙かページが変わったときだけ呼ぶ）
 * @param {() => void} options.requestPrepare 描かずに画像の準備を頼む（getPlan の値が変わったときに呼ぶ。
 *   引き始めたときは、描き直しが続くので呼ばない）
 * @returns {{ cancel: () => void, getPlan: () => Readonly<TurnPlan> | null }} cancel は、いまの指を離すまで無視する。
 *   画面の大きさが変わるときと、この操作のほかでページが動くときは、呼ぶ側が先に cancel を呼び、
 *   続けて PageTurn の finish を呼ぶ（cancel は紙を動かさない）。getPlan は、指が持っている、
 *   まだ引き始めていない紙を返す
 */
export function attachTurnInput({ canvas, getScene, getTurn, requestDraw, requestPrepare }) {
  /** @type {Finger | null} */
  let finger = null;

  /**
   * 指が持っている、まだ引き始めていない紙を捨てて、前後のページの画像の準備を頼み直す。
   * @param {Finger} active いまの指
   * @returns {void}
   */
  function discardPlan(active) {
    if (active.plan === null) return;
    active.plan = null;
    requestPrepare();
  }

  /**
   * 指を、離すまで無視する。
   * @param {Finger} active いまの指
   * @returns {void}
   */
  function ignore(active) {
    active.ignored = true;
    discardPlan(active);
  }

  /**
   * ドラッグとみなす距離を超えた指で、紙を引き始める。引けないときは、その指を離すまで無視する。
   * @param {Finger} active いまの指
   * @param {number} dx 触れた所から横に動いた距離（px）
   * @param {number} dy 触れた所から縦に動いた距離（px）
   * @returns {void}
   */
  function startPull(active, dx, dy) {
    const { layout, x0, hit } = active;
    const { mode, pageWidth } = layout;
    const { spineX, shiftDistance } = hit;
    const direction = dx > 0 ? 1 : -1;
    const fromStack = active.plan !== null;
    // 厚みは、つかんだ紙が進む向きへだけ引ける。
    // 見開きのページは、左の紙は右へ（進む）、右の紙は左へ（戻る）だけ引ける
    let reversed = false;
    if (fromStack) {
      reversed = direction !== active.plan.direction;
    } else if (mode === 'spread') {
      reversed = direction !== (x0 < spineX ? 1 : -1);
    }
    const turn = getTurn();
    const vertical = Math.abs(dy) >= Math.abs(dx);
    let plan = null;
    if (!vertical && !reversed && turn) {
      plan = active.plan ?? turn.plan(mode, direction);
    }
    if (!plan || !turn.begin(plan)) {
      ignore(active);
      return;
    }
    active.plan = null;
    const path = pullPath({ mode, direction, fromStack });
    const grip = gripLength({ path, x: x0, spineX, pageWidth, shiftDistance });
    active.pull = { turn, path, direction, grip };
  }

  /**
   * 指を使い終える。引いていれば手を離して、紙を倒し始める。
   * @param {(pull: Pull) => boolean} decide 引いている紙を、めくり終わる側へ倒すなら true を返す
   * @returns {void}
   */
  function end(decide) {
    const { ignored, pull } = finger;
    discardPlan(finger);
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

    const scene = getScene();
    const { layout } = scene;
    const { offsetX: x, offsetY: y } = event;
    const hit = turn ? hitBook(scene, x, y) : null;
    // 狙いのずれは呼ぶたびに変わるので、厚みの上の紙は、ここで1回だけ決める。
    // 左の厚みは進む紙、右の厚みは戻る紙
    const plan = hit?.kind === 'stack'
      ? turn.plan(layout.mode, hit.side === 'left' ? 1 : -1, hit.grabbed)
      : null;
    finger = {
      id: event.pointerId,
      ignored: !plan && hit?.kind !== 'page',
      layout,
      hit,
      plan,
      x0: x,
      y0: y,
      points: [{ time: event.timeStamp, x }],
      pull: null,
    };
    if (plan) requestPrepare();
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

    const { turn, path, direction, grip } = finger.pull;
    const ratio = pullRatio(path, direction * (x - finger.x0), grip);
    if (turn.pull(pullProgress(path, direction, ratio))) requestDraw();
  });

  canvas.addEventListener('pointerup', (event) => {
    if (!isCurrent(event)) return;

    const { points, x0 } = finger;
    end(({ path, direction, grip }) => {
      /**
       * 指が通った点を、めくる向きに動いた距離に直す。
       * @param {{ time: number, x: number }} point 指が通った点
       * @returns {import('./pullMath.js').PullSample} 時刻と距離
       */
      const toSample = ({ time, x }) => ({ time, travel: direction * (x - x0) });
      const release = toSample({ time: event.timeStamp, x: event.offsetX });
      const speed = releaseSpeed(points.map(toSample), release);
      return releaseTurns(speed, pullRatio(path, release.travel, grip));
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
      if (finger !== null) ignore(finger);
    },

    /**
     * 指が持っている、まだ引き始めていない紙。画像を先に作るために使う。
     * @returns {Readonly<TurnPlan> | null} 指がないとき、無視しているとき、引き始めたあとは null
     */
    getPlan() {
      return finger?.plan ?? null;
    },
  };
}
