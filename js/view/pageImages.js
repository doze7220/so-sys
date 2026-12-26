/**
 * @file ページ1枚分の画像（紙と中身。細かい絵と小さい絵）を作り、枚数を限って使い回す。
 */

import { feel } from '../core/feel.js';
import { PAGE_KIND } from '../core/pageKind.js';
import { FACE } from './itemFace.js';
import { createPageView, pagePicture } from './pageView.js';
import { createPictureImages } from './pictureImages.js';
import { createSharpSheet } from './texture.js';

/** 小さい絵の幅（画素）。細かい絵の幅がこれ以下の画面では、小さい絵も細かい絵と同じ画素数になる */
const SMALL_WIDTH = 360;

/*
 * 持っておく画像の枚数の上限。記憶の量は1画素4バイトで、ページの幅 368px・画素密度 3 の画面の値。
 * - 細かい絵（片面）：1枚 約6.9MB。10枚で約69MB（Pixel 10 Pro XL 相当では、1枚 約9.3MB で約93MB）
 * - 細かい絵（見開き。横持ち）：1枚 約3.5MB。11枚で約38MB
 * - 小さい絵：360 × 508 画素で1枚 約0.73MB。96枚で約70MB（40項目の本の全部では、見開きで左の絵のページも
 *   数えて約82枚・約60MB）
 * このほかに、ページの画像に写す前の加工の済んだ絵を pictureImages が持つ（3枚と、残さない1枚まで。1枚 約4.2MB以下）。
 * さらに、かすれの型そのもの（1024×1024 で約4.2MB）を pictureFade が持ち続ける。
 * 白い紙だけのページ（pageView の isPlainPaper）は、綴じ目の側ごとに1枚の無地を使い回すので、枚数が増えない。
 */

/**
 * 細かい絵の上限。片面は今の2姿（絵だけと、薄い絵と文）、次、前、行き先の2姿、最後に倒れる紙の1枚に、
 * 無地の2枚を足した9枚と、余裕の1枚。代わりの姿の画像は、先に作っておく一覧に入れないので、数えない。
 * 見開きは、今・次・前の左右のページ（左の絵のページと右の文のページ）の6枚と、行き先の左右の2枚と、
 * 最後に倒れる紙のうち行き先に見えない側の1枚に、無地の2枚を足した数が入る。
 */
const MAX_FINE = Object.freeze({ single: 10, spread: 11 });

/** 小さい絵の上限。続けてめくる1回の動きの最大（45回分の紙の、表と裏）が入る数 */
const MAX_SMALL = 96;

/**
 * 持っておける画像の枚数の上限。作る画像の一覧は、この枚数で切る。
 * @param {import('./layout.js').Layout['mode']} mode 見開きか片面か
 * @param {boolean} small 小さい絵なら true
 * @returns {number} 枚数
 */
export function imageLimit(mode, small) {
  return small ? MAX_SMALL : MAX_FINE[mode];
}

/**
 * 紙の無地の面に描くページ。
 * @type {Readonly<import('../book/bookState.js').Page>}
 */
const BLANK_PAGE = Object.freeze({ type: PAGE_KIND.BLANK });

/**
 * 画像を作る条件（画面の組み立てに渡す scene をそのまま渡せる）。
 * layout、book、grid、fontLoaded のどれかが変わると、持っている画像をすべて捨てる。
 * ほかの条件は、ページの種類ごとのもの（KIND_CONDITIONS）で、変わるとその種類の画像だけを捨てる。
 * @typedef {object} ImageSource
 * @property {import('./layout.js').Layout} layout 配置
 * @property {import('../book/bookState.js').BookState} book 本の状態（読むだけ。別の本かは参照で見分ける）
 * @property {{ chars: number, lines: number }} grid 字数・行数
 * @property {boolean} fontLoaded 本の書体を読み終えていれば true
 * @property {boolean} nameFontLoaded 名前の書体を読み終えていれば true
 * @property {boolean} writing 名前を書いている間は true
 * @property {string | null} [epilogue] 巻末のページの画像に入れる一言の種類（EPILOGUE の値）。省くと null と同じ
 */

/**
 * ページの種類ごとの、その種類の画像だけの条件。扉は名前の書体と書いている間かどうか、巻末のページは一言の種類、
 * 項目のページは文を重ねたときの絵の濃さ。
 * 特定の種類のページだけに効く条件を足すときは、KIND_CONDITIONS、ImageSource の型、screenView.js の型 Scene、
 * main.js の scene() に足し、描き方にも使う値なら pageView.js の draw に渡す引数にも足す。
 * @type {Readonly<{[type: string]: (source: ImageSource) => string}>}
 */
const KIND_CONDITIONS = Object.freeze({
  [PAGE_KIND.TITLE]: ({ nameFontLoaded, writing }) => `${nameFontLoaded}:${writing}`,
  [PAGE_KIND.EPILOGUE]: ({ epilogue }) => `${epilogue ?? null}`,
  [PAGE_KIND.ITEM]: () => `${feel.pictureDim}`,
});

