/** @file 書体のファイル（WOFF2）から、字のある文字の番号を取り出す。エンジンは使わない。 */

/** WOFF2 の先頭の4バイト（`wOF2`）。 */
const SIGNATURE = 0x774f4632;
/** WOFF2 のヘッダの長さ（バイト）。 */
const HEADER_LENGTH = 48;
/** 表の目録の、表の種類の番号。`UNKNOWN_TAG` は、4バイトの名前が続く。 */
const CMAP_TAG = 0;
const GLYF_TAG = 10;
const LOCA_TAG = 11;
const UNKNOWN_TAG = 63;

/**
 * 書体のファイルから、字の絵がある文字の番号を取り出す。
 * @param {Uint8Array} bytes WOFF2 のファイルの中身
 * @param {(compressed: Uint8Array) => Uint8Array} inflate WOFF2 の圧縮（Brotli）を解く関数
 * @returns {Set<number>} 字のある文字の番号（コードポイント）の集まり
 * @throws {Error} WOFF2 でないとき、`cmap` の表がないとき
 */
export function readFontChars(bytes, inflate) {
  const file = viewOf(bytes);
  if (bytes.length < HEADER_LENGTH || file.getUint32(0) !== SIGNATURE) {
    throw new Error('書体のファイルが WOFF2 ではない');
  }
  const { cmapOffset, dataOffset } = readDirectory(file, file.getUint16(12));
  if (cmapOffset === null) {
    throw new Error('書体のファイルに、文字の対応表（cmap）がない');
  }
  const compressed = bytes.subarray(dataOffset, dataOffset + file.getUint32(20));
  return readCmap(viewOf(inflate(compressed)), cmapOffset);
}

/**
 * バイト列を、大きい桁が先の数として読む窓にする。
 * @param {Uint8Array} bytes バイト列（大きな領域の一部でもよい）
 * @returns {DataView} `bytes` の範囲だけを指す窓
 */
function viewOf(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * 表の目録を読む。圧縮を解いた列には、表が目録の順にすき間なく並ぶ。
 * @param {DataView} file WOFF2 のファイル
 * @param {number} numTables 表の数
 * @returns {{cmapOffset: number|null, dataOffset: number}} 圧縮を解いた列の中の
 *   `cmap` の位置（ないときは null）と、ファイルの中の圧縮した列の位置
 */
function readDirectory(file, numTables) {
  let position = HEADER_LENGTH;
  let tableOffset = 0;
  let cmapOffset = null;
  for (let i = 0; i < numTables; i += 1) {
    const flags = file.getUint8(position);
    position += 1;
    const tag = flags & 0x3f;
    const version = flags >> 6;
    if (tag === UNKNOWN_TAG) position += 4;
    let length;
    [length, position] = readBase128(file, position);
    const plainVersion = tag === GLYF_TAG || tag === LOCA_TAG ? 3 : 0;
    // 変形した表は、圧縮を解いた列では変形後の長さになる
    if (version !== plainVersion) [length, position] = readBase128(file, position);
    if (tag === CMAP_TAG) cmapOffset = tableOffset;
    tableOffset += length;
  }
  return { cmapOffset, dataOffset: position };
}

/**
 * UIntBase128（7ビットずつ、続きがあるバイトは最上位ビットが1）の数を読む。
 * @param {DataView} file 読む列
 * @param {number} position 数の始まる位置
 * @returns {[number, number]} 数と、次に読む位置
 */
function readBase128(file, position) {
  let value = 0;
  let next = position;
  let byte;
  do {
    byte = file.getUint8(next);
    next += 1;
    value = value * 128 + (byte & 0x7f);
  } while (byte & 0x80);
  return [value, next];
}

/**
 * `cmap` の表の、形式4と形式12の小さな表を全部読む。
 * @param {DataView} data 圧縮を解いた列
 * @param {number} cmapOffset `cmap` の表の位置
 * @returns {Set<number>} 字の絵の番号が 0 でない文字の番号の集まり
 */
function readCmap(data, cmapOffset) {
  const chars = new Set();
  const count = data.getUint16(cmapOffset + 2);
  for (let i = 0; i < count; i += 1) {
    const start = cmapOffset + data.getUint32(cmapOffset + 4 + i * 8 + 4);
    const format = data.getUint16(start);
    if (format === 4) readFormat4(data, start, chars);
    if (format === 12) readFormat12(data, start, chars);
  }
  return chars;
}

/**
 * 形式4の小さな表（U+FFFF までの文字）を読む。
 * @param {DataView} data 圧縮を解いた列
 * @param {number} start 小さな表の位置
 * @param {Set<number>} chars 文字の番号を足す集まり
 * @returns {void}
 */
function readFormat4(data, start, chars) {
  const size = data.getUint16(start + 6); // 区間の数の2倍（1つの並びのバイト数）
  const ends = start + 14;
  const starts = ends + size + 2;
  const deltas = starts + size;
  const rangeOffsets = deltas + size;
  for (let i = 0; i < size; i += 2) {
    const first = data.getUint16(starts + i);
    const last = data.getUint16(ends + i);
    const delta = data.getUint16(deltas + i);
    const rangeOffset = data.getUint16(rangeOffsets + i);
    for (let code = first; code <= last; code += 1) {
      let glyph = code;
      if (rangeOffset !== 0) {
        // 位置は、この区間の rangeOffset を書いた所から数える
        glyph = data.getUint16(rangeOffsets + i + rangeOffset + (code - first) * 2);
        if (glyph === 0) continue;
      }
      if (((glyph + delta) & 0xffff) !== 0) chars.add(code);
    }
  }
}

/**
 * 形式12の小さな表（すべての文字）を読む。
 * @param {DataView} data 圧縮を解いた列
 * @param {number} start 小さな表の位置
 * @param {Set<number>} chars 文字の番号を足す集まり
 * @returns {void}
 */
function readFormat12(data, start, chars) {
  const count = data.getUint32(start + 12);
  for (let i = 0; i < count; i += 1) {
    const group = start + 16 + i * 12;
    const first = data.getUint32(group);
    const last = data.getUint32(group + 4);
    const firstGlyph = data.getUint32(group + 8);
    for (let code = first; code <= last; code += 1) {
      if (firstGlyph + (code - first) !== 0) chars.add(code);
    }
  }
}
