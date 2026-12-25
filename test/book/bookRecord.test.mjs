/**
 * @file 本ごとの端末の記録の、読む・書く・消すと、読んだ値の検査の規則（js/book/bookRecord.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookFolds } from '../../js/book/bookFolds.js';
import { createBookRecord, renewedRecord } from '../../js/book/bookRecord.js';
import { createBookState } from '../../js/book/bookState.js';

/** 記録がないときの記録 */
const EMPTY = { page: 1, folds: [], creases: [], explained: false };

/**
 * 中身を Map に持つ、偽物の localStorage を作る。
 * @returns {{data: Map<string, string>, calls: string[], getItem: (key: string) => string | null,
 *   setItem: (key: string, value: string) => void, removeItem: (key: string) => void}}
 *   data は中身、calls は呼ばれた操作の名前
 */
function fakeStorage() {
  const data = new Map();
  const calls = [];
  return {
    data,
    calls,
    /**
     * 値を読む。
     * @param {string} key 名前
     * @returns {string | null} 値（なければ null）
     */
    getItem(key) {
      calls.push('getItem');
      return data.has(key) ? data.get(key) : null;
    },
    /**
     * 値を書く。
     * @param {string} key 名前
     * @param {string} value 値
     * @returns {void}
     */
    setItem(key, value) {
      calls.push('setItem');
      data.set(key, String(value));
    },
    /**
     * 値を消す。
     * @param {string} key 名前
     * @returns {void}
     */
    removeItem(key) {
      calls.push('removeItem');
      data.delete(key);
    },
  };
}

/**
 * globalThis.localStorage を置いて仕事を行い、終わったら元に戻す。
 * @param {PropertyDescriptor | null} descriptor 置くプロパティの定義（null なら localStorage がない状態にする）
 * @param {() => void} action 行う仕事
 * @returns {void}
 */
function withProperty(descriptor, action) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  delete globalThis.localStorage;
  if (descriptor !== null) {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });
  }
  try {
    action();
  } finally {
    delete globalThis.localStorage;
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
  }
}

/**
 * 偽物の localStorage を置いて仕事を行う。
 * @param {(storage: ReturnType<typeof fakeStorage>) => void} action 偽物を受け取って行う仕事
 * @returns {void}
 */
function withStorage(action) {
  const storage = fakeStorage();
  withProperty({ value: storage }, () => action(storage));
}

/**
 * 白いページを並べた、作り物の本を作る。
 * @param {number} pageCount ページ数（偶数）
 * @returns {{id: string, title: string, cover: {leather: string}, pages: {type: string}[]}} 本
 */
function makeBook(pageCount) {
  return {
    id: 'kari',
    title: '作り物の本',
    cover: { leather: '#123456' },
    pages: Array.from({ length: pageCount }, () => ({ type: 'blank' })),
  };
}

/**
 * 保存してある文字列を置いて、6ページの本の記録を読む。
 * @param {string} text 端末に置く文字列
 * @param {number} [pageCount] 本のページ数
 * @returns {{page: number, folds: number[], creases: number[], explained: boolean}}
 *   読んだ記録（並びは小さい順にそろえた写し）
 */
function readText(text, pageCount = 6) {
  let result;
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', text);
    const { saved } = createBookRecord('kari', pageCount);
    result = {
      page: saved.page,
      folds: [...saved.folds].sort((a, b) => a - b),
      creases: [...saved.creases].sort((a, b) => a - b),
      explained: saved.explained,
    };
  });
  return result;
}

/**
 * 版 1 の記録に、指定の項目を載せて読む。
 * @param {object} fields 記録の項目
 * @param {number} [pageCount] 本のページ数
 * @returns {ReturnType<typeof readText>} 読んだ記録
 */
function readFields(fields, pageCount) {
  return readText(JSON.stringify({ v: 1, ...fields }), pageCount);
}

/**
 * 6ページの本を4ページ目まで読み、1ページ目を折り、5ページ目を折って戻し、説明を出した状態を書く。
 * @param {string} id 本の識別子
 * @returns {import('../../js/book/bookRecord.js').BookRecord} 書いたあとの記録の口
 */