/**
 * ページの画像の、CSS ピクセル1つあたりの画素数。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {boolean} small 小さい絵なら true
 * @returns {number} 画素数
 */
function sheetDpr({ pageWidth, dpr }, small) {
  return small ? Math.min(dpr, SMALL_WIDTH / pageWidth) : dpr;
}

/**
 * ページの画像を作る位置にページを置く場所（画像の左上が原点）。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {'left' | 'right'} spineSide ページのどちら側が綴じ目か
 * @returns {import('./layout.js').Slot} 場所
 */
function sheetSlot({ pageWidth: width, pageHeight: height }, spineSide) {
  return { role: 'single', x: 0, y: 0, width, height, spineSide };
}

/**
 * ページの画像に要る、加工の済んだ絵。
 * @param {ImageSource} source 画像を作る条件
 * @param {number | null} number ページ番号（無地は null）
 * @param {boolean} small 小さい絵なら true
 * @param {string} face 項目のページの姿（itemFace.js の FACE の値）
 * @returns {{ picture: import('../data/pictureFormat.js').Picture, size: number } | null}
 *   絵と、pictureImages に渡す大きさ（画像の画素数での、座標の 100 に当たる長さ）。絵のないページは null
 */
function neededPicture({ layout, book }, number, small, face) {
  if (number === null) return null;
  // 絵の位置は綴じ目の側で変わらないので、どちらの側でもよい
  const art = pagePicture(book.pageAt(number), sheetSlot(layout, 'left'), layout.scale, face);
  return art && { picture: art.picture, size: art.place.size * sheetDpr(layout, small) };
}

/**
 * ページの画像の置き場を作る。細かい絵の画素数は、ページの大きさに dpr を掛けた数で、
 * 小さい絵は幅を SMALL_WIDTH に抑えた数。2つは別々に数えて持つ。
 * 画像は、画素の整数の位置へ、細かい絵の画素数の幅と高さを指定して置いて使う（細かい絵は等倍になる）。
 * 受け取った画像は、あとの呼び出しで画像を作ると捨てられる（幅が 0 になる）ことがあるので、持ち続けずにすぐ描く。
 * 絵のあるページの画像は、絵の加工が済んでから作る。まだない画像を get で作る前に drawable で確かめ、
 * false なら work で加工を進める（済んでいないのに作ると、絵のない画像が残ってしまう）。
 * face は項目のページの姿（itemFace.js の FACE の値。省くと PLAIN）で、同じページでも姿ごとに別の画像になる。
 * @returns {{
 *   get: (source: ImageSource, number: number | null, spineSide: 'left' | 'right',
 *     small?: boolean, face?: string) => HTMLCanvasElement,
 *   keep: (source: ImageSource, number: number | null, spineSide: 'left' | 'right',
 *     small?: boolean, face?: string) => boolean,
 *   drawable: (source: ImageSource, number: number | null, small?: boolean, face?: string) => boolean,
 *   work: (source: ImageSource, number: number | null, small?: boolean, face?: string) => void
 * }} get は画像を返す（なければ作る）。keep は画像があるかを答える（作らない）。drawable は画像をすぐ作れるかを答え、
 *   work はそのための仕事を1つ進める
 */
