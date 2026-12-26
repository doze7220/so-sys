/**
 * @file 紙1枚ごとの折り目とシワ、折り目の説明を出したかを持ち、
 * 折る・戻すの決まりと、どの面にどの折り目とシワが見えるかの決まりを守る。
 */

import { openedPages, paperOf } from './sheetOrder.js';

/** @typedef {import('./sheetOrder.js').SheetMode} SheetMode */

/**
 * 保存してあった状態。検査を通した値を渡す（ここでは検査し直さない）。
 * @typedef {object} SavedFolds
 * @property {ReadonlyArray<number>} folds 折ったページの並び（1枚の紙に1つまで）
 * @property {ReadonlyArray<number>} creases シワのある紙の番号の並び（folds の紙を含む）
 * @property {boolean} explained 折り目の説明を出したか
 */

/**
 * 折り目を切り替えた結果。
 * @typedef {object} FoldToggle
 * @property {number} page 折ったときは面の主のページ。戻したときは、戻す前に見えていた代表の折ったページ
 * @property {boolean} folded いま折れていれば true
 */

/**
 * 面1つに見える折り目とシワ。
 * @typedef {object} FoldFace
 * @property {number | null} page 代表の折ったページ（moving が true なら動いている角のページ。なければ null）
 * @property {boolean} flap page がこの面に重ねたページ（openedPages）なら true（折り返した三角が見える）。
 *   false で page があれば、裏の側で折ったので欠けて見える
 * @property {number | null} crease 見えるシワの紙の番号（なければ null）
 * @property {boolean} moving page が引数 moving のページなら true
 */

/**
 * 折り目とシワの状態と、その操作の口。操作は描画を呼ばない。
 * 「紙」は sheetOrder.js の paperOf が返す番号で、紙の見せ方が変わっても残る。
 * 折り目とシワは、ここだけで持つ。本と組で作り、別の本には持ち越さない。
 * @typedef {object} BookFolds
 * @property {ReadonlyArray<number>} pages 折ったページ（小さい順。凍結した写し）
 * @property {ReadonlyArray<number>} creases シワのある紙の番号（小さい順。凍結した写し）
 * @property {number} count 折り目の数
 * @property {boolean} explained 折り目の説明を出したか
 * @property {(mode: SheetMode, page: number, moving?: number | null) => FoldFace | null} faceOf
 *   面に見える折り目とシワを返す
 * @property {(mode: SheetMode, page: number) => FoldToggle | null} toggle 面の角を折るか戻す
 * @property {() => boolean} explain 説明をまだ出していなければ、出したことにして true を返す
 */

/**
 * 保存してあった状態から、折り目とシワの状態を作る。作るときは onChange を呼ばない。
 * @param {number} pageCount 本のページ数
 * @param {SavedFolds} saved 保存してあった状態（書き換えない）
 * @param {() => void} onChange 状態が変わったときだけ呼ぶ
 * @returns {BookFolds} 新しい状態
 */
