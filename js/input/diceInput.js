/**
 * @file ダイスをつまむ・放す操作を、目とダイスの動きに訳し、開いている項目の判定か戦闘を、ダイスの動きの状態に知らせ、
 * 止まった目の結果を、書く動きを経て、判定と戦闘の途中に残す。残した戦闘の回を消すのも、ここを通す。
 */

import { coveredChoices } from '../view/bookHit.js';
import { bookPose } from '../view/bookPose.js';
import { placedTrial } from '../view/trialPlace.js';
import { releaseSpeed } from './pullMath.js';

/** @typedef {import('../book/charSheet.js').CharSheet} CharSheet */
/** @typedef {import('../book/dice.js').Dice} Dice */
/** @typedef {import('../book/trials.js').Trials} Trials */
/** @typedef {import('../view/charSheetLay.js').CharSheetLay} CharSheetLay */
/** @typedef {import('../view/charSheetWriting.js').CharSheetWriting} CharSheetWriting */
/** @typedef {import('../view/diceMotion.js').DiceMotion} DiceMotion */
/** @typedef {import('../view/screenView.js').Scene} Scene */
/** @typedef {import('./fingerInput.js').FingerGrip} FingerGrip */

/**
 * ダイスの操作の口。
 * @typedef {object} DiceInput
 * @property {(scene: Scene, x: number, y: number, time: number) => FingerGrip | null} hold ダイス（BookHit.dice）に
 *   触れた。指についてきて、放すと転がる。打ち切ると、振らなかったことになる。time はイベントの timeStamp。
 *   置き方が決まらなければ null
 * @property {(id: string | null) => void} attend 毎コマ、DiceMotion.advance のあとに呼び、ダイスを置ける項目の ID
 *   （紙が止まり、文が出ていて、覗いていない項目。条件は main.js の restingItem。なければ null）を知らせる。
 *   止まったダイスは結果を書き始め、書き終えたら残す。結果は、書き終えるか finish を呼ぶまで残らない
 * @property {() => void} finish 転がる途中か書いている途中なら、その場で結果を残して、置いた形にする。
 *   ページ、本、配置が変わる前と、選択肢を選ぶ処理の最初に呼ぶ
 * @property {(id: string) => void} undo その項目の戦闘の最後の1回を消し、戻った数字を書く動きで見せて、
 *   ダイスのそばの計算の字をなくす。その項目の結果を書いている途中は何もしない
 */

/**
 * ダイスの操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {DiceMotion} options.motion ダイスの動きの状態（ここから置き、つまみ、放し、なくす。advance は呼び出し側が呼ぶ）
 * @param {Dice} options.dice ダイスの目（放すときに1回だけ引く）
 * @param {() => Trials | null} options.getTrials いまの本の判定と戦闘の途中を返す（本がない間は null）
 * @param {() => CharSheet | null} options.getSheet いまの本のシートの数字を返す（本がない間は null。
 *   結果を残して変わった欄を見つけるために読むだけ）
 * @param {(name: string) => void} options.rewrite 結果を残すか消して数字が変わった欄を、書く動きで見せる
 *   （charSheetInput.js の rewrite）
 * @param {CharSheetWriting} options.foeWriting 相手のメモの数字の書く動き（結果を残すか消して相手の数字が変わったら
 *   始め、項目が変わったらなくす。advance は呼び出し側が呼ぶ）
 * @param {() => Scene} options.getScene いま描いているもの（シートに覆われた選択肢を調べる）
 * @param {CharSheetLay} options.lay 戦闘のときのシートの置き方（決着がついたときに揺らす）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @returns {DiceInput} 操作の口
 */
