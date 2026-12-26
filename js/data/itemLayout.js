/**
 * @file 項目の番号・見出し・本文・選択肢・行き先の番号と、巻末の一言を、1ページの行のどこに置くかを決める。
 */

import { toKanjiNumber } from '../core/kanjiCount.js';
import { breakLines } from '../core/lineBreak.js';
import { PAGE_GRID } from '../core/pageSpec.js';
import { ENDING } from './itemFormat.js';

/** 空いたマスを埋める文字 */
const BLANK = '　';

/** 項目の番号の行と、選択肢の行の、字下げの字数 */
const INDENT = 2;

/** 項目の番号と、見出しの間に空ける字数 */
const HEADING_GAP = 1;

/** 選択肢の文と、行き先の番号の間に、最低限空ける字数 */
const GAP = 1;

/** 行き先の番号のあとに付ける言葉 */
const TO = 'へ';

/** 文を省いた選択肢の、行き先の番号のあとに付ける言葉 */
const GO_TO = 'へ進め';

/**
 * 行の後ろを空白で埋め、下の端（1行の最後のマス）で終わるように言葉を置く。
 * @param {string[]} line 行の上の側の文字（書き換えない）
 * @param {string} label 下の端に置く言葉
 * @returns {string[]} 1行の字数の行
 */
function placeAtBottom(line, label) {
  const chars = Array.from(label);
  const space = PAGE_GRID.chars - line.length - chars.length;
  return [...line, ...Array(space).fill(BLANK), ...chars];
}

/**
 * 選択肢1つ分の行を作る。
 * 行き先の番号が文の最後の行に入るかは、numberLength だけで決め、実際の番号の字数を使わない。
 * @param {import('./itemFormat.js').Choice} choice 選択肢
 * @param {(id: string) => number} numberOf 項目の ID から番号を返す関数
 * @param {number} numberLength 本の番号のうち最も長い漢数字の字数
 * @returns {string[][]} 選択肢の行の並び（前の空いた行は含まない）
 */
function layoutChoice(choice, numberOf, numberLength) {
  if (choice.text === null) {
    return [placeAtBottom([], toKanjiNumber(numberOf(choice.to)) + GO_TO)];
  }

  const lines = breakLines(choice.text, PAGE_GRID.chars - INDENT)
    .map((line) => [...Array(INDENT).fill(BLANK), ...line]);
  if (choice.to === ENDING) return lines;

  const label = toKanjiNumber(numberOf(choice.to)) + TO;
  const last = lines[lines.length - 1];
  if (last.length + GAP + numberLength + TO.length <= PAGE_GRID.chars) {
    lines[lines.length - 1] = placeAtBottom(last, label);
  } else {
    lines.push(placeAtBottom([], label));
  }
  return lines;
}

/**
 * 選択肢1つが、ページのどの行にあるか。行は 0 から数え、前の空いた行は含まない。
 * @typedef {object} ChoiceRows
 * @property {string} to 行き先の項目の ID、または ENDING
 * @property {number} first 最初の行の番号
 * @property {number} end 最後の行の次の番号
 */

/**
 * 項目1つを、1ページの行の並びにする。
 * 番号・見出し・本文・空いた行・選択肢・行き先の番号の置き場所と、どの行がどの選択肢かは、ここだけで決める。
 * 描く側と道具は、この結果を使い、行をほかで数え直さない。
 * 1行目は番号で、見出しがあれば1字空けて続ける。番号の行に収まらない見出しの字は切る
 * （収まる字数は headingRoom(numberLength)）。見出しの有無と長さで、行の数と位置は変わらない。
 * 描く側は、先頭の何行が見出しかを headingLines で知り、決め打ちしない。
 * 項目の番号はあとで本の持ち主によって変わるため、行の数と文の位置は番号で変えない。
 * そのため、行き先の番号が1行に入るかは、実際の番号ではなく numberLength で決める。
 * 1ページの行数を超えても切らずに返す（はみ出した行を数えられるようにする）。
 * @param {import('./itemFormat.js').Item} item 項目（書き換えない）
 * @param {object} numbering 番号の付け方
 * @param {(id: string) => number} numbering.numberOf 項目の ID から番号（1〜9999）を返す関数
 * @param {number} numbering.numberLength 本の番号のうち最も長い漢数字の字数（longestNumberLength の値）。実際の番号の字数より小さい値を渡してはならない（例外になることがある）
 * @returns {{lines: string[][], headingLines: number, choices: ChoiceRows[]}} lines は上から並べた行（各行は文字の配列。空いた行は空の配列）、
 *   headingLines は lines の先頭の、番号と見出しの行の数（いまはいつも 1）、
 *   choices は item.choices の順の、選択肢ごとの行き先と行の範囲
 */
