/**
 * @file シートの数字、前の数字、本当の値、初めの数字、持ち物、取った印、書き直しが済んだ項目を持ち、それらを変える順を守る。
 */

/*
 * 数字と持ち物は、ここだけで持つ。ページをめくる、読む、指や折り目で移るだけでは何も変えないので、そのことを知らせる口は作らない。
 * ルールを破ったかの記憶は持たない（bookMemory.js）。ここは、数字と持ち物を比べた結果を judge に渡すだけにする。
 */

import { DIE_FACES, STAT_MAX, STAT_MIN } from '../data/charSheetFormat.js';
import { ENDING, storyStart } from '../data/itemFormat.js';

/** 欄ごとに残す、線を引いた前の数字の数の上限（新しいものを残す）。 */
export const CROSSED_MAX = 3;

/**
 * 数字の欄の、いまの値。
 * @typedef {object} CharSheetRow
 * @property {string} name 欄の名前
 * @property {number} first 初めの数字（初めに戻すときの値。振り直さない）
 * @property {number} value シートの数字
 * @property {number} truth 本当の値（本が覚えている数字）
 * @property {ReadonlyArray<number>} crossed 線を引いた前の数字（古い順。CROSSED_MAX 個まで）
 */

/**
 * 取ったアイテムの印。
 * @typedef {object} TakenMark
 * @property {string} id アイテムのある項目の ID
 * @property {string} name アイテムの名前
 * @property {boolean} lawful ルールどおりに取ったか
 */

/**
 * 端末に残す形。snapshot の形も同じで、中の並びと行まで凍結した値。
 * @typedef {object} SavedCharSheet
 * @property {ReadonlyArray<Readonly<CharSheetRow>>} stats 数字の欄（本のシートの並び）
 * @property {ReadonlyArray<string>} belongings 持ち物の名前
 * @property {ReadonlyArray<Readonly<TakenMark>>} taken 今回の冒険で取ったアイテムの印（使って持ち物から消えても残す）
 * @property {ReadonlyArray<string>} done 今回の冒険で書き直しが済んだ項目の ID
 * @property {boolean} fresh 初めに戻してから、まだ選択肢を選んでいないか
 */

/**
 * adjust の1回で実際に動いた数。revert に渡すと、その1回を取り消す。
 * @typedef {object} StatShift
 * @property {string} name 欄の名前
 * @property {number} value シートの数字が動いた数（減ったら負）
 * @property {number} truth 本当の値が動いた数（減ったら負）
 * @property {Readonly<{value: number, crossed: ReadonlyArray<number>}>} before 動く前の、シートの数字と線を引いた前の数字
 */

/**
 * 数字と持ち物の状態と、その口。
 * @typedef {object} CharSheet
 * @property {SavedCharSheet} snapshot いまの値（読み取り専用。凍結した値）
 * @property {(name: string, by: number, joined?: boolean) => boolean} write 読者の書き換え。変わったら true
 * @property {(name: string, by: number) => Readonly<StatShift>|null} adjust 本の増減。実際に動いた数を返す
 * @property {(shift: Readonly<StatShift>) => boolean} revert adjust の1回を取り消す。変わったら true
 * @property {(name: string, numbers: {value: number, truth: number}) => Readonly<CharSheetRow>|null} setBack
 *   シートの数字と本当の値を、渡した数にする。シートの数字が変わったら、変える前の行を返す
 * @property {(id: string, name: string, judge: () => boolean) => boolean} take アイテムを取る。取ったら true
 * @property {(from: string, to: string, judge: (raised: boolean, unmet: boolean) => void,
 *   uses?: ReadonlyArray<string>) => ReadonlyArray<Readonly<CharSheetRow>>} choose
 *   選択肢を選んだときに呼ぶ。本が書き直した欄の、書き直す前の行の並びを返す
 */

/**
 * 数字を、欄の範囲で止める。
 * @param {number} number 止める前の数字
 * @returns {number} STAT_MIN〜STAT_MAX の数字
 */
function clamp(number) {
  return Math.min(STAT_MAX, Math.max(STAT_MIN, number));
}

