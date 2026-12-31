/**
 * @file いま居る場面、着いた項目、ルールを破ったか、冒険した回数、累計、決まった一言を持ち、
 * 選択肢を選んだときと、アイテムを取ったときの判定の決まりを守る。
 */

/*
 * 冒険の記憶は、ここだけで持ち、判定する。開いているページ（bookState.js）とは混ぜない。
 * ページをめくる、読む、指や折り目で移るだけでは何も変えないので、そのことを知らせる口は作らない。
 * 守って読んだ人に「破った」と言うのが最も避けたい間違いなので、迷う場合は、破っていないとみなす。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { ENDING, EPILOGUE, storyStart } from '../data/itemFormat.js';

/**
 * 項目ごとの累計。
 * @typedef {object} Visit
 * @property {string} id 項目の ID
 * @property {number} arrived 選択肢で着いた回数
 * @property {number} read 読んだ回数（その項目で選択肢を選んだ回数）
 */

/**
 * 選択肢ごとの累計。
 * @typedef {object} Pick
 * @property {string} from 選択肢のある項目の ID
 * @property {string} to 行き先の項目の ID か、ENDING
 * @property {number} nth その項目の、同じ行き先の選択肢の中で何番目か（1から。ふつうは 1）
 * @property {number} count 選んだ回数
 */

/**
 * 冒険の記憶。端末に残す形と同じで、中の並びと行も凍結した値。
 * @typedef {object} SavedMemory
 * @property {string|null} place いま居る場面の項目の ID。null は「分からない」
 * @property {ReadonlyArray<string>|null} reached 今回の冒険で着いた項目の ID（始まりを含み、重なりなし）。
 *   null は「分からない」で、空の並びと区別する。累計の arrived（着いた回数）とは別に持つ
 * @property {boolean} broken 今回の冒険でルールを破ったか
 * @property {number} adventures 冒険した回数
 * @property {string|null} epilogue 決まった一言の種類（EPILOGUE の値）。決まっていなければ null
 * @property {ReadonlyArray<Readonly<Visit>>} visits 項目ごとの累計
 * @property {ReadonlyArray<Readonly<Pick>>} picks 選択肢ごとの累計
 */

/**
 * 冒険の記憶と、その口。口はこの4つだけ。
 * @typedef {object} BookMemory
 * @property {SavedMemory} snapshot いまの記憶（読み取り専用。凍結した値）
 * @property {(page: import('../data/bookFormat.js').Page, index: number, raised?: boolean,
 *   unmet?: boolean) => boolean} choose 選択肢を選んだときに呼ぶ。新しい冒険が始まったら true
 * @property {(id: string) => boolean} take アイテムを取ったときに呼ぶ。ルールどおりなら true
 * @property {() => SavedMemory} renewed 違う名前にしたときに引き継ぐ値を返す（状態は変えない）
 */

/**
 * 選択肢を選んだときに、ルールどおりとみなす場合の並び。1つでも当たれば、破っていないとみなす。
 * 正しい行き先を増やすときは、ここに関数を足す（ほかは書き足さない）。
 * 1つでも当たれば守ったことになる並びなので、選択肢の条件（unmet）は、それだけの行にして足さない
 * （ほかの行に当たって働かなくなる）。条件を調べる行の中に重ねる。
 * here はいま居る場面で選んだか（物語の始まりで選ぶのは、いつも、そこに居て選んだものとみなす）、
 * unmet は選択肢の条件を満たしていないと調べがついたか、place はいま居る場面（分からないときは、
 * 選んだ項目を入れたあとの値）、to は行き先。
 * @type {ReadonlyArray<(move: {here: boolean, unmet: boolean, place: string, to: string}) => boolean>}
 */
const LAWFUL = Object.freeze([
  // いま居る場面で選び、選択肢の条件を満たしている。
  ({ here, unmet }) => here && !unmet,
  // 行き先が、いま居る場面と同じ（前のページに戻って、同じ選択肢をもう一度選んだだけのときに、破ったことにしないため）。
  ({ place, to }) => to === place,
]);

