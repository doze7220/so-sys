/**
 * @file 持ち主の名前のそろえ方の規則（js/data/ownerName.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER_NAME_MAX, cleanOwnerName } from '../../js/data/ownerName.js';

test('全角の英字と前後の空白は、半角の名前と同じになる', () => {
  assert.equal(cleanOwnerName('\u3000Ａｌｉｃｅ\u3000'), 'Alice');
  assert.equal(cleanOwnerName('Alice'), 'Alice');
});

test('長さの上限は12字で、13字は12字になる', () => {
  assert.equal(OWNER_NAME_MAX, 12);
  assert.equal(cleanOwnerName('あいうえおかきくけこさしす'), 'あいうえおかきくけこさし');
});

test('基本多言語面の外の字は、1字と数える', () => {
  const name = '\u{20BB7}'.repeat(13);
  assert.equal(cleanOwnerName(name), '\u{20BB7}'.repeat(12));
});

test('12字に切ったあとの、末尾の空白も取れる', () => {
  assert.equal(cleanOwnerName('あいうえおかきくけこさ\u3000し'), 'あいうえおかきくけこさ');
});

test('空白だけの名前は、空になる', () => {
  assert.equal(cleanOwnerName(''), '');
  assert.equal(cleanOwnerName(' \t\r\n\u00A0\u2028\u3000'), '');
});

test('そろえた名前は、もう一度そろえても変わらない', () => {
  const samples = ['\u3000Ａｌｉｃｅ\u3000', 'あいうえおかきくけこさ し', 'ｶﾞ'.repeat(13), '㍿'.repeat(5)];
  for (const sample of samples) {
    const name = cleanOwnerName(sample);
    assert.equal(cleanOwnerName(name), name);
  }
});

test('前後の U+FEFF は取れ、U+0085 と U+001C〜U+001F は残る', () => {
  assert.equal(cleanOwnerName('\uFEFFあ\uFEFF'), 'あ');
  for (const code of [0x0085, 0x001c, 0x001d, 0x001e, 0x001f]) {
    const mark = String.fromCodePoint(code);
    assert.equal(cleanOwnerName(`${mark}あ${mark}`), `${mark}あ${mark}`);
  }
});