export function createBookFolds(pageCount, saved, onChange) {
  /** @type {Map<number, number>} 紙の番号 → 折ったページ */
  const folds = new Map(saved.folds.map((page) => [paperOf(pageCount, page), page]));
  /** @type {Set<number>} シワのある紙の番号 */
  const creases = new Set(saved.creases);
  let explained = saved.explained;

  /**
   * 数の並びを、小さい順の凍結した写しにする。
   * @param {Iterable<number>} values 数の集まり
   * @returns {ReadonlyArray<number>} 凍結した写し
   */
  function sorted(values) {
    return Object.freeze([...values].sort((a, b) => a - b));
  }

  /**
   * そのページが折れていれば true。
   * @param {number} page ページ番号（1〜pageCount）
   * @returns {boolean} そのページで折ってあるか
   */
  function isFolded(page) {
    return folds.get(paperOf(pageCount, page)) === page;
  }

  /**
   * ページ page で折った折り目が、opened を重ねた面に見えるか。
   * @param {ReadonlyArray<number>} opened 面に重ねたページ（openedPages。空でないこと）
   * @param {number} page 折ったページ
   * @returns {boolean} opened のページか、主のページと同じ紙のページなら true
   */
  function isSeen(opened, page) {
    return opened.includes(page) || paperOf(pageCount, page) === paperOf(pageCount, opened[0]);
  }

  /**
   * 面に見える折り目の、折ったページ。先頭が代表。
   * @param {ReadonlyArray<number>} opened 面に重ねたページ（空でないこと）
   * @returns {number[]} 同じ側で折ったもの（opened の順）、裏の側で折ったものの順
   */
  function seenFolds(opened) {
    const front = opened.filter(isFolded);
    const main = folds.get(paperOf(pageCount, opened[0]));
    return main === undefined || opened.includes(main) ? front : [...front, main];
  }

  /**
   * 面に見えるシワの紙の番号。主のページの紙を先にする。
   * 重ねたほかのページの紙のシワは、その紙が面の外のページで折られている間は見せない。
   * @param {ReadonlyArray<number>} opened 面に重ねたページ（空でないこと）
   * @returns {number | null} 紙の番号（見えるシワがなければ null）
   */
  function seenCrease(opened) {
    const paper = opened
      .map((page) => paperOf(pageCount, page))
      .find((each, i) => creases.has(each)
        && (i === 0 || !folds.has(each) || opened.includes(folds.get(each))));
    return paper ?? null;
  }

  return {
    /**
     * 折ったページ。
     * @returns {ReadonlyArray<number>} 小さい順の、凍結した写し
     */
    get pages() {
      return sorted(folds.values());
    },

    /**
     * シワのある紙の番号。
     * @returns {ReadonlyArray<number>} 小さい順の、凍結した写し
     */
    get creases() {
      return sorted(creases);
    },

    /**
     * 折り目の数。
     * @returns {number} 折れている紙の枚数
     */
    get count() {
      return folds.size;
    },

    /**
     * 折り目の説明を出したか。
     * @returns {boolean} 出したら true
     */
    get explained() {
      return explained;
    },

    /**
     * ページ page のある面に見える折り目とシワ。状態は変えない。
     * 面には openedPages(mode, pageCount, page) のページを重ね、先頭を主のページとする。
     *
     * 見える折り目は、次のどちらかに当たるものだけ。
     * 1. 折ったページが、重ねたページに入っている（同じ側で折った。折り返した三角が見える）
     * 2. 折ったページの紙が、主のページの紙と同じ（裏の側で折った。欠けて見える）
     * 2つあるときの代表は、1 を先にし、1 が2つなら重ねた順（文、絵）で選ぶ。
     * シワは、主のページの紙にあればそれ。なければ、絵のページの紙にあり、その紙が
     * 次の項目の文の側で折られていないときだけ、それ。
     *
     * 片面の項目 n（文 2n、絵 2n+1）での見え方と、触れたとき（toggle）。
     * | 折ってあるページ | 見え方 | 触れると |
     * |---|---|---|
     * | 文 2n | 三角 | 2n が戻る |
     * | 絵 2n+1 | 三角 | 2n+1 が戻る |
     * | 文 2n と絵 2n+1 | 三角（代表は文） | 両方が戻る |
     * | 前の項目の絵 2n-1（n=1 では扉） | 欠け | 2n-1 が戻る |
     * | 前の項目の絵 2n-1 と、この項目の絵 2n+1 | 三角（代表は絵） | 両方が戻る |
     * | 次の項目の文 2n+2 だけ | 何も見えない（その紙のシワも出さない） | 文 2n で折る |
     * | なし | シワがあればシワだけ | 文 2n で折る |
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} page その面のページ番号
     * @param {number | null} [moving] 動いている途中の角のページ（なければ null）。
     *   この面に見える折り目に当たるときは、折り目の代わりにこのページで答える
     * @returns {FoldFace | null} 見え方。page が範囲の外なら null
     */
    faceOf(mode, page, moving = null) {
      const opened = openedPages(mode, pageCount, page);
      if (opened.length === 0) return null;
      const isMoving = moving !== null && isSeen(opened, moving);
      const shown = isMoving ? moving : seenFolds(opened)[0] ?? null;
      return {
        page: shown,
        flap: opened.includes(shown),
        crease: seenCrease(opened),
        moving: isMoving,
      };
    },

    /**
     * 面に見える折り目（faceOf の決まり）があれば、すべて戻し、なければ主のページで折る。
     * 折ったときにシワを足し、戻してもシワは消さない。onChange は1回だけ呼ぶ。
     * @param {SheetMode} mode 紙の見せ方
     * @param {number} page 角に触れたページの番号
     * @returns {FoldToggle | null} 切り替えた結果。ページが範囲の外なら null（何も変えない）
     */
    toggle(mode, page) {
      const opened = openedPages(mode, pageCount, page);
      if (opened.length === 0) return null;
      const seen = seenFolds(opened);
      if (seen.length === 0) {
        const paper = paperOf(pageCount, opened[0]);
        folds.set(paper, opened[0]);
        creases.add(paper);
      } else {
        for (const folded of seen) folds.delete(paperOf(pageCount, folded));
      }
      onChange();
      return { page: seen[0] ?? opened[0], folded: seen.length === 0 };
    },

    /**
     * 折り目の説明を出したことにする。
     * @returns {boolean} まだ出していなければ true（呼び出し側は、このときだけ説明を出す）
     */
    explain() {
      if (explained) return false;
      explained = true;
      onChange();
      return true;
    },
  };
}