/**
 * 記憶の値を、呼び出し側の値を共有しない凍結した写しにする。
 * @param {SavedMemory} memory 記憶の値（書き換えない）
 * @returns {SavedMemory} 凍結した写し
 */
function freezeMemory({ place, reached, broken, adventures, epilogue, visits, picks }) {
  const rows = (list) => Object.freeze(list.map((row) => Object.freeze({ ...row })));
  return Object.freeze({
    place,
    reached: reached === null ? null : Object.freeze([...reached]),
    broken,
    adventures,
    epilogue,
    visits: rows(visits),
    picks: rows(picks),
  });
}

/**
 * 始めて開いた本の記憶を作る。
 * @param {ReadonlyArray<import('../data/itemFormat.js').Item>} [items] 本の項目（items を持たない本は undefined）
 * @returns {SavedMemory} 最初の値。物語の始まりがない本では place と reached が null
 *   （新しい冒険が始まらないので、reached はずっと分からない）
 */
export function startMemory(items = []) {
  const start = storyStart(items);
  return freezeMemory({
    place: start,
    reached: start === null ? null : [start],
    broken: false,
    adventures: 0,
    epilogue: null,
    visits: [],
    picks: [],
  });
}

/**
 * 項目の累計の1つを1増やした並びを返す。
 * @param {ReadonlyArray<Visit>} visits 今の並び（書き換えない）
 * @param {string} id 項目の ID
 * @param {'arrived'|'read'} field 増やす回数
 * @returns {Visit[]} 新しい並び（行がなければ末尾に足す）
 */
function countVisit(visits, id, field) {
  const found = visits.find((visit) => visit.id === id);
  const old = found ?? { id, arrived: 0, read: 0 };
  const next = { ...old, [field]: old[field] + 1 };
  return found ? visits.map((visit) => (visit === found ? next : visit)) : [...visits, next];
}

/**
 * 選択肢の累計を1増やした並びを返す。
 * @param {ReadonlyArray<Pick>} picks 今の並び（書き換えない）
 * @param {{from: string, to: string, nth: number}} choice 選んだ選択肢
 * @returns {Pick[]} 新しい並び（行がなければ末尾に足す）
 */
function countPick(picks, { from, to, nth }) {
  const found = picks.find((pick) => pick.from === from && pick.to === to && pick.nth === nth);
  const next = { from, to, nth, count: (found?.count ?? 0) + 1 };
  return found ? picks.map((pick) => (pick === found ? next : pick)) : [...picks, next];
}

/**
 * 冒険の記憶を作る。作るときは onChange を呼ばない。
 * @param {ReadonlyArray<import('../data/itemFormat.js').Item>} [items] 本の項目（items を持たない本は undefined）
 * @param {SavedMemory} [saved] 保存してあった記憶。検査を通した値を渡す（ここでは検査し直さない。書き換えない）
 * @param {() => void} [onChange] 選択肢を選ぶか、アイテムを取って、記憶を変えたあとに、1回呼ぶ
 * @returns {BookMemory} 新しい記憶
 */
