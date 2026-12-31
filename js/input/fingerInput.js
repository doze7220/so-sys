/**
 * @file 指しおりの操作（挟む・移る・覗く・抜く）を、本の状態と、指の見え方の状態の変更に訳す。
 */

import { feel } from '../core/feel.js';
import { fingerTravel } from '../view/bookPose.js';

/** @typedef {import('../book/bookFingers.js').BookFingers} BookFingers */
/** @typedef {import('../book/pageTurn.js').PageTurn} PageTurn */
/** @typedef {import('../book/pageTurn.js').TurnPlan} TurnPlan */
/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/fingerPeek.js').FingerPeek} FingerPeek */
/** @typedef {import('../view/fingerSlide.js').FingerSlide} FingerSlide */
/** @typedef {import('../view/screenView.js').Scene} Scene */

/**
 * 指しおり、折り目の一覧、説明のメモ、ダイスなどの操作を受け持っている間の、1回の操作の口。dx と dy は、触れた所から
 * 動いた距離（CSS ピクセル。右と下が正）。time はそのイベントの timeStamp（使わない操作は受け取らなくてよい）。release か cancel を1回呼んだら、その後は使わない。
 * @typedef {object} FingerGrip
 * @property {Readonly<TurnPlan> | null} plan このあと移るか覗くかもしれない紙（画像を先に作るために使う。
 *   ないときと、捨てたあと、release か cancel のあとは null）。値は作り直さないので、変わったかは同じものかで分かる
 * @property {(dx: number, dy: number, time: number) => void} drag ポインタが動いた
 * @property {(dx: number, dy: number, seconds: number, time: number) => void} release ポインタを離した。seconds は
 *   押していた秒数（イベントの timeStamp の差）。指を挟む・指のページへ移る・指を抜く、一覧の行へ移る・
 *   一覧を閉じる、メモを戻すは、ここで決まる
 * @property {() => void} cancel 打ち切る。本の状態は変えない。指しおりでは、覗いていれば閉じ、出し入れしている指を
 *   始める前へ戻す。一覧は開いたまま、メモは出たままにする
 */

/**
 * 指しおりの操作の口。ポインタのイベントは受けず、turnInput.js から呼ばれる。
 * @typedef {object} FingerInput
 * @property {(scene: Scene, hit: BookHit) => FingerGrip} hold 挟んである指に触れた。短く押すと指のページへ移り、
 *   長く押すと覗き、下へ引くと抜ける。呼ぶ側は、紙と本と指の動きを終わらせてから hit を調べて呼ぶ
 *   （抜いたあと動いている指に触れないためと、移る紙を引き始められるようにするため）
 * @property {(scene: Scene, hit: BookHit, x: number) => FingerGrip | null} enter 指を挟み始める
 *   （hit は entry があるもの、x は触れた所の横の位置）。閉じた本と、もう指がある所では null
 */

/**
 * 指しおりの操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {() => PageTurn | null} options.getTurn いまの本のめくりの状態を返す（本がない間は null）
 * @param {() => BookFingers | null} options.getFingers いまの本に挟んだ指を返す（本がない間は null）
 * @param {FingerSlide} options.slide 指の出し入れの状態（ここから動かす）
 * @param {FingerPeek} options.peek 覗きの状態（ここから開き閉じする）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @param {(seconds: number, action: () => void) => () => void} options.wait 描かずに時間を待つ口
 *   （core/loop.js の wait。取り消す関数を返す）
 * @returns {FingerInput} 操作の口
 */
