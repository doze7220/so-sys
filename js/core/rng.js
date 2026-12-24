/**
 * @file 種つきの乱数（mulberry32）を作る。
 */

/**
 * 同じ種からは同じ並びを返す乱数を作る。
 * 乱数はここからだけ引く。ほかの場所で Math.random を呼ばない。
 * @param {number} seed 種（32ビットの符号なし整数として扱う）
 * @returns {() => number} 呼ぶたびに、0以上1未満の次の値を返す関数
 */
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 作るたびに違う並びを返す乱数を作る。毎回同じ結果にしたいときは createRng を使う。
 * @returns {() => number} 呼ぶたびに、0以上1未満の次の値を返す関数
 */
export function createFreshRng() {
  return createRng(Math.floor(Math.random() * 4294967296));
}
