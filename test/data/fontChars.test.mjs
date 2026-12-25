/** @file `js/data/fontChars.js` の、書体のファイルから文字の番号を取り出す規則のテスト。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFontChars } from '../../js/data/fontChars.js';

/**
 * 2バイトの数の並びにする。
 * @param {...number} values 数
 * @returns {number[]} バイトの並び（大きい桁が先）
 */
const u16 = (...values) => values.flatMap((v) => [(v >> 8) & 0xff, v & 0xff]);

/**
 * 4バイトの数の並びにする。
 * @param {...number} values 数
 * @returns {number[]} バイトの並び（大きい桁が先）
 */
const u32 = (...values) => values.flatMap((v) => u16(v >>> 16, v & 0xffff));

/**
 * 解凍の代わりに、渡された列をそのまま返す。
 * @param {Uint8Array} bytes 列
 * @returns {Uint8Array} 同じ列
 */
const asIs = (bytes) => bytes;

/**
 * 小さな表を並べて、`cmap` の表を作る。
 * @param {...number[]} subtables 小さな表のバイトの並び
 * @returns {number[]} `cmap` の表
 */
function cmapOf(...subtables) {
  let offset = 4 + subtables.length * 8;
  const records = subtables.flatMap((subtable) => {
    const record = [...u16(3, 1), ...u32(offset)];
    offset += subtable.length;
    return record;
  });
  return [...u16(0, subtables.length), ...records, ...subtables.flat()];
}

/**
 * 形式4の小さな表を作る。
 * @param {{first: number, last: number, delta: number, rangeOffset: number}[]} segments 区間
 * @param {number[]} glyphs 区間のあとに置く、字の絵の番号の並び
 * @returns {number[]} 小さな表
 */
function format4(segments, glyphs = []) {
  const count = segments.length;
  const length = 16 + count * 8 + glyphs.length * 2;
  return u16(
    4, length, 0, count * 2, 0, 0, 0,
    ...segments.map((s) => s.last),
    0,
    ...segments.map((s) => s.first),
    ...segments.map((s) => s.delta),
    ...segments.map((s) => s.rangeOffset),
    ...glyphs,
  );
}

/**
 * 形式12の小さな表を作る。
 * @param {...number[]} groups `[最初の文字, 最後の文字, 最初の字の絵の番号]` の組
 * @returns {number[]} 小さな表
 */
function format12(...groups) {
  return [
    ...u16(12, 0),
    ...u32(16 + groups.length * 12, 0, groups.length),
    ...u32(...groups.flat()),
  ];
}

/**
 * WOFF2 のバイト列を組み立てる。圧縮はせず、表の中身をそのまま並べる。
 * @param {{entry: number[], data: number[]}[]} tables 目録の1項目と、表の中身の組
 * @returns {Uint8Array} WOFF2 のバイト列（うしろに、圧縮した列ではないバイトが付く）
 */
function woff2Of(tables) {
  const data = tables.flatMap((t) => t.data);
  const header = [
    0x77, 0x4f, 0x46, 0x32, ...u32(0x00010000, 0),
    ...u16(tables.length, 0), ...u32(0, data.length),
  ];
  while (header.length < 48) header.push(0);
  return new Uint8Array([...header, ...tables.flatMap((t) => t.entry), ...data, 0xee, 0xee]);
}

/**
 * `cmap` の表1つだけの目録の項目を作る。
 * @param {number[]} cmap `cmap` の表（127バイトより長くてもよい）
 * @returns {{entry: number[], data: number[]}} 目録の項目と中身
 */
function cmapTable(cmap) {
  const length = cmap.length < 128 ? [cmap.length] : [0x80 | (cmap.length >> 7), cmap.length & 0x7f];
  return { entry: [0, ...length], data: cmap };
}

/**
 * 文字の番号を、小さい順の配列にして読む。
 * @param {Uint8Array} bytes WOFF2 のバイト列
 * @returns {number[]} 文字の番号
 */
const charsOf = (bytes) => [...readFontChars(bytes, asIs)].sort((a, b) => a - b);

test('形式4の区間の、最初の字から最後の字までを取り出し、字の絵が 0 の字は入れない', () => {
  const cmap = cmapOf(format4([
    // 0x0042 は (0x42 + 0xFFBE) が 0 になる
    { first: 0x0041, last: 0x0043, delta: 0xffbe, rangeOffset: 0 },
    { first: 0x3041, last: 0x3043, delta: 5, rangeOffset: 0 },
    { first: 0xffff, last: 0xffff, delta: 1, rangeOffset: 0 },
  ]));
  assert.deepEqual(charsOf(woff2Of([cmapTable(cmap)])), [0x41, 0x43, 0x3041, 0x3042, 0x3043]);
});

