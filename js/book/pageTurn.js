/**
 * @file めくる紙や板を決め、めくっている途中の紙とその進み具合・速さを持ち、倒れきったら本の状態を移す。
 * 移った先で本が閉じたら、挟んだ指を抜く。
 */

import { feel } from '../core/feel.js';
import { aimOffset, aimSheets } from './grabAim.js';
import { boardOf, maxTurned, turnableSheets, turnedSheets } from './sheetOrder.js';

/** @typedef {import('./bookFingers.js').BookFingers} BookFingers */
/** @typedef {import('./bookState.js').BookState} BookState */
/** @typedef {import('./sheetOrder.js').SheetMode} SheetMode */
/** @typedef {import('./sheetOrder.js').Board} Board */

/** 指が止まっているときに、速さがこれ未満になったら 0 とみなす（ページの幅/秒） */
const STILL_SPEED = 0.02;

/**
 * これからめくる紙（板を含む）と、めくり終えた先。作ったあとは変わらない。
 * @typedef {object} TurnPlan
 * @property {SheetMode} mode 紙の見せ方
 * @property {1 | -1} direction 進むとき +1、戻るとき -1
 * @property {number} first めくる最初の紙の番号
 * @property {number} end めくる最後の紙の次の番号
 * @property {number} turned めくり終えたときの、めくり終えた枚数（閉じる先は板の外側の値）
 * @property {Board} board めくる範囲に含まれる板（板がなければ null）
 * @property {number | null} page めくり終えたときに読むページ（決めないときは null）
 */

/**
 * 宙に浮いている紙と、その進み具合・速さ。
 * 紙 first 以上 end 未満（番号の数え方は sheetOrder.js）が、ひとまとまりで progress の所まで動いている。
 * first 未満の紙は右に、end 以上の紙は左に寝ている。
 * @typedef {object} ActiveTurn
 * @property {SheetMode} mode 紙の見せ方
 * @property {number} direction 進むとき +1、戻るとき -1
 * @property {number} first 動いている最初の紙の番号
 * @property {number} end 動いている最後の紙の次の番号
 * @property {Board} board 動いている範囲に含まれる板（板がなければ null）
 * @property {number} progress 進み具合。0（左に寝ている）〜1（右に倒れきった）
 * @property {number} id めくりの通し番号。引き始めるたびに変わり、本を開き直しても重ならない
 * @property {number} speed 紙の外の端が横へ動く速さを時間でならした値（ページの幅/秒）。progress が増える向きが正
 */

/**
 * 手を離したあとの、倒れる動き。
 * @typedef {object} Settle
 * @property {number} from 倒れ始めの進み具合
 * @property {number} to 行き先の進み具合（0 か 1）
 * @property {number} duration 倒れきるまでの秒数
 * @property {number} elapsed 経った秒数
 * @property {boolean} turns 倒れきったときに、本の状態を移すなら true
 */

/**
 * めくりの状態と、その操作の口。
 * 操作は描画を呼ばない。描き直しは、true を受け取った呼び出し側が依頼する。
 * いま読んでいるページと本の開閉が変わるのは、倒れきったとき（advance）か finish のときだけ。
 * @typedef {object} PageTurn
 * @property {Readonly<ActiveTurn> | null} active めくっている紙の、いまの写し（読み取り専用。めくっていなければ null）
 * @property {(mode: SheetMode, direction: 1 | -1, grabbed?: number) => Readonly<TurnPlan> | null} plan めくる紙を決める（めくれる紙がなければ null）
 * @property {(mode: SheetMode, page: number) => Readonly<TurnPlan> | null} planTo 指定のページまでの紙を、ずらさずに決める
 * @property {(mode: SheetMode, page: number) => Readonly<TurnPlan> | null} planNear 指定のページの近くまでの紙を、ずらして決める
 * @property {(plan: Readonly<TurnPlan>) => boolean} begin 決めた紙を引き始める（動いている紙があれば false）
 * @property {(progress: number) => boolean} pull 引いている紙の進み具合を置き換える（変わったら true）
 * @property {(turns: boolean) => boolean} release 手を離して、倒れる動きを始める（引いていなければ false）
 * @property {(dt: number) => boolean} advance 倒れる動きと、紙の速さを dt 秒進める（まだ動くなら true）
 * @property {() => boolean} finish 動きをその場で終わらせる（何かを終わらせたら true）
 */

/**
 * 最後に引き始めためくりの通し番号。本を開き直しても番号が重ならないように、状態の外で数える。
 */
let lastTurnId = 0;

/**
 * 1冊の本の、めくりの状態を作る。
 * @param {BookState} book めくり終えた先へ移す本の状態
 * @param {BookFingers} fingers その本に挟んだ指。めくり終えて本が閉じたら、すべて抜く
 * @param {() => number} random 狙いのずれに使う、0以上1未満を返す乱数（core/rng.js で作る）
 * @returns {PageTurn} めくっていない状態
 */
