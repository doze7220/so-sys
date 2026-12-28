/**
 * @file いま開いているページの、文の出方の段階と進み具合を持つ。
 */

import { feel } from '../core/feel.js';
import { FACE } from './itemFace.js';

/**
 * 動いている途中の文の出方。重ねて描くための写し。
 * @typedef {object} TextMotion
 * @property {'drawing' | 'rising' | 'leaving' | 'falling'} stage 段階
 * @property {number} amount drawing は絵が見えてきた度合い、ほかは文の度合い（0〜1。一定の速さで進み、
 *   leaving だけは1から0へ、ほかは0から1へ）
 * @property {number} lift 文を上へずらす量（mm。0以上。leaving と falling のほかは0）
 */

/**
 * 文の出方の段階。
 * @typedef {'pending' | 'drawing' | 'waiting' | 'rising' | 'shown' | 'leaving' | 'hidden' | 'falling'} TextStage
 */

/**
 * 文の出方の状態と、その操作の口。
 * 段階は、次の8つ。pending（番号・見出し。絵の画像ができるのを待つ）、drawing（絵が見えてくる途中。
 * feel.pictureTime が0なら通らない）、waiting（絵と番号・見出し。feel.textWait 秒待つ）、rising（絵が薄くなり、
 * 文が浮かぶ途中）、shown（薄い絵と文）、leaving（文が上へ動きながら消える途中）、hidden（絵と番号・見出し）、
 * falling（文が上から降りてくる途中）。leaving と falling は、文の度合いを1つで持ち、向きだけを変える。
 * 動かすのは main.js だけで（input/ は、main.js が渡した口を呼ぶ）、描画は読むだけとする。
 * main.js は、紙がめくれていないコマでは arrive、advance、startWait の順に呼び、startWait が番号を返したら、
 * 時間を待ってから rise を呼ぶ。紙がめくれているコマと endTurn、それに、待ちが切れたときに紙が動いていた
 * 場合（main.js の waitText）は、settle を呼ぶ。
 * 操作は描画を呼ばない。時間も待たない。待つことと描き直しは、呼び出し側が受け持つ。
 * @typedef {object} TextFade
 * @property {string} face いまの姿（itemFace.js の FACE の値）
 * @property {boolean} textShown 文が出きっている（shown）ときだけ true
 * @property {boolean} opened 文が見え始めていれば（pending・drawing・waiting のほか）true
 * @property {boolean} emerged 文が一度は出きっていれば（pending・drawing・waiting・rising のほか）true。
 *   払って消している途中と、消したあとも true
 * @property {Readonly<TextMotion>|null} motion 動いている途中（drawing・rising・leaving・falling）の写し。ほかは null
 * @property {(page: number|null, at: { fades: boolean, seen: boolean, ready: boolean }) => void} arrive
 *   紙が止まっているコマで、advance より先に呼ぶ
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（次のコマも要るなら true）
 * @property {() => number|null} startWait 待ち始めるなら、その待ちの番号
 * @property {(ticket: number) => boolean} rise 待ち時間がたったとき（浮かび上がり始めたら true）
 * @property {() => boolean} reveal 触れたとき。文をすぐ出す（変わったら true）
 * @property {() => boolean} show 下へ払ったときと、文を出すタップのとき（段階が変わったら true）
 * @property {() => boolean} hide 上へ払ったとき（段階が変わったら true）
 * @property {() => boolean} settle 紙がめくれている間、endTurn、待ちが切れたときに紙が動いていた場合に呼ぶ。
 *   途中の段階を片付ける（変わったら true）
 * @property {() => void} reset 本を作り直したとき。覚えたページもなくす
 */

/**
 * 文の出方の状態を作る。
 * @returns {TextFade} 文が出ている状態
 */
