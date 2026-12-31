/**
 * @file 開いている項目の判定か戦闘を、ダイスの動きの状態に知らせる（ダイスを置く、なくす）。
 */

/** @typedef {import('../book/trials.js').Trials} Trials */
/** @typedef {import('../view/diceMotion.js').DiceMotion} DiceMotion */

/**
 * ダイスの操作の口。
 * @typedef {object} DiceInput
 * @property {(id: string | null) => void} attend 毎コマ、DiceMotion.advance のあとに呼び、ダイスを置ける項目の ID
 *   （紙が止まり、文が出ていて、覗いていない項目。条件は main.js の restingItem。なければ null）を知らせる
 */

/**
 * ダイスの操作を作る。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {DiceMotion} options.motion ダイスの動きの状態（ここから置き、なくす。advance は呼び出し側が呼ぶ）
 * @param {() => Trials | null} options.getTrials いまの本の判定と戦闘の途中を返す（本がない間は null）
 * @param {() => void} options.requestDraw 描き直しを頼む
 * @returns {DiceInput} 操作の口
 */
export function createDiceInput({ motion, getTrials, requestDraw }) {
  return {
    /**
     * 項目が変わったら、判定か戦闘のある項目にはダイスを置き、ほかはなくす。残っている結果があれば、その目で置く。
     * @param {string | null} id 項目の ID
     * @returns {void}
     */
    attend(id) {
      const placed = motion.active?.id ?? null;
      if (id === placed) return;
      const view = id === null ? null : getTrials()?.of(id);
      if (!view) {
        motion.leave();
        return;
      }
      motion.arrive(id, { count: view.dice, eyes: view.last?.eyes ?? null, outcome: view.last });
      // このコマの advance はもう済んでいるので、現れる動きの続きを頼む
      requestDraw();
    },
  };
}
