/**
 * @file 本ごとの端末の記録の、読む・書く・消すと、読んだ値の検査の規則（js/book/bookRecord.js）を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookFolds } from '../../js/book/bookFolds.js';
import { createBookMemory, startMemory } from '../../js/book/bookMemory.js';
import { createBookRecord, renewedRecord } from '../../js/book/bookRecord.js';
import { createBookState } from '../../js/book/bookState.js';
import { createCharSheet } from '../../js/book/charSheet.js';
import { createTrials } from '../../js/book/trials.js';
import { PAGE_KIND } from '../../js/core/pageKind.js';
import { parseBook } from '../../js/data/bookFormat.js';

/** 記録がないときの記録 */
const EMPTY = { page: null, folds: [], creases: [], explained: false };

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
 * 版 2 の記録に、指定の項目を載せて読む。
 * @param {object} fields 記録の項目
 * @param {number} [pageCount] 本のページ数
 * @returns {ReturnType<typeof readText>} 読んだ記録
 */
function readFields(fields, pageCount) {
  return readText(JSON.stringify({ v: 2, ...fields }), pageCount);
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
  folds.toggle('spread', 1);
  folds.toggle('spread', 5);
  folds.toggle('spread', 5);
  folds.explain();
  record.save(book, folds);
  return record;
}

test('書いて読むと同じになり、作るときに読んだ記録は save で変わらない', () => {
  withStorage((storage) => {
    const record = saveSample('kari');
    assert.deepStrictEqual(record.saved, EMPTY);
    assert.deepStrictEqual(JSON.parse(storage.data.get('so-sys:book:kari')), {
      v: 2, page: 4, folds: [1], creases: [0, 2], explained: true,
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
    JSON.stringify({ v: 3, ...fields }),
    JSON.stringify({ v: '1', ...fields }),
    JSON.stringify({ v: '2', ...fields }),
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

test('ページは、1〜ページ数の整数だけを使い、ほかは続きなしになる', () => {
  for (const page of [1, 2, 6]) {
    assert.equal(readFields({ page }).page, page);
  }
  for (const page of [0, -1, 7, 2.5, '3', null]) {
    assert.equal(readFields({ page }).page, null, `${page}`);
  }
  assert.equal(readFields({}).page, null);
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

test('ページのない本の記録は、続きがなく、折り目もシワもない', () => {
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
 * 版 2 の記録に指定の項目を載せて置き、6ページの本の記録をそのまま読む。
 * @param {object} fields 記録の項目
 * @returns {Readonly<import('../../js/book/bookRecord.js').SavedRecord>} 読んだ記録
 */
function readSaved(fields) {
  let saved;
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 2, ...fields }));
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

/**
 * 冒険の記憶を確かめる、作り物の小さな本を作る。start が始まり、end が結末。
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeItemBook() {
  const item = (id, targets, overrides = {}) => ({
    id, text: '本文', choices: targets.map((to) => ({ to, text: '進む' })), ...overrides,
  });
  const { book, problem } = parseBook({
    id: 'kari',
    ownerLabel: '持ち主',
    items: [item('start', ['a'], { page: 1 }), item('a', ['end']), item('end', ['巻末'])],
  });
  assert.equal(problem, null);
  return book;
}

/**
 * 項目を持つ本の記録の口を作る。
 * @returns {import('../../js/book/bookRecord.js').BookRecord} 記録の口
 */
function openItemRecord() {
  const book = makeItemBook();
  return createBookRecord('kari', book.pages.length, book.items);
}

/**
 * 版 1 の記録に指定の項目を載せて置き、項目を持つ本の記録を読む。
 * @param {object} fields 記録の項目
 * @returns {Readonly<import('../../js/book/bookRecord.js').SavedRecord>} 読んだ記録
 */
function readItemRecord(fields) {
  let saved;
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 1, ...fields }));
    ({ saved } = openItemRecord());
  });
  return saved;
}

/**
 * 読んだ記録をそのまま（選ばずに）書き直す。
 * @param {import('../../js/book/bookRecord.js').BookRecord} record 記録の口
 * @returns {void}
 */
function rewrite(record) {
  const book = createBookState(makeItemBook());
  book.goTo(record.saved.page);
  const folds = createBookFolds(makeItemBook().pages.length, record.saved, () => {});
  record.save(book, folds, record.saved.owner, record.saved.memory);
}

/** 場面が分からず、何も数えていない記憶 */
const UNKNOWN = { place: null, reached: null, broken: false, adventures: 0, epilogue: null, visits: [], picks: [] };

/** 途中まで読んで、破った記憶 */
const MEMORY = {
  place: 'a',
  reached: ['start', 'a'],
  broken: true,
  adventures: 2,
  epilogue: 'broken',
  visits: [{ id: 'a', arrived: 2, read: 1 }, { id: 'gone', arrived: 0, read: 3 }],
  picks: [{ from: 'start', to: 'a', nth: 1, count: 2 }, { from: 'gone', to: '巻末', nth: 2, count: 0 }],
};

test('記憶は、本にない ID の累計も含めて、書いて読むと同じになる', () => {
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 1, memory: MEMORY }));
    rewrite(openItemRecord());
    assert.deepStrictEqual(JSON.parse(storage.data.get('so-sys:book:kari')).memory, MEMORY);
    assert.deepStrictEqual(openItemRecord().saved.memory, MEMORY);
  });
});

