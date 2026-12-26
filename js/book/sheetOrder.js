/**
 * @file 紙の番号、表と裏のページ、左右に積まれた枚数、1つの面に見えるページを求める。
 */

import { spreadOf } from '../data/pageOrder.js';

/*
 * 紙は、本の始めから 0, 1, 2… と番号を振る。めくり終えた枚数を turned と呼び、
 * 紙 0 以上 turned 未満が右に、turned 以上が左に積まれている。
 * ページの数（pageCount）は偶数。
 *
 * 紙の数え方は、見開きでも片面でも同じで、いっしょに見えるページの組（開き）1つを紙1枚と数える。
 * 開き 0 が扉、開き n が n 番の中身（右に文、左に絵）、開き pageCount / 2 が巻末で、
 * 開きの番号は、そこを開いているときの turned と同じになる。片面で見える（読む）のは、
 * その開きの1ページ（扉か偶数のページ）だけで、絵のページは単独では開かない。
 * 見せ方による違いは、このファイルだけが知る。値が見せ方によらない関数にも mode を渡させ、
 * 使う側は、いつも見せ方を渡して尋ねる。
 *
 * 表紙と裏表紙は「板」と呼ぶ。表紙は紙の番号の始めの外側に置き、紙 -1 の番号を持つ。
 * 裏表紙は紙の番号の終わりの外側に置き、紙 totalSheets の番号を持つ。
 * 閉じた表紙は turned が FRONT_TURNED、閉じた裏表紙は turned が backTurned で表す。
 * 板は、紙の枚数（totalSheets、左右に積まれた枚数）にも、ページ数（pageCount）にも数えない。
 * 片面で裏表紙を閉じるときは、巻末のページを表に持つ板がめくれる。
 * 面の番号は、FRONT_COVER が表紙、0 が表紙の裏、1〜pageCount がページ、pageCount + 1 が裏表紙の裏、
 * backCover(pageCount) が裏表紙。
 */

/** 表紙の面の番号 */
export const FRONT_COVER = -1;

/** 表紙が閉じているときの、めくり終えた枚数 */
export const FRONT_TURNED = -1;

/**
 * 紙の見せ方。'spread' は開きの2ページを左右に見せ、'single' はそのうち1ページ（扉か偶数のページ）だけを見せる。
 * どちらも、開き1つを紙1枚と数える。
 * 値は view/layout.js の Layout の mode と同じ文字列にする。
 * @typedef {'spread' | 'single'} SheetMode
 */

/**
 * 動く範囲に含まれる板。'front' は表紙、'back' は裏表紙、'both' は両方（ページが1枚もない本）、null は板なし。
 * @typedef {'front' | 'back' | 'both' | null} Board
 */

/**
 * 紙1枚の表と裏のページ番号。
 * @typedef {object} SheetFaces
 * @property {number} front 表のページ番号
 * @property {number | null} back 裏のページ番号（無地なら null）
 */

/**
 * 下に見えているページと、左右に積まれた枚数。
 * pages の鍵は、view/layout.js の Slot の role と同じ名前にする。
 * pages は、何も寝ていない場所の鍵を持たない（鍵がなければ、そこに面はない）。
 * 値の null は、面はあるが無地であることを表す。両者を混ぜない。
 * @typedef {object} OpenSheets
 * @property {{ right?: number, left?: number } | { single?: number, right?: number | null }} pages
 *   置く場所ごとのページ番号（'spread' は right と left、'single' は single と right。
 *   'single' の right は、読み終えた側に見える面）
 * @property {{ left: number, right: number }} stacks 左右に積まれた紙の枚数
 */

/**
 * 浮いている紙1つ分の範囲。紙 first 以上 end 未満（板の番号を含む）がひとまとまりで浮いている。
 * @typedef {object} LeafRange
 * @property {number} first 浮いている最初の紙の番号
 * @property {number} end 浮いている最後の紙の次の番号
 */

/**
 * 浮いている紙1つ分の、板を除いた紙の番号の範囲。high - low が、その紙の枚数になる（板だけなら 0）。
 * @typedef {object} SheetSpan
 * @property {number} low 最初の紙の番号
 * @property {number} high 最後の紙の次の番号
 */

/**
 * 浮いている紙が何枚もあるときの、浮いている全体の範囲と、下に見えているページと、枚数。
 * @typedef {object} FloatSheets
 * @property {number} first 浮いている紙全体の最初の紙の番号（浮いていなければ、めくり終えた枚数）
 * @property {number} end 浮いている紙全体の最後の紙の次の番号（浮いていなければ、めくり終えた枚数）
 * @property {OpenSheets['pages']} pages 下に見えているページ（OpenSheets と同じ形）
 * @property {OpenSheets['stacks']} stacks 左右に積まれた紙の枚数
 * @property {SheetSpan[]} spans 浮いている紙ごとの範囲（渡した並びの順）
 */