function saveSample(id) {
  const record = createBookRecord(id, 6);
  const book = createBookState(makeBook(6));
  book.goTo(4);
  const folds = createBookFolds(6, record.saved, () => {});
  folds.toggle(1);
  folds.toggle(5);
  folds.toggle(5);
  folds.explain();
  record.save(book, folds);
  return record;
}

test('書いて読むと同じになり、作るときに読んだ記録は save で変わらない', () => {
  withStorage((storage) => {
    const record = saveSample('kari');
    assert.deepStrictEqual(record.saved, EMPTY);
    assert.deepStrictEqual(JSON.parse(storage.data.get('so-sys:book:kari')), {
      v: 1, page: 4, folds: [1], creases: [0, 2], explained: true,
    });
    assert.deepStrictEqual(createBookRecord('kari', 6).saved, {
      page: 4, folds: [1], creases: [0, 2], explained: true,
    });
  });
});

test('remove のあとは、記録がないものになる', () => {
  withStorage((storage) => {
    saveSample('kari').remove();
    assert.equal(storage.data.size, 0);
    assert.deepStrictEqual(createBookRecord('kari', 6).saved, EMPTY);
  });
});

test('版が違う値、オブジェクトでない値、壊れた JSON は、記録がないものとする', () => {
  const fields = { page: 4, folds: [1], creases: [2], explained: true };
  const texts = [
    JSON.stringify({ v: 0, ...fields }),
    JSON.stringify({ v: 2, ...fields }),
    JSON.stringify({ v: '1', ...fields }),
    JSON.stringify(fields),
    '1', '"text"', 'true', 'null', '[1, 2]', '{"v": 1, "page": 4', '',
  ];
  for (const text of texts) {
    assert.deepStrictEqual(readText(text), EMPTY, text);
  }
  withStorage(() => {
    assert.deepStrictEqual(createBookRecord('kari', 6).saved, EMPTY);
  });
});

test('ページは、1〜ページ数の整数だけを使い、ほかは 1 になる', () => {
  for (const page of [1, 2, 6]) {
    assert.equal(readFields({ page }).page, page);
  }
  for (const page of [0, -1, 7, 2.5, '3', null]) {
    assert.equal(readFields({ page }).page, 1, `${page}`);
  }
  assert.equal(readFields({}).page, 1);
});

test('範囲の外の折り目と、同じ紙のあとの折り目は捨てる', () => {
  assert.deepStrictEqual(readFields({ folds: [0, 7, 2.5, '5', 1, 6] }).folds, [1, 6]);
  assert.deepStrictEqual(readFields({ folds: [3, 4] }).folds, [3]);
  assert.deepStrictEqual(readFields({ folds: [4, 3] }).folds, [4]);
  assert.deepStrictEqual(readFields({ folds: 3 }).folds, []);
});

test('範囲の外のシワは捨て、折った紙は必ずシワに入る', () => {
  assert.deepStrictEqual(readFields({ creases: [-1, 3, 1.5, '1', 0, 2] }).creases, [0, 2]);
  assert.deepStrictEqual(readFields({ folds: [1, 5] }).creases, [0, 2]);
  assert.deepStrictEqual(readFields({ folds: [3], creases: [1, 1] }).creases, [1]);
  assert.deepStrictEqual(readFields({ creases: 'x' }).creases, []);
});

test('explained は、true のときだけ true になる', () => {
  assert.equal(readFields({ explained: true }).explained, true);
  for (const explained of [false, 1, 'true', {}, null]) {
    assert.equal(readFields({ explained }).explained, false, `${explained}`);
  }
});

test('ページのない本の記録は、ページが 1 で、折り目もシワもない', () => {
  assert.deepStrictEqual(readFields({ page: 1, folds: [1], creases: [0] }, 0), EMPTY);
});