/**
 * 欄の行を、呼び出し側の値を共有しない凍結した写しにする。
 * @param {CharSheetRow} row 欄の行（書き換えない）
 * @returns {Readonly<CharSheetRow>} 凍結した写し
 */
function freezeRow({ name, first, value, truth, crossed }) {
  return Object.freeze({ name, first, value, truth, crossed: Object.freeze([...crossed]) });
}

/**
 * 前の数字を1つ足した並びを返す。
 * @param {ReadonlyArray<number>} crossed 今の並び（書き換えない）
 * @param {number} number 線を引く数字
 * @returns {number[]} 新しいものから CROSSED_MAX 個までの並び（古い順）
 */
function crossOut(crossed, number) {
  return [...crossed, number].slice(-CROSSED_MAX);
}

/**
 * 初めの数字を、ダイスを振って決める。
 * @param {import('../data/charSheetFormat.js').StatRule} rule 欄の決め方
 * @param {() => number} random 0以上1未満の値を返す乱数
 * @returns {Readonly<CharSheetRow>} 決めたばかりの行（value と truth は first と同じ。前の数字はない）
 */
function rollRow({ name, add, dice, divide }, random) {
  let sum = 0;
  for (let i = 0; i < dice; i += 1) sum += 1 + Math.floor(random() * DIE_FACES);
  const first = add + Math.ceil(sum / divide);
  return freezeRow({ name, first, value: first, truth: first, crossed: [] });
}

/**
 * 数字と持ち物の状態を作る。作るときは onChange を呼ばない。
 * @param {object} options 作るもとの値
 * @param {import('../data/charSheetFormat.js').CharSheetRules} [options.rules] 本のシートの決め方（Book.sheet）。
 *   ない本は、欄も持ち物もない
 * @param {ReadonlyArray<import('../data/itemFormat.js').Item>} [options.items] 本の項目（items を持たない本は undefined）
 * @param {Partial<SavedCharSheet>} [options.saved] 保存してあった値。検査を通した値を渡す（ここでは検査し直さない。
 *   書き換えない）。ない欄は random で決め直し、belongings がなければ本の初めの持ち物にする
 * @param {() => number} options.random 0以上1未満の値を返す乱数（core/rng.js のもの）
 * @param {() => void} [options.onChange] 値を変えたあとに、1回呼ぶ
 * @param {() => void} [options.onRestore] 初めに戻すたびに、1回呼ぶ（シートと一緒に初めに戻す状態を持つ側のため）。
 *   onChange より先に呼ぶ
 * @returns {CharSheet} 新しい状態
 */
