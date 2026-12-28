/**
 * @file 取られたアイテムが、シートへ動く途中と、持ち物に書き足される途中を持つ。
 */

import { feel } from '../core/feel.js';

/**
 * 動き始めの、アイテムの見えていた位置と大きさ（CSS ピクセル）。
 * @typedef {object} FlightStart
 * @property {number} x 絵の中心の横の位置
 * @property {number} y 絵の中心の縦の位置
 * @property {number} size 絵の座標 100 の長さ
 */

/**
 * シートへ動く途中のアイテム1つ。
 * @typedef {object} ActiveFlight
 * @property {import('../data/pictureFormat.js').Picture} picture 絵
 * @property {FlightStart} from 動き始めの位置と大きさ
 * @property {number} progress 進み具合（0〜1。一定の速さで進む）
 */

/**
 * 持ち物に書き足される途中の名前1つ。
 * @typedef {object} ActiveWriting
 * @property {string} name 持ち物の名前
 * @property {number} progress 書いた割合（0〜1）
 */

/**
 * 取られたアイテムの動きと、その操作の口。
 * 本の状態（book/charSheet.js）は取った瞬間にもう変わっていて、ここは見せ方だけを持つ。続けて取った物は、
 * それぞれ進む。操作は描画を呼ばない。時間も待たない。描き直しは、呼び出し側が受け持つ。
 * @typedef {object} ThingFlight
 * @property {(thing: { name: string, picture: import('../data/pictureFormat.js').Picture,
 *   from: FlightStart }) => void} start 取られたアイテムを、シートへ向けて動かし始める
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（次のコマも要るなら true）
 * @property {(writes: boolean) => boolean} land 毎コマ、advance のあとに呼ぶ。届いたものを片付ける
 *   （届いたものがあれば true）
 * @property {ReadonlyArray<Readonly<ActiveFlight>>} flights 動く途中のものの写し（取った順）
 * @property {ReadonlyArray<Readonly<ActiveWriting>>} writing 書いている途中の名前の写し（取った順）
 * @property {(belongings: ReadonlyArray<string>) => ReadonlyArray<string>} shownBelongings シートに
 *   書いてある持ち物を返す（届く前の名前を除く）
 * @property {() => void} reset 本を作り直したとき。何も動いていない状態にする
 */

/**
 * 取られたアイテムの動きを作る。
 * @returns {ThingFlight} 何も動いていない状態
 */
export function createThingFlight() {
  /**
   * 動いているもの。flying はシートへ動く途中、arrived は届いて land を待つ間、writing は書いている途中。
   * @type {Array<{ name: string, picture: import('../data/pictureFormat.js').Picture, from: FlightStart,
   *   stage: 'flying' | 'arrived' | 'writing', progress: number }>}
   */
  let items = [];

  return {
    /**
     * シートへ向けて動かし始める。
     * @param {object} thing 取られたアイテム
     * @param {string} thing.name 持ち物の名前
     * @param {import('../data/pictureFormat.js').Picture} thing.picture 絵
     * @param {FlightStart} thing.from 見えていた位置と大きさ
     * @returns {void}
     */
    start({ name, picture, from }) {
      items.push({ name, picture, from: Object.freeze({ ...from }), stage: 'flying', progress: 0 });
    },

    /**
     * 動きを進める。動きは feel.thingFly 秒で届き、書く動きは feel.charSheetWrite 秒（0ならすぐ終わる）。
     * 届いたコマも true を返す。land はそのコマの advance のあとに呼ばれるので、ここで false にすると、
     * シートが出ているとき（顔を出す動きがない）に step が false になり、書き始めのまま描画が止まるため。
     * 書き終えたコマは false でよい（そのコマの描画で、名前がシートの画像に入る）。
     * @param {number} dt 進める秒数
     * @returns {boolean} 動く途中のもの、届いてまだ land していないもの、書いている途中のもののどれかがあれば true
     */
    advance(dt) {
      for (const item of items) {
        if (item.stage === 'flying') {
          item.progress = Math.min(1, item.progress + dt / feel.thingFly);
          if (item.progress >= 1) item.stage = 'arrived';
        } else if (item.stage === 'writing') {
          item.progress = feel.charSheetWrite > 0 ? Math.min(1, item.progress + dt / feel.charSheetWrite) : 1;
        }
      }
      items = items.filter((item) => item.stage !== 'writing' || item.progress < 1);
      return items.length > 0;
    },

    /**
     * 届いたものを、書く動きに移すか、すぐ終える。
     * @param {boolean} writes 書き足す動きを見せるなら true
     * @returns {boolean} 届いたものがあれば true
     */
    land(writes) {
      const arrived = items.filter((item) => item.stage === 'arrived');
      if (arrived.length === 0) return false;
      if (writes) {
        for (const item of arrived) {
          item.stage = 'writing';
          item.progress = 0;
        }
      } else {
        items = items.filter((item) => item.stage !== 'arrived');
      }
      return true;
    },

    /**
     * 動く途中のものの写し。
     * @returns {ReadonlyArray<Readonly<ActiveFlight>>} なければ空
     */
    get flights() {
      return items
        .filter((item) => item.stage === 'flying')
        .map(({ picture, from, progress }) => Object.freeze({ picture, from, progress }));
    },

    /**
     * 書いている途中の名前の写し。
     * @returns {ReadonlyArray<Readonly<ActiveWriting>>} なければ空
     */
    get writing() {
      return items
        .filter((item) => item.stage === 'writing')
        .map(({ name, progress }) => Object.freeze({ name, progress }));
    },

    /**
     * 届く前の名前を、後ろから1つずつ除いた並びを返す。持ち物が先に使われて無くなっていれば、除かない。
     * @param {ReadonlyArray<string>} belongings いまの持ち物
     * @returns {ReadonlyArray<string>} シートに書いてある持ち物
     */
    shownBelongings(belongings) {
      const shown = [...belongings];
      for (const { name, stage } of items) {
        if (stage === 'writing') continue;
        const at = shown.lastIndexOf(name);
        if (at >= 0) shown.splice(at, 1);
      }
      return shown;
    },

    /**
     * 何も動いていない状態にする。
     * @returns {void}
     */
    reset() {
      items = [];
    },
  };
}
