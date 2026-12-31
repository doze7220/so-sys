/**
 * @file 文章の間違いと注意を見つける処理（js/data/storyCheck.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { checkStory } from '../../js/data/storyCheck.js';

/**
 * どの字も、書体にあると答える。
 * @returns {boolean} true
 */
function hasAll() {
  return true;
}

/**
 * 指定の字だけが書体にない、と答える関数を作る。
 * @param {string} missing 書体にない字を並べた文字列
 * @returns {(ch: string) => boolean} 書体に字があるかを返す関数
 */
function lacking(missing) {
  const set = new Set(missing);
  /**
   * 書体に字があるかを返す。
   * @param {string} ch 1字
   * @returns {boolean} あれば true
   */
  const hasGlyph = (ch) => !set.has(ch);
  return hasGlyph;
}

/**
 * 作り物の項目を作る。指定のないものは、行き止まりの印だけが付いた空の項目。
 * @param {string|null} id 項目の ID
 * @param {number} line ■ の行
 * @param {object} [rest] 差し替える欄
 * @returns {object} 読み分けた項目
 */
function makeItem(id, line, rest = {}) {
  return {
    id,
    heading: `見出し${line}`,
    line,
    paragraphs: [],
    choices: [],
    marks: ['道なし', '行き止まり'],
    ...rest,
  };
}

/**
 * 段落を、指定の数だけ作る。1段落は1行に収まる。
 * @param {number} count 段落の数
 * @returns {{text: string, line: number}[]} 段落の並び
 */
function paragraphs(count) {
  const list = [];
  for (let i = 0; i < count; i += 1) {
    list.push({ text: 'あ', line: 100 + i });
  }
  return list;
}

/**
 * 項目に固定した番号があるかを返す。
 * @param {object} item 読み分けた項目
 * @returns {boolean} あれば true
 */
function hasPage(item) {
  return item.page !== undefined;
}

/**
 * 項目の並びを持つ、題名と ID のある文章を検査する。
 * どの項目にも固定した番号がなければ、先頭の項目を1に固定する（物語の始まり）。
 * @param {object[]} items 項目の並び
 * @param {(ch: string) => boolean} [hasGlyph] 書体に字があるかを返す関数
 * @returns {object[]} 知らせの並び
 */
function check(items, hasGlyph = hasAll) {
  const fixed = items.some(hasPage)
    ? items
    : items.map((item, i) => (i === 0 ? { ...item, page: { number: 1, line: item.line } } : item));
  const story = { title: { text: '題', line: 1 }, id: { text: 'trial', line: 2 }, items: fixed };
  return checkStory(story, hasGlyph);
}

test('項目が1つもない文章は、知らせがない', () => {
  assert.deepEqual(checkStory({ title: null, id: null, items: [] }, hasAll), []);
});

test('13行ちょうどは間違いにしない', () => {
  assert.deepEqual(check([makeItem('a', 3, { paragraphs: paragraphs(12) })]), []);
});

test('14行は、1行のはみ出しを ■ の行で知らせる', () => {
  assert.deepEqual(check([makeItem('a', 3, { paragraphs: paragraphs(13) })]), [{
    level: 'error',
    line: 3,
    item: { id: 'a', heading: '見出し3' },
    message: '1ページ（13行）に収まらない（1行はみ出している）',
  }]);
});

test('はみ出した行の数を知らせる', () => {
  const problems = check([makeItem('a', 3, { paragraphs: paragraphs(17) })]);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].message, '1ページ（13行）に収まらない（5行はみ出している）');
});

test('行の数には、項目の数から決まる番号の字数を使う', () => {
  /**
   * 文が26字の選択肢を持つ、本文10行の項目と、残りの空の項目を作る。
   * @param {number} count 項目の数
   * @returns {object[]} 項目の並び
   */
  const book = (count) => {
    const items = [makeItem('a', 3, {
      paragraphs: paragraphs(10),
      choices: [{ to: 'a', text: 'い'.repeat(26), line: 21 }],
    })];
    for (let i = 1; i < count; i += 1) {
      items.push(makeItem(`b${i}`, 30 + i));
    }
    return items;
  };
  // 10項目までの番号は1字なので、行き先の番号は文の行に入り、13行になる。
  assert.deepEqual(check(book(10)), []);
  // 11項目の本は番号が2字（十一）になるので、行き先の番号は次の行になり、14行になる。
  const problems = check(book(11));
  assert.equal(problems.length, 1);
  assert.equal(problems[0].line, 3);
  assert.equal(problems[0].message, '1ページ（13行）に収まらない（1行はみ出している）');
});