test('id が空の本では、読まず、書かず、消さない', () => {
  withStorage((storage) => {
    storage.data.set('so-sys:book:', JSON.stringify({ v: 1, page: 4 }));
    const record = saveSample('');
    record.remove();
    assert.deepStrictEqual(record.saved, EMPTY);
    assert.deepStrictEqual(storage.calls, []);
    assert.equal(storage.data.size, 1);
  });
});

test('記録は、本ごとに混ざらない', () => {
  withStorage(() => {
    const first = saveSample('a');
    assert.deepStrictEqual(createBookRecord('b', 6).saved, EMPTY);
    saveSample('b');
    first.remove();
    assert.deepStrictEqual(createBookRecord('a', 6).saved, EMPTY);
    assert.equal(createBookRecord('b', 6).saved.page, 4);
  });
});

test('localStorage がないときも、例外が出ない', () => {
  withProperty(null, () => {
    const record = saveSample('kari');
    record.remove();
    assert.deepStrictEqual(record.saved, EMPTY);
  });
});

test('localStorage に触れるだけで例外になるときも、例外が出ない', () => {
  /**
   * 参照するだけで失敗する localStorage の代わり。
   * @returns {never} 必ず例外を投げる
   */
  const get = () => {
    throw new Error('denied');
  };
  withProperty({ get }, () => {
    const record = saveSample('kari');
    record.remove();
    assert.deepStrictEqual(record.saved, EMPTY);
  });
});

test('書けない・消せないときも、例外が出ない', () => {
  /**
   * 必ず失敗する操作。
   * @returns {never} 必ず例外を投げる
   */
  const fail = () => {
    throw new Error('quota');
  };
  withProperty({ value: { getItem: () => null, setItem: fail, removeItem: fail } }, () => {
    const record = saveSample('kari');
    record.remove();
    assert.deepStrictEqual(record.saved, EMPTY);
  });
});

/**
 * 版 1 の記録に指定の項目を載せて置き、6ページの本の記録をそのまま読む。
 * @param {object} fields 記録の項目
 * @returns {Readonly<import('../../js/book/bookRecord.js').SavedRecord>} 読んだ記録
 */
function readSaved(fields) {
  let saved;
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 1, ...fields }));
    ({ saved } = createBookRecord('kari', 6));
  });
  return saved;
}

test('持ち主の名前は、書いて読むと同じになる', () => {
  withStorage((storage) => {
    const record = createBookRecord('kari', 6);
    const folds = createBookFolds(6, record.saved, () => {});
    record.save(createBookState(makeBook(6)), folds, 'たろう');
    assert.equal(JSON.parse(storage.data.get('so-sys:book:kari')).owner, 'たろう');
    assert.equal(createBookRecord('kari', 6).saved.owner, 'たろう');
  });
});

test('名前がなければ、書く形にも読んだ記録にも owner がない', () => {
  withStorage((storage) => {
    const record = createBookRecord('kari', 6);
    const folds = createBookFolds(6, record.saved, () => {});
    record.save(createBookState(makeBook(6)), folds, '');
    assert.equal('owner' in JSON.parse(storage.data.get('so-sys:book:kari')), false);
    assert.equal('owner' in createBookRecord('kari', 6).saved, false);
  });
});

test('壊れた名前は、名前がないものとし、ほかの項目は残る', () => {
  const fields = { page: 4, folds: [1], creases: [0], explained: true };
  const owners = [
    1, null, true, {}, ['たろう'], '', 'あ'.repeat(13), ' たろう', 'たろう\u3000', '\uff21\uff22',
  ];
  for (const owner of owners) {
    assert.deepStrictEqual(readSaved({ ...fields, owner }), fields, JSON.stringify(owner));
  }
  assert.equal(readSaved({ ...fields, owner: 'あ'.repeat(12) }).owner, 'あ'.repeat(12));
});

test('名前を変えたときの記録は、説明を出したかだけを引き継ぐ', () => {
  for (const explained of [true, false]) {
    assert.deepStrictEqual(renewedRecord('たろう', explained), { ...EMPTY, explained, owner: 'たろう' });
    assert.deepStrictEqual(renewedRecord('', explained), { ...EMPTY, explained });
  }
});
