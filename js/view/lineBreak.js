/**
 * @file 本文の文字列を、禁則を守って行に分ける（描画をしない純粋な計算）。
 */

/** 行の末尾の外へぶら下げられる句読点 */
const HANGING = new Set('、。，．');

/** 行頭に置けない文字 */
const NOT_AT_HEAD = new Set('、。，．・：；？！）」』】〉》…‥ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ々〜');

/** 行末に置けない文字 */
const NOT_AT_TAIL = new Set('（「『【〈《');

/** 2つ続いたときに、間で行を分けない文字（三点リーダ、ダッシュ） */
const UNBREAKABLE_PAIR = new Set('…‥—―');

/**
 * rest の先頭から end 字を1行にしたときに、禁則を守れるかを調べる。
 * @param {string[]} rest 段落の残りの文字（end より長い）
 * @param {number} end 行に入れる字数（1以上）
 * @returns {boolean} 守れるなら true
 */
function canBreakAt(rest, end) {
  const tail = rest[end - 1];
  const head = rest[end];
  return !NOT_AT_HEAD.has(head)
    && !NOT_AT_TAIL.has(tail)
    && !(tail === head && UNBREAKABLE_PAIR.has(tail));
}

/**
 * 次の1行に入れる字数を決める。
 * @param {string[]} rest 段落の残りの文字（charsPerLine より長い）
 * @param {number} charsPerLine 1行の字数
 * @returns {number} 行に入れる字数。句読点をぶら下げるときだけ charsPerLine + 1
 */
function lineLength(rest, charsPerLine) {
  // 句読点の次も行頭に置けない文字なら、ぶら下げずに次の行へ送る
  if (HANGING.has(rest[charsPerLine]) && !NOT_AT_HEAD.has(rest[charsPerLine + 1])) {
    return charsPerLine + 1;
  }
  for (let end = charsPerLine; end >= 1; end -= 1) {
    if (canBreakAt(rest, end)) return end;
  }
  // どこで分けても直らないときは、必ず終わるように字数どおりで切る
  return charsPerLine;
}

/**
 * 本文を行に分ける。改行文字は段落の区切りで、空の段落は空の行1つになる。
 * @param {string} text 本文
 * @param {number} charsPerLine 1行の字数（1以上の整数）
 * @returns {string[][]} 行の配列。各行は文字の配列（ぶら下げた行は charsPerLine + 1 字）
 */
export function breakLines(text, charsPerLine) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let rest = Array.from(paragraph);
    while (rest.length > charsPerLine) {
      const length = lineLength(rest, charsPerLine);
      lines.push(rest.slice(0, length));
      rest = rest.slice(length);
      // ぶら下げで段落が終わったときは、空の行を足さない
      if (rest.length === 0) break;
    }
    if (rest.length > 0 || paragraph === '') lines.push(rest);
  }
  return lines;
}