test('番号の行に収まる見出しはよく、1字超えた見出しは ■ の行で知らせる', () => {
  // 11項目の本は番号が2字になるので、見出しは 26字まで。
  /**
   * 見出しの字数を指定した先頭の項目と、残りの項目を作る。
   * @param {number} length 見出しの字数
   * @returns {object[]} 項目の並び
   */
  const book = (length) => {
    const items = [makeItem('a', 3, { heading: 'あ'.repeat(length) })];
    for (let i = 1; i < 11; i += 1) {
      items.push(makeItem(`b${i}`, 30 + i));
    }
    return items;
  };
  assert.deepEqual(check(book(26)), []);
  assert.deepEqual(check(book(27)), [{
    level: 'error',
    line: 3,
    item: { id: 'a', heading: 'あ'.repeat(27) },
    message: '見出しが番号の行に収まらない（26字まで。1字はみ出している）',
  }]);
});

test('存在しない行き先は、→ の行で知らせる。巻末と、行き先のないものは除く', () => {
  const problems = check([
    makeItem('a', 3, {
      choices: [
        { to: '巻末', text: '閉じる', line: 4 },
        { to: null, text: '先へ', line: 5 },
        { to: 'brige', text: '渡る', line: 6 },
        { to: 'b', text: null, line: 7 },
      ],
    }),
    makeItem('b', 9),
  ]);
  assert.deepEqual(problems, [{
    level: 'error',
    line: 6,
    item: { id: 'a', heading: '見出し3' },
    message: '行き先の項目「brige」がない',
  }]);
});

test('同じ ID の項目は、2つ目からを、1つ目の行を添えて知らせる', () => {
  const problems = check([makeItem('a', 3), makeItem('a', 8), makeItem('a', 12)]);
  assert.deepEqual(problems, [
    {
      level: 'error',
      line: 8,
      item: { id: 'a', heading: '見出し8' },
      message: '同じ ID の項目がある（1つ目は 3行目）',
    },
    {
      level: 'error',
      line: 12,
      item: { id: 'a', heading: '見出し12' },
      message: '同じ ID の項目がある（1つ目は 3行目）',
    },
  ]);
});

test('ID のない項目どうしは、同じ ID にしない', () => {
  assert.deepEqual(check([makeItem(null, 3), makeItem(null, 8)]), []);
});

test('題名、見出し、段落、選択肢の文の、書体にない字を知らせる', () => {
  const story = {
    title: { text: '本é', line: 1 },
    id: { text: 'é', line: 2 },
    items: [makeItem('a', 3, {
      heading: 'é',
      page: { number: 1, line: 3 },
      paragraphs: [{ text: '　éとé', line: 4 }, { text: 'é', line: 5 }],
      choices: [{ to: '巻末', text: '𠮷', line: 7 }, { to: '巻末', text: null, line: 8 }],
    })],
  };
  const item = { id: 'a', heading: 'é' };
  assert.deepEqual(checkStory(story, lacking('é𠮷')), [
    { level: 'error', line: 1, item: null, message: '書体にない文字「é」（U+00E9）' },
    { level: 'error', line: 3, item, message: '書体にない文字「é」（U+00E9）' },
    { level: 'error', line: 4, item, message: '書体にない文字「é」（U+00E9）' },
    { level: 'error', line: 5, item, message: '書体にない文字「é」（U+00E9）' },
    { level: 'error', line: 7, item, message: '書体にない文字「𠮷」（U+20BB7）' },
  ]);
});

test('置き換えの字がある文字は、置き換えの字を添える', () => {
  const problems = check(
    [makeItem('a', 3, { paragraphs: [{ text: '\u2015\uFF5E\u2025', line: 4 }] })],
    lacking('\u2015\uFF5E\u2025'),
  );
  assert.equal(problems.length, 3);
  assert.equal(problems[0].message, '書体にない文字「\u2015」（U+2015）。「\u2014」（U+2014）を使う');
  assert.equal(problems[1].message, '書体にない文字「\uFF5E」（U+FF5E）。「\u301C」（U+301C）を使う');
  assert.equal(problems[2].message, '書体にない文字「\u2025」（U+2025）。「\u2026」（U+2026）を使う');
});

