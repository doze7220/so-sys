/**
 * @file ページ1枚分の画像（紙と中身）を作り、枚数を限って使い回す。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { createPageView } from './pageView.js';
import { createSharpSheet } from './texture.js';

/** 持っておく画像の枚数の上限。見開きの今・次・前の6枚と、無地の2枚 */
const MAX_IMAGES = 8;

/**
 * 紙の無地の面に描くページ。
 * @type {Readonly<import('../book/bookState.js').Page>}
 */
const BLANK_PAGE = Object.freeze({ type: PAGE_KIND.BLANK });

/**
 * 画像を作る条件（画面の組み立てに渡す scene をそのまま渡せる）。
 * layout、book、grid、fontLoaded のどれかが変わると、持っている画像をすべて捨てる。
 * nameFontLoaded と writing は扉（TITLE）の画像だけの条件で、変わると扉の画像だけを捨てる。
 * @typedef {object} ImageSource
 * @property {import('./layout.js').Layout} layout 配置
 * @property {import('../book/bookState.js').BookState} book 本の状態（読むだけ。別の本かは参照で見分ける）
 * @property {{ chars: number, lines: number }} grid 字数・行数
 * @property {boolean} fontLoaded 本の書体を読み終えていれば true
 * @property {boolean} nameFontLoaded 名前の書体を読み終えていれば true
 * @property {boolean} writing 名前を書いている間は true
 */

/**
 * ページの画像の置き場を作る。画像の画素数は、ページの大きさに dpr を掛けた数。
 * 画像は、画素の整数の位置へ等倍で置いて使う。
 * 受け取った画像は、あとの呼び出しで捨てられる（幅が 0 になる）ことがあるので、持ち続けずにすぐ描く。
 * @returns {{
 *   get: (source: ImageSource, number: number | null, spineSide: 'left' | 'right') => HTMLCanvasElement,
 *   keep: (source: ImageSource, number: number | null, spineSide: 'left' | 'right') => boolean
 * }} get は画像を返す（なければ作る）。keep は画像があるかを答える（作らない）
 */
export function createPageImages() {
  const pages = createPageView();
  /** @type {Map<string, HTMLCanvasElement>} 持っている画像。最後に使った順（古いものが先頭） */
  const images = new Map();
  /** @type {import('../book/bookState.js').BookState | null} images を作ったときの本 */
  let builtBook = null;
  /** images を作ったときの、本のほかの条件 */
  let builtFor = '';
  /** @type {Set<string>} 持っている画像のうち、扉の画像の鍵 */
  const titleKeys = new Set();
  /** 扉の画像を作ったときの、扉の画像だけの条件 */
  let builtTitleFor = '';

  /**
   * 画像を1枚捨てて、記憶を返す。
   * @param {string} key 画像の鍵
   * @returns {void}
   */
  function discard(key) {
    images.get(key).width = 0;
    images.delete(key);
    titleKeys.delete(key);
  }

  /**
   * 条件が変わっていたら、すべて捨てる。あれば、いちばん最近使ったことにして返す。
   * @param {ImageSource} source 画像を作る条件
   * @param {string} key 画像の鍵
   * @returns {HTMLCanvasElement | undefined} 持っている画像
   */
  function use({ layout, book, grid, fontLoaded, nameFontLoaded, writing }, key) {
    const { pageWidth, pageHeight, dpr, mode } = layout;
    const condition = `${pageWidth}x${pageHeight}@${dpr}:${mode}:${grid.chars}x${grid.lines}:${fontLoaded}`;
    if (book !== builtBook || condition !== builtFor) {
      for (const old of [...images.keys()]) discard(old);
      builtBook = book;
      builtFor = condition;
    }
    const titleCondition = `${nameFontLoaded}:${writing}`;
    if (titleCondition !== builtTitleFor) {
      for (const old of [...titleKeys]) discard(old);
      builtTitleFor = titleCondition;
    }

    const image = images.get(key);
    if (image) {
      images.delete(key);
      images.set(key, image);
    }
    return image;
  }

  /**
   * 画像の鍵。
   * @param {number | null} number ページ番号（無地は null）
   * @param {'left' | 'right'} spineSide 綴じ目の側
   * @returns {string} 鍵
   */
  const keyOf = (number, spineSide) => `${number ?? 'blank'}:${spineSide}`;

  return {
    /**
     * ページの画像を返す。なければ作り、上限を超えた分は、使っていないものから捨てる。
     * @param {ImageSource} source 画像を作る条件
     * @param {number | null} number ページ番号（無地は null）
     * @param {'left' | 'right'} spineSide ページのどちら側が綴じ目か
     * @returns {HTMLCanvasElement} 画像
     */
    get(source, number, spineSide) {
      const key = keyOf(number, spineSide);
      const found = use(source, key);
      if (found) return found;

      const { layout, book, grid, writing } = source;
      const { pageWidth: width, pageHeight: height, dpr } = layout;
      const { canvas, ctx } = createSharpSheet(width, height, dpr);
      const page = number === null ? BLANK_PAGE : book.pageAt(number);
      pages.draw(ctx, {
        slot: { role: 'single', x: 0, y: 0, width, height, spineSide },
        layout,
        page,
        grid,
        writing,
      });
      images.set(key, canvas);
      if (page.type === PAGE_KIND.TITLE) titleKeys.add(key);
      if (images.size > MAX_IMAGES) discard(images.keys().next().value);
      return canvas;
    },

    /**
     * 画像があれば、使ったことにして、捨てられる順を遅らせる。
     * @param {ImageSource} source 画像を作る条件
     * @param {number | null} number ページ番号（無地は null）
     * @param {'left' | 'right'} spineSide ページのどちら側が綴じ目か
     * @returns {boolean} 画像があれば true
     */
    keep(source, number, spineSide) {
      return use(source, keyOf(number, spineSide)) !== undefined;
    },
  };
}