export function createCharSheet({
  rules, items = [], saved, random, onChange = () => {}, onRestore = () => {},
}) {
  const start = storyStart(items);
  const changesById = new Map(items.map((item) => [item.id, item.changes ?? []]));
  const thingsById = new Map(items.map((item) => [item.id, item.things ?? []]));
  const initialBelongings = Object.freeze([...(rules?.belongings ?? [])]);
  const kept = rules === undefined ? undefined : saved;

  let state = Object.freeze({
    stats: Object.freeze((rules?.stats ?? []).map((rule) => {
      const row = kept?.stats?.find((other) => other.name === rule.name);
      return row === undefined ? rollRow(rule, random) : freezeRow(row);
    })),
    belongings: Object.freeze([...(kept?.belongings ?? initialBelongings)]),
    taken: Object.freeze((kept?.taken ?? []).map((mark) => Object.freeze({ ...mark }))),
    done: Object.freeze([...(kept?.done ?? [])]),
    fresh: kept?.fresh ?? true,
  });

  /**
   * 読者の続きの書き換えの、始まりの値（欄の名前ごと）。端末には残さない。
   * @type {Map<string, {value: number, crossed: ReadonlyArray<number>}>}
   */
  const runs = new Map();

  /**
   * 名前の欄の行を返す。
   * @param {string} name 欄の名前
   * @returns {Readonly<CharSheetRow>|undefined} 行。その欄がなければ undefined
   */
  const rowOf = (name) => state.stats.find((row) => row.name === name);

  /**
   * 同じ名前の欄の行を差し替える。
   * @param {CharSheetRow} next 新しい行
   * @returns {void}
   */
  function replaceRow(next) {
    const stats = state.stats.map((row) => (row.name === next.name ? freezeRow(next) : row));
    state = Object.freeze({ ...state, stats: Object.freeze(stats) });
  }

  /**
   * 本の増減を1つ足す。onChange は呼ばない。
   * @param {string} name 欄の名前
   * @param {number} by 増減
   * @returns {Readonly<StatShift>|null} 実際に動いた数（凍結）。どちらの数字も動かなければ null
   */
  function shift(name, by) {
    const row = rowOf(name);
    if (row === undefined) return null;
    const value = clamp(row.value + by);
    const truth = clamp(row.truth + by);
    if (value === row.value && truth === row.truth) return null;
    replaceNumbers(row, value, truth);
    return Object.freeze({
      name, value: value - row.value, truth: truth - row.truth,
      before: Object.freeze({ value: row.value, crossed: row.crossed }),
    });
  }

  /**
   * 本の書き直しとして、行の2つの数字を差し替える。シートの数字が変わるときは、前の数字に線を引き、
   * 読者の続きの書き換えを打ち切る。onChange は呼ばない。
   * @param {Readonly<CharSheetRow>} row 今の行
   * @param {number} value 新しいシートの数字（欄の範囲の中）
   * @param {number} truth 新しい本当の値（欄の範囲の中）
   * @param {ReadonlyArray<number>} [crossed] 新しい前の数字の並び。省けば、シートの数字が変わるときに今の数字を足す
   * @returns {void}
   */
  function replaceNumbers(row, value, truth, crossed) {
    const changed = value !== row.value;
    if (changed) runs.delete(row.name);
    const kept = changed ? crossOut(row.crossed, row.value) : row.crossed;
    replaceRow({ ...row, value, truth, crossed: crossed ?? kept });
  }

  /**
   * 項目の書き直しが済んでいなければ行い、済んだことにする。
   * @param {string} id 項目の ID（ENDING には書き直しがない）
   * @param {Map<string, Readonly<CharSheetRow>>} before 数字を書き直した欄の、書き直す前の行を足す先
   * @returns {void}
   */
  function rewrite(id, before) {
    const changes = changesById.get(id) ?? [];
    if (changes.length === 0 || state.done.includes(id)) return;
    for (const { stat, by } of changes) {
      const old = rowOf(stat);
      shift(stat, by);
      if (old !== undefined && rowOf(stat).value !== old.value && !before.has(stat)) before.set(stat, old);
    }
    state = Object.freeze({ ...state, done: Object.freeze([...state.done, id]) });
  }

  /**
   * 欄に、本が足した数の合計を返す。書き直しが済んだ項目の書き直しのうち、増やす分だけを、そのつど本のデータから足す
   * （端末には残さない）。減らした数は入れない（本に従って減らしていない読者を、増やしすぎとみなさないため）。
   * adjust・revert・setBack の増減も入れない（戦闘で減らした分を戻すのを、合計に入れないため）。
   * @param {string} name 欄の名前
   * @returns {number} 足した合計（0 以上）
   */
  const gained = (name) => state.done
    .flatMap((id) => changesById.get(id) ?? [])
    .reduce((sum, { stat, by }) => (stat === name && by > 0 ? sum + by : sum), 0);

  /**
   * 初めに戻す。数字と本当の値は初めの数字、前の数字はなし、持ち物は本の初めの持ち物、取った印と済んだ項目はなしにする。
   * 初めの数字は振り直さない。fresh は呼び出し側が決める。最後に onRestore を1回呼ぶ。
   * @returns {void}
   */
  function restore() {
    runs.clear();
    const stats = state.stats.map((row) => freezeRow({ ...row, value: row.first, truth: row.first, crossed: [] }));
    state = Object.freeze({
      ...state, stats: Object.freeze(stats), belongings: initialBelongings,
      taken: Object.freeze([]), done: Object.freeze([]),
    });
    onRestore();
  }

  return {
    /**
     * いまの値。
     * @returns {SavedCharSheet} 凍結した値
     */
    get snapshot() {
      return state;
    },

    /**
     * 読者の書き換え。シートの数字だけを変え、STAT_MIN〜STAT_MAX で止める。
     * 続きの書き換え（joined）は、前の数字を、続きの始まりの数字1つにまとめる。続きの間に始まりの数字へ戻ったら、
     * 何も書き直していない形にする。始まりがないとき（作った直後、本が同じ欄を書き直したあと、初めに戻したあと）は、
     * joined でも新しい書き直しとする。続きとみなす時間は、呼び出し側が見る。
     * @param {string} name 欄の名前
     * @param {number} by 増減
     * @param {boolean} [joined] 前の書き換えの続きか
     * @returns {boolean} 数字が変わったら true（変わったら onChange を呼ぶ）
     */
    write(name, by, joined = false) {
      const row = rowOf(name);
      if (row === undefined) return false;
      const value = clamp(row.value + by);
      if (value === row.value) return false;
      let run = joined ? runs.get(name) : undefined;
      if (run === undefined) {
        run = { value: row.value, crossed: row.crossed };
        runs.set(name, run);
      }
      const crossed = value === run.value ? run.crossed : crossOut(run.crossed, run.value);
      replaceRow({ ...row, value, crossed });
      onChange();
      return true;
    },

    /**
     * 本の増減。シートの数字と本当の値の両方に同じ数を足し、どちらも STAT_MIN〜STAT_MAX で止める。
     * シートの数字が変われば、1回の書き直しとして前の数字に足す。本が数字を増減するときは、必ずこの口か choose を使う。
     * @param {string} name 欄の名前（ない欄なら何もしない）
     * @param {number} by 増減
     * @returns {Readonly<StatShift>|null} 実際に動いた数（凍結）。どちらの数字も動かなければ null（onChange も呼ばない）
     */
    adjust(name, by) {
      const moved = shift(name, by);
      if (moved !== null) onChange();
      return moved;
    },

    /**
     * adjust の1回を取り消す。本当の値は、動いた数の分だけ戻す。
     * シートの数字は、いまの行が adjust が書いた直後の形のままなら、動く前の形に丸ごと戻す（引いた線も消える）。
     * 違えば読者か本が書き直しているので、動いた分だけを足し戻し、いまの数字に線を引く。
     * シートの数字が動いていなければ（value が 0）、シートの数字と線には触れない。
     * どちらも STAT_MIN〜STAT_MAX で止める。
     * @param {Readonly<StatShift>} moved adjust が返した値（同じ値を2度渡さないことは、呼び出し側が見る）
     * @returns {boolean} 変わったら true（変わったら onChange を呼ぶ）
     */
    revert({ name, value: by, truth: truthBy, before }) {
      const row = rowOf(name);
      if (row === undefined) return false;
      const truth = clamp(row.truth - truthBy);
      let { value } = row;
      let crossed;
      if (by !== 0) {
        const written = crossOut(before.crossed, before.value);
        const untouched = row.value === before.value + by && row.crossed.length === written.length
          && written.every((number, i) => row.crossed[i] === number);
        if (untouched) ({ value, crossed } = before);
        else value = clamp(row.value - by);
      }
      if (value === row.value && truth === row.truth) return false;
      replaceNumbers(row, value, truth, crossed);
      onChange();
      return true;
    },

    /**
     * シートの数字と本当の値を、渡した数にする（STAT_MIN〜STAT_MAX で止める）。本の書き直しとして、
     * シートの数字が変わるなら前の数字に線を引く。
     * @param {string} name 欄の名前（ない欄なら何もしない）
     * @param {{value: number, truth: number}} numbers 新しいシートの数字と本当の値
     * @returns {Readonly<CharSheetRow>|null} シートの数字が変わったら、変える前の行。ほかは null
     *   （本当の値だけが変わったときも null。そのときも onChange は呼ぶ）
     */
    setBack(name, numbers) {
      const row = rowOf(name);
      if (row === undefined) return null;
      const value = clamp(numbers.value);
      const truth = clamp(numbers.truth);
      if (value === row.value && truth === row.truth) return null;
      replaceNumbers(row, value, truth);
      onChange();
      return value === row.value ? null : row;
    },

    /**
     * アイテムを取る。その項目にその名前のアイテムがあり、まだ取っていないときだけ、judge を1回呼んで
     * 答えを取った印に入れ、持ち物の末尾に名前を足して、onChange を1回呼ぶ。fresh は変えない。
     * ほかは何もしない（judge も呼ばない）。
     * @param {string} id アイテムのある項目の ID
     * @param {string} name アイテムの名前
     * @param {() => boolean} judge ルールどおりに取ったかを返す口
     * @returns {boolean} 取ったら true
     */
    take(id, name, judge) {
      const found = thingsById.get(id)?.some((thing) => thing.name === name) ?? false;
      if (!found || state.taken.some((mark) => mark.id === id && mark.name === name)) return false;
      const lawful = judge();
      state = Object.freeze({
        ...state,
        belongings: Object.freeze([...state.belongings, name]),
        taken: Object.freeze([...state.taken, Object.freeze({ id, name, lawful })]),
      });
      onChange();
      return true;
    },

    /**
     * 選択肢を選んだときに呼ぶ。次の順に変える。
     * 1. from が始まりの項目で fresh でなければ、初めに戻す（自分でめくって戻って選んだとき）。そのあと fresh を false にする。
     * 2. from の書き直しが済んでいなければ行う（めくって開いた項目で選んだとき）。
     * 3. judge に、raised と unmet を渡す。
     *    raised は、どれかの欄でシートの数字が「本当の値 + 本が足した合計」より大きいか、ルールに反して取った印があるか。
     *    合計の分を許すのは、本が足した数を自分でも足した読者を、破ったことにしないため。本の書き直しを先に
     *    済ませてから比べるのは、その項目を読み終えて選んだ時点の、本の増減まで済んだ数字で比べるため。
     *    取った印も見るのは、新しい冒険が始まると「破った」が消えるため（始まりで選ぶ前に取った分が残る）。
     *    unmet は、uses のどれかが、いまの持ち物にないか（1 で初めに戻したあとの持ち物で調べる）。
     *    judge のあと、uses がすべて揃っていれば、それぞれを持ち物から1つずつ消す。足りなければ、どれも消さない。
     * 4. to が始まりの項目なら、初めに戻し、fresh を true にする。ほかは、to の書き直しが済んでいなければ行う。
     * 5. onChange を1回呼ぶ。
     * 始まりの項目の書き直しは、着いたときではなく、そこで選んだとき（2）に行う（4で行っても、初めに戻すので消えるため）。
     * @param {string} from 選択肢のある項目の ID
     * @param {string} to 行き先の項目の ID か、ENDING
     * @param {(raised: boolean, unmet: boolean) => void} judge 3 の結果を受け取る口。必ず1回呼ぶ
     * @param {ReadonlyArray<string>} [uses] 選んだ選択肢の、要り、使うと無くなる持ち物の名前（重なりなし）
     * @returns {ReadonlyArray<Readonly<CharSheetRow>>} 本がシートの数字を書き直した欄の、書き直す前の行の並び（凍結）。
     *   4 で初めに戻したときは、空
     */
    choose(from, to, judge, uses = []) {
      /** @type {Map<string, Readonly<CharSheetRow>>} */
      const before = new Map();
      if (from === start && !state.fresh) restore();
      state = Object.freeze({ ...state, fresh: false });
      rewrite(from, before);
      const raised = state.stats.some((row) => row.value > row.truth + gained(row.name))
        || state.taken.some((mark) => !mark.lawful);
      const held = uses.every((name) => state.belongings.includes(name));
      judge(raised, !held);
      if (held && uses.length > 0) {
        const belongings = [...state.belongings];
        for (const name of uses) belongings.splice(belongings.indexOf(name), 1);
        state = Object.freeze({ ...state, belongings: Object.freeze(belongings) });
      }
      if (to !== ENDING && to === start) {
        restore();
        state = Object.freeze({ ...state, fresh: true });
        before.clear();
      } else {
        rewrite(to, before);
      }
      onChange();
      return Object.freeze([...before.values()]);
    },
  };
}