test('どこからも来られない項目は注意。1に固定した項目と、道なしの項目は除く', () => {
  const problems = check([
    makeItem('first', 3, { marks: ['行き止まり'] }),
    makeItem('lost', 6, { marks: ['行き止まり'] }),
    makeItem('marked', 9, { marks: ['道なし', '行き止まり'] }),
  ]);
  assert.deepEqual(problems, [{
    level: 'warning',
    line: 6,
    item: { id: 'lost', heading: '見出し6' },
    message: 'どこからも来られない',
  }]);
  // 先頭でない項目を1に固定すると、先頭の項目が来られない項目になる。
  const moved = check([
    makeItem('lost', 3, { marks: ['行き止まり'] }),
    makeItem('start', 6, { marks: ['行き止まり'], page: { number: 1, line: 7 } }),
  ]);
  assert.equal(moved.length, 1);
  assert.equal(moved[0].line, 3);
  assert.equal(moved[0].message, 'どこからも来られない');
});

test('ほかの項目の行き先なら来られる。自分だけを指す項目は来られない', () => {
  const problems = check([
    makeItem('first', 3, { choices: [{ to: 'next', text: null, line: 4 }], marks: [] }),
    makeItem('next', 6, { marks: ['行き止まり'] }),
    makeItem('loop', 9, { choices: [{ to: 'loop', text: null, line: 10 }], marks: [] }),
  ]);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].line, 9);
  assert.equal(problems[0].message, 'どこからも来られない');
});

test('選択肢のない項目は注意。行き止まりの項目は除く', () => {
  const problems = check([
    makeItem('first', 3, { marks: [] }),
    makeItem('end', 6, { marks: ['道なし', '行き止まり'] }),
  ]);
  assert.deepEqual(problems, [{
    level: 'warning',
    line: 3,
    item: { id: 'first', heading: '見出し3' },
    message: '選択肢がない',
  }]);
});

test('同じ番号に固定した項目は、2つ目からを、ページの欄の行で、1つ目の行を添えて知らせる', () => {
  const problems = check([
    makeItem('a', 3, { page: { number: 1, line: 4 } }),
    makeItem('b', 6, { page: { number: 1, line: 7 } }),
    makeItem('c', 9, { page: { number: 1, line: 10 } }),
  ]);
  const message = '同じページ 1 の項目がある（1つ目は 4行目）';
  assert.deepEqual(problems, [
    { level: 'error', line: 7, item: { id: 'b', heading: '見出し6' }, message },
    { level: 'error', line: 10, item: { id: 'c', heading: '見出し9' }, message },
  ]);
});

test('項目の数より大きい番号は、ページの欄の行で知らせる。項目の数と同じ番号はよい', () => {
  const start = makeItem('a', 3, { page: { number: 1, line: 4 } });
  assert.deepEqual(check([start, makeItem('b', 6, { page: { number: 2, line: 7 } })]), []);
  assert.deepEqual(check([start, makeItem('b', 6, { page: { number: 3, line: 7 } })]), [{
    level: 'error',
    line: 7,
    item: { id: 'b', heading: '見出し6' },
    message: 'ページ 3 が、項目の数（2）より大きい',
  }]);
});

test('1に固定した項目がないのは、行のない間違い', () => {
  const problems = check([
    makeItem('a', 3, { page: { number: 2, line: 4 } }),
    makeItem('b', 6),
  ]);
  assert.deepEqual(problems, [{
    level: 'error',
    line: null,
    item: null,
    message: 'ページ 1 に固定した項目（物語の始まり）がない',
  }]);
});

test('持ち主の欄の、書体にない字を、題名と同じように知らせる', () => {
  const story = {
    title: { text: '題', line: 1 },
    id: { text: 'trial', line: 2 },
    ownerLabel: { text: '持ち主é', line: 3 },
    items: [makeItem('a', 5, { page: { number: 1, line: 6 } })],
  };
  assert.deepEqual(checkStory(story, lacking('é')), [
    { level: 'error', line: 3, item: null, message: '書体にない文字「é」（U+00E9）' },
  ]);
});