test('項目を渡さない本の記録は、memory を持たず、書かない', () => {
  withStorage((storage) => {
    const record = saveSample('kari');
    assert.equal('memory' in record.saved, false);
    assert.equal('memory' in JSON.parse(storage.data.get('so-sys:book:kari')), false);
  });
});

test('記録がないか、版が違うか、読めなければ、物語の始まりに居る', () => {
  const start = startMemory(makeItemBook().items);
  assert.equal(start.place, 'start');
  withStorage((storage) => {
    assert.deepStrictEqual(openItemRecord().saved.memory, start);
    for (const text of [JSON.stringify({ v: 3, memory: MEMORY }), '{"v": 1', 'null']) {
      storage.data.set('so-sys:book:kari', text);
      assert.deepStrictEqual(openItemRecord().saved.memory, start, text);
    }
  });
});

test('memory のない前の記録は、名前と折り目と続きのページが残り、場面は分からないまま残る', () => {
  withStorage((storage) => {
    const old = { v: 2, page: 2, folds: [1], creases: [0], explained: true, owner: 'たろう' };
    storage.data.set('so-sys:book:kari', JSON.stringify(old));
    const record = openItemRecord();
    const { v, ...fields } = old;
    assert.deepStrictEqual(record.saved, { ...fields, memory: UNKNOWN });
    rewrite(record);
    assert.deepStrictEqual(openItemRecord().saved, { ...fields, memory: UNKNOWN });
  });
});

test('場面が分からない記録を読んで、途中・始まり・結末のどこで選んでも、破っていない', () => {
  const book = makeItemBook();
  const saved = readItemRecord({ page: 2 }).memory;
  for (const id of ['a', 'start', 'end']) {
    const memory = createBookMemory(book.items, saved);
    memory.choose(book.pages.find((page) => page.type === PAGE_KIND.ITEM && page.id === id), 0);
    assert.equal(memory.snapshot.broken, false, id);
  }
});

test('place が使えないか本にない ID なら、分からず、破っていない。ほかは残る', () => {
  for (const place of [undefined, null, 1, '', 'gone']) {
    assert.deepStrictEqual(readItemRecord({ memory: { ...MEMORY, place } }).memory,
      { ...MEMORY, place: null, reached: null, broken: false }, `${place}`);
  }
  for (const memory of [null, 1, 'a', []]) {
    assert.deepStrictEqual(readItemRecord({ memory }).memory, UNKNOWN, JSON.stringify(memory));
  }
});

test('記憶の壊れた値は、使えない分だけ最初の値になり、ほかは残る', () => {
  const read = (fields) => readItemRecord({ memory: { ...MEMORY, ...fields } }).memory;
  for (const broken of [1, 'true', null]) {
    assert.deepStrictEqual(read({ broken }), { ...MEMORY, broken: false }, `${broken}`);
  }
  for (const adventures of [-1, 1.5, '2', null, 2 ** 53]) {
    assert.deepStrictEqual(read({ adventures }), { ...MEMORY, adventures: 0 }, `${adventures}`);
  }
  for (const epilogue of ['other', 1, {}]) {
    assert.deepStrictEqual(read({ epilogue }), { ...MEMORY, epilogue: null }, `${epilogue}`);
  }
  assert.deepStrictEqual(read({ visits: 'x', picks: {} }), { ...MEMORY, visits: [], picks: [] });
});

test('累計は使える行だけを残し、同じ項目・同じ選択肢の行は先のものを残す', () => {
  const visit = { id: 'a', arrived: 1, read: 0 };
  const pick = { from: 'a', to: 'end', nth: 1, count: 1 };
  const { visits, picks } = readItemRecord({
    memory: {
      visits: [
        null, 1, { ...visit, id: '' }, { ...visit, id: 1 }, { ...visit, arrived: -1 }, { ...visit, read: 0.5 },
        visit, { ...visit, arrived: 9 },
      ],
      picks: [
        null, { ...pick, from: '' }, { ...pick, to: '' }, { ...pick, nth: 0 }, { ...pick, count: -1 },
        pick, { ...pick, count: 9 }, { ...pick, nth: 2 },
      ],
    },
  }).memory;
  assert.deepStrictEqual(visits, [visit]);
  assert.deepStrictEqual(picks, [pick, { ...pick, nth: 2 }]);
});

