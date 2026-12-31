/**
 * @file 選択肢の操作（押す・マウスを載せる・選ぶ）を、薄い線の変更、行き先までのめくり、選んだ知らせに訳す。
 */

import { openSheets } from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';
import { hitBook } from '../view/bookHit.js';

/** @typedef {import('../book/bookState.js').BookState} BookState */
/** @typedef {import('../book/pageTurn.js').PageTurn} PageTurn */
/** @typedef {import('../book/pageTurn.js').TurnPlan} TurnPlan */
/** @typedef {import('../view/bookHit.js').ChoiceHit} ChoiceHit */
/** @typedef {import('../view/choiceMark.js').ChoiceMark} ChoiceMark */
/** @typedef {import('../view/screenView.js').Scene} Scene */

/**
 * 選択肢を押している間の、1回の操作の口。release か leave を1回呼んだら、その後は使わない。
 * @typedef {object} ChoiceGrip
 * @property {(moved: number) => void} release ポインタを離した。moved は触れた所から動いた距離（CSS ピクセル）
 * @property {() => void} leave 選ぶのをやめる（引き始めるときと打ち切るときに呼ぶ）。本の状態は変えない
 */

/**
 * 選択肢の操作の口。ポインタのイベントは受けず、turnInput.js と main.js から呼ばれる。
 * @typedef {object} ChoiceInput
 * @property {Readonly<TurnPlan> | null} plan 線を出している選択肢の行き先までの計画（なければ null。
 *   紙が動いている間も null）。画像を先に作るために使う
 * @property {(scene: Scene, choice: ChoiceHit) => ChoiceGrip} hold 選択肢に触れた。呼ぶ側は、紙と本が
 *   止まっている状態で hit を調べて呼ぶ
 * @property {(x: number, y: number) => void} hover 指を置いていないマウスが、その位置にある（タッチでは呼ばない）
 * @property {() => void} leaveHover マウスがキャンバスの外へ出た
 * @property {() => void} refresh 覚えたマウスの位置で調べ直す（紙面を変える動きが止まっている間、毎コマ呼ぶ
 *   （アイテムが浮かんでいる間も）。描き直しは頼まない）
 * @property {() => boolean} reset 線と計画を捨てる（ページや配置を外から変えるときに呼ぶ。線を出していたら true。
 *   描き直しは呼び出し側が頼む）
 * @property {() => ReadonlyArray<Readonly<TurnPlan>>} plans いま開いているページの選択肢の、行き先までの計画
 */

/**
 * 選択肢の操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {() => Scene} options.getScene いま画面に描いているものを返す
 * @param {() => BookState | null} options.getBook いまの本の状態を返す（本がない間は null）
 * @param {() => PageTurn | null} options.getTurn いまの本のめくりの状態を返す（本がない間は null）
 * @param {(to: string) => number | null} options.pageOf 選択肢の行き先のページ番号を返す（行き先がなければ null）
 * @param {(page: number, index: number) => void} options.onChoose 選択肢を選んだときに1回呼ぶ。page は選択肢のある
 *   ページ番号、index はそのページの何番目か。行き先へ移れるときだけ呼び、紙が動くかどうかは問わない
 * @param {ChoiceMark} options.mark 薄い線の状態（ここから出し消しする）
 * @param {() => boolean} options.isPressing キャンバスに指かマウスのボタンを置いていれば true を返す
 * @param {() => void} options.requestDraw 描き直しを頼む（紙かページか線が変わったときに呼ぶ）
 * @param {() => void} options.requestPrepare 描かずに画像の準備を頼む（plan だけが変わったときに呼ぶ）
 * @returns {ChoiceInput} 操作の口
 */
