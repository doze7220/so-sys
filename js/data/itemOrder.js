/** @file 持ち主の名前と項目の並びから、項目の番号の順を決める。 */

/*
 * 同じ名前と同じ項目の並びなら、いつ、どの端末でも同じ順になる。
 * 手順を変えると、すべての持ち主の本の並びが変わる。名前から番号を決めるのはここだけで行う。
 *
 * 入力は、そろえた名前（data/ownerName.js。名前のない本は空の文字列）と、本のデータに書かれた順の項目。
 * 項目の数を n とすると、番号は 1〜n。計算はすべて32ビットの符号なし整数で行い、
 * 「×」と「+」の結果は、2^32 で割った余りにする。
 *
 * 1. 種：FNV-1a。h = 2166136261 から始め、名前の字を先頭から文字番号（コードポイント）の順に読み、
 *    1字ごとに h = h XOR 文字番号、h = h × 16777619 とする。
 *    バイトではなく、文字番号を1つの数として混ぜる。名前のない本は h = 2166136261 のまま。
 * 2. 乱数：mulberry32（core/rng.js の createRng(h)）。状態 a を h から始め、1回引くたびに次を計算する。
 *      a = a + 0x6D2B79F5
 *      t = (a XOR (a >>> 15)) × (a OR 1)
 *      t = (t + (t XOR (t >>> 7)) × (t OR 61)) XOR t
 *      u = t XOR (t >>> 14)
 *    「0以上 m 未満の整数」は、u × m ÷ 2^32 の整数の部分とする。
 *    createRng は u ÷ 2^32 を返すので、Math.floor(random() * m) が同じ値になる
 *    （u × m が 2^53 未満なので、丸めの誤差は出ない）。
 * 3. 空いた番号：どの項目にも固定されていない（項目の page にない）番号を、小さい順に並べる。
 * 4. 並べ替え：3 の写しを後ろから前へ見る。i を最後の添字から 1 まで減らしながら、
 *    0以上 i+1 未満の整数 j を引き、i 番目と j 番目を入れ替える。
 * 5. 割り当て：固定されていない項目を、本のデータに書かれた順に取り、4 の番号を先頭から当てる。
 *    固定された項目は、その番号にする。
 * 6. 条件：CONDITIONS の食い違いの数の合計を求める。0 なら決まり。
 *    0 でなければ、乱数を作り直さず、続きから引いて、3 の並び（小さい順）から 4 をやり直す。
 * 7. 並べるのは1000回まで。1000回で合わなければ、食い違いの合計がいちばん少ない並びを使う
 *    （同じ数なら、先に出たもの）。
 */

import { createRng } from '../core/rng.js';
import { spreadOf } from './pageOrder.js';
import { ENDING } from './itemFormat.js';

/** 並べ直す回数の上限 */
const MAX_TRIES = 1000;

/** 種（FNV-1a）の始めの値 */
const SEED_BASIS = 2166136261;

/** 種（FNV-1a）で掛ける数 */
const SEED_PRIME = 16777619;

/**
 * 選択肢のある項目と、その行き先が、番号で向かい合う組（2と3、4と5…）に来ている選択肢の数を数える。
 * 巻末への選択肢と、自分自身への選択肢は数えない。
 * 今の紙の並び（data/bookPages.js）では、番号の組の2つの項目は別の見開きに来るので、この条件は要らない。
 * 外すと、すべての持ち主の番号の並びが変わるので、残している。
 * @param {Map<string, number>} numbers 項目の ID から、割り当てた番号への対応
 * @param {import('./itemFormat.js').Item[]} items 項目の並び
 * @returns {number} 食い違いの数
 */
function countSameSpread(numbers, items) {
  let count = 0;
  for (const item of items) {
    const { right } = spreadOf(numbers.get(item.id));
    for (const { to } of item.choices) {
      if (to === ENDING || to === item.id) continue;
      if (spreadOf(numbers.get(to)).right === right) count += 1;
    }
  }
  return count;
}

/**
 * 並びが満たすべき条件。それぞれ、割り当てた番号（ID から番号への Map）と項目の並びを受け取り、
 * 食い違いの数（0以上の整数。満たしていれば 0）を返す関数で、引数は書き換えない。
 * 条件を足すときは、この形の関数を作ってここに並べる。合計が 0 になる並びを探す。
 * 足すと、今ある本の並びも変わることがある。
 * @type {ReadonlyArray<(numbers: Map<string, number>, items: import('./itemFormat.js').Item[]) => number>}
 */
const CONDITIONS = Object.freeze([countSameSpread]);

/**
 * 名前から、乱数の種を作る（手順の 1）。
 * @param {string} owner そろえた名前か空の文字列
 * @returns {number} 種（32ビットの符号なし整数）
 */
function seedOf(owner) {
  let h = SEED_BASIS;
  for (const char of owner) {
    h = Math.imul(h ^ char.codePointAt(0), SEED_PRIME) >>> 0;
  }
  return h;
}

/**
 * 番号の並びの写しを並べ替える（手順の 4）。
 * @param {number[]} numbers 番号の並び（書き換えない）
 * @param {() => number} random 0以上1未満の値を返す乱数
 * @returns {number[]} 並べ替えた新しい並び
 */
function shuffle(numbers, random) {
  const result = [...numbers];
  for (let i = result.length - 1; i >= 1; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 項目を、番号の順に並べる。返す並びの位置＋1 が、その項目の番号になる。
 * 手順は、このファイルの先頭のコメントのとおり。
 * 項目の page（あれば）は固定した番号で、1〜項目の数の整数で重ならないことを前提にする。
 * @param {import('./itemFormat.js').Item[]} items 本のデータに書かれた順の項目（行き先はすべて並びの中か巻末。書き換えない）
 * @param {string} owner そろえた持ち主の名前。名前のない本は空の文字列
 * @returns {import('./itemFormat.js').Item[]} 番号の順に並べた新しい配列
 */
export function orderItems(items, owner) {
  const fixed = new Set(items.map((item) => item.page).filter((page) => page !== undefined));
  const free = items.map((_, i) => i + 1).filter((number) => !fixed.has(number));
  const random = createRng(seedOf(owner));

  let best = null;
  let bestCount = Infinity;
  for (let tries = 0; tries < MAX_TRIES && bestCount > 0; tries += 1) {
    const shuffled = shuffle(free, random);
    let next = 0;
    const numbers = new Map(items.map((item) => [item.id, item.page ?? shuffled[next++]]));
    const count = CONDITIONS.reduce((sum, condition) => sum + condition(numbers, items), 0);
    if (count < bestCount) {
      best = numbers;
      bestCount = count;
    }
  }

  const ordered = new Array(items.length);
  for (const item of items) ordered[best.get(item.id) - 1] = item;
  return ordered;
}
