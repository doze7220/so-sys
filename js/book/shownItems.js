/**
 * @file 今回の冒険で文を表示した項目の ID の集まりを持つ。見せ方のためのもので、ルールの判定には使わない。
 */

/*
 * ルールの判定（破ったか、冒険した回数、累計）は bookMemory.js だけが持つ。ここの値は、判定に使わない。
 * どの項目を、いつ足すかと、いつ restart を呼ぶかは、main.js が決める。
 * 覗いただけ、通り過ぎただけの項目は足さない。
 */

/**
 * 今回の冒険で文を表示した項目の集まりと、その口。
 * @typedef {object} ShownItems
 * @property {ReadonlyArray<string>} snapshot いまの ID の並び（足した順。凍結した値）
 * @property {(id: string) => boolean} has その項目の文を表示したことがあれば true
 * @property {(id: string) => boolean} add 項目を足す。増えたら true（空でない文字列でない値は足さない）
 * @property {(startId: string | null) => boolean} restart 新しい冒険が始まったときに呼ぶ。
 *   始まりの項目だけを残す。変わったら true
 */

/**
 * 文を表示した項目の集まりを作る。作るときは onChange を呼ばない。
 * @param {ReadonlyArray<string>} [saved] 保存してあった ID の並び。検査を通した値を渡す（ここでは検査し直さない。
 *   書き換えない）。省くと空
 * @param {() => void} [onChange] 集まりが変わったあとに、1回呼ぶ
 * @returns {ShownItems} 新しい集まり
 */
export function createShownItems(saved = [], onChange = () => {}) {
  let ids = new Set(saved);

  return {
    /**
     * いまの ID の並び。
     * @returns {ReadonlyArray<string>} 凍結した並び
     */
    get snapshot() {
      return Object.freeze([...ids]);
    },

    /**
     * その項目の文を表示したことがあるか。
     * @param {string} id 項目の ID
     * @returns {boolean} あれば true
     */
    has(id) {
      return ids.has(id);
    },

    /**
     * 項目を足す。
     * @param {string} id 項目の ID
     * @returns {boolean} 増えたら true。すでにあるか、空でない文字列でなければ false
     */
    add(id) {
      if (typeof id !== 'string' || id === '' || ids.has(id)) return false;
      ids.add(id);
      onChange();
      return true;
    },

    /**
     * 始まりの項目だけを残す。始まりの項目がまだ入っていなければ、足さずに空にする。
     * @param {string | null} startId 物語の始まりの項目の ID（始まりのない本は null）
     * @returns {boolean} 集まりが変わったら true
     */
    restart(startId) {
      const kept = ids.has(startId) ? [startId] : [];
      if (kept.length === ids.size) return false;
      ids = new Set(kept);
      onChange();
      return true;
    },
  };
}
