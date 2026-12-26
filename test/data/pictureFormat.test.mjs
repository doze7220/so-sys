/**
 * @file 絵のデータの検査と整え方（js/data/pictureFormat.js）の規則を確かめる。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { PICTURE_KIND, PICTURE_KINDS } from '../../js/core/pictureKind.js';
import { checkPictures, readPictures } from '../../js/data/pictureFormat.js';

/** 種類ごとの、検査を通る作り物の線。 */
const STROKES = {
  line: { kind: 'line', points: [0, 0, 10, 10] },
  curve: { kind: 'curve', points: [0, 0, 5, 5, 10, 0], closed: true },
  fill: { kind: 'fill', points: [0, 0, 10, 0, 5, 8], alpha: 0.3, smooth: true, color: '#c8752a' },
  hatch: { kind: 'hatch', x: -10, y: -10, spanX: 20, spanY: 20, step: 3, slant: -1 },
  ring: { kind: 'ring', x: 0, y: 0, rx: 4, ry: 5, width: 1.4 },
  dot: { kind: 'dot', x: 1, y: 2, rx: 0.8, ry: 0.8, color: '#fff' },
  snow: { kind: 'snow', x: -50, y: -50, spanX: 100, spanY: 100, count: 20 },
  glow: {
    kind: 'glow', x: 0, y: 0, inner: 1, outer: 26, rx: 26, ry: 26,
    stops: [[0, 'rgba(214,140,48,.38)'], [1, 'rgba(214,140,48,0)']],
  },
};

/**
 * 線を並べた絵1つだけの、絵の並びを作る。
 * @param {...unknown} strokes 線
 * @returns {object} 絵の並び
 */
function onePicture(...strokes) {
  return { village: { seed: 1, strokes } };
}

/**
 * 壊れた線を、正しい線の間に置くと、道具では2番目の間違いになり、本では飛ばされることを確かめる。
 * @param {unknown} broken 壊れた線
 * @returns {void}
 */
function assertBrokenStroke(broken) {
  const raw = onePicture(STROKES.line, broken, STROKES.ring);
  const { problems } = checkPictures(raw);
  assert.ok(problems.length > 0, JSON.stringify(broken));
  for (const problem of problems) {
    assert.equal(problem.picture, 'village');
    assert.equal(problem.stroke, 2);
    assert.notEqual(problem.message, '');
  }
  assert.deepEqual(readPictures(raw).village.strokes, [STROKES.line, STROKES.ring]);
}

test('どの種類の線も、そのまま通る', () => {
  assert.deepEqual(Object.keys(STROKES).sort(), Object.values(PICTURE_KIND).sort());
  assert.deepEqual(Object.keys(PICTURE_KINDS).sort(), Object.values(PICTURE_KIND).sort());
  const raw = onePicture(...Object.values(STROKES));
  const { pictures, problems } = checkPictures(raw);
  assert.deepEqual(problems, []);
  assert.deepEqual(pictures, raw);
  assert.deepEqual(readPictures(raw), raw);
});

test('整えた絵は凍結されていて、渡した値は凍結も書き換えもしない', () => {
  const raw = structuredClone(onePicture(STROKES.line, STROKES.glow));
  const before = structuredClone(raw);
  const { village } = readPictures(raw);
  assert.ok(Object.isFrozen(village));
  assert.ok(Object.isFrozen(village.strokes[0].points));
  assert.ok(Object.isFrozen(village.strokes[1].stops[0]));
  assert.ok(!Object.isFrozen(raw.village.strokes[0].points));
  assert.deepEqual(raw, before);
});

test('知らない種類の線', () => {
  assertBrokenStroke({ kind: 'spiral', points: [0, 0, 1, 1] });
  assertBrokenStroke({ kind: 'toString' });
  assertBrokenStroke({ points: [0, 0, 1, 1] });
  assertBrokenStroke(null);
  assertBrokenStroke([1, 2]);
});

test('数でない座標', () => {
  for (const bad of ['1', Number.NaN, Infinity, null, undefined]) {
    assertBrokenStroke({ kind: 'line', points: [0, 0, bad, 1] });
    assertBrokenStroke({ ...STROKES.ring, x: bad });
  }
});

test('奇数個の座標と、点の不足', () => {
  assertBrokenStroke({ kind: 'line', points: [0, 0, 1, 1, 2] });
  assertBrokenStroke({ kind: 'line', points: [0, 0] });
  assertBrokenStroke({ kind: 'curve', points: [] });
  assertBrokenStroke({ kind: 'fill', points: [0, 0, 1, 1] });
});

test('必要な値の不足', () => {
  for (const [name, { required }] of Object.entries(PICTURE_KINDS)) {
    for (const key of Object.keys(required)) {
      const stroke = { ...STROKES[name] };
      delete stroke[key];
      assertBrokenStroke(stroke);
    }
  }
});

test('型や範囲の違う値は、壊れた線になる', () => {
  assertBrokenStroke({ ...STROKES.line, width: '2' });
  assertBrokenStroke({ ...STROKES.line, color: 'ink' });
  assertBrokenStroke({ ...STROKES.curve, closed: 1 });
  assertBrokenStroke({ ...STROKES.hatch, step: 0 });
  assertBrokenStroke({ ...STROKES.ring, rx: -1 });
  assertBrokenStroke({ ...STROKES.snow, count: 1.5 });
  assertBrokenStroke({ ...STROKES.glow, stops: [[0, '#fff'], [2, '#000']] });
  assertBrokenStroke({ ...STROKES.glow, stops: [[0, '#fff'], [1, 'none']] });
});

test('知らない値の名前は、道具では間違い、本では写さない', () => {
  const raw = onePicture(STROKES.line, { ...STROKES.line, size: 3 });
  assert.deepEqual(checkPictures(raw).problems.map(({ picture, stroke }) => [picture, stroke]), [['village', 2]]);
  assert.deepEqual(readPictures(raw).village.strokes, [STROKES.line, STROKES.line]);

  const extra = { village: { seed: 1, strokes: [], name: 'x' } };
  assert.deepEqual(checkPictures(extra).problems.map(({ picture, stroke }) => [picture, stroke]), [['village', null]]);
});

test('整数でない seed', () => {
  for (const seed of [1.5, '1', null, undefined]) {
    const raw = { village: { seed, strokes: [STROKES.line] } };
    assert.deepEqual(checkPictures(raw).problems.map(({ picture, stroke }) => [picture, stroke]), [['village', null]]);
    assert.deepEqual(readPictures(raw).village, { seed: 0, strokes: [STROKES.line] });
  }
});

test('絵の形をしていない絵は、間違いにして、本では入れない', () => {
  const raw = { a: null, b: [], c: { seed: 1 }, d: { seed: 1, strokes: [] } };
  assert.deepEqual(checkPictures(raw).problems.map(({ picture }) => picture), ['a', 'b', 'c']);
  assert.deepEqual(Object.keys(readPictures(raw)), ['d']);
});

test('絵の並びがオブジェクトでなくても、例外を出さずに空になる', () => {
  for (const raw of [undefined, null, 1, 'x', []]) {
    assert.deepEqual(readPictures(raw), {});
    const { pictures, problems } = checkPictures(raw);
    assert.deepEqual(pictures, {});
    assert.equal(problems.length, 1);
    assert.equal(problems[0].picture, null);
  }
});
