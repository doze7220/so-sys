/**
 * @file 直前のめくりで最も長かった1コマの長さを覚える。
 */

/**
 * 最も長いコマの記録の操作の口。
 * @typedef {object} SlowestFrame
 * @property {(length: number, turnId: number | null) => void} add 描いた1コマを足す
 * @property {number | null} length 覚えている最大の長さ（ミリ秒。まだめくっていなければ null）
 */

/**
 * まだ何も覚えていない記録を作る。
 * めくりの区切りは、めくっている紙の有る無しではなく、通し番号の違いで見る
 * （紙のないコマが間に1つも描かれないまま、次のめくりが始まることがあるため）。
 * @returns {SlowestFrame} 記録の操作の口
 */
export function createSlowestFrame() {
  /** @type {number | null} 覚えている最大の長さ（ミリ秒） */
  let slowest = null;
  /** @type {number | null} 最大を取っためくりの通し番号 */
  let id = null;

  return {
    /**
     * 描いた1コマを足す。めくりのコマでなければ何も変えない。
     * 覚えている番号と違えば、このコマの長さで最大を取り直す。
     * @param {number} length コマの長さ（ミリ秒）
     * @param {number | null} turnId そのコマのめくりの通し番号（めくっていなければ null）
     * @returns {void}
     */
    add(length, turnId) {
      if (turnId === null) return;
      slowest = turnId === id ? Math.max(slowest, length) : length;
      id = turnId;
    },

    /**
     * 覚えている最大の長さ。
     * @returns {number | null} ミリ秒（まだめくっていなければ null）
     */
    get length() {
      return slowest;
    },
  };
}