export function createPageImages() {
  const pages = createPageView();
  const pictures = createPictureImages();

  /**
   * 1つの細かさの画像の置き場。
   * @typedef {object} Store
   * @property {Map<string, HTMLCanvasElement>} images 持っている画像。最後に使った順（古いものが先頭）
   * @property {Map<string, string>} kinds 持っている画像のうち、種類ごとの条件がある画像の、鍵とページの種類
   */

  /**
   * 空の置き場を作る。
   * @returns {Store} 置き場
   */
  const createStore = () => ({ images: new Map(), kinds: new Map() });
  const fine = createStore();
  const smalls = createStore();
  /** @type {import('../book/bookState.js').BookState | null} 持っている画像を作ったときの本 */
  let builtBook = null;
  /** 持っている画像を作ったときの、本のほかの条件 */
  let builtFor = '';
  /** @type {Map<string, string>} ページの種類ごとの、その種類の画像を作ったときの条件 */
  const builtKindFor = new Map();

  /**
   * 画像を1枚捨てて、記憶を返す。
   * @param {Store} store 置き場
   * @param {string} key 画像の鍵
   * @returns {void}
   */
  function discard({ images, kinds }, key) {
    images.get(key).width = 0;
    images.delete(key);
    kinds.delete(key);
  }

  /**
   * 条件が変わっていたら、2つの細かさの画像をすべて捨てる。あれば、いちばん最近使ったことにして返す。
   * @param {ImageSource} source 画像を作る条件
   * @param {Store} store 置き場
   * @param {string} key 画像の鍵
   * @returns {HTMLCanvasElement | undefined} 持っている画像
   */
  function use(source, store, key) {
    const { layout, book, grid, fontLoaded } = source;
    const { pageWidth, pageHeight, dpr, mode } = layout;
    const condition = `${pageWidth}x${pageHeight}@${dpr}:${mode}:${grid.chars}x${grid.lines}:${fontLoaded}`;
    if (book !== builtBook || condition !== builtFor) {
      for (const each of [fine, smalls]) {
        for (const old of [...each.images.keys()]) discard(each, old);
      }
      builtBook = book;
      builtFor = condition;
    }
    for (const [type, conditionOf] of Object.entries(KIND_CONDITIONS)) {
      const kindCondition = conditionOf(source);
      if (kindCondition === builtKindFor.get(type)) continue;
      for (const each of [fine, smalls]) {
        for (const [old, kind] of [...each.kinds]) {
          if (kind === type) discard(each, old);
        }
      }
      builtKindFor.set(type, kindCondition);
    }

    const { images } = store;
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
   * @param {string} face 姿
   * @returns {string} 鍵
   */
  const keyOf = (number, spineSide, face) => `${number ?? 'blank'}:${spineSide}:${face}`;

  return {
    /**
     * ページの画像を返す。なければ作り、同じ細かさの上限を超えた分は、使っていないものから捨てる。
     * 絵のあるページの画像がまだないときは、drawable が true のときだけ呼ぶ。
     * @param {ImageSource} source 画像を作る条件
     * @param {number | null} number ページ番号（無地は null）
     * @param {'left' | 'right'} spineSide ページのどちら側が綴じ目か
     * @param {boolean} [small] 小さい絵なら true
     * @param {string} [face] 姿
     * @returns {HTMLCanvasElement} 画像
     */
    get(source, number, spineSide, small = false, face = FACE.PLAIN) {
      const store = small ? smalls : fine;
      const key = keyOf(number, spineSide, face);
      const found = use(source, store, key);
      if (found) return found;

      const { layout, book, grid, writing, epilogue } = source;
      const { pageWidth: width, pageHeight: height, mode } = layout;
      const { canvas, ctx } = createSharpSheet(width, height, sheetDpr(layout, small));
      const page = number === null ? BLANK_PAGE : book.pageAt(number);
      const art = neededPicture(source, number, small, face);
      pages.draw(ctx, {
        slot: sheetSlot(layout, spineSide),
        layout,
        page,
        grid,
        writing,
        epilogue,
        pictureImage: art && pictures.get(art.picture, art.size),
        face,
      });
      // 小さい絵のためだけに加工した絵は、写し終えたら残さない
      if (art && small) pictures.release(art.picture, art.size);
      store.images.set(key, canvas);
      if (Object.hasOwn(KIND_CONDITIONS, page.type)) store.kinds.set(key, page.type);
      if (store.images.size > imageLimit(mode, small)) {
        discard(store, store.images.keys().next().value);
      }
      return canvas;
    },

    /**
     * 画像があれば、使ったことにして、捨てられる順を遅らせる。
     * @param {ImageSource} source 画像を作る条件
     * @param {number | null} number ページ番号（無地は null）
     * @param {'left' | 'right'} spineSide ページのどちら側が綴じ目か
     * @param {boolean} [small] 小さい絵なら true
     * @param {string} [face] 姿
     * @returns {boolean} 画像があれば true
     */
    keep(source, number, spineSide, small = false, face = FACE.PLAIN) {
      return use(source, small ? smalls : fine, keyOf(number, spineSide, face)) !== undefined;
    },

    /**
     * ページの画像を、いますぐ作れるかを答える。画像も絵も作らない。
     * @param {ImageSource} source 画像を作る条件
     * @param {number | null} number ページ番号（無地は null）
     * @param {boolean} [small] 小さい絵なら true
     * @param {string} [face] 姿
     * @returns {boolean} 絵のないページと姿か、絵の加工が済んでいれば true
     */
    drawable(source, number, small = false, face = FACE.PLAIN) {
      const art = neededPicture(source, number, small, face);
      return art === null || pictures.ready(art.picture, art.size);
    },

    /**
     * ページの画像に要る絵の仕事（かすれの型の一部か、絵1枚の加工）を、1つだけ進める。
     * 絵のないページと、加工の済んだページでは何もしない。
     * @param {ImageSource} source 画像を作る条件
     * @param {number | null} number ページ番号（無地は null）
     * @param {boolean} [small] 小さい絵のためなら true
     * @param {string} [face] 姿
     * @returns {void}
     */
    work(source, number, small = false, face = FACE.PLAIN) {
      const art = neededPicture(source, number, small, face);
      if (art) pictures.work(art.picture, art.size, !small);
    },
  };
}