/**
 * あるページを開いているときの、めくり終えた枚数。そのページを含む開きの番号で、見せ方によらない。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} page ページ番号（0以上の整数）
 * @returns {number} めくり終えた枚数
 */
export function turnedSheets(mode, page) {
  return spreadOf(page).right / 2;
}

/**
 * 紙の総数。見せ方によらない。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @returns {number} 紙の総数
 */
export function totalSheets(mode, pageCount) {
  return pageCount / 2;
}

/**
 * めくり終えた枚数の上限。見せ方によらない。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @returns {number} 上限
 */
export function maxTurned(mode, pageCount) {
  return pageCount / 2;
}

/**
 * 裏表紙の面の番号。
 * @param {number} pageCount 本のページ数
 * @returns {number} 面の番号
 */
export function backCover(pageCount) {
  return pageCount + 2;
}

/**
 * 裏表紙が閉じているときの、めくり終えた枚数。見せ方によらない。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @returns {number} めくり終えた枚数
 */
export function backTurned(mode, pageCount) {
  return pageCount / 2 + 1;
}

/**
 * ページがある紙の番号。ここでの紙は、表（奇数ページ）と裏（偶数ページ）を持つ物としての紙1枚で、
 * 番号は紙の見せ方によらず、見開きでめくる紙の番号と同じ。
 * 片面でめくれて見える紙 n（0 以上）は、表に開き n のページ（扉か偶数のページ）を見せ、裏は、裏表紙の板のほかは無地で、
 * 物としての紙とはページの組が違う。開き n（1 以上。巻末を含む）のページは物としての紙 n-1 の裏なので、
 * そのページを渡すと n-1 が返る（扉は 0）。
 * @param {number} pageCount 本のページ数
 * @param {number} page ページ番号
 * @returns {number | null} 紙の番号（0から）。page が 1〜pageCount の整数でなければ null（表紙・裏表紙・見返し）
 */
export function paperOf(pageCount, page) {
  if (!Number.isInteger(page) || page < 1 || page > pageCount) return null;
  return Math.floor((page - 1) / 2);
}

/**
 * その見せ方で、ページ page のある面に重ねて見せるページの並び。先頭が、その面の主のページ。
 * 片面では、項目の文と絵の2ページを1つの面に重ねる（扉と巻末は1ページだけ）。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} page その面のページ番号
 * @returns {number[]} 見開きは [page]。片面の項目は [文, 絵]、扉と巻末は [page]。
 *   page が 1〜pageCount の整数でなければ空
 */
export function openedPages(mode, pageCount, page) {
  if (paperOf(pageCount, page) === null) return [];
  if (mode === 'spread' || page === 1 || page === pageCount) return [page];
  const { right, left } = spreadOf(page);
  return [right, left];
}

/**
 * 紙か板を1つめくった先の、めくり終えた枚数。
 * ページが1枚もない本は、表紙と裏表紙の間を直接移る。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} turned いまのめくり終えた枚数（FRONT_TURNED 以上 backTurned 以下）
 * @param {1 | -1} direction 進むとき +1、戻るとき -1
 * @returns {number | null} めくった先の枚数（その向きに何もなければ null）
 */
export function stepTurned(mode, pageCount, turned, direction) {
  const back = backTurned(mode, pageCount);
  if (pageCount === 0) {
    if (turned === FRONT_TURNED && direction > 0) return back;
    if (turned === back && direction < 0) return FRONT_TURNED;
    return null;
  }
  const next = turned + direction;
  return next < FRONT_TURNED || next > back ? null : next;
}

/**
 * 紙 first 以上 end 未満が動くときに、その範囲に含まれる板。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} first 浮いている最初の紙の番号
 * @param {number} end 浮いている最後の紙の次の番号
 * @returns {Board} 含まれる板
 */
export function boardOf(mode, pageCount, first, end) {
  const front = first < 0;
  const back = end === backTurned(mode, pageCount);
  if (front && back) return 'both';
  if (front) return 'front';
  return back ? 'back' : null;
}

/**
 * その向きへ、あと何枚めくれるか。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} turned めくり終えた枚数（0 以上 maxTurned 以下）
 * @param {1 | -1} direction 進むとき +1、戻るとき -1
 * @returns {number} めくれる枚数（0以上）
 */
export function turnableSheets(mode, pageCount, turned, direction) {
  return direction > 0 ? maxTurned(mode, pageCount) - turned : turned;
}