/**
 * 行き先が巻末の選択肢を持つ、1に固定した項目が1つの文章を検査する。
 * @param {object} [fields] 本の全体の欄（ownerLabel と epilogue）
 * @param {string} [to] 選択肢の行き先
 * @param {(ch: string) => boolean} [hasGlyph] 書体に字があるかを返す関数
 * @returns {object[]} 知らせの並び
 */
function checkEpilogue(fields = {}, to = '巻末', hasGlyph = hasAll) {
  const items = [makeItem('a', 5, {
    page: { number: 1, line: 6 },
    choices: [{ to, text: '閉じる', line: 7 }],
  })];
  const story = { title: { text: '題', line: 1 }, id: { text: 'trial', line: 2 }, ...fields, items };
  return checkStory(story, hasGlyph);
}

/** 作り物の持ち主の欄 */
const OWNER = { text: '持ち主', line: 3 };

/**
 * 書いていない一言の欄の知らせを作る。
 * @param {string} name 欄の名前
 * @returns {object} 知らせ
 */
function noEpilogue(name) {
  return {
    level: 'error',
    line: null,
    item: null,
    message: `欄「${name}」がない（持ち主の欄と、行き先が「巻末」の選択肢がある本では要る）`,
  };
}

test('持ち主の欄と巻末への選択肢がある本では、書いていない一言の欄を種類ごとに知らせる', () => {
  assert.deepEqual(
    checkEpilogue({ ownerLabel: OWNER }),
    [noEpilogue('巻末（守った）'), noEpilogue('巻末（破った）')],
  );
  assert.deepEqual(
    checkEpilogue({ ownerLabel: OWNER, epilogue: { kept: { text: 'よい', line: 4 } } }),
    [noEpilogue('巻末（破った）')],
  );
  assert.deepEqual(checkEpilogue({
    ownerLabel: OWNER,
    epilogue: { kept: { text: 'よい', line: 4 }, broken: { text: 'だめ', line: 5 } },
  }), []);
});

test('持ち主の欄か、巻末への選択肢がなければ、一言の欄は要らない', () => {
  assert.deepEqual(checkEpilogue(), []);
  assert.deepEqual(checkEpilogue({ ownerLabel: OWNER }, 'a'), []);
});

test('1ページに収まらない一言は、その欄の行で知らせる。13行ちょうどはよい', () => {
  const epilogue = {
    kept: { text: 'あ'.repeat(31 * 13), line: 4 },
    broken: { text: 'あ'.repeat((31 * 14) + 1), line: 5 },
  };
  assert.deepEqual(checkEpilogue({ ownerLabel: OWNER, epilogue }), [{
    level: 'error',
    line: 5,
    item: null,
    message: '欄「巻末（破った）」が1ページ（13行）に収まらない（2行はみ出している）',
  }]);
});

test('一言の、書体にない字を、その欄の行で知らせる', () => {
  const epilogue = { kept: { text: 'é', line: 4 }, broken: { text: 'だめé', line: 5 } };
  assert.deepEqual(checkEpilogue({ ownerLabel: OWNER, epilogue }, '巻末', lacking('é')), [
    { level: 'error', line: 4, item: null, message: '書体にない文字「é」（U+00E9）' },
    { level: 'error', line: 5, item: null, message: '書体にない文字「é」（U+00E9）' },
  ]);
});

test('持ち主の欄がないのに一言を書くと、先に書いた欄の行で、注意を1件だけ知らせる', () => {
  /**
   * 出ない一言の知らせを作る。
   * @param {number} line 行
   * @returns {object} 知らせ
   */
  const warning = (line) => ({
    level: 'warning',
    line,
    item: null,
    message: '持ち主の欄がないので、巻末の紙が付かず、巻末の一言は出ない',
  });
  const epilogue = { kept: { text: 'よい', line: 4 }, broken: { text: 'だめ', line: 3 } };
  assert.deepEqual(checkEpilogue({ epilogue }), [warning(3)]);
  assert.deepEqual(checkEpilogue({ epilogue: { broken: { text: 'だめ', line: 5 } } }, 'a'), [warning(5)]);
});

