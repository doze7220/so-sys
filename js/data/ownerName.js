/** @file 本の持ち主の名前のそろえ方と、長さの上限を決める。 */

/** 持ち主の名前の長さの上限。文字番号（コードポイント）の数で数える。 */
export const OWNER_NAME_MAX = 12;

/**
 * 名前の前後から取り除く空白の文字番号。言語や正規表現の「空白」の範囲には頼らない。
 * U+0009〜U+000D、U+0020、U+00A0、U+1680、U+2000〜U+200A、U+2028、U+2029、U+202F、U+205F、U+3000、U+FEFF。
 * U+0085 と U+001C〜U+001F は取り除かない。
 */
const SPACE_CODES = new Set([
  0x0009, 0x000a, 0x000b, 0x000c, 0x000d, 0x0020, 0x00a0, 0x1680,
  0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a,
  0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff,
]);

/**
 * 書かれた文字列を、持ち主の名前にそろえる。名前をそろえるのはここだけで行う。
 * 手順は、次の順とする。
 *  1. NFKC にする。
 *  2. 前後の空白（`SPACE_CODES`）を取る。
 *  3. 文字番号の数で、先頭から `OWNER_NAME_MAX` 字にする。
 *  4. もう一度、前後の空白を取る。
 * そろえた名前をもう一度そろえても、変わらない。
 * @param {string} text 書かれた文字列
 * @returns {string} そろえた名前。何も残らなければ、名前なしを表す空の文字列
 */
export function cleanOwnerName(text) {
  const chars = trimSpaces(Array.from(text.normalize('NFKC')));
  return trimSpaces(chars.slice(0, OWNER_NAME_MAX)).join('');
}

/**
 * 字の並びから、前後の空白を取り除く。
 * @param {string[]} chars 文字番号1つずつに分けた字の並び
 * @returns {string[]} 前後の空白を除いた新しい並び
 */
function trimSpaces(chars) {
  let start = 0;
  let end = chars.length;
  while (start < end && SPACE_CODES.has(chars[start].codePointAt(0))) start += 1;
  while (end > start && SPACE_CODES.has(chars[end - 1].codePointAt(0))) end -= 1;
  return chars.slice(start, end);
}