test('名前を書き直した記録は、場面が始まりに戻り、一言と破ったことが消え、回数と累計が残る', () => {
  const book = makeItemBook();
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 1, memory: MEMORY }));
    const memory = createBookMemory(book.items, openItemRecord().saved.memory);
    const renewed = renewedRecord('はなこ', true, memory.renewed());
    assert.deepStrictEqual(renewed.memory,
      { ...MEMORY, place: 'start', reached: ['start'], broken: false, epilogue: null });
  });
});

test('版 1 の記録からは、名前・説明を出したか・記憶が残り、続き・折り目・シワが消える', () => {
  withStorage((storage) => {
    const old = { v: 1, page: 4, folds: [1], creases: [0, 2], explained: true, owner: 'たろう', memory: MEMORY };
    storage.data.set('so-sys:book:kari', JSON.stringify(old));
    assert.deepStrictEqual(openItemRecord().saved, { ...EMPTY, explained: true, owner: 'たろう', memory: MEMORY });
  });
});

test('版 1 の壊れた名前・記憶・説明は使わず、memory がなければ場面は分からない', () => {
  withStorage((storage) => {
    const cases = [
      [{}, { ...EMPTY, memory: UNKNOWN }],
      [{ owner: ' たろう', explained: 1, memory: 'a' }, { ...EMPTY, memory: UNKNOWN }],
      [{ memory: { ...MEMORY, place: 'gone', adventures: -1 } },
        { ...EMPTY, memory: { ...MEMORY, place: null, reached: null, broken: false, adventures: 0 } }],
    ];
    for (const [fields, expected] of cases) {
      storage.data.set('so-sys:book:kari', JSON.stringify({ v: 1, ...fields }));
      assert.deepStrictEqual(openItemRecord().saved, expected, JSON.stringify(fields));
    }
  });
});

test('版 1 を読んでも書き換えず、状態を変えて書いたあとは、版 2 で折り目と続きのページも残る', () => {
  withStorage((storage) => {
    const text = JSON.stringify({ v: 1, page: 5, folds: [5], explained: true, owner: 'たろう' });
    storage.data.set('so-sys:book:kari', text);
    const record = createBookRecord('kari', 6);
    let folds = null;
    const book = createBookState(makeBook(6), {
      resume: record.saved.page,
      onChange: () => record.save(book, folds, record.saved.owner),
    });
    folds = createBookFolds(6, record.saved, () => record.save(book, folds, record.saved.owner));
    assert.equal(storage.data.get('so-sys:book:kari'), text);
    book.goTo(4);
    folds.toggle('spread', 1);
    assert.deepStrictEqual(JSON.parse(storage.data.get('so-sys:book:kari')), {
      v: 2, page: 4, folds: [1], creases: [0], explained: true, owner: 'たろう',
    });
    assert.deepStrictEqual(createBookRecord('kari', 6).saved, {
      page: 4, folds: [1], creases: [0], explained: true, owner: 'たろう',
    });
  });
});

/**
 * 版を指定した記録に指定の項目を載せて置き、項目を持つ本の記録を読む。
 * @param {object} fields 記録の項目（版 v を含む）
 * @returns {Readonly<import('../../js/book/bookRecord.js').SavedRecord>} 読んだ記録
 */
function readShownRecord(fields) {
  let saved;
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify(fields));
    ({ saved } = openItemRecord());
  });
  return saved;
}

test('文を表示した項目は、書いて読むと同じになる', () => {
  withStorage((storage) => {
    const record = openItemRecord();
    const book = createBookState(makeItemBook());
    const folds = createBookFolds(makeItemBook().pages.length, record.saved, () => {});
    record.save(book, folds, '', record.saved.memory, ['a', 'start']);
    assert.deepStrictEqual(JSON.parse(storage.data.get('so-sys:book:kari')).shown, ['a', 'start']);
    assert.deepStrictEqual(openItemRecord().saved.shown, ['a', 'start']);
  });
});

test('文を表示した項目が1つもなければ、書く形にも読んだ記録にも shown がない', () => {
  withStorage((storage) => {
    const record = openItemRecord();
    const book = createBookState(makeItemBook());
    const folds = createBookFolds(makeItemBook().pages.length, record.saved, () => {});
    record.save(book, folds, '', record.saved.memory, []);
    assert.equal('shown' in JSON.parse(storage.data.get('so-sys:book:kari')), false);
    assert.equal('shown' in openItemRecord().saved, false);
  });
});

test('shown のない古い記録は、版 1 でも版 2 でも、shown がない', () => {
  for (const v of [1, 2]) {
    assert.equal('shown' in readShownRecord({ v, explained: true }), false, `${v}`);
  }
});

