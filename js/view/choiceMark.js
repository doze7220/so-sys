/**
 * @file 薄い線を出している選択肢を持つ。
 */

/*
 * 線を出している選択肢を持つのは、このファイルだけ。出せる線は、画面全体で1つ。
 * 動かすのは操作の受け取り（input/）だけで、描画は active を読むだけとする。
 * 操作は描画を呼ばない。変わったときの描き直しは、呼び出し側が依頼する。
 */

/**
 * 薄い線を出している選択肢。
 * @typedef {object} ActiveMark
 * @property {number} page 選択肢のあるページ番号
 * @property {number} index ページの中で何番目の選択肢か（Page.choices の番号）
 */

/**
 * 薄い線の状態と、その操作の口。
 * @typedef {object} ChoiceMark
 * @property {Readonly<ActiveMark> | null} active いま線を出している選択肢（読み取り専用。なければ null）
 * @property {(page: number, index: number) => boolean} show 指定の選択肢に線を出す（変わったら true）
 * @property {() => boolean} hide 線を消す（出していたら true）
 */

/**
 * 薄い線の状態を作る。
 * @returns {ChoiceMark} 線を出していない状態
 */
export function createChoiceMark() {
  /** @type {Readonly<ActiveMark> | null} */
  let active = null;

  return {
    /**
     * いま線を出している選択肢。
     * @returns {Readonly<ActiveMark> | null} なければ null
     */
    get active() {
      return active;
    },

    /**
     * 指定の選択肢に線を出す。前に出していた線は消える。
     * @param {number} page 選択肢のあるページ番号
     * @param {number} index ページの中で何番目の選択肢か
     * @returns {boolean} 変わったら true、同じ選択肢なら false
     */
    show(page, index) {
      if (active?.page === page && active.index === index) return false;
      active = Object.freeze({ page, index });
      return true;
    },

    /**
     * 線を消す。
     * @returns {boolean} 出していたら true
     */
    hide() {
      const shown = active !== null;
      active = null;
      return shown;
    },
  };
}
