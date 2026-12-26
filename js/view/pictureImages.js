/**
 * @file 加工の済んだ絵を、枚数を限って使い回し、加工を小さな仕事に分けて進める。
 */

import { fadePicture, fadeTileReady, workFadeTile } from './pictureFade.js';
import { drawPicture } from './pictureStrokes.js';
import { createSharpSheet } from './texture.js';

/** 画像の1辺は、絵の大きさの何倍か（はみ出す線が入る分）。画像は、この倍の大きさで絵の中心に置く */
export const PICTURE_BOX = 1.3;

/** 画像の1辺の上限（画素）。かすれの型と同じ細かさ。1枚 約4.2MB */
const MAX_SIDE = 1024;

/** 持っておく画像の枚数の上限 */
const MAX_IMAGES = 3;

/**
 * 加工の済んだ絵1枚。
 * @typedef {object} Entry
 * @property {import('../data/pictureFormat.js').Picture} picture 元の絵（参照で見分ける）
 * @property {number} side 画像の1辺（画素）
 * @property {HTMLCanvasElement} canvas 画像
 */

/**
 * 絵の大きさに対する、画像の1辺。
 * @param {number} size 絵の大きさ（座標の 100 に当たる画素数）
 * @returns {number} 1辺の画素数
 */
function sideOf(size) {
  return Math.max(1, Math.min(MAX_SIDE, Math.round(size * PICTURE_BOX)));
}

/**
 * 画像の記憶を返す。
 * @param {Entry} entry 捨てる画像
 * @returns {void}
 */
function discard({ canvas }) {
  canvas.width = 0;
}

/**
 * 絵を描いて、かすれさせる。型ができてから呼ぶ。
 * @param {import('../data/pictureFormat.js').Picture} picture 絵
 * @param {number} side 画像の1辺（画素）
 * @returns {Entry} 加工の済んだ絵
 */
function build(picture, side) {
  const { canvas, ctx } = createSharpSheet(side, side, 1);
  drawPicture(ctx, picture, side / 2, side / 2, side / PICTURE_BOX);
  fadePicture(canvas, picture.seed);
  return { picture, side, canvas };
}

/**
 * 加工の済んだ絵の置き場を作る。size は、絵の大きさ（座標の 100 に当たる画素数）で、画像の1辺は
 * その PICTURE_BOX 倍（上限 MAX_SIDE。上限で抑えた画像は、置くときに引き伸ばす）。
 * 同じ絵と同じ1辺なら、同じ画像を使い回す。get で受け取った画像は、あとの work や release で
 * 捨てられる（幅が 0 になる）ので、持ち続けずにすぐ描く。
 * 小さい絵のための加工は、work の keep を false にして進め、使い終えたら release を呼ぶ。
 * こうした画像は別に1枚だけ持ち、持っておく MAX_IMAGES 枚を押し出さない。
 * @returns {{
 *   ready: (picture: import('../data/pictureFormat.js').Picture, size: number) => boolean,
 *   work: (picture: import('../data/pictureFormat.js').Picture, size: number, keep?: boolean) => boolean,
 *   get: (picture: import('../data/pictureFormat.js').Picture, size: number) => HTMLCanvasElement | null,
 *   release: (picture: import('../data/pictureFormat.js').Picture, size: number) => void
 * }} ready は加工が済んでいるか、work は仕事を1つ進める、get は済んだ画像、release は残さない画像を捨てる
 */
export function createPictureImages() {
  /** @type {Entry[]} 持っておく画像。最後に使った順（古いものが先頭） */
  const kept = [];
  /** @type {Entry | null} 使い終えたら残さない画像 */
  let passing = null;

  /**
   * 絵と1辺が同じかを調べる。
   * @param {Entry | null} entry 調べる画像
   * @param {import('../data/pictureFormat.js').Picture} picture 絵
   * @param {number} side 画像の1辺
   * @returns {boolean} 同じなら true
   */
  const matches = (entry, picture, side) => entry !== null && entry.picture === picture && entry.side === side;

  /**
   * 持っておく画像に加え、上限を超えた分は古いものから捨てる。
   * @param {Entry} entry 加える画像
   * @returns {void}
   */
  function store(entry) {
    kept.push(entry);
    if (kept.length > MAX_IMAGES) discard(kept.shift());
  }

  /**
   * 済んだ画像を探す。持っておく画像は、最後に使ったことにする。
   * @param {import('../data/pictureFormat.js').Picture} picture 絵
   * @param {number} side 画像の1辺
   * @returns {Entry | null} 見つけた画像
   */
  function find(picture, side) {
    const index = kept.findIndex((entry) => matches(entry, picture, side));
    if (index >= 0) {
      const [entry] = kept.splice(index, 1);
      kept.push(entry);
      return entry;
    }
    return matches(passing, picture, side) ? passing : null;
  }

  return {
    /**
     * 加工が済んでいるかを答える。
     * @param {import('../data/pictureFormat.js').Picture} picture 絵
     * @param {number} size 絵の大きさ
     * @returns {boolean} 済んでいれば true
     */
    ready(picture, size) {
      return find(picture, sideOf(size)) !== null;
    },

    /**
     * 仕事を1つだけ進める。仕事は「型の一部」か「1枚の絵の加工」のどちらか。
     * @param {import('../data/pictureFormat.js').Picture} picture 絵
     * @param {number} size 絵の大きさ
     * @param {boolean} [keep] 使い終えたら残さない画像なら false
     * @returns {boolean} 仕事をしたら true。済んでいて何もしなければ false
     */
    work(picture, size, keep = true) {
      const side = sideOf(size);
      if (find(picture, side) !== null) {
        if (keep && matches(passing, picture, side)) {
          store(passing);
          passing = null;
        }
        return false;
      }
      if (!fadeTileReady()) {
        workFadeTile();
        return true;
      }
      const entry = build(picture, side);
      if (keep) {
        store(entry);
      } else {
        if (passing !== null) discard(passing);
        passing = entry;
      }
      return true;
    },

    /**
     * 加工の済んだ画像を返す。
     * @param {import('../data/pictureFormat.js').Picture} picture 絵
     * @param {number} size 絵の大きさ
     * @returns {HTMLCanvasElement | null} 画像。済んでいなければ null
     */
    get(picture, size) {
      return find(picture, sideOf(size))?.canvas ?? null;
    },

    /**
     * 残さないと決めて加工した画像を捨てる。持っておく画像は捨てない。
     * @param {import('../data/pictureFormat.js').Picture} picture 絵
     * @param {number} size 絵の大きさ
     * @returns {void}
     */
    release(picture, size) {
      if (!matches(passing, picture, sideOf(size))) return;
      discard(passing);
      passing = null;
    },
  };
}
