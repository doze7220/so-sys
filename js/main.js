/**
 * @file エンジンを起動し、各層の部品をつないで、操作の口を返す。
 */

import { createBookState } from './book/bookState.js';
import { createLoop } from './core/loop.js';
import { DEFAULT_GRID_ID, findGrid } from './core/pageSpec.js';
import { loadBook } from './data/bookLoader.js';
import { attachTempControls } from './input/tempControls.js';
import { loadBookFont } from './view/bookFont.js';
import { computeLayout, readScreen, watchScreen } from './view/layout.js';
import { createScreenView } from './view/screenView.js';

/**
 * 起動したエンジンの操作の口。
 * @typedef {object} Engine
 * @property {(bookDir: string) => Promise<void>} openBook 別の本を開く
 * @property {(page: number) => void} goToPage 指定のページへ動く
 * @property {(gridId: string) => void} setGrid 文字の大きさの候補を切り替える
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
  let grid = findGrid(DEFAULT_GRID_ID);
  /** openBook を呼んだ通し番号。読み終えた順ではなく、呼んだ順で採用する本を決める */
  let openCount = 0;

  const screen = createScreenView(canvas);
  const loop = createLoop(() => screen.draw({ layout, book, grid }), onDraw);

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
    book = createBookState(data);
    loop.request();
  }

  watchScreen(() => {
    layout = computeLayout(readScreen());
    loop.request();
  });
  attachTempControls({
    canvas,
    getLayout: () => layout,
    getBook: () => book,
    requestDraw: loop.request,
  });

  loop.request();
  openBook(bookDir);
  loadBookFont().then((loaded) => {
    if (loaded) loop.request();
  });

  return {
    openBook,

    /**
     * いまの本の指定のページへ動く。本を読み込み中のときは何もしない。
     * @param {number} page 移る先のページ番号（範囲の外は本の端に丸める。整数でなければ動かない）
     * @returns {void}
     */
    goToPage(page) {
      if (book && book.goTo(page)) loop.request();
    },

    /**
     * 文字の大きさの候補を切り替える。知らない id では何もしない。
     * @param {string} gridId 候補の id
     * @returns {void}
     */
    setGrid(gridId) {
      const next = findGrid(gridId);
      if (!next) return;
      grid = next;
      loop.request();
    },
  };
}