export function createFingerInput({ getTurn, getFingers, slide, peek, requestDraw, wait }) {
  /**
   * 出し入れしている指を動かして、位置が変わったら描き直しを頼む。
   * @param {number} distance 始めた所から、操作の向きに動いた距離（px）
   * @returns {void}
   */
  function move(distance) {
    const before = slide.active?.out;
    slide.drag(distance);
    if (slide.active?.out !== before) requestDraw();
  }

  /**
   * 出し入れの残りの動きを始めて、描き直しを頼む。
   * @param {0 | 1} to 行き先（0 は挟まった位置、1 はすっかり外）
   * @returns {void}
   */
  function settle(to) {
    slide.settle(to);
    requestDraw();
  }

  /**
   * 指のページへ移る。ページを引いて離したときと同じ、倒れる動きを始める。
   * @param {Readonly<TurnPlan>} plan planTo で決めた紙
   * @returns {void}
   */
  function jump(plan) {
    const turn = getTurn();
    if (!turn.begin(plan)) return;
    turn.release(true);
    requestDraw();
  }

  return {
    /**
     * 挟んである指に触れた。いま開いている所でない指（hit.here が false）なら、移る紙を決めて、
     * feel.fingerHold 秒を待ち始める。
     * - 待つ間に離す：押していた時間が feel.fingerHold より短ければ、指のページへ移る。
     *   指は残る。
     * - 時間がたつ：覗く。離すと閉じて、移らない。
     * - 待つ間か覗く間に、feel.dragStart を超えて下へ（縦が横より大きく）動く：抜き始め、
     *   下へ feel.fingerPull 以上の所で離すと抜く。
     * - 待つ間に、ほかの向きへ動く：離すまで何もしない（覗いている間は、覗いたまま）。
     * いま開いている所の指は、待たないので、抜くことだけができる。
     * @param {Scene} scene 描いているもの
     * @param {BookHit} hit 触れた指（kind が 'finger'）
     * @returns {FingerGrip} この操作の口
     */
    hold(scene, { page, here }) {
      /** @type {'waiting' | 'peeking' | 'pulling' | 'ignored'} */
      let phase = 'waiting';
      /** 移るか覗くかもしれない紙（触れたときに1回だけ決める） */
      let plan = here ? null : getTurn().planTo(scene.layout.mode, page);

      /**
       * 長押しの時間がたったので、覗き始める。
       * @returns {void}
       */
      function openPeek() {
        phase = 'peeking';
        peek.open(page);
        requestDraw();
      }

      const stopWait = here ? null : wait(feel.fingerHold, openPeek);

      /**
       * 移る・覗くをやめる。待つのをやめ、紙を捨て、覗いていれば閉じる。
       * @returns {void}
       */
      function leave() {
        stopWait?.();
        plan = null;
        if (phase !== 'peeking') return;
        peek.close();
        requestDraw();
      }

      return {
        /**
         * 移るか覗くかもしれない紙。
         * @returns {Readonly<TurnPlan> | null} 捨てたあとと、いま開いている所の指では null
         */
        get plan() {
          return plan;
        },

        /**
         * 指に触れたままポインタが動いた。抜くか無視するかをここで決め、抜いている間は指を下へ動かす。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        drag(dx, dy) {
          if (phase === 'waiting' || phase === 'peeking') {
            if (Math.hypot(dx, dy) <= feel.dragStart) return;
            if (dy <= Math.abs(dx)) {
              if (phase === 'peeking') return;
              leave();
              phase = 'ignored';
              return;
            }
            leave();
            phase = 'pulling';
            slide.pull({ page, travel: fingerTravel(scene.layout) });
            requestDraw();
          }
          if (phase === 'pulling') move(dy);
        },

        /**
         * 指に触れた操作を離した。抜いている間は、下へ feel.fingerPull 以上なら指を抜き、足りなければ
         * 挟まった位置へ戻す。待っている間は、動いた距離が feel.dragStart 以下で、押していた時間が
         * feel.fingerHold より短ければ移る。覗いている間は閉じるだけで移らない。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @param {number} seconds 押していた秒数
         * @returns {void}
         */
        release(dx, dy, seconds) {
          if (phase === 'pulling') {
            if (dy < feel.fingerPull) {
              settle(0);
              return;
            }
            getFingers().remove(page);
            settle(1);
            return;
          }
          // タイマーが遅れても長押しを移動にしないように、時間は seconds で確かめる
          const tapped = phase === 'waiting' && seconds < feel.fingerHold
            && Math.hypot(dx, dy) <= feel.dragStart;
          const target = tapped ? plan : null;
          leave();
          if (target) jump(target);
        },

        /**
         * 指に触れた操作を打ち切る。待つのをやめ、覗いていれば閉じ、指を抜いている間なら挟まった位置（0）へ戻す。
         * @returns {void}
         */
        cancel() {
          leave();
          if (phase === 'pulling') settle(0);
        },
      };
    },

    /**
     * いま読んでいるページに、指を挟み始める。上へ feel.fingerEnter 以上の所で離すと挟まる。
     * 本数の上限に達しているときは、浅くしか入らず、挟まらない。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {BookHit} hit 触れた所（entry があるもの）
     * @param {number} x 触れた所の横の位置（CSS ピクセル）
     * @returns {FingerGrip | null} この操作の口（閉じた本と、もう指がある所では null）
     */
    enter(scene, { entry }, x) {
      const { layout, book } = scene;
      const { mode } = layout;
      const room = getFingers().room(mode);
      if (room === 'none') return null;
      slide.enter({
        page: book.current,
        travel: fingerTravel(layout),
        dx: x - entry.x,
        refused: room === 'full',
      });
      requestDraw();

      return {
        /**
         * 挟む操作では、移ることも覗くこともない。
         * @returns {null} いつも null
         */
        get plan() {
          return null;
        },

        /**
         * 挟む操作のポインタが動いた。上へ動いた距離だけ、指を入れる向きに動かす。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        drag(dx, dy) {
          move(-dy);
        },

        /**
         * 挟む操作の指を離した。上へ feel.fingerEnter 以上で挟めたら挟まった位置へ、そうでなければ外へ動かす。
         * @param {number} dx 触れた所から右へ動いた距離（px）
         * @param {number} dy 触れた所から下へ動いた距離（px）
         * @returns {void}
         */
        release(dx, dy) {
          settle(-dy >= feel.fingerEnter && getFingers().insert(mode) ? 0 : 1);
        },

        /**
         * 挟む操作を打ち切る。指はすっかり外（1）へ戻す。
         * @returns {void}
         */
        cancel() {
          settle(1);
        },
      };
    },
  };
}