export function createTextFade() {
  /** @type {TextStage} いまの段階 */
  let stage = 'shown';
  /** @type {number|null} 前に arrive が受け取ったページ（閉じた本と、reset のあとは null） */
  let current = null;
  /** @type {number} drawing の絵の度合いと、rising・leaving・falling の文の度合い（0〜1） */
  let amount = 0;
  /** waiting から pending に戻して、絵がもう見えていたことを覚えていれば true */
  let pictured = false;
  /** @type {number} いちばん新しい待ちの番号。waiting に入るたびに増やすので、前の番号は効かなくなる */
  let lastTicket = 0;
  /** いまの waiting の番号を、startWait で渡していれば true */
  let handed = false;
  /** arrive が最後に受け取った fades。false の間は、文を消せない */
  let fading = false;

  /**
   * 段階を替える。pending からほかの段階に進むと、絵が見えていた覚えはなくなる。
   * @param {TextStage} next 次の段階
   * @param {number} [from] 次の段階の度合いの始まり
   * @returns {void}
   */
  function enter(next, from = 0) {
    stage = next;
    amount = from;
    if (next !== 'pending') pictured = false;
    if (next === 'waiting') {
      lastTicket += 1;
      handed = false;
    }
  }

  /**
   * 度合いを、行き先へ向けて進める。秒数が0なら、割らずに、すぐ進み終える。
   * @param {number} dt 進める秒数
   * @param {number} seconds 0から1まで（1から0まで）進む秒数
   * @param {0 | 1} [to] 行き先
   * @returns {boolean} 進み終えたら true
   */
  function progress(dt, seconds, to = 1) {
    const way = to === 1 ? 1 : -1;
    amount = seconds > 0 ? amount + (way * dt) / seconds : to;
    return to === 1 ? amount >= 1 : amount <= 0;
  }

  return {
    /**
     * いまの姿。
     * @returns {string} shown は READ、ほかは PICTURE。ただし、feel.pictureTime が0より大きいときの
     *   pending と drawing は HEADING（絵がもう見えていた pending は PICTURE）
     */
    get face() {
      if (stage === 'shown') return FACE.READ;
      const coming = stage === 'pending' || stage === 'drawing';
      return coming && !pictured && feel.pictureTime > 0 ? FACE.HEADING : FACE.PICTURE;
    },

    /**
     * 文が出きっているか。
     * @returns {boolean} shown なら true
     */
    get textShown() {
      return stage === 'shown';
    },

    /**
     * 文が見え始めたか。
     * @returns {boolean} pending・drawing・waiting のほかなら true
     */
    get opened() {
      return stage !== 'pending' && stage !== 'drawing' && stage !== 'waiting';
    },

    /**
     * 文が一度は出きったか。
     * @returns {boolean} pending・drawing・waiting・rising のほかなら true
     */
    get emerged() {
      return stage !== 'pending' && stage !== 'drawing' && stage !== 'waiting' && stage !== 'rising';
    },

    /**
     * 動いている途中の、いまの写し。
     * @returns {Readonly<TextMotion>|null} 途中でなければ null
     */
    get motion() {
      if (stage !== 'drawing' && stage !== 'rising' && stage !== 'leaving' && stage !== 'falling') return null;
      const swiped = stage === 'leaving' || stage === 'falling';
      return Object.freeze({ stage, amount, lift: swiped ? feel.swipeShift * (1 - amount) : 0 });
    },

    /**
     * 紙が止まっていることを受け取る。fades でなければ、いつも shown にする。ページが前と違えば、
     * seen なら shown、ほかは pending にする。pending で ready なら、drawing か waiting に進む。
     * @param {number|null} page 開いているページ（本が閉じていれば null）
     * @param {object} at そのページの様子
     * @param {boolean} at.fades 片面で、絵のある項目が開いていれば true
     * @param {boolean} at.seen その項目の文を表示したことがあれば true
     * @param {boolean} at.ready そのページの、絵の姿の画像ができていれば true（ScreenView の pictureReady）
     * @returns {void}
     */
    arrive(page, { fades, seen, ready }) {
      const moved = page !== current;
      current = page;
      fading = fades;
      if (!fades) {
        enter('shown');
        return;
      }
      if (moved) {
        pictured = false;
        enter(seen ? 'shown' : 'pending');
      }
      if (stage === 'pending' && ready) {
        enter(feel.pictureTime > 0 && !pictured ? 'drawing' : 'waiting');
      }
    },

    /**
     * 動きを進める。drawing は feel.pictureTime 秒で waiting に、rising は feel.textTime 秒で shown になる。
     * leaving は hidden に、falling は shown になる（文の度合いが端から端まで動く時間は、feel.swipeTime 秒）。
     * @param {number} dt 進める秒数
     * @returns {boolean} 次のコマも要るなら true。pending の間は、画像ができたことを次のコマで受け取れるように true
     */
    advance(dt) {
      if (stage === 'drawing') {
        if (!progress(dt, feel.pictureTime)) return true;
        enter('waiting');
        return false;
      }
      if (stage === 'rising') {
        if (!progress(dt, feel.textTime)) return true;
        enter('shown');
        return false;
      }
      if (stage === 'leaving') {
        if (!progress(dt, feel.swipeTime, 0)) return true;
        enter('hidden');
        return false;
      }
      if (stage === 'falling') {
        if (!progress(dt, feel.swipeTime)) return true;
        enter('shown');
        return false;
      }
      return stage === 'pending';
    },

    /**
     * 待ち始める番号を渡す。waiting に入るたびに1回だけ渡す。
     * @returns {number|null} 渡す番号（rise に渡す）。ほかは null
     */
    startWait() {
      if (stage !== 'waiting' || handed) return null;
      handed = true;
      return lastTicket;
    },

    /**
     * 浮かび上がり始める。waiting で、番号がいちばん新しいときだけ働く。
     * @param {number} ticket startWait が返した番号
     * @returns {boolean} 始めたら true
     */
    rise(ticket) {
      if (stage !== 'waiting' || ticket !== lastTicket) return false;
      enter('rising');
      return true;
    },

    /**
     * 出きる前の段階を、すぐ shown にする。
     * @returns {boolean} 変わったら true
     */
    reveal() {
      if (stage !== 'pending' && stage !== 'drawing' && stage !== 'waiting' && stage !== 'rising') return false;
      enter('shown');
      return true;
    },

    /**
     * 消してある文を出す。pending・drawing・waiting・rising は、すぐ shown にする。hidden と leaving は
     * falling にする（leaving からは、いまの度合いから）。
     * @returns {boolean} 段階が変わったら true
     */
    show() {
      if (stage === 'shown' || stage === 'falling') return false;
      if (stage === 'hidden' || stage === 'leaving') enter('falling', stage === 'leaving' ? amount : 0);
      else enter('shown');
      return true;
    },

    /**
     * 出ている文を消し始める。shown と falling を leaving にする（falling からは、いまの度合いから）。
     * 直前の arrive の fades が false なら、何もしない。
     * @returns {boolean} 段階が変わったら true
     */
    hide() {
      if (!fading || (stage !== 'shown' && stage !== 'falling')) return false;
      enter('leaving', stage === 'falling' ? amount : 1);
      return true;
    },

    /**
     * 途中の段階を片付ける。rising と falling は shown に、leaving は hidden にする。drawing と waiting は
     * pending に戻し、画像がそろってから待ち直す。waiting から戻すときは、絵がもう見えていたことを覚える。pending の間に続けて呼んでも、覚えは残る。
     * @returns {boolean} 段階が変わったら true
     */
    settle() {
      if (stage === 'rising' || stage === 'falling') {
        enter('shown');
        return true;
      }
      if (stage === 'leaving') {
        enter('hidden');
        return true;
      }
      if (stage !== 'drawing' && stage !== 'waiting') return false;
      if (stage === 'waiting') pictured = true;
      enter('pending');
      return true;
    },

    /**
     * 覚えたページをなくして、文が出ている状態にする。
     * @returns {void}
     */
    reset() {
      current = null;
      fading = false;
      enter('shown');
    },
  };
}