/**
 * その枚数をめくって開いたときに、読んでいるページ（片面で見えるページ）。扉か偶数のページで、見せ方によらない。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} turned めくり終えた枚数（0 以上 maxTurned 以下）
 * @returns {number} ページ番号
 */
export function pageOfTurned(mode, turned) {
  // 表紙の裏の開き（右が 0）では、1ページ目（扉）を読んでいることにする
  return turned === 0 ? 1 : 2 * turned;
}

/**
 * 紙か板の、表と裏のページ。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} sheet 紙の番号（板の番号を含む）
 * @returns {SheetFaces} 表と裏
 */
export function sheetFaces(mode, pageCount, sheet) {
  // 見開きの式は、板でもそのまま合う
  if (mode === 'spread') {
    return { front: 2 * sheet + 1, back: 2 * sheet + 2 };
  }
  // 片面の紙の表は、その番号の開きで見えるページ。裏は、両端の面のほかは無地
  const front = sheet === -1 ? FRONT_COVER : pageOfTurned(mode, sheet);
  let back = null;
  if (sheet === -1) back = 0;
  else if (sheet === totalSheets(mode, pageCount)) back = backCover(pageCount);
  return { front, back };
}

/**
 * 紙 first 以上 end 未満をまとめた束の、表と裏のページ。
 * 表は最初の紙の表、裏は最後の紙の裏になる。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} first 束の最初の紙の番号
 * @param {number} end 束の最後の紙の次の番号（first より大きい）
 * @returns {SheetFaces} 表と裏
 */
export function bundleFaces(mode, pageCount, first, end) {
  return {
    front: sheetFaces(mode, pageCount, first).front,
    back: sheetFaces(mode, pageCount, end - 1).back,
  };
}

/**
 * 紙の番号を、紙の範囲に丸める。板は紙の枚数に数えないので、枚数はこれを通してから数える。
 * @param {number} sheet 紙の番号（板の番号を含む）
 * @param {number} total 紙の総数
 * @returns {number} 0 以上 total 以下に丸めた値
 */
function withinSheets(sheet, total) {
  return Math.min(Math.max(sheet, 0), total);
}

/**
 * 紙 first 以上 end 未満が宙に浮いているときの、下に見えているページと、左右に積まれた枚数。
 * めくっていないときは、first と end の両方にめくり終えた枚数を渡す。
 * 片面でも、右には読み終えた枚数を返す。片面で右の厚みを見せるかは、描く側が決める。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} first 浮いている最初の紙の番号
 * @param {number} end 浮いている最後の紙の次の番号
 * @returns {OpenSheets} 見えているページと枚数
 */
export function openSheets(mode, pageCount, first, end) {
  const total = totalSheets(mode, pageCount);
  const stacks = { left: total - withinSheets(end, total), right: withinSheets(first, total) };
  const back = backTurned(mode, pageCount);
  const pages = {};
  if (mode === 'spread') {
    if (first >= 0) pages.right = 2 * first;
    if (end !== back) pages.left = 2 * end + 1;
  } else {
    if (end !== back) pages.single = end < 0 ? FRONT_COVER : pageOfTurned(mode, end);
    if (first === back) pages.right = backCover(pageCount);
    else if (first >= 0) pages.right = null;
  }
  return { pages, stacks };
}

/**
 * 浮いている紙の並びから、浮いている全体の範囲と、下に見えているページと、枚数を求める。
 * 浮いている紙の枚数の数え方はここだけで決め、描く側もこの関数を使って数え直さない。
 * 浮いている紙どうしは、紙の番号が重ならず続いていること（このとき、
 * stacks.left + stacks.right と、spans の high - low の合計が、紙の総数になる）。
 * @param {SheetMode} mode 紙の見せ方
 * @param {number} pageCount 本のページ数
 * @param {number} turned めくり終えた枚数（浮いている紙がないときだけ使う）
 * @param {ReadonlyArray<Readonly<LeafRange>>} leaves 浮いている紙の並び（なければ空）
 * @returns {FloatSheets} 範囲と、見えているページと、枚数
 */
export function floatSheets(mode, pageCount, turned, leaves) {
  const total = totalSheets(mode, pageCount);
  const first = leaves.length === 0 ? turned : Math.min(...leaves.map((leaf) => leaf.first));
  const end = leaves.length === 0 ? turned : Math.max(...leaves.map((leaf) => leaf.end));
  const spans = leaves.map((leaf) => ({
    low: withinSheets(leaf.first, total),
    high: withinSheets(leaf.end, total),
  }));
  return { first, end, ...openSheets(mode, pageCount, first, end), spans };
}
