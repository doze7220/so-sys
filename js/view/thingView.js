/**
 * @file 浮かんでいるアイテムの絵と、紙に落ちる影を描く。
 */

import { drawPicture } from './pictureStrokes.js';
import { floatingThings } from './thingPlace.js';

/** 絵の画像の一辺の、絵の座標 100 の長さに対する倍率（線の太さと震えが、端で切れないための余白） */
const IMAGE_SPAN = 1.25;
/** 紙に落ちる影の色 */
const SHADOW_COLOR = 'rgba(20,8,2,.45)';
/** 紙に寝ているときの影のぼかし（CSS ピクセル） */
const SHADOW_BLUR = 2;
/** 紙からの高さ1CSS ピクセルあたりの、影のぼかしの増える量 */
const SHADOW_SPREAD = 0.6;
/** 紙に寝ているときの影を下へずらす量（CSS ピクセル） */
const SHADOW_OFFSET = 1;

/**
 * 浮かんでいるアイテムの描画を作る。絵は小さな画像にして使い回す（かすれの加工はしない）。
 * @returns {{
 *   drawFloating: (ctx: CanvasRenderingContext2D, scene: import('./screenView.js').Scene,
 *     pose: Pick<import('./bookPose.js').BookPose, 'layout' | 'places' | 'readSide'>) => void
 * }} drawFloating は、浮かんでいるアイテムを描く
 */
export function createThingView() {
  /** @type {WeakMap<import('../data/pictureFormat.js').Picture, HTMLCanvasElement>} 絵ごとの画像 */
  const images = new WeakMap();

  /**
   * 絵の画像を返す。ないときと、大きさが変わったときだけ作る。
   * @param {import('../data/pictureFormat.js').Picture} picture 絵
   * @param {number} unit 絵の座標 100 の長さ（画面の画素数）
   * @returns {HTMLCanvasElement} 絵の中心が真ん中にある、正方形の画像
   */
  function imageOf(picture, unit) {
    const side = Math.max(1, Math.ceil(unit * IMAGE_SPAN));
    let image = images.get(picture);
    if (image?.width === side) return image;
    image = document.createElement('canvas');
    image.width = side;
    image.height = side;
    drawPicture(image.getContext('2d'), picture, side / 2, side / 2, unit);
    images.set(picture, image);
    return image;
  }

  return {
    /**
     * 浮かんでいるアイテムを、紙に落ちる影と、紙からの高さだけ上へずらした絵で描く。
     * 影は紙の上に残り、高いほど絵から離れて、ぼける。ctx の状態は元に戻し、本の状態は変えない。
     * @param {CanvasRenderingContext2D} ctx 描く先
     * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
     * @param {Pick<import('./bookPose.js').BookPose, 'layout' | 'places' | 'readSide'>} pose 本の各部のいまの位置
     * @returns {void}
     */
    drawFloating(ctx, scene, pose) {
      const found = floatingThings(scene, pose);
      if (found.length === 0) return;
      const { amount, lift } = scene.things;
      const { dpr, scale } = pose.layout;
      const height = Math.max(0, lift * scale);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = amount;
      // 影のぼかしとずれは座標の変換が掛からないため、dpr を掛けて画素で指定する
      ctx.shadowColor = SHADOW_COLOR;
      ctx.shadowBlur = (SHADOW_BLUR + height * SHADOW_SPREAD) * dpr;
      ctx.shadowOffsetY = (SHADOW_OFFSET + height) * dpr;
      for (const { picture, spot } of found) {
        const image = imageOf(picture, spot.size * dpr);
        const side = image.width / dpr;
        ctx.drawImage(image, spot.x - side / 2, spot.y - height - side / 2, side, side);
      }
      ctx.restore();
    },
  };
}