export function createBookMemory(items = [], saved = startMemory(items), onChange = () => {}) {
  const start = storyStart(items);
  let memory = freezeMemory(saved);

  return {
    /**
     * いまの記憶。
     * @returns {SavedMemory} 凍結した値
     */
    get snapshot() {
      return memory;
    },

    /**
     * 選択肢を選んだときに呼ぶ、ただ1つの口。次の順に変える。
     * 1. 選択肢の条件を調べるかを、変える前の値で決める。いま居る場面か着いた項目が分からない間は調べない。
     * 2. 場面が分からなければ、選んだ項目に居たものとして place に書く（途中から読み続ける人を、破ったことにしないため）。
     * 3. 物語の始まりで選んだら新しい冒険が始まる（回数を増やし、破ったことと一言を消し、着いた項目を始まりだけにする）。
     * 4. 判定する。始まりでもほかでも、LAWFUL のどれにも当たらなければ破ったとする。
     *    そのあと、raised なら破ったとする（新しい冒険が始まったときも同じ）。
     * 5. 累計を増やす（巻末は、着いた回数に入れない）。
     * 6. 行き先を、いま居る場面にする。巻末では変えない（結末に戻ってもう一度選べるようにするため）。
     *    着いた項目が分かっていれば、行き先を足す。始まりに着いたら、始まりだけにする（分からなくても）。
     * 7. 行き先が巻末なら、一言を決める（「巻末へ」を選んだこと自体の判定も入るように、判定のあとにする）。
     * 8. onChange を1回呼ぶ。
     * @param {import('../data/bookFormat.js').Page} page 選んだ選択肢のある ITEM のページ
     * @param {number} index page.choices の番号
     * @param {boolean} [raised] シートの側に、破ったとみなすことがあるか。
     *   何をそうみなすかは charSheet.js の choose が決め、judge に渡す
     * @param {boolean} [unmet] 選んだ選択肢の条件（要る持ち物と、得な道なら判定と戦闘の結果）を満たしていないか。
     *   条件の種類を増やすときも、呼ぶ側でこの値に合わせる
     * @returns {boolean} 新しい冒険が始まったら true。項目でないページか、ない選択肢なら、何もせず false
     */
    choose(page, index, raised = false, unmet = false) {
      const choice = page.type === PAGE_KIND.ITEM ? page.choices[index] : undefined;
      if (choice === undefined) return false;
      const from = page.id;
      const { to } = choice;
      const nth = page.choices.slice(0, index + 1).filter((other) => other.to === to).length;
      let { place, reached, broken, adventures, epilogue, visits, picks } = memory;

      const asked = unmet && place !== null && reached !== null;
      place ??= from;

      const started = from === start;
      if (started) {
        adventures += 1;
        broken = false;
        epilogue = null;
        reached = [start];
      }
      const here = started || from === place;
      if (!LAWFUL.some((isLawful) => isLawful({ here, unmet: asked, place, to }))) broken = true;
      if (raised) broken = true;

      visits = countVisit(visits, from, 'read');
      picks = countPick(picks, { from, to, nth });
      if (to !== ENDING) {
        visits = countVisit(visits, to, 'arrived');
        place = to;
        if (to === start) reached = [start];
        else if (reached !== null && !reached.includes(to)) reached = [...reached, to];
      } else {
        epilogue = broken ? EPILOGUE.BROKEN : EPILOGUE.KEPT;
      }

      memory = freezeMemory({ place, reached, broken, adventures, epilogue, visits, picks });
      onChange();
      return started;
    },

    /**
     * アイテムを取ったときに呼ぶ。次のどれかに当たればルールどおり。
     * 場面が分からない、着いた項目が分からない、その項目がいま居る場面、今回の冒険で着いている。
     * どれにも当たらなければ、その場で破ったとする。場面、着いた項目、累計は変えない。
     * @param {string} id アイテムのある項目の ID
     * @returns {boolean} ルールどおりなら true。破ったことが新しく付いたときだけ onChange を1回呼ぶ
     */
    take(id) {
      const { place, reached, broken } = memory;
      const lawful = place === null || reached === null || id === place || reached.includes(id);
      if (!lawful && !broken) {
        memory = freezeMemory({ ...memory, broken: true });
        onChange();
      }
      return lawful;
    },

    /**
     * 違う名前にしたときの値。並びが変わるので場面と今回の冒険は最初に戻し、累計は引き継ぐ。
     * @returns {SavedMemory} place・reached・broken・epilogue は最初の値、adventures・visits・picks は今の値
     */
    renewed() {
      const { adventures, visits, picks } = memory;
      return freezeMemory({ ...startMemory(items), adventures, visits, picks });
    },
  };
}