export function createChoiceInput({
  getScene, getBook, getTurn, pageOf, onChoose, mark, isPressing, requestDraw, requestPrepare,
}) {
  /** @type {Readonly<TurnPlan> | null} 線を出している選択肢の行き先までの計画 */
  let plan = null;
  /** @type {{ x: number, y: number } | null} キャンバスの上のマウスの位置（なければ null） */
  let pointer = null;

  /**
   * いまのページから、行き先までの計画を作る。
   * @param {import('../view/layout.js').Layout['mode']} mode 見開きか片面か
   * @param {number | null} page 行き先のページ番号
   * @returns {Readonly<TurnPlan> | null} 行き先がないか、いま開いている所にあれば null
   */
  function planFor(mode, page) {
    return page === null ? null : getTurn()?.planRiffle(mode, page) ?? null;
  }

  /**
   * 線と計画を、指定の選択肢のものにする。同じ選択肢なら何もしない。
   * @param {import('../view/layout.js').Layout['mode']} mode 見開きか片面か
   * @param {ChoiceHit} choice 線を出す選択肢
   * @returns {boolean} 変わったら true
   */
  function point(mode, { page, index, to }) {
    if (!mark.show(page, index)) return false;
    plan = planFor(mode, pageOf(to));
    return true;
  }

  /**
   * 線を消して、計画を捨てる。
   * @returns {boolean} 線を出していたら true
   */
  function clear() {
    plan = null;
    return mark.hide();
  }

  /**
   * 覚えたマウスの位置に合わせて、線と計画を変える。押している間は変えない。
   * 紙が動いている間（覗きで持ち上げた紙が戻る途中を含む）と、本をずらしている間は、線を出さない
   * （紙や本が動いている間に hitBook に尋ねてよいのは 'note' と 'charSheet' かどうかだけ）。
   * 紙の動きを足すときは、ここの moving の条件も合わせる。
   * @returns {boolean} 線が変わったら true
   */
  function follow() {
    if (isPressing()) return false;
    const scene = getScene();
    const moving = Boolean(getTurn()?.active) || scene.shift !== null || scene.peek !== null;
    const hit = pointer && !moving ? hitBook(scene, pointer.x, pointer.y) : null;
    return hit?.choice ? point(scene.layout.mode, hit.choice) : clear();
  }

  /**
   * 選択肢を選ぶ。行き先まで続けてめくる。行き先がいま開いている所にあれば、紙は動かさず、
   * 読んでいるページだけを移す。順は、行き先があるかを調べる、めくりを始める、onChoose を呼ぶ、ページを移す。
   * 行き先がないときと、めくりを始められないときは、何もしない（選んだことにしない）。
   * @param {ChoiceHit} choice 選んだ選択肢
   * @param {Readonly<TurnPlan> | null} next 触れたときに決めた、行き先までの計画
   * @returns {void}
   */
  function choose({ page, index, to }, next) {
    const target = pageOf(to);
    if (target === null) return;
    if (next && !getTurn().riffle(next)) return;
    onChoose(page, index);
    if (next || getBook()?.goTo(target)) requestDraw();
  }

  return {
    /**
     * 線を出している選択肢の行き先までの計画。
     * @returns {Readonly<TurnPlan> | null} なければ null。紙が動いている間も null
     *   （古い計画で、動いている紙の画像の細かさを決めないように）
     */
    get plan() {
      return getTurn()?.active ? null : plan;
    },

    /**
     * 選択肢に触れた。線を出し、行き先を決めて、画像の準備を頼む。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {ChoiceHit} choice 触れた選択肢
     * @returns {ChoiceGrip} この操作の口
     */
    hold(scene, choice) {
      if (point(scene.layout.mode, choice)) {
        requestDraw();
      } else {
        // マウスを載せて線が出ていた選択肢。計画は、触れた今のページと手触りの数字で作り直す
        plan = planFor(scene.layout.mode, pageOf(choice.to));
        requestPrepare();
      }

      return {
        /**
         * 線を消し、動いた距離が feel.dragStart 以下なら選ぶ。押していた時間の上限はない。
         * @param {number} moved 触れた所から動いた距離（px）
         * @returns {void}
         */
        release(moved) {
          const next = plan;
          if (clear()) requestDraw();
          if (moved <= feel.dragStart) choose(choice, next);
        },

        /**
         * 選ぶのをやめる。線を消して、計画を捨てる。
         * @returns {void}
         */
        leave() {
          if (clear()) requestDraw();
        },
      };
    },

    /**
     * マウスの位置を覚えて、線と計画を変える。変わったときだけ描き直しを頼む。
     * @param {number} x 横の位置（CSS ピクセル）
     * @param {number} y 縦の位置（CSS ピクセル）
     * @returns {void}
     */
    hover(x, y) {
      pointer = { x, y };
      if (follow()) requestDraw();
    },

    /**
     * マウスの位置を忘れて、載せて出した線を消す。押して出した線は消さない。
     * @returns {void}
     */
    leaveHover() {
      pointer = null;
      if (follow()) requestDraw();
    },

    /**
     * 覚えたマウスの位置で調べ直す。紙面を変える動きが止まっている間、毎コマ呼ぶ（アイテムが浮かんでいる間も）。
     * 描き直しは頼まない。
     * @returns {void}
     */
    refresh() {
      follow();
    },

    /**
     * 線と計画を捨てる。マウスの位置は残すので、次の refresh で、新しい紙面で調べ直す。
     * @returns {boolean} 線を出していたら true
     */
    reset: clear,

    /**
     * いま開いているページの、選択肢それぞれの行き先までの計画。
     * @returns {ReadonlyArray<Readonly<TurnPlan>>} 本がないとき、閉じているとき、紙が動いているときは空
     */
    plans() {
      const book = getBook();
      const turn = getTurn();
      if (!book || book.closed || !turn || turn.active) return [];
      const { mode } = getScene().layout;
      const turned = book.turned(mode);
      return Object.values(openSheets(mode, book.pageCount, turned, turned).pages)
        .flatMap((page) => book.pageAt(page).choices ?? [])
        .map(({ to }) => planFor(mode, pageOf(to)))
        .filter((each) => each !== null);
    },
  };
}
