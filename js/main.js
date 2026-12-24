/**
 * @file エンジンを起動し、各層の部品をつないで、操作の口を返す。
 */

import { createBookState } from './book/bookState.js';
import { createPageTurn } from './book/pageTurn.js';
import { createLoop } from './core/loop.js';
import { PAGE_GRID } from './core/pageSpec.js';
import { createFreshRng } from './core/rng.js';
import { loadBook } from './data/bookLoader.js';
import { attachTurnInput } from './input/turnInput.js';
import { loadBookFont } from './view/bookFont.js';
import { computeLayout, readScreen, watchScreen } from './view/layout.js';
import { createScreenView } from './view/screenView.js';

/**
 * 起動したエンジンの操作の口。
 * @typedef {object} Engine
 * @property {(bookDir: string) => Promise<void>} openBook 別の本を開く
 * @property {(page: number) => void} goToPage 指定のページへ動く
 * @property {() => void} redraw 描き直しを頼む
 */

/**
 * キャンバスに本を表示する。本を読み込む間は机だけを描く。
 * @param {object} options 起動の指定
 * @param {HTMLCanvasElement} options.canvas 描く先のキャンバス
 * @param {string} options.bookDir 本のフォルダの場所（末尾の '/' はあってもなくてもよい。HTML から見た相対パスでよい）
 * @param {(count: number) => void} [options.onDraw] 1回描き終えるたびに、描いた回数の累計を渡して呼ぶ
 * @returns {Engine} 操作の口
 */
export function startBook({ canvas, bookDir, onDraw }) {
  let layout = computeLayout(readScreen());
  let book = null;
  /** いまの本のめくりの状態。book と組で作り替える（本を読み込む前は null） */
  let turn = null;
  /** openBook を呼んだ通し番号。読み終えた順ではなく、呼んだ順で採用する本を決める */
  let openCount = 0;

  /** 本の書体を読み終えたら true */
  let fontLoaded = false;

  const screen = createScreenView(canvas);

  /**
   * いま画面に描くもの。
   * @returns {Parameters<typeof screen.draw>[0]} 画面の組み立てに渡す値
   */
  const scene = () => ({
    layout, book, turn: turn?.active ?? null, grid: PAGE_GRID, fontLoaded, plan: input.getPlan(),
  });

  const loop = createLoop({
    step: (dt) => turn?.advance(dt) ?? false,
    draw: () => screen.draw(scene()),
    prepare: () => screen.prepare(scene()),
    onDraw,
  });

  const input = attachTurnInput({
    canvas,
    getScene: scene,
    getTurn: () => turn,
    requestDraw: loop.request,
    requestPrepare: loop.prepare,
  });

  /**
   * 指の操作のほかでページや配置が変わる前に、いまの指を無視させ、めくりを終わらせる。
   * @returns {boolean} 紙の動きを終わらせたら true
   */
  function endTurn() {
    input.cancel();
    return turn?.finish() ?? false;
  }

  /**
   * 本を読んで、1ページ目から表示する。読み終えるまでは、いまの表示のままにする。
   * 続けて呼ばれたときは、最後に呼ばれた本だけを採用する。
   * @param {string} dir 本のフォルダの場所
   * @returns {Promise<void>} 読み込みが終わると解決する（読めない本は、ページが1枚もない本になる）
   */
  async function openBook(dir) {
    openCount += 1;
    const serial = openCount;
    const data = await loadBook(dir);
    if (serial !== openCount) return;
    endTurn();
    book = createBookState(data);
    turn = createPageTurn(book, createFreshRng());
    loop.request();
  }

  watchScreen(() => {
    endTurn();
    layout = computeLayout(readScreen());
    loop.request();
  });
  loop.request();
  openBook(bookDir);
  loadBookFont().then((loaded) => {
    if (!loaded) return;
    fontLoaded = true;
    loop.request();
  });

  return {
    openBook,

    /**
     * いまの本の指定のページへ動く。本を読み込み中のときは何もしない。
     * @param {number} page 移る先のページ番号（範囲の外は本の端に丸める。整数でなければ動かない）
     * @returns {void}
     */
    goToPage(page) {
      if (!book) return;
      // finish だけでページや紙が動くことがあるので、両方を呼んでから判断する
      const finished = endTurn();
      const moved = book.goTo(page);
      if (finished || moved) loop.request();
    },

    /**
     * 描き直しを頼む。描画に使う値を、外から変えたあとに呼ぶ。
     * @returns {void}
     */
    redraw() {
      loop.request();
    },
  };
}