test('shown は、本にある ID の文字列だけを、重なりなしで読む', () => {
  const read = (shown) => readShownRecord({ v: 2, shown });
  assert.deepStrictEqual(read(['a', 'nai', 1, null, {}, ['end'], '', 'a', 'end']).shown, ['a', 'end']);
  for (const shown of [null, 'a', 1, {}, [], ['nai'], [1]]) {
    assert.equal('shown' in read(shown), false, JSON.stringify(shown));
  }
});

test('名前を変えたときの記録には、shown がない', () => {
  assert.equal('shown' in renewedRecord('たろう', true, UNKNOWN), false);
});

test('項目のない本には、shown を書かず、読まない', () => {
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 2, shown: ['a'] }));
    const record = createBookRecord('kari', 6);
    assert.equal('shown' in record.saved, false);
    record.save(createBookState(makeBook(6)), createBookFolds(6, record.saved, () => {}));
    assert.equal('shown' in JSON.parse(storage.data.get('so-sys:book:kari')), false);
  });
});

/**
 * キャラシートのある、作り物の小さな本を作る。start が始まり、pot は体力を2増やす。
 * @param {object} [sheet] シートの決め方（本のデータの sheet の形）
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeSheetBook(sheet = SHEET) {
  const item = (id, targets, overrides = {}) => ({
    id, text: '本文', choices: targets.map((to) => ({ to, text: '進む' })), ...overrides,
  });
  const changes = sheet.stats.some((stat) => stat.name === '体力') ? { changes: [{ stat: '体力', by: 2 }] } : {};
  const { book, problem } = parseBook({
    id: 'kari',
    ownerLabel: '持ち主',
    sheet,
    items: [item('start', ['pot'], { page: 1 }), item('pot', ['巻末'], changes)],
  });
  assert.equal(problem, null);
  return book;
}

/** 体力は初め 5、金は初め 3〜8 の、シートの決め方 */
const SHEET = {
  stats: [
    { name: '体力', add: 5, dice: 0, divide: 1 },
    { name: '金', add: 2, dice: 1, divide: 1 },
  ],
  belongings: ['ランタン'],
};

/** 途中まで読んだ、シートの値 */
const SAVED_SHEET = {
  stats: [
    { name: '体力', first: 5, value: 9, truth: 7, crossed: [5, 7] },
    { name: '金', first: 4, value: 2, truth: 4, crossed: [4] },
  ],
  belongings: ['空のランタン'],
  taken: [],
  done: ['pot'],
  fresh: false,
};

/**
 * 版を含む記録の値を置いて、シートのある本の記録を読む。
 * @param {object|null} stored 端末に置く記録（null なら何も置かない）
 * @param {import('../../js/data/bookFormat.js').Book} [book] 本
 * @returns {Readonly<import('../../js/book/bookRecord.js').SavedRecord>} 読んだ記録
 */
function readSheetRecord(stored, book = makeSheetBook()) {
  let saved;
  withStorage((storage) => {
    if (stored !== null) storage.data.set('so-sys:book:kari', JSON.stringify(stored));
    ({ saved } = createBookRecord('kari', book.pages.length, book.items, book.sheet));
  });
  return saved;
}

/**
 * 記録の値から、シートと記憶を作る。ダイスの目はいつも 1。
 * @param {Readonly<import('../../js/book/bookRecord.js').SavedRecord>} saved 記録の値
 * @returns {{sheet: import('../../js/book/charSheet.js').CharSheet,
 *   memory: import('../../js/book/bookMemory.js').BookMemory,
 *   pick: (id: string) => void}} pick は、項目の最初の選択肢を選ぶ
 */
function openSheet(saved) {
  const book = makeSheetBook();
  const sheet = createCharSheet({ rules: book.sheet, items: book.items, saved: saved.sheet, random: () => 0 });
  const memory = createBookMemory(book.items, saved.memory);
  const pick = (id) => {
    const page = book.pages.find((other) => other.type === PAGE_KIND.ITEM && other.id === id);
    sheet.choose(id, page.choices[0].to, (raised) => memory.choose(page, 0, raised));
  };
  return { sheet, memory, pick };
}

test('キャラシートは、書いて読むと同じになる', () => {
  const book = makeSheetBook();
  withStorage((storage) => {
    const record = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    const state = createBookState(book);
    const folds = createBookFolds(book.pages.length, record.saved, () => {});
    record.save(state, folds, '', record.saved.memory, [], SAVED_SHEET);
    assert.deepStrictEqual(JSON.parse(storage.data.get('so-sys:book:kari')).sheet, SAVED_SHEET);
    const { saved } = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    assert.deepStrictEqual(saved.sheet, SAVED_SHEET);
    assert.deepStrictEqual(openSheet(saved).sheet.snapshot, SAVED_SHEET);
  });
});