export function createPageTurn(book, fingers, random) {
  /** @type {ActiveTurn | null} いま動いている紙 */
  let leaf = null;
  /** @type {number} めくり終えたときの、めくり終えた枚数（leaf があるときだけ意味を持つ） */
  let turnedAfter = 0;
  /** @type {number | null} めくり終えたときに読むページ（leaf があるときだけ意味を持つ） */
  let pageAfter = null;
  /** @type {Settle | null} 倒れる動き（leaf があって null なら、引いている途中） */
  let settle = null;
  /** @type {number} 前に速さを更新したときの進み具合（leaf があるときだけ意味を持つ） */
  let seen = 0;

  /**
   * 指で引いている途中かどうか。
   * @returns {boolean} 引いている途中なら true
   */
  function isPulling() {
    return leaf !== null && settle === null;
  }

  /**
   * 動いている紙をなくす。
   * 本が閉じる道はここだけなので、閉じたときに指を抜くのもここで行う。
   * @param {boolean} turns めくり終えたとして、本の状態を移すなら true
   * @returns {void}
   */
  function end(turns) {
    const { mode } = leaf;
    leaf = null;
    settle = null;
    if (turns) {
      book.turnTo(mode, turnedAfter, pageAfter);
      if (book.closed !== null) fingers.clear();
    }
  }

  /**
   * 前の更新からの進み具合の変化で、紙の速さを更新する。
   * 指の速さとそのまま比べられるように、進み具合ではなく外の端の横の位置の変化で測る
   * （progress は、引き始めに指より大きく変わる）。
   * @param {number} dt 前の更新からの秒数（0 なら速さは変えず、進み具合を覚えるだけ）
   * @returns {boolean} 進み具合が変わったか、速さが残っていれば true。false のときは速さを 0 にする
   */
  function follow(dt) {
    const moved = leaf.progress !== seen;
    if (dt > 0) {
      const velocity = (Math.cos(Math.PI * seen) - Math.cos(Math.PI * leaf.progress)) / dt;
      leaf.speed += (velocity - leaf.speed) * (1 - Math.exp(-dt / feel.curlFollow));
    }
    seen = leaf.progress;
    if (moved || Math.abs(leaf.speed) >= STILL_SPEED) {
      return true;
    }
    leaf.speed = 0;
    return false;
  }

  /**
   * 動きをその場で終わらせる。引いている途中なら、めくる前に戻す。
   * 倒れている途中なら、倒れる先の状態にする。
   * @returns {boolean} 何かを終わらせたら true
   */
  function finish() {
    if (leaf === null) {
      return false;
    }
    end(settle !== null && settle.turns);
    return true;
  }

  /**
   * turned から next までをめくる TurnPlan を作る。
   * @param {SheetMode} mode 紙の見せ方
   * @param {number} turned いまのめくり終えた枚数
   * @param {number} next めくり終えた先の枚数（turned と違う値）
   * @param {number | null} page めくり終えたときに読むページ（決めないときは null）
   * @returns {Readonly<TurnPlan>} 凍結した TurnPlan
   */
  function planBetween(mode, turned, next, page) {
    const direction = next > turned ? 1 : -1;
    const first = Math.min(turned, next);
    const end = Math.max(turned, next);
    const board = boardOf(mode, book.pageCount, first, end);
    return Object.freeze({ mode, direction, first, end, turned: next, board, page });
  }

  /**
   * いま開いている所から移る先に選べるページかどうか。
   * @param {number} page 移る先のページ番号
   * @returns {boolean} 本が開いていて、page が 1〜pageCount の整数なら true
   */
  function isReachable(page) {
    return !book.closed && Number.isInteger(page) && page >= 1 && page <= book.pageCount;
  }

  return {
    /**
     * めくっている紙の、いまの写し。
     * @returns {Readonly<ActiveTurn> | null} めくっていなければ null
     */
    get active() {
      return leaf === null ? null : Object.freeze({ ...leaf });
    },

    /**
     * どの紙か板をめくるかを、いま読んでいるページと本の開閉から決める。状態は変えない。
     * 開いていて、その向きにめくれる紙があれば紙を、なければ1つ先の板を返す。
     * 閉じた表紙から進むときは、表紙の板と、book.resume のページを開くまでの紙をまとめて返し、
     * めくり終えたときに読むページを book.resume にする。
     * grabbed を渡したときは、板を返さない（厚みをつかむ操作では、本が閉じることも開くこともない）。
     * grabbed を渡すと狙いのずれが乗り、呼ぶたびに結果が変わるので、1回のめくりで呼ぶのは1回だけにする。
     * @param {SheetMode} mode 紙の見せ方
     * @param {1 | -1} direction 進むとき +1、戻るとき -1
     * @param {number} [grabbed] つかんだ所の枚数（整数）。省くと、ずらさずに1枚
     * @returns {Readonly<TurnPlan> | null} めくる紙か板（その向きにめくれるものがなければ null）
     */
    plan(mode, direction, grabbed) {
      const { pageCount } = book;
      const turned = book.turned(mode);
      // turnableSheets は開いている本の枚数だけを受け付けるので、閉じているときは尋ねない
      const limit = book.closed ? 0 : turnableSheets(mode, pageCount, turned, direction);
      let next = null;
      if (limit >= 1) {
        const sheets = grabbed === undefined ? 1 : aimSheets(grabbed, limit, random);
        next = turned + direction * sheets;
      } else if (grabbed === undefined) {
        next = book.nextTurned(mode, direction);
      }
      if (next === null) return null;
      // 向きを縦に変えても同じページが出るように、続きを開くめくりはページも決めておく
      const resumes = book.closed === 'front' && direction > 0 && pageCount > 0;
      return planBetween(mode, turned, next, resumes ? book.resume : null);
    },

    /**
     * いま開いている所から、指定のページを開く所までの紙を決める。状態は変えない。
     * 乱数は使わず、ずらさない。めくり終えると、読むページは指定のページになる。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} page 移る先のページ番号
     * @returns {Readonly<TurnPlan> | null} めくる紙（本が閉じているとき、ページが 1〜pageCount の整数でないとき、
     *   指定のページがいま開いている所にあるときは null）
     */
    planTo(mode, page) {
      if (!isReachable(page)) {
        return null;
      }
      const turned = book.turned(mode);
      const next = turnedSheets(mode, page);
      return next === turned ? null : planBetween(mode, turned, next, page);
    },

    /**
     * いま開いている所から、指定のページの近くまでの紙を決める。状態は変えない。
     * 指定のページを開く枚数に狙いのずれ（grabAim.js の aimOffset）を足し、0〜maxTurned に丸める。
     * 乱数を引くので、呼ぶたびに結果が変わる。1回の操作で呼ぶのは1回だけにする。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} page 目当てのページ番号
     * @returns {Readonly<TurnPlan> | null} めくる紙（TurnPlan.page は null）。本が閉じているとき、
     *   ページが 1〜pageCount の整数でないとき、ずらした先がいま開いている所のときは null
     */
    planNear(mode, page) {
      if (!isReachable(page)) {
        return null;
      }
      const turned = book.turned(mode);
      const aimed = turnedSheets(mode, page) + aimOffset(random);
      const next = Math.min(maxTurned(mode, book.pageCount), Math.max(0, aimed));
      return next === turned ? null : planBetween(mode, turned, next, null);
    },

    /**
     * plan、planTo、planNear のどれかで決めた紙を引き始める。動いている紙は終わらせないので、呼ぶ側が先に finish を呼ぶ。
     * 渡す値は、作ったときから読んでいるページと本の開閉が変わらない間だけ使える。
     * @param {Readonly<TurnPlan>} plan この状態の plan、planTo、planNear のどれかが返した値
     * @returns {boolean} 引き始めたら true（動いている紙があるときは false）
     */
    begin(plan) {
      if (leaf !== null) {
        return false;
      }
      const { mode, direction, first, end: last, board } = plan;
      lastTurnId += 1;
      const progress = direction > 0 ? 0 : 1;
      leaf = { mode, direction, first, end: last, board, progress, id: lastTurnId, speed: 0 };
      seen = progress;
      turnedAfter = plan.turned;
      pageAfter = plan.page;
      return true;
    },

    /**
     * 引いている紙の進み具合を置き換える。0〜1 の外は丸める。
     * @param {number} progress 進み具合
     * @returns {boolean} 引いていて、値が変わったら true
     */
    pull(progress) {
      if (!isPulling() || Number.isNaN(progress)) {
        return false;
      }
      const next = Math.min(1, Math.max(0, progress));
      if (next === leaf.progress) {
        return false;
      }
      leaf.progress = next;
      return true;
    },

    /**
     * 手を離す。紙は、めくり終わる側か元の側へ倒れ始める。
     * true を受け取った呼び出し側は、描き直しを依頼する（依頼しないと advance が呼ばれない）。
     * @param {boolean} turns めくり終わる側へ倒すなら true
     * @returns {boolean} 引いていて、倒れ始めたら true
     */
    release(turns) {
      if (!isPulling()) {
        return false;
      }
      const from = leaf.progress;
      // 進むときは 1 で、戻るときは 0 で、めくり終わる
      const to = (leaf.direction > 0) === Boolean(turns) ? 1 : 0;
      const duration = Math.max(feel.settleMin, feel.settleMax * Math.abs(to - from));
      settle = { from, to, duration, elapsed: 0, turns: Boolean(turns) };
      return true;
    },

    /**
     * 倒れる動きと、紙の速さを進める。倒れきったら、めくり終わる場合だけ本のページと開閉を移す。
     * 速さは引いている間もここで更新するので、pull で紙が変わったあとは、false が返るまで毎回呼ぶ。
     * @param {number} dt 進める秒数
     * @returns {boolean} まだ動くなら true。倒れきったときと、めくっていない間は false。
     *   引いている間は、紙が動いておらず速さも落ち着いたら false
     */
    advance(dt) {
      if (leaf === null) {
        return false;
      }
      if (settle === null) {
        return follow(dt);
      }
      settle.elapsed += dt;
      const u = settle.elapsed / settle.duration;
      if (u >= 1) {
        end(settle.turns);
        return false;
      }
      const eased = 1 - (1 - u) ** feel.settleEase;
      leaf.progress = settle.from + (settle.to - settle.from) * eased;
      follow(dt);
      return true;
    },

    finish,
  };
}