test('形式4の字の絵の番号の並びを引く区間では、並びの 0 の字を入れない', () => {
  const cmap = cmapOf(format4(
    [
      // この区間の rangeOffset の場所から、4バイト先が並びの先頭
      { first: 0x4e00, last: 0x4e03, delta: 2, rangeOffset: 4 },
      // この区間の rangeOffset の場所から、10バイト先が並びの5つ目
      { first: 0xffff, last: 0xffff, delta: 1, rangeOffset: 0 },
    ],
    // 0xFFFE は、delta の 2 を足すと 0 になる
    [7, 0, 0xfffe, 9],
  ));
  assert.deepEqual(charsOf(woff2Of([cmapTable(cmap)])), [0x4e00, 0x4e03]);
});

test('形式12の区間の、最初の字から最後の字までを取り出し、字の絵が 0 の字は入れない', () => {
  const cmap = cmapOf(format12([0x100, 0x102, 0], [0x3000, 0x3000, 4], [0x20000, 0x20002, 10]));
  assert.deepEqual(
    charsOf(woff2Of([cmapTable(cmap)])),
    [0x101, 0x102, 0x3000, 0x20000, 0x20001, 0x20002],
  );
});

test('形式4と形式12を合わせ、ほかの形式の小さな表は読まない', () => {
  const format6 = u16(6, 12, 0, 0x61, 1, 3);
  const cmap = cmapOf(
    format4([{ first: 0x41, last: 0x41, delta: 1, rangeOffset: 0 }]),
    format6,
    format12([0x20000, 0x20000, 2]),
  );
  assert.deepEqual(charsOf(woff2Of([cmapTable(cmap)])), [0x41, 0x20000]);
});

test('前にある表の変形の有無にかかわらず、cmap の位置が求まる', () => {
  const cmap = cmapOf(format12([0x3042, 0x3042, 1]));
  /**
   * 0 でないバイトで埋めた、表の中身を作る。
   * @param {number} length 長さ
   * @returns {number[]} バイトの並び
   */
  const junk = (length) => new Array(length).fill(0xaa);
  const before = {
    '版0の glyf（変形あり。長さは2バイトの数）': { entry: [10, 0x83, 0x00, 0x81, 0x48], data: junk(200) },
    '版0の loca（変形あり。変形後は 0）': { entry: [11, 0x20, 0x00], data: [] },
    '版3の glyf（変形なし）': { entry: [0xc0 | 10, 0x07], data: junk(7) },
    '版3の loca（変形なし）': { entry: [0xc0 | 11, 0x06], data: junk(6) },
    '版0のほかの表（変形なし）': { entry: [1, 0x05], data: junk(5) },
    '版1の hmtx（変形あり）': { entry: [0x40 | 3, 0x09, 0x04], data: junk(4) },
    '4バイトの名前が続く表': { entry: [63, 0x61, 0x62, 0x63, 0x64, 0x03], data: junk(3) },
  };
  for (const [name, table] of Object.entries(before)) {
    assert.deepEqual(charsOf(woff2Of([table, cmapTable(cmap)])), [0x3042], name);
  }
  assert.deepEqual(charsOf(woff2Of([...Object.values(before), cmapTable(cmap)])), [0x3042]);
});

test('圧縮した長さの分だけを解凍に渡し、大きな領域の一部の列も読める', () => {
  const cmap = cmapOf(format12([0x3042, 0x3042, 1]));
  const file = woff2Of([cmapTable(cmap)]);
  const pooled = new Uint8Array(file.length + 8);
  pooled.set(file, 8);
  let received = null;
  const chars = readFontChars(pooled.subarray(8), (compressed) => {
    received = [...compressed];
    const result = new Uint8Array(compressed.length + 3);
    result.set(compressed, 3);
    return result.subarray(3);
  });
  assert.deepEqual(received, cmap);
  assert.deepEqual([...chars], [0x3042]);
});

test('WOFF2 でない値は Error になる', () => {
  const notWoff2 = woff2Of([cmapTable(cmapOf(format12([0x3042, 0x3042, 1])))]);
  notWoff2[3] = 0x46; // wOFF
  assert.throws(() => readFontChars(notWoff2, asIs), { name: 'Error', message: /WOFF2/ });
  assert.throws(() => readFontChars(new Uint8Array(0), asIs), { name: 'Error', message: /WOFF2/ });
});

test('cmap がない値は Error になる', () => {
  const bytes = woff2Of([{ entry: [1, 0x04], data: [1, 2, 3, 4] }]);
  assert.throws(() => readFontChars(bytes, asIs), { name: 'Error', message: /cmap/ });
});