export function createDiceInput({
  motion, dice, getTrials, getSheet, rewrite, foeWriting, getScene, lay, requestDraw,
}) {
  /**
   * 転がり終えたダイスの、結果の字を書き始める。結果がなければ（決着のあと）、目だけを置いた形にする。
   * @returns {void}
   */
  function startWriting() {
    const { active } = motion;
    if (active?.phase !== 'stopped') return;
    const outcome = getTrials().outcome(active.id, active.dice.map((die) => die.eye));
    if (outcome) motion.write(outcome);
    else motion.rest(null);
  }

  /**
   * ダイスが結果の字を書いている途中か、書き終えてまだ残していないか。
   * @returns {boolean} そうなら true
   */
  function isWriting() {
    const phase = motion.active?.phase;
    return phase === 'writing' || phase === 'written';
  }

  /**
   * 判定と戦闘の途中を変えて、変わった数字（相手のメモと、シートの欄）を、書く動きで見せる。
   * @param {string} id 項目の ID
   * @param {() => void} change 判定と戦闘の途中を変える処理
   * @returns {void}
   */
  function showChange(id, change) {
    const before = getSheet().snapshot.stats;
    const foeBefore = getTrials().of(id)?.foe?.life;
    change();
    const view = getTrials().of(id);
    // 相手のメモの数字は、戦闘に使う欄の名前で、書く動きを覚える
    if (view?.foe && view.foe.life !== foeBefore) foeWriting.start(view.stats.life);
    getSheet().snapshot.stats
      .filter((row, i) => row.value !== before[i].value)
      .forEach((row) => rewrite(row.name));
  }

  /**
   * 書いている途中か書き終えた結果を残し、変わった数字を書く動きで見せて、置いた形にする。
   * 結果を残すのはここだけで、置いた形にするので、1回の振りにつき1回だけになる。
   * @returns {boolean} 残したら true
   */
  function commit() {
    if (!isWriting()) return false;
    const { active } = motion;
    showChange(active.id, () => getTrials().commit(active.id, active.outcome));
    motion.rest(active.outcome);
    return true;
  }

  /**
   * 動きの段階を次へ進める。止まっていれば書き始め、書き終えていれば残す。残した回で戦闘の決着がつき、
   * シートに覆われた選択肢があれば、シートを揺らす。
   * @returns {void}
   */
  function proceed() {
    startWriting();
    const { active } = motion;
    if (active?.phase !== 'written' || !commit()) return;
    const view = getTrials().of(active.id);
    if (view.kind === 'fight' && view.over && coveredChoices(getScene()).some(Boolean)) lay.shake();
  }

  /**
   * 転がる途中か書いている途中なら、その場で結果を残して、置いた形にする。
   * @returns {void}
   */
  function finish() {
    motion.halt();
    startWriting();
    commit();
  }

  return {
    /**
     * ダイスをつまむ。放した速さは、直前の feel.flickWindow 秒の指の動きから、縦横それぞれに求める。
     * @param {Scene} scene 描いているもの。book は null でないこと
     * @param {number} x 触れた所の横の位置（CSS ピクセル）
     * @param {number} y 触れた所の縦の位置（CSS ピクセル）
     * @param {number} time 触れた時刻（イベントの timeStamp）
     * @returns {FingerGrip | null} この操作の口（紙を持たない）
     */
    hold(scene, x, y, time) {
      const place = placedTrial(scene, bookPose(scene));
      if (!place) return null;
      const { zone, spots, die } = place;
      motion.hold({ x, y, zone, spots });
      requestDraw();
      const points = [{ time, x, y }];

      return {
        plan: null,

        /**
         * つまんでいる指が動いた。
         * @param {number} dx 触れた所から横に動いた距離（px）
         * @param {number} dy 触れた所から縦に動いた距離（px）
         * @param {number} at イベントの timeStamp
         * @returns {void}
         */
        drag(dx, dy, at) {
          points.push({ time: at, x: x + dx, y: y + dy });
          motion.drag({ x: x + dx, y: y + dy, zone, spots });
        },

        /**
         * 指を放した。目を決めて、放した向きと速さで転がす。
         * @param {number} dx 触れた所から横に動いた距離（px）
         * @param {number} dy 触れた所から縦に動いた距離（px）
         * @param {number} seconds 押していた秒数
         * @param {number} at イベントの timeStamp
         * @returns {void}
         */
        release(dx, dy, seconds, at) {
          const { active } = motion;
          // 持っている間にダイスがなくなっていれば、目を引かない
          if (active?.phase !== 'held') return;
          /**
           * 1つの向きの速さを求める。
           * @param {'x' | 'y'} axis 向き
           * @param {number} end 放した位置
           * @returns {number} 速さ（px/秒）
           */
          const speed = (axis, end) => releaseSpeed(
            points.map((point) => ({ time: point.time, travel: point[axis] })),
            { time: at, travel: end },
          );
          const velocity = { x: speed('x', x + dx), y: speed('y', y + dy) };
          motion.throwTo({ velocity, eyes: dice.roll(active.dice.length), zone, spots, die });
          requestDraw();
        },

        /**
         * 打ち切る。振らなかったことにする。
         * @returns {void}
         */
        cancel() {
          motion.drop();
          requestDraw();
        },
      };
    },

    /**
     * 項目が同じなら、動きの段階を次へ進める。項目が変わったら、途中の回を終わらせてから、判定か戦闘のある項目には
     * ダイスを置き、ほかはなくす。残っている結果があれば、その目で置く。
     * @param {string | null} id 項目の ID
     * @returns {void}
     */
    attend(id) {
      const placed = motion.active?.id ?? null;
      if (id === placed) {
        proceed();
        return;
      }
      finish();
      // 前の項目の相手の書く動きを、次の項目のメモに持ち込まない
      foeWriting.reset();
      const view = id === null ? null : getTrials()?.of(id);
      if (!view) {
        motion.leave();
        return;
      }
      motion.arrive(id, { count: view.dice, eyes: view.last?.eyes ?? null, outcome: view.last });
      // このコマの advance はもう済んでいるので、現れる動きの続きを頼む
      requestDraw();
    },

    finish,

    /**
     * 戦闘の最後の1回を消す。
     * @param {string} id 項目の ID
     * @returns {void}
     */
    undo(id) {
      const placed = motion.active?.id === id;
      if (placed && isWriting()) return;
      let undone = false;
      showChange(id, () => { undone = getTrials().undo(id); });
      if (!undone) return;
      if (placed) motion.forget();
      requestDraw();
    },
  };
}