test('シートのない記録は、版 2 でも版 1 でも、ほかの項目が残り、fresh が場面で決まる', () => {
  for (const v of [1, 2]) {
    for (const [place, fresh] of [['start', true], ['pot', false], ['gone', false]]) {
      const old = {
        v, page: 2, folds: [1], creases: [0], explained: true, owner: 'たろう', memory: { ...MEMORY, place },
      };
      const saved = readSheetRecord(old);
      assert.deepStrictEqual(saved.sheet, { stats: [], taken: [], done: [], fresh }, `${v} ${place}`);
      assert.equal(saved.owner, 'たろう');
      assert.equal(saved.memory.adventures, 2);
      assert.deepStrictEqual(saved.folds, v === 2 ? [1] : []);
      assert.equal(saved.page, v === 2 ? 2 : null);
    }
  }
  // 版 1 の sheet は読まない
  assert.deepStrictEqual(readSheetRecord({ v: 1, sheet: SAVED_SHEET }).sheet, { stats: [], taken: [], done: [], fresh: false });
});

test('シートの壊れた記録でも、シートの数字は本当の値より大きくならない', () => {
  const memory = { ...MEMORY, place: 'pot' };
  for (const sheet of [null, 1, 'a', []]) {
    assert.deepStrictEqual(readSheetRecord({ v: 2, memory, sheet }).sheet,
      { stats: [], taken: [], done: [], fresh: false }, JSON.stringify(sheet));
  }
  const row = SAVED_SHEET.stats[0];
  const reset = { name: '体力', first: 5, value: 5, truth: 5, crossed: [] };
  for (const broken of [{ truth: undefined }, { truth: 100 }, { value: -1 }, { value: '9' }, { value: 1.5 }]) {
    const sheet = { ...SAVED_SHEET, stats: [{ ...row, ...broken }] };
    assert.deepStrictEqual(readSheetRecord({ v: 2, sheet }).sheet.stats, [reset], JSON.stringify(broken));
  }
  for (const first of [undefined, 4, 6, 5.5]) {
    const sheet = { ...SAVED_SHEET, stats: [{ ...row, first }] };
    assert.deepStrictEqual(readSheetRecord({ v: 2, sheet }).sheet.stats, [], `${first}`);
  }
  const sheet = {
    stats: [null, 1, { ...row, crossed: [1, '2', -1, 100, 3, 4, 5] }],
    belongings: ['a', ''],
    done: ['pot', 'pot', 'gone', 1],
    fresh: 'true',
  };
  assert.deepStrictEqual(readSheetRecord({ v: 2, memory, sheet }).sheet,
    { stats: [{ ...row, crossed: [3, 4, 5] }], taken: [], done: ['pot'], fresh: false });
  assert.deepStrictEqual(readSheetRecord({ v: 2, sheet: { belongings: [] } }).sheet.belongings, []);
  for (const belongings of ['a', [1], null]) {
    assert.equal('belongings' in readSheetRecord({ v: 2, sheet: { belongings } }).sheet, false);
  }
});

test('欄が増えた・減った・名前が変わった・決め方が変わった本では、合う欄だけが残る', () => {
  const stored = { v: 2, sheet: SAVED_SHEET };
  const [hp, gold] = SHEET.stats;
  const names = (stats) => readSheetRecord(stored, makeSheetBook({ stats })).sheet.stats.map((row) => row.name);
  assert.deepStrictEqual(names([hp, gold, { name: '運', add: 1, dice: 0, divide: 1 }]), ['体力', '金']);
  assert.deepStrictEqual(names([gold]), ['金']);
  assert.deepStrictEqual(names([hp, { ...gold, name: '銀貨' }]), ['体力']);
  assert.deepStrictEqual(names([{ ...hp, add: 6 }, gold]), ['金']);
  assert.deepStrictEqual(names([gold, hp]), ['金', '体力']);
});

test('名前を書き直した記録と、記録がないときは、初めの値になり、始まりで増やして選ぶと破ったことになる', () => {
  const book = makeSheetBook();
  const old = openSheet(readSheetRecord({ v: 2, memory: MEMORY, sheet: SAVED_SHEET }));
  const renewed = renewedRecord('はなこ', true, old.memory.renewed());
  assert.equal('sheet' in renewed, false);

  let cleared;
  withStorage(() => {
    const record = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    const folds = createBookFolds(book.pages.length, record.saved, () => {});
    record.save(createBookState(book), folds, '', MEMORY, [], SAVED_SHEET);
    record.remove();
    ({ saved: cleared } = createBookRecord('kari', book.pages.length, book.items, book.sheet));
  });

  for (const [label, saved] of [['書き直し', renewed], ['記録なし', readSheetRecord(null)], ['消した', cleared]]) {
    const { sheet, memory, pick } = openSheet(saved);
    assert.equal(sheet.snapshot.fresh, true, label);
    assert.deepStrictEqual(sheet.snapshot.done, [], label);
    assert.deepStrictEqual(sheet.snapshot.belongings, ['ランタン'], label);
    sheet.write('体力', 1);
    pick('start');
    assert.equal(sheet.snapshot.stats[0].value, 8, label);
    assert.equal(sheet.snapshot.stats[0].truth, 7, label);
    assert.equal(memory.snapshot.broken, true, label);
  }
});

