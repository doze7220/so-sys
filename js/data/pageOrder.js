/**
 * @file ページ番号から、見開きで向かい合うページの組を求める。
 */

/**
 * 見開きの2ページ。右綴じ・縦書きなので、番号の小さい方が右に来る。
 * @typedef {object} Spread
 * @property {number} right 右のページの番号（偶数）
 * @property {number} left 左のページの番号（right + 1）
 */

/**
 * あるページを含む見開きを求める。ページ番号は1から数え、0 は表紙の裏を表す。
 * 右が偶数・左が奇数という組み合わせは、ここだけで決める。
 * @param {number} page ページ番号（0以上の整数）
 * @returns {Spread} そのページを含む見開き
 */
export function spreadOf(page) {
  const right = page % 2 === 0 ? page : page - 1;
  return { right, left: right + 1 };
}