export function layoutItem(item, { numberOf, numberLength }) {
  const heading = [...Array(INDENT).fill(BLANK), ...toKanjiNumber(numberOf(item.id))];
  if (item.heading !== undefined) {
    const title = Array.from(item.heading).slice(0, headingRoom(numberLength));
    heading.push(...Array(HEADING_GAP).fill(BLANK), ...title);
  }
  const body = item.text === '' ? [] : breakLines(item.text, PAGE_GRID.chars);
  const lines = [heading, ...body];
  const choices = item.choices.map((choice) => {
    lines.push([]);
    const first = lines.length;
    lines.push(...layoutChoice(choice, numberOf, numberLength));
    return { to: choice.to, first, end: lines.length };
  });
  return { lines, headingLines: 1, choices };
}

/**
 * 項目の見出しに使える字数を返す。字下げと、番号と、その後の空きを除いた、1行の残りの字数。
 * 番号の字数で行の収まりが変わらないように、実際の番号ではなく、本でいちばん長い番号の字数で求める。
 * 見出しを切る所（layoutItem）と、長すぎる見出しを知らせる所（storyCheck.js）は、この値を使う。
 * @param {number} numberLength 本の番号のうち最も長い漢数字の字数（longestNumberLength の値）
 * @returns {number} 見出しに使える字数
 */
export function headingRoom(numberLength) {
  return PAGE_GRID.chars - INDENT - numberLength - HEADING_GAP;
}

/**
 * 巻末の一言を、ページの中ほどに置いた行の並びにする。一言の置き場所は、ここだけで決める。
 * 1行の字数で行に分け、行の並びの前に空いた行を入れ、空でない行の頭に、どの行にも同じ数の全角の空白を入れる
 * （空白の数は、いちばん長い行で決める）。
 * 描く側と道具は、この結果を使い、行をほかで数え直さない。
 * 1ページの行数を超えても切らずに返す（はみ出した行を数えられるようにする）。
 * @param {string} text 一言の文字列（改行文字は段落の区切り）
 * @returns {string[][]} 上から並べた行（各行は文字の配列。空いた行は空の配列）
 */
export function layoutEpilogue(text) {
  const lines = breakLines(text, PAGE_GRID.chars);
  const top = Math.max(0, Math.floor((PAGE_GRID.lines - lines.length) / 2));
  const longest = Math.max(...lines.map((line) => line.length));
  const indent = Math.max(0, Math.floor((PAGE_GRID.chars - longest) / 2));
  return [
    ...Array.from({ length: top }, () => []),
    ...lines.map((line) => (line.length === 0 ? [] : [...Array(indent).fill(BLANK), ...line])),
  ];
}

/**
 * 1〜count の番号を漢数字にしたときの、最も長い字数を求める。
 * 漢数字の字数は数の大きさの順にならないので、すべての番号を調べる。1冊につき1回呼び、値を渡して使う。
 * @param {number} count 本の項目の数（0〜9999 の整数）
 * @returns {number} 最も長い字数（count が 0 なら 0）
 */
export function longestNumberLength(count) {
  let longest = 0;
  for (let n = 1; n <= count; n += 1) {
    longest = Math.max(longest, toKanjiNumber(n).length);
  }
  return longest;
}