test('シートのない本の記録には sheet がなく、読まない', () => {
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 2, sheet: SAVED_SHEET }));
    const record = openItemRecord();
    assert.equal('sheet' in record.saved, false);
    record.save(createBookState(makeItemBook()), createBookFolds(6, record.saved, () => {}), '', record.saved.memory, []);
    assert.equal('sheet' in JSON.parse(storage.data.get('so-sys:book:kari')), false);
  });
});

test('reached は、本にない ID と重なりを除いて読む', () => {
  const memory = { ...MEMORY, reached: ['start', 'gone', 'a', 'start'] };
  assert.deepStrictEqual(readShownRecord({ v: 2, memory }).memory, MEMORY);
});

test('reached がないか壊れた記録は、版 1 でも版 2 でも、分からないものとし、ほかは残る', () => {
  const broken = [undefined, null, 'a', {}, [], ['start'], ['a', 1], ['a', null]];
  for (const v of [1, 2]) {
    for (const reached of broken) {
      assert.deepStrictEqual(readShownRecord({ v, memory: { ...MEMORY, reached } }).memory,
        { ...MEMORY, reached: null }, `${v} ${JSON.stringify(reached)}`);
    }
  }
});

test('taken は、本にある項目と名前のある行だけを読み、同じものは先を残す。lawful は false のときだけ false', () => {
  const taken = [
    { id: 'pot', name: '鍵', lawful: false, extra: 1 },
    { id: 'pot', name: '鍵', lawful: true },
    { id: 'start', name: '鍵' },
    { id: 'pot', name: '石', lawful: 'false' },
    { id: 'gone', name: '鍵', lawful: true },
    { id: 'pot', name: '', lawful: true },
    { id: 'pot', name: 1 },
    null,
    'a',
  ];
  assert.deepStrictEqual(readSheetRecord({ v: 2, sheet: { ...SAVED_SHEET, taken } }).sheet.taken, [
    { id: 'pot', name: '鍵', lawful: false },
    { id: 'start', name: '鍵', lawful: true },
    { id: 'pot', name: '石', lawful: true },
  ]);
});

test('taken がないか並びでない記録と、持ち物が壊れた記録では、取った印は空になる', () => {
  const { taken: unused, ...old } = SAVED_SHEET;
  assert.deepStrictEqual(readSheetRecord({ v: 2, sheet: old }).sheet, SAVED_SHEET);
  for (const taken of [null, 1, 'a', {}]) {
    assert.deepStrictEqual(readSheetRecord({ v: 2, sheet: { ...old, taken } }).sheet.taken, [], JSON.stringify(taken));
  }
  const marks = [{ id: 'pot', name: '鍵', lawful: true }];
  for (const belongings of [undefined, 'a', [1], ['']]) {
    const sheet = { ...SAVED_SHEET, belongings, taken: marks };
    assert.deepStrictEqual(readSheetRecord({ v: 2, sheet }).sheet.taken, [], JSON.stringify(belongings));
  }
});

test('取った印は、書いて読むと同じになる', () => {
  const book = makeSheetBook();
  const sheet = { ...SAVED_SHEET, taken: [{ id: 'pot', name: '鍵', lawful: false }] };
  withStorage((storage) => {
    const record = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    const folds = createBookFolds(book.pages.length, record.saved, () => {});
    record.save(createBookState(book), folds, '', record.saved.memory, [], sheet);
    const { saved } = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    assert.deepStrictEqual(openSheet(saved).sheet.snapshot, sheet);
  });
});

/** 判定と戦闘のある本の、シートの決め方。比べる数は初め 7、減る数は初め 9 */
const TRIAL_SHEET = {
  stats: [
    { name: '技', add: 7, dice: 0, divide: 1 },
    { name: '命', add: 9, dice: 0, divide: 1 },
  ],
  fight: { skill: '技', life: '命' },
};

/**
 * 判定（test）と戦闘（duel）のある、作り物の小さな本を作る。
 * @returns {import('../../js/data/bookFormat.js').Book} 整えた本
 */
function makeTrialBook() {
  const item = (id, to, overrides = {}) => ({
    id, text: '本文', choices: [{ to, text: '進む' }], ...overrides,
  });
  const { book, problem } = parseBook({
    id: 'kari',
    ownerLabel: '持ち主',
    sheet: TRIAL_SHEET,
    items: [
      item('start', 'test', { page: 1 }),
      item('test', 'duel', { check: { stat: '技', cost: 1 } }),
      item('duel', '巻末', { fight: { name: '相手', skill: 6, life: 3 } }),
    ],
  });
  assert.equal(problem, null);
  return book;
}