test('ない絵の名前は、絵の欄の行と項目を持つ間違いになる', () => {
  const items = [makeItem('a', 3, { page: { number: 1, line: 4 }, picture: { name: 'ghost', line: 5 } })];
  for (const names of [undefined, [], ['other']]) {
    const problems = checkStory({ title: null, id: null, items }, hasAll, names)
      .filter((problem) => problem.level === 'error');
    assert.equal(problems.length, 1, JSON.stringify(problems));
    assert.equal(problems[0].line, 5);
    assert.deepEqual(problems[0].item, { id: 'a', heading: '見出し3' });
    assert.match(problems[0].message, /ghost/);
  }
});

test('絵の欄のない項目は知らせず、使わない絵は注意になる', () => {
  const items = [
    makeItem('a', 3, { page: { number: 1, line: 4 }, picture: { name: 'used', line: 5 } }),
    makeItem('b', 6),
  ];
  const story = { title: null, id: null, items };
  assert.deepEqual(checkStory(story, hasAll, ['used']), []);
  const problems = checkStory(story, hasAll, ['used', 'spare']);
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.equal(problems[0].level, 'warning');
  assert.equal(problems[0].line, null);
  assert.deepEqual(problems[0].picture, { name: 'spare', stroke: null });
});

/**
 * 数字の欄と持ち物を持つ、項目が1つの作り物の文章を調べ、知らせの重さと行を返す。
 * @param {{names?: string[], belongings?: string[], changes?: string[], missing?: string}} parts
 *   欄の名前（10行目から）、持ち物の名前（30行目から）、書き直しの欄の名前（51行目から）、書体にない字
 * @returns {[string, number|null][]} 知らせの重さと行
 */
function checkSheet({ names = [], belongings = [], changes = [], missing = '' }) {
  const story = {
    title: null,
    id: null,
    stats: names.map((name, i) => ({ rule: { name, add: 1, dice: 0, divide: 1 }, line: 10 + i })),
    belongings: belongings.map((text, i) => ({ text, line: 30 + i })),
    items: [makeItem('a', 50, {
      page: { number: 1, line: 50 },
      changes: changes.map((stat, i) => ({ stat, by: 1, line: 51 + i })),
    })],
  };
  return checkStory(story, lacking(missing)).map(({ level, line }) => [level, line]);
}

test('シートの欄と持ち物と書き直しが上限の内なら、知らせはない', () => {
  assert.deepEqual(checkSheet({
    names: ['あいうえお', 'b', 'c', 'd', 'e'],
    belongings: ['あ'.repeat(12)],
    changes: ['b', 'c'],
  }), []);
});

test('同じ名前の欄は、2つ目の行の間違いになる', () => {
  assert.deepEqual(checkSheet({ names: ['体力', '体力'] }), [['error', 11]]);
});

test('長すぎる欄の名前は間違いになる', () => {
  assert.deepEqual(checkSheet({ names: ['あいうえおか'] }), [['error', 10]]);
});

