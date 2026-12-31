/**
 * @file キャラクターシートの操作（出し入れ、引く、鉛筆と消しゴム、たたかいの覚えの最後の1回を消す、選択肢の上で
 * ずらす・揺らす）を、出入りと書き直しを見せる状態と、数字と戦闘の回の変更に訳し、本の増減を見せ、置き方を知らせる。
 */

import { feel } from '../core/feel.js';
import { charSheetPlace, clampLay, coverPlace } from '../view/charSheetPlace.js';

/** @typedef {import('../book/charSheet.js').CharSheet} CharSheet */
/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/charSheetLay.js').CharSheetLay} CharSheetLay */
/** @typedef {import('../view/charSheetSlide.js').CharSheetSlide} CharSheetSlide */
/** @typedef {import('../view/charSheetWriting.js').CharSheetWriting} CharSheetWriting */
/** @typedef {import('./choiceInput.js').ChoiceGrip} ChoiceGrip */
/** @typedef {import('../view/screenView.js').Scene} Scene */
/** @typedef {import('./fingerInput.js').FingerGrip} FingerGrip */

/**
 * シートの操作の口。ポインタのイベントは受けず、hold と holdCovered は turnInput.js から、attend と reset は main.js から、
 * rewrite は diceInput.js から呼ばれる。
 * @typedef {object} CharSheetInput
 * @property {(state: { visible: boolean, turnId: number | null, settled: boolean,
 *   fight: Readonly<import('../book/bookState.js').Page> | null }) => void} attend 毎コマ、
 *   文の出方を進めたあとに呼び、出入りの状態に、見えるかどうかと、めくっている紙の通し番号（進める前の値。
 *   めくっていなければ null）を知らせ、置き方の状態に、fight（開いている戦闘の項目の文のページ。なければ null）を
 *   知らせる。見えていて settled（紙が止まり、文が出きっている）なら、待っている書き直しを見せ始め、
 *   しまってあるシートに顔を出させる（選択肢に乗っている間は、顔を出させない）
 * @property {(scene: Scene, hit: BookHit) => FingerGrip} hold シートに触れた（hit は kind が 'charSheet' のもの）。
 *   呼ぶ側は、紙や本の動きを終わらせずに呼んでよい（シートの位置は本の動きと関わらない）
 * @property {(name: string) => void} rewrite 本が数字を増減した欄を、書く動きで見せ始め、シートが選択肢に
 *   乗っていなければ顔を出させる（数字は、呼ぶ前に変えておく）
 * @property {() => ChoiceGrip} holdCovered シートに覆われた選択肢（BookHit.covered）の、見えている所に触れた。
 *   動かさずに離すと、シートを揺らす
 * @property {() => void} reset 書き換えの続きを待つのをやめ、書き直しを見せる状態をなくし、シートを動かさずに
 *   置き方をいつもの所にして、画面の外へ戻す（本を置き換えるときに呼ぶ。描き直しは呼び出し側が頼む）
 */

/**
 * 帯の中の紙に触れた指の、何もしない操作の口。ほかの操作に届かないように持たせる。
 * @type {Readonly<FingerGrip>}
 */
const IDLE_GRIP = Object.freeze({
  plan: null,
  drag() {},
  release() {},
  cancel() {},
});

/**
 * シートの操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {CharSheetSlide} options.slide シートの出入りの状態（ここから動かす）
 * @param {CharSheetLay} options.lay 戦闘のときの置き方の状態（ここから動かし、ずらし、揺らす。advance は呼び出し側が呼ぶ）
 * @param {CharSheetWriting} options.writing 書き直しを見せる状態（ここから動かす。advance は呼び出し側が呼ぶ）
 * @param {() => CharSheet | null} options.getSheet いまの本のシートの数字と持ち物を返す（本がない間は null）
 * @param {(id: string) => void} options.undo たたかいの覚えの最後の1回を消す（diceInput.js の undo）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @param {(seconds: number, action: () => void) => () => void} options.wait 描かずに時間を待つ口
 *   （core/loop.js の wait。取り消す関数を返す）
 * @returns {CharSheetInput} 操作の口
 */