/** 使える、戦闘で読者の数字が動いた値 */
const SHIFT = { name: '命', value: -2, truth: -2, before: { value: 9, crossed: [] } };

/** 使える、戦闘の1回 */
const ROUND = { eyes: [1, 2, 3, 4], skill: 7, foeSkill: 6, foeLost: 0, lost: SHIFT };

/** 使える、残してある戦闘 */
const FIGHT = { id: 'duel', before: { value: 9, truth: 9 }, rounds: [ROUND], fallen: false };

/** 使える、残してある判定 */
const CHECK = { id: 'test', limit: 7, eyes: [3, 4] };

/**
 * 記録の値を置いて、判定と戦闘のある本の記録を読み、trials を返す。
 * @param {unknown} trials 端末に置く記録の trials の値
 * @param {number} [v] 記録の版
 * @returns {Readonly<import('../../js/book/trials.js').SavedTrials>|undefined} 読んだ trials
 */
function readTrials(trials, v = 2) {
  return readSheetRecord({ v, trials }, makeTrialBook()).trials;
}

/**
 * 戦闘の回を1つだけ持つ戦闘を読み、残った戦闘の並びを返す。
 * @param {object} round 回の値
 * @returns {ReadonlyArray<object>} 残った戦闘（なければ空）
 */
function readRound(round) {
  return readTrials({ checks: [CHECK], fights: [{ ...FIGHT, rounds: [ROUND, round] }] }).fights;
}

test('判定と戦闘の途中は、書いて読むと同じになり、中まで凍結している', () => {
  const book = makeTrialBook();
  withStorage(() => {
    const record = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    const folds = createBookFolds(book.pages.length, record.saved, () => {});
    const sheet = createCharSheet({ rules: book.sheet, items: book.items, random: () => 0 });
    const trials = createTrials({ items: book.items, stats: book.sheet.fight, sheet });
    trials.commit('test', trials.outcome('test', [3, 4]));
    // 相手の勝ち、読者の勝ちの順
    trials.commit('duel', trials.outcome('duel', [1, 1, 6, 6]));
    trials.commit('duel', trials.outcome('duel', [6, 6, 1, 1]));
    record.save(createBookState(book), folds, '', record.saved.memory, [], sheet.snapshot, trials.snapshot);

    const { saved } = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    assert.deepStrictEqual(saved.trials, trials.snapshot);
    const [fight] = saved.trials.fights;
    const parts = [saved.trials, saved.trials.checks, saved.trials.checks[0], saved.trials.checks[0].eyes,
      saved.trials.fights, fight, fight.before, fight.rounds, fight.rounds[0], fight.rounds[0].eyes,
      fight.rounds[0].lost, fight.rounds[0].lost.before, fight.rounds[0].lost.before.crossed];
    assert.ok(parts.every((part) => Object.isFrozen(part)));
  });
});

test('読み直した記録から続きを戦えて、消していくと、読者の減る欄が戦う前に戻る', () => {
  const book = makeTrialBook();
  withStorage(() => {
    const record = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    const folds = createBookFolds(book.pages.length, record.saved, () => {});
    const open = (saved) => {
      const sheet = createCharSheet({ rules: book.sheet, items: book.items, saved: saved.sheet, random: () => 0 });
      return { sheet, trials: createTrials({ items: book.items, stats: book.sheet.fight, saved: saved.trials, sheet }) };
    };
    const lifeOf = (sheet) => {
      const { value, truth, crossed } = sheet.snapshot.stats.find((row) => row.name === '命');
      return { value, truth, crossed };
    };
    const first = open(record.saved);
    // シートの数字と本当の値を違わせ、線を引いた数字がある形で戦い始める
    first.sheet.write('命', 1);
    const start = lifeOf(first.sheet);
    assert.deepStrictEqual(start, { value: 10, truth: 9, crossed: [9] });
    // 相手の勝ち、読者の勝ちの順
    first.trials.commit('duel', first.trials.outcome('duel', [1, 1, 6, 6]));
    first.trials.commit('duel', first.trials.outcome('duel', [6, 6, 1, 1]));
    record.save(createBookState(book), folds, '', record.saved.memory, [], first.sheet.snapshot, first.trials.snapshot);

    const { saved } = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    const { sheet, trials } = open(saved);
    assert.equal(trials.of('duel').foe.life, 1);
    trials.commit('duel', trials.outcome('duel', [6, 6, 1, 1]));
    assert.equal(trials.of('duel').rounds.length, 3);
    assert.equal(trials.of('duel').foe.life, 0);
    assert.equal(trials.of('duel').over, true);

    while (trials.undo('duel'));
    assert.deepStrictEqual(trials.snapshot.fights, []);
    assert.deepStrictEqual(lifeOf(sheet), start);
  });
});

