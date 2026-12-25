/**
 * @file 名前を書く入力欄を出し、書き終わりを判断し、書き終えたあとのめくりを始める。
 */

import { feel } from '../core/feel.js';

/** @typedef {import('../book/pageTurn.js').PageTurn} PageTurn */
/** @typedef {import('../book/pageTurn.js').TurnPlan} TurnPlan */
/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/screenView.js').Scene} Scene */

/**
 * 名前を書く操作の口。読者に見せる画面の DOM 要素（入力欄）は、ここだけが出し入れする。
 * 書いた名前は、rename に渡すほかは、どこにも出さない。
 * @typedef {object} NameInput
 * @property {boolean} writing 書いている間は true
 * @property {Readonly<TurnPlan> | null} plan 書き終えたあと、これから自動でめくる紙（なければ null）。
 *   画像を先に作るために使う
 * @property {(scene: Scene, hit: BookHit) => void} start 扉の名前の欄に入力欄を出して、書き始める
 * @property {() => boolean} finish 書いていれば書き終える（書いていたら true）
 * @property {() => void} hurry めくれ始めるのを待っていれば、すぐにめくり始める。ページや配置を外から
 *   変える側は、めくりを終わらせる前に呼ぶ
 * @property {() => void} reset 書いている途中の字を捨て、待つのをやめる（本を置き換える前に呼ぶ）
 */

/**
 * 名前を書く操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {HTMLCanvasElement} options.canvas 画面のキャンバス（左上が画面の左上にあること。入力欄はこの直後に置く）
 * @param {() => PageTurn | null} options.getTurn いまの本のめくりの状態を返す（本がない間は null）
 * @param {() => import('../view/layout.js').Layout} options.getLayout いまの配置
 * @param {(text: string) => number | null} options.rename 書かれた字を持ち主の名前にして本を作り直し、扉を開く。
 *   自動でめくって開くページを返す（名前が変わらなければ null）
 * @param {{ hold: () => void, release: () => void }} options.screenHold 配置の作り直しを待たせる口
 *   （view/screenHold.js）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @param {(seconds: number, action: () => void) => () => void} options.wait 描かずに時間を待つ口
 *   （core/loop.js の wait。取り消す関数を返す）
 * @returns {NameInput} 操作の口
 */
export function createNameInput({
  canvas, getTurn, getLayout, rename, screenHold, requestDraw, wait,
}) {
  /** @type {HTMLInputElement | null} 出している入力欄。書いていなければ null */
  let field = null;
  /** @type {Readonly<TurnPlan> | null} 待ったあとにめくる紙 */
  let plan = null;
  /** @type {(() => void) | null} めくれ始めるのを待っている間の、待つのをやめる関数 */
  let stopWait = null;

  /**
   * タップのあとにブラウザが送る mousedown で、入力欄の焦点が外れないようにする。
   * @param {MouseEvent} event キャンバスの mousedown
   * @returns {void}
   */
  function keepFocus(event) {
    event.preventDefault();
  }

  /**
   * 書いている状態をやめて、入力欄を外す。
   * 外すときに blur が起きるブラウザがあるので、先に書いていないことにしてから外す。
   * @returns {void}
   */
  function removeField() {
    const element = field;
    field = null;
    canvas.removeEventListener('mousedown', keepFocus);
    element.remove();
  }

  /**
   * 待っていれば、待つのをやめて、めくる紙を捨てる。
   * @returns {void}
   */
  function stopWaiting() {
    stopWait?.();
    stopWait = null;
    plan = null;
  }

  /**
   * 書いていれば書き終える。名前が変わったら、feel.nameStay 秒待ってから、最初の項目までめくる。
   * @returns {boolean} 書いていたら true
   */
  function finish() {
    if (field === null) return false;
    const text = field.value;
    removeField();
    screenHold.release();
    // rename は本を置き換えるときに reset を呼ぶので、めくる紙は、そのあとで決める
    const page = rename(text);
    requestDraw();
    if (page !== null) {
      plan = getTurn().planTo(getLayout().mode, page);
      if (plan) stopWait = wait(feel.nameStay, hurry);
    }
    return true;
  }

  /**
   * めくれ始めるのを待っていれば、待つのをやめて、めくり始める。待ち時間がたったときにも呼ぶ。
   * @returns {void}
   */
  function hurry() {
    if (stopWait === null) return;
    const next = plan;
    stopWaiting();
    const turn = getTurn();
    if (turn?.begin(next)) {
      turn.release(true);
      requestDraw();
    }
  }

  /**
   * Enter で書き終える。変換を決める Enter では書き終えない。
   * @param {KeyboardEvent} event 入力欄の keydown
   * @returns {void}
   */
  function pressKey(event) {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    finish();
  }

  /**
   * 焦点がほかへ移ったら書き終える。ウィンドウを切り替えただけ（焦点の要素が入力欄のまま）のときは続ける。
   * @param {FocusEvent} event 入力欄の blur
   * @returns {void}
   */
  function blur(event) {
    if (event.target !== field || document.activeElement === field) return;
    finish();
  }

  return {
    /**
     * 書いている間かどうか。
     * @returns {boolean} 書いていれば true
     */
    get writing() {
      return field !== null;
    },

    /**
     * これから自動でめくる紙。
     * @returns {Readonly<TurnPlan> | null} 待っていなければ null
     */
    get plan() {
      return plan;
    },

    /**
     * 扉の名前の欄に入力欄を出して焦点を移す。最初の値は、いまの名前。端末のキーボードが出るように、
     * 読者の操作の受け取りの中で呼ぶ。書いている間は何もしない。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {BookHit} hit 触れた所にあるもの。nameField は null でないこと
     * @returns {void}
     */
    start(scene, hit) {
      if (field !== null) return;
      const { page, x, y, width, em } = hit.nameField;
      const { ownerLabel, owner } = scene.book.pageAt(page);
      const element = document.createElement('input');
      element.type = 'text';
      element.value = owner;
      element.setAttribute('aria-label', ownerLabel);
      Object.assign(element.style, {
        position: 'fixed',
        left: `${x}px`,
        top: `${y}px`,
        width: `${width}px`,
        margin: '0',
        boxSizing: 'border-box',
        fontSize: `${em}px`,
        // ページの側の user-select: none を打ち消す
        userSelect: 'text',
        webkitUserSelect: 'text',
      });
      element.addEventListener('keydown', pressKey);
      element.addEventListener('blur', blur);
      field = element;
      screenHold.hold();
      canvas.addEventListener('mousedown', keepFocus);
      canvas.after(element);
      element.focus({ preventScroll: true });
      requestDraw();
    },

    finish,
    hurry,

    /**
     * 書いている途中の字を捨てて入力欄を外し、待つのをやめる。描き直しは呼び出し側が頼む。
     * @returns {void}
     */
    reset() {
      stopWaiting();
      if (field === null) return;
      removeField();
      screenHold.release();
    },
  };
}