export function createCharSheetInput({ slide, lay, writing, getSheet, undo, requestDraw, wait }) {
  /**
   * 続きの書き換えとみなして待っている欄と、待つのをやめる関数。
   * @type {Map<string, () => void>}
   */
  const waits = new Map();

  /**
   * 出入りの行き先。
   * @returns {-1 | 0 | 1} すっかり隠れていれば -1
   */
  function goalNow() {
    return slide.active?.goal ?? -1;
  }

  /**
   * いま見えている紙の位置を、度合いで求める。指で紙を動かし始める所（slide.drag の始まり）は、顔を出している
   * 途中でも紙が飛ばないように、ここで求める（顔を出している高さは出し入れと同じ道筋の上にあるので、
   * rise ÷ travel を度合いに足すと、縦も横も同じ位置になる）。
   * @param {number} travel しまった所から出きった所まで、紙が縦に動く長さ（px）
   * @returns {number} 度合い（画面の外から入る途中は負）
   */
  function shownAmount(travel) {
    const { amount = -1, rise = 0 } = slide.active ?? {};
    return amount + rise / travel;
  }

  /**
   * 行き先へ動き始めて、描き直しを頼む。
   * @param {0 | 1} goal 行き先（0 はしまった所、1 は出きった所）
   * @returns {void}
   */
  function settle(goal) {
    slide.settle(goal);
    requestDraw();
  }

  /**
   * 読者の書き換え。数字が変わったら、続きでなければ書く動きで、続きならすぐ見せて、その欄の次の書き換えを
   * 続きとみなす時間を、待ち直す。
   * @param {string} stat 欄の名前
   * @param {number} by 増減
   * @returns {void}
   */
  function write(stat, by) {
    const joined = waits.has(stat);
    if (!getSheet().write(stat, by, joined)) return;
    if (joined) writing.release(stat);
    else writing.start(stat);
    waits.get(stat)?.();
    waits.set(stat, wait(feel.charSheetJoin, () => waits.delete(stat)));
    requestDraw();
  }

  /**
   * 道具に触れた指を、動かさずに離した。鉛筆と消しゴムは数字を 1 増やすか減らし、たたかいの覚えの消しゴムは
   * 乗せている項目の最後の1回を消す。紙は何もしない。
   * @param {BookHit} hit 触れた所
   * @returns {boolean} 道具だったら true
   */
  function useTool({ part, stat }) {
    if (part === 'eraser') write(stat, -1);
    else if (part === 'pencil') write(stat, 1);
    else if (part === 'undo') {
      const page = lay.active?.page;
      if (page) undo(page.id);
    }
    else return false;
    return true;
  }

  /**
   * 道具か、道具でない紙に触れた指の操作の口を作る。feel.dragStart を超えて動いたら、どこから始めても引く動きにする。
   * @param {BookHit} hit 触れた所（part が 'eraser'・'pencil'・'undo'・'paper' のもの）
   * @param {number} travel しまった所から出きった所まで、紙が縦に動く長さ（px）
   * @returns {FingerGrip} この操作の口（plan はいつも null）
   */
  function paperGrip(hit, travel) {
    /** @type {{ from: number, goal: -1 | 0 | 1 } | null} 引き始めたときの度合いと行き先（引き始めるまでは null） */
    let pull = null;

    /**
     * ポインタの動きを引く動きに訳す。引き始めの度合いは shownAmount。
     * @param {number} dx 触れた所から右へ動いた距離（px）
     * @param {number} dy 触れた所から下へ動いた距離（px）
     * @returns {void}
     */
    function drag(dx, dy) {
      if (!pull) {
        if (Math.hypot(dx, dy) <= feel.dragStart) return;
        pull = { from: shownAmount(travel), goal: goalNow() };
      }
      if (pull.goal === -1) return;
      const before = slide.active;
      slide.drag(pull.from - dy / travel);
      const after = slide.active;
      if (before?.amount !== after?.amount || before?.rise !== after?.rise) requestDraw();
    }

    return {
      plan: null,

      drag,

      /**
       * ポインタを離した。引いていなければ、道具は数字を 1 減らすか増やし、紙は出し入れを入れ替える。
       * 引いていれば、縦の速さが feel.flickSpeed 以上なら動いた向きへ、ほかは feel.charSheetCommit 以上
       * 動いていれば反対の側へ、足りなければ元の側へ動かす。
       * 引かずに入れ替えるときに顔を出していれば、先にその高さを度合いに移す。
       * @param {number} dx 触れた所から右へ動いた距離（px）
       * @param {number} dy 触れた所から下へ動いた距離（px）
       * @param {number} seconds 押していた秒数
       * @returns {void}
       */
      release(dx, dy, seconds) {
        drag(dx, dy);
        if (!pull) {
          if (!useTool(hit) && goalNow() !== -1) {
            // 画面の外から入る途中（度合いが負）は drag が 0 に丸めるので、顔を出しているときだけ移す
            if (slide.active.rise !== 0) slide.drag(shownAmount(travel));
            settle(goalNow() === 1 ? 0 : 1);
          }
          return;
        }
        // 引いている間に見えない場面になったシートは、出し直さない
        if (pull.goal === -1 || goalNow() === -1) return;
        if (Math.abs(dy) / seconds >= feel.flickSpeed) {
          settle(dy < 0 ? 1 : 0);
          return;
        }
        const toward = (pull.goal === 0 ? -dy : dy) / travel;
        settle(toward >= feel.charSheetCommit ? 1 - pull.goal : pull.goal);
      },

      /**
       * 打ち切る。引いていれば、元の側へ戻す。
       * @returns {void}
       */
      cancel() {
        if (pull && pull.goal !== -1 && goalNow() !== -1) settle(pull.goal);
      },
    };
  }

  /**
   * 選択肢に乗っているシートに触れた指の操作の口を作る。feel.dragStart を超えて動いたら、どこから始めても、
   * 引き始めに見えていた位置から、指についてずらす（出し入れはしない）。
   * @param {BookHit} hit 触れた所（part が 'eraser'・'pencil'・'undo'・'paper' のもの）
   * @param {Pick<Scene, 'layout' | 'grid'> & { statCount: number }} shown 紙の位置を求める値
   * @returns {FingerGrip} この操作の口（plan はいつも null）
   */
  function layGrip(hit, { layout, grid, statCount }) {
    let moved = false;
    /**
     * 選択肢に乗る決まった位置と、引き始めたときの、そこからのずれ（引き始めるまでは null）。
     * @type {{ cover: import('../view/charSheetPlace.js').CharSheetCover, dx: number, dy: number } | null}
     */
    let from = null;

    /**
     * ポインタの動きを、シートをずらす動きに訳す。
     * @param {number} dx 触れた所から右へ動いた距離（px）
     * @param {number} dy 触れた所から下へ動いた距離（px）
     * @returns {void}
     */
    function drag(dx, dy) {
      if (!moved && Math.hypot(dx, dy) <= feel.dragStart) return;
      moved = true;
      const active = lay.active;
      if (!active) return;
      if (!from) {
        const cover = coverPlace(layout, { grid, statCount, page: active.page });
        if (!cover) return;
        const { amount = -1, rise = 0 } = slide.active ?? {};
        const { paper } = charSheetPlace(layout, { grid, statCount, amount, rise, lay: active });
        // 揺れは place のあとも足され続けるので、ずれには入れない
        from = { cover, dx: paper.x - active.sway - cover.paper.x, dy: paper.y - cover.paper.y };
      }
      const to = clampLay(layout, from.cover, from.dx + dx, from.dy + dy);
      lay.place(to.dx, to.dy);
      requestDraw();
    }

    return {
      plan: null,

      drag,

      /**
       * ポインタを離した。動かしていなければ道具を使う。動かしていれば、そこに置いたままにする。
       * @param {number} dx 触れた所から右へ動いた距離（px）
       * @param {number} dy 触れた所から下へ動いた距離（px）
       * @returns {void}
       */
      release(dx, dy) {
        drag(dx, dy);
        if (!moved) useTool(hit);
      },

      /**
       * 打ち切る。ずらした紙は、そこに置いたままにする。
       * @returns {void}
       */
      cancel() {},
    };
  }

  return {
    /**
     * 出入りの状態に、いまの様子を知らせてから、見せられるなら、待っている書き直しを見せ始める。
     * 顔を出すのは、行き先がしまった所のときだけ（slide.nod が決める）。
     * @param {{ visible: boolean, turnId: number | null, settled: boolean,
     *   fight: Readonly<import('../book/bookState.js').Page> | null }} state いまの様子
     * @returns {void}
     */
    attend({ visible, turnId, settled, fight }) {
      slide.attend({ visible, turnId });
      lay.attend(fight);
      if (visible && settled && writing.play() && lay.active?.goal !== 1) slide.nod();
    },

    /**
     * シートに触れた。
     * @param {Scene} scene 描いているもの。charSheet は null でないこと
     * @param {BookHit} hit 触れた所（kind が 'charSheet'）
     * @returns {FingerGrip} この操作の口（帯の中の紙では、何もしない）
     */
    hold({ layout, grid, charSheet: { statCount, lay: laid } }, hit) {
      if (hit.part === 'none') return IDLE_GRIP;
      if (laid?.goal === 1) return layGrip(hit, { layout, grid, statCount });
      const { travel } = charSheetPlace(layout, { grid, statCount, amount: 0 });
      return paperGrip(hit, travel);
    },

    /**
     * 本が数字を増減した欄を見せる。本の増減で読者の書き換えは続かないので、続きを待つのもやめる。
     * @param {string} name 欄の名前
     * @returns {void}
     */
    rewrite(name) {
      waits.get(name)?.();
      waits.delete(name);
      writing.start(name);
      if (lay.active?.goal !== 1) slide.nod();
      requestDraw();
    },

    /**
     * 覆われた選択肢の、見えている所に触れた。
     * @returns {ChoiceGrip} この操作の口
     */
    holdCovered() {
      return {
        /**
         * 動いた距離が feel.dragStart 以下なら、シートを揺らす。
         * @param {number} moved 触れた所から動いた距離（px）
         * @returns {void}
         */
        release(moved) {
          if (moved > feel.dragStart) return;
          lay.shake();
          requestDraw();
        },

        /**
         * 揺らすのをやめる。何もしていないので、戻すものはない。
         * @returns {void}
         */
        leave() {},
      };
    },

    /**
     * 書き換えの続きを待つのをやめ、書き直しを見せる状態と、出入りの状態をなくす。
     * @returns {void}
     */
    reset() {
      for (const stop of waits.values()) stop();
      waits.clear();
      writing.reset();
      slide.reset();
      lay.reset();
    },
  };
}