test('判定も戦闘も残っていなければ、書く形にも読んだ記録にも trials がない', () => {
  const book = makeTrialBook();
  withStorage((storage) => {
    const record = createBookRecord('kari', book.pages.length, book.items, book.sheet);
    const folds = createBookFolds(book.pages.length, record.saved, () => {});
    for (const trials of [{ checks: [], fights: [] }, undefined]) {
      record.save(createBookState(book), folds, '', record.saved.memory, [], undefined, trials);
      assert.ok(!('trials' in JSON.parse(storage.data.get('so-sys:book:kari'))));
    }
  });
  for (const trials of [undefined, null, 1, 'a', {}, { checks: 1, fights: 'a' }, { checks: [null, 1], fights: [] }]) {
    assert.equal(readTrials(trials), undefined, JSON.stringify(trials));
  }
});

test('版 1 の記録、シートのない読み方、名前を書き直した記録には、trials がない', () => {
  const trials = { checks: [CHECK], fights: [FIGHT] };
  assert.deepStrictEqual(readTrials(trials), trials);
  assert.equal(readTrials(trials, 1), undefined);
  const book = makeTrialBook();
  withStorage((storage) => {
    storage.data.set('so-sys:book:kari', JSON.stringify({ v: 2, trials }));
    assert.equal(createBookRecord('kari', book.pages.length, book.items).saved.trials, undefined);
    assert.equal(createBookRecord('kari', book.pages.length).saved.trials, undefined);
  });
  assert.ok(!('trials' in renewedRecord('名前', true)));
});

test('本にない項目と、判定（戦闘）を持たない項目の行は捨て、同じ ID は先のものを残す', () => {
  const trials = {
    checks: [{ ...CHECK, id: 'gone' }, { ...CHECK, id: 'duel' }, { ...CHECK, id: 'start' },
      { ...CHECK, extra: 1 }, { ...CHECK, limit: 2 }],
    fights: [{ ...FIGHT, id: 'gone' }, { ...FIGHT, id: 'test' }, { ...FIGHT, extra: 1 }, { ...FIGHT, fallen: true }],
  };
  assert.deepStrictEqual(readTrials(trials), { checks: [CHECK], fights: [FIGHT] });
});

test('判定の目と比べる数が使えない行は捨てる', () => {
  const bad = [{ eyes: [1] }, { eyes: [1, 2, 3] }, { eyes: [0, 1] }, { eyes: [1, 7] }, { eyes: [1.5, 1] },
    { eyes: '12' }, { limit: -1 }, { limit: 100 }, { limit: '7' }];
  for (const fields of bad) {
    assert.equal(readTrials({ checks: [{ ...CHECK, ...fields }] }), undefined, JSON.stringify(fields));
  }
});

test('使えない回が1つでもある戦闘は、戦闘ごと捨て、判定は残る', () => {
  const badLost = [undefined, 1, {}, { ...SHIFT, name: '技' }, { ...SHIFT, value: -3 }, { ...SHIFT, value: 1 },
    { ...SHIFT, truth: -3 }, { ...SHIFT, truth: 1 }, { ...SHIFT, before: undefined },
    { ...SHIFT, before: { value: 100, crossed: [] } }, { ...SHIFT, before: { value: 9 } },
    { ...SHIFT, before: { value: 9, crossed: [1, 2, 3, 4] } }, { ...SHIFT, before: { value: 9, crossed: [-1] } }];
  const bad = [{ eyes: [1, 2] }, { eyes: [1, 2, 3, 7] }, { skill: 100 }, { foeSkill: -1 }, { foeLost: 3 },
    { foeLost: -1 }, { foeLost: '1' }, ...badLost.map((lost) => ({ lost }))];
  for (const fields of bad) {
    assert.deepStrictEqual(readRound({ ...ROUND, ...fields }), [], JSON.stringify(fields));
  }
  assert.deepStrictEqual(readRound(null), []);
  for (const fields of [{ lost: null }, { foeLost: 2 }, { lost: { ...SHIFT, value: 0, truth: -1 } }]) {
    assert.equal(readRound({ ...ROUND, ...fields })[0].rounds.length, 2, JSON.stringify(fields));
  }
});

test('1回目の前の数字と回の並びが使えない戦闘は捨て、fallen は true のときだけ true', () => {
  const bad = [{ before: undefined }, { before: { value: 100, truth: 9 } }, { before: { value: 9 } },
    { rounds: [] }, { rounds: undefined }, { rounds: 'a' }];
  for (const fields of bad) {
    assert.equal(readTrials({ fights: [{ ...FIGHT, ...fields }] }), undefined, JSON.stringify(fields));
  }
  for (const [fallen, expected] of [[true, true], [false, false], [1, false], ['true', false], [undefined, false]]) {
    assert.equal(readTrials({ fights: [{ ...FIGHT, fallen }] }).fights[0].fallen, expected, String(fallen));
  }
});