test('多すぎる欄は、超えた最初の欄の行の間違いになる', () => {
  assert.deepEqual(checkSheet({ names: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), [['error', 15]]);
});

test('長すぎる持ち物の名前は間違いになる', () => {
  assert.deepEqual(checkSheet({ belongings: ['縄', 'あ'.repeat(13)] }), [['error', 31]]);
});

test('本にない欄の書き直しは間違いになる', () => {
  assert.deepEqual(checkSheet({ names: ['体力'], changes: ['運'] }), [['error', 51]]);
});

test('1つの項目の同じ欄の書き直し2つは、2つ目の行の間違いになる', () => {
  assert.deepEqual(checkSheet({ names: ['体力'], changes: ['体力', '体力'] }), [['error', 52]]);
});

test('欄と持ち物の名前の、書体にない字は間違いになる', () => {
  assert.deepEqual(
    checkSheet({ names: ['体力'], belongings: ['縄'], missing: '力縄' }),
    [['error', 10], ['error', 30]],
  );
});

/**
 * アイテムと使うの欄を持つ項目と、持ち物を持つ、項目が2つの作り物の文章を検査する。
 * 項目 a の ■ は3行目、項目 b の ■ は40行目。
 * @param {object} [parts] 差し替える部分
 * @param {object} [parts.item] 項目 a の欄
 * @param {boolean} [parts.sheet] 初めの持ち物を持つか
 * @param {(ch: string) => boolean} [parts.hasGlyph] 書体に字があるかを返す関数
 * @returns {object[]} 知らせの並び
 */
function checkThings({ item = {}, sheet = true, hasGlyph = hasAll } = {}) {
  const items = [
    makeItem('a', 3, { page: { number: 1, line: 3 }, choices: [{ to: 'b', text: null, line: 30 }], ...item }),
    makeItem('b', 40),
  ];
  const story = { title: null, id: null, items, ...(sheet && { belongings: [{ text: '縄', line: 1 }] }) };
  // 絵は、アイテムがあるときだけ渡す（使わない絵の注意を出さないため）。
  return checkStory(story, hasGlyph, item.things === undefined ? [] : ['key']);
}

/**
 * アイテムの欄1つを作る。
 * @param {string} name 名前
 * @param {number} line 行
 * @returns {object} アイテムの欄
 */
function thing(name, line) {
  return { name, picture: 'key', line };
}

/**
 * 項目 a の知らせを作る。
 * @param {number} line 行
 * @param {string} message 知らせの文
 * @param {string} [level] 重さ
 * @returns {object} 知らせ
 */
function atA(line, message, level = 'error') {
  return { level, line, item: { id: 'a', heading: '見出し3' }, message };
}

test('正しいアイテムと使うの欄は、知らせがない。持ち物は、アイテムか初めの持ち物で手に入る', () => {
  assert.deepEqual(checkThings({
    item: {
      things: [thing('あ'.repeat(12), 5)],
      uses: [{ to: 'b', name: 'あ'.repeat(12), line: 6 }, { to: 'b', name: '縄', line: 7 }],
    },
  }), []);
});

test('アイテムの絵がないのは、アイテムの欄の行の間違い', () => {
  assert.deepEqual(
    checkThings({ item: { things: [{ name: '鍵', picture: 'ghost', line: 5 }] } })
      .filter((problem) => problem.level === 'error'),
    [atA(5, '絵「ghost」がない')],
  );
});

test('アイテムの名前は、長すぎる、同じ項目に2つ、書体にない字が、間違いになる', () => {
  assert.deepEqual(
    checkThings({ item: { things: [thing('あ'.repeat(13), 5)] } }),
    [atA(5, `アイテムの名前「${'あ'.repeat(13)}」が長すぎる（12字まで）`)],
  );
  assert.deepEqual(
    checkThings({ item: { things: [thing('鍵', 5), thing('鍵', 6)] } }),
    [atA(6, 'アイテム「鍵」が2つある')],
  );
  assert.deepEqual(
    checkThings({ item: { things: [thing('é', 5)] }, hasGlyph: lacking('é') }),
    [atA(5, '書体にない文字「é」（U+00E9）')],
  );
});

test('使うの行き先の選択肢がないか、2つ以上あるのは間違い', () => {
  assert.deepEqual(
    checkThings({ item: { uses: [{ to: 'c', name: '縄', line: 5 }] } }),
    [atA(5, '行き先が「c」の選択肢が、この項目にない')],
  );
  assert.deepEqual(
    checkThings({
      item: {
        choices: [{ to: 'b', text: '一', line: 30 }, { to: 'b', text: '二', line: 31 }],
        uses: [{ to: 'b', name: '縄', line: 5 }],
      },
    }),
    [atA(5, '行き先が「b」の選択肢が2つあって、どれか決められない')],
  );
});

test('使うの同じ組が1つの項目に2つあるのと、手に入らない持ち物は、間違い', () => {
  assert.deepEqual(
    checkThings({ item: { uses: [{ to: 'b', name: '縄', line: 5 }, { to: 'b', name: '縄', line: 6 }] } }),
    [atA(6, '欄「使う」の「b、縄」が2つある')],
  );
  assert.deepEqual(
    checkThings({ item: { uses: [{ to: 'b', name: '鍵', line: 5 }] } }),
    [atA(5, '持ち物「鍵」が、本のどこでも手に入らない')],
  );
});

test('数字も持ち物もない本のアイテムと使うは、最初の欄の行の間違いを1件だけ', () => {
  assert.deepEqual(
    checkThings({
      sheet: false,
      item: { things: [thing('鍵', 6), thing('縄', 7)], uses: [{ to: 'b', name: '鍵', line: 5 }] },
    }),
    [atA(5, '欄「数字」も「持ち物」もない本には、欄「アイテム」と「使う」を書けない')],
  );
  assert.deepEqual(checkThings({ sheet: false }), []);
});

test('アイテムのある項目は、10行は注意なし、11行は ■ の行の注意。アイテムがなければ知らせない', () => {
  const things = [thing('鍵', 5)];
  assert.deepEqual(checkThings({ item: { things, choices: [], paragraphs: paragraphs(9) } }), []);
  assert.deepEqual(
    checkThings({ item: { things, choices: [], paragraphs: paragraphs(10) } }),
    [atA(3, 'アイテムのある項目が10行を超えている（11行）', 'warning')],
  );
  assert.deepEqual(checkThings({ item: { choices: [], paragraphs: paragraphs(10) } }), []);
});

test('1つの項目のアイテムは、4つは注意なし、5つは ■ の行の注意', () => {
  const things = ['一', '二', '三', '四', '五'].map((name, i) => thing(name, 5 + i));
  assert.deepEqual(checkThings({ item: { things: things.slice(0, 4) } }), []);
  assert.deepEqual(
    checkThings({ item: { things } }),
    [atA(3, 'アイテムが多すぎる（4つまで。いまは 5つ）', 'warning')],
  );
});

/**
 * 判定と戦闘の欄を持つ、項目が2つの作り物の文章を検査する。
 * 項目 a の ■ は3行目で、項目 b への選択肢（30行目）を持つ。戦闘の欄は20行目、数字の欄は10行目から。
 * @param {object} [parts] 差し替える部分
 * @param {object} [parts.item] 項目 a の欄
 * @param {string[]} [parts.names] 数字の欄の名前
 * @param {[string, string]|null} [parts.fight] 戦闘の欄の2つ（null なら書かない）
 * @param {(ch: string) => boolean} [parts.hasGlyph] 書体に字があるかを返す関数
 * @returns {object[]} 知らせの並び
 */
function checkTrials({ item = {}, names = ['力', '命'], fight = ['力', '命'], hasGlyph = hasAll } = {}) {
  const items = [
    makeItem('a', 3, { page: { number: 1, line: 3 }, choices: [{ to: 'b', text: '進む', line: 30 }], ...item }),
    makeItem('b', 40),
  ];
  const story = {
    title: null,
    id: null,
    stats: names.map((name, i) => ({ rule: { name, add: 1, dice: 0, divide: 1 }, line: 10 + i })),
    ...(fight !== null && { fightStats: { skill: fight[0], life: fight[1], line: 20 } }),
    items,
  };
  return checkStory(story, hasGlyph);
}

/** 作り物の判定の欄 */
const CHECK = { stat: '力', cost: 0, line: 5 };
/** 作り物の敵の欄 */
const FOE = { name: '獣', skill: 6, life: 4, line: 6 };
/** 作り物の得な道の欄 */
const GOOD = { to: 'b', line: 7 };

/**
 * 本の全体の知らせを作る。
 * @param {number} line 行
 * @param {string} message 知らせの文
 * @param {string} [level] 重さ
 * @returns {object} 知らせ
 */
function atBook(line, message, level = 'error') {
  return { level, line, item: null, message };
}

test('正しい判定と戦闘の欄は、知らせがない', () => {
  assert.deepEqual(checkTrials({ item: { check: CHECK, good: GOOD } }), []);
  assert.deepEqual(checkTrials({ item: { fight: FOE, good: GOOD } }), []);
});

test('判定と戦闘の欄が、本の数字の欄にないか、戦闘の欄の2つが同じなのは間違い', () => {
  assert.deepEqual(
    checkTrials({ item: { check: { ...CHECK, stat: '運' }, good: GOOD } }),
    [atA(5, '判定の欄「運」が、本の数字の欄にない')],
  );
  assert.deepEqual(checkTrials({ fight: ['技', '命'] }), [atBook(20, '戦闘の欄「技」が、本の数字の欄にない')]);
  assert.deepEqual(checkTrials({ fight: ['力', '力'] }), [atBook(20, '戦闘の欄の2つが、同じ欄「力」になっている')]);
});

test('戦闘の欄のない本の敵は、敵の欄の行の間違い', () => {
  assert.deepEqual(
    checkTrials({ item: { fight: FOE, good: GOOD }, fight: null }),
    [atA(6, '本に欄「戦闘の欄」がないので、欄「敵」を書けない')],
  );
});

test('1つの項目の判定と敵の両方は間違い', () => {
  assert.deepEqual(
    checkTrials({ item: { check: CHECK, fight: FOE, good: GOOD } }),
    [atA(6, '欄「判定」と「敵」は、1つの項目に両方書けない')],
  );
});

test('得な道のない判定か敵と、判定も敵もない得な道は間違い', () => {
  assert.deepEqual(checkTrials({ item: { check: CHECK } }), [atA(5, '判定か敵のある項目に、欄「得な道」がない')]);
  assert.deepEqual(checkTrials({ item: { fight: FOE } }), [atA(6, '判定か敵のある項目に、欄「得な道」がない')]);
  assert.deepEqual(checkTrials({ item: { good: GOOD } }), [atA(7, '欄「得な道」があるのに、判定も敵もない')]);
});

test('得な道の行き先の選択肢がないか、2つ以上あるのは間違い', () => {
  assert.deepEqual(
    checkTrials({ item: { check: CHECK, good: { to: 'c', line: 7 } } }),
    [atA(7, '得な道の行き先が「c」の選択肢が、この項目にない')],
  );
  const choices = [{ to: 'b', text: '一', line: 30 }, { to: 'b', text: '二', line: 31 }];
  assert.deepEqual(
    checkTrials({ item: { check: CHECK, good: GOOD, choices } }),
    [atA(7, '得な道の行き先が「b」の選択肢が2つあって、どれか決められない')],
  );
});

test('相手の名前は、8字は知らせず、9字と書体にない字は敵の欄の行の間違い', () => {
  const check = (name, hasGlyph) => checkTrials({ item: { fight: { ...FOE, name }, good: GOOD }, hasGlyph });
  assert.deepEqual(check('あ'.repeat(8)), []);
  assert.deepEqual(check('あ'.repeat(9)), [atA(6, `相手の名前「${'あ'.repeat(9)}」が長すぎる（8字まで）`)]);
  assert.deepEqual(check('é', lacking('é')), [atA(6, '書体にない文字「é」（U+00E9）')]);
});

test('判定か戦闘のある項目は、9行は注意なし、10行は ■ の行の注意', () => {
  for (const rest of [{ check: CHECK }, { fight: FOE }]) {
    const item = (count) => ({ ...rest, good: GOOD, paragraphs: paragraphs(count) });
    // 番号の行と、選択肢の前の空きと、選択肢の行があるので、段落6つで9行になる。
    assert.deepEqual(checkTrials({ item: item(6) }), []);
    assert.deepEqual(
      checkTrials({ item: item(7) }),
      [atA(3, '判定か戦闘のある項目が9行を超えている（10行）', 'warning')],
    );
  }
});

test('戦闘のある項目の選択肢の文は、6字は注意なし、7字は選択肢の行の注意。判定では知らせない', () => {
  const choices = (length) => [{ to: 'b', text: 'あ'.repeat(length), line: 30 }];
  assert.deepEqual(checkTrials({ item: { fight: FOE, good: GOOD, choices: choices(6) } }), []);
  assert.deepEqual(
    checkTrials({ item: { fight: FOE, good: GOOD, choices: choices(7) } }),
    [atA(30, '戦闘のある項目の選択肢の文が6字を超えている（7字）', 'warning')],
  );
  assert.deepEqual(checkTrials({ item: { check: CHECK, good: GOOD, choices: choices(7) } }), []);
});

test('戦闘のある本の数字の欄は、3欄は注意なし、4欄は戦闘の欄の行の注意。戦闘がなければ知らせない', () => {
  const item = { fight: FOE, good: GOOD };
  assert.deepEqual(checkTrials({ item, names: ['力', '命', '運'] }), []);
  assert.deepEqual(
    checkTrials({ item, names: ['力', '命', '運', '知'] }),
    [atBook(20, '戦闘のある本の数字の欄が3欄を超えている（4欄）', 'warning')],
  );
  assert.deepEqual(checkTrials({ names: ['力', '命', '運', '知'] }), []);
});
