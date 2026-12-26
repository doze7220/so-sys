/**
 * @file どのページの画像を、どちらの細かさで、いつ作り、足りないとき何で代えるかを決める。
 */

import { bundleFaces, openSheets } from '../book/sheetOrder.js';
import { PAGE_KIND } from '../core/pageKind.js';
import { createPageImages, imageLimit } from './pageImages.js';
import { isPlainPaper } from './pageView.js';

/** 綴じ目の側のすべて（無地の画像は、この側ごとにある） */
const SPINE_SIDES = Object.freeze(['left', 'right']);

/**
 * 面を置く場所の役割（Slot の role）ごとの、綴じ目の側。画像の指定は pageImage で作る。
 */
const ROLE_SPINE = Object.freeze({ right: 'left', left: 'right', single: 'right' });

/** 紙が浮いている間に、1コマで作る小さい絵の枚数の上限 */
const SMALL_PER_FRAME = 2;

/** 紙が浮いている間に、細かい絵1枚を作る手間（小さい絵の枚数に換算。1コマに細かい絵は1枚だけになる） */
const FINE_COST = SMALL_PER_FRAME;

/**
 * 画像1枚の指定。ページ番号（無地は null）と、綴じ目の側の組。
 * 白い紙だけに見えるページ（pageView の isPlainPaper）は、番号を持たず無地にする。ページ番号を持つ指定は、pageImage と
 * faceImages だけで作る（上限の枚数で一覧を切る前に null にしないと、白いページが枠を使う）。
 * ほかで直接作る指定は、番号が null の無地だけ。
 * @typedef {[number | null, 'left' | 'right']} ImageSpec
 */

/**
 * 指定を見分ける鍵。
 * @param {ImageSpec} spec 画像の指定
 * @returns {string} 鍵
 */
const specKey = ([number, spineSide]) => `${number}:${spineSide}`;

/**
 * 同じ指定を除く。順は、先に出たものの順。
 * @param {ImageSpec[]} specs 画像の指定
 * @returns {ImageSpec[]} 重なりのない指定
 */
function unique(specs) {
  return [...new Map(specs.map((spec) => [specKey(spec), spec])).values()];
}

/**
 * 画像の指定に使うページ番号。白い紙だけに見えるページは null（無地の画像を使い回す）。
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {number | null} page ページ番号（無地は null）
 * @returns {number | null} ページ番号か null
 */
function printedNumber(book, page) {
  return page === null || isPlainPaper(book.pageAt(page)) ? null : page;
}

/**
 * 寝ている面の画像の指定。
 * @param {string} role 面を置く場所の役割（Slot の role）
 * @param {number | null} page ページ番号（無地は null）
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @returns {ImageSpec} 指定
 */
function pageImage(role, page, book) {
  return [printedNumber(book, page), ROLE_SPINE[role]];
}

/**
 * 浮いている紙の画像の指定。表は右が、裏は左が綴じ目になる。
 * @param {import('../book/sheetOrder.js').SheetFaces} faces 紙の表と裏のページ
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @returns {ImageSpec[]} 表、裏の順の指定
 */
function faceImages({ front, back }, book) {
  return [[printedNumber(book, front), 'right'], [printedNumber(book, back), 'left']];
}

/**
 * first から end の手前までの紙を重ねて動かすときの、表と裏の画像の指定。
 * @param {import('./layout.js').Layout['mode']} mode 見開きか片面か
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {{ first: number, end: number }} range 紙の範囲
 * @returns {ImageSpec[]} 表、裏の順の指定
 */
function sheetImages(mode, book, { first, end }) {
  return faceImages(bundleFaces(mode, book.pageCount, first, end), book);
}

/**
 * first から end の手前までの紙が浮いているときに、下に見える面の画像の指定。
 * first と end が同じなら、そこまでめくり終えて、めくっていないときに見える面になる。
 * 面のない場所は入らない。
 * @param {import('./layout.js').Layout['mode']} mode 見開きか片面か
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {number} first 浮いている最初の紙の番号
 * @param {number} end 浮いている最後の紙の次の番号
 * @returns {ImageSpec[]} 下に見える面の指定
 */
function openImages(mode, book, first, end) {
  return Object.entries(openSheets(mode, book.pageCount, first, end).pages)
    .map(([role, page]) => pageImage(role, page, book));
}

/**
 * 続けてめくる計画の、細かい絵が要る面（行き先のページと、最後に倒れる紙の表と裏）の指定。
 * @param {import('./layout.js').Layout['mode']} mode 見開きか片面か
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {Readonly<import('../book/pageTurn.js').TurnPlan>} plan steps を持つ計画
 * @returns {ImageSpec[]} 画像の指定（同じものが2度入ることがある）
 */
function arrivalImages(mode, book, { turned, steps }) {
  return [
    ...openImages(mode, book, turned, turned),
    ...sheetImages(mode, book, steps.at(-1)),
  ];
}

/**
 * 止まっている間に作っておく細かい絵の一覧。先に使うものから並べ、上限の枚数に収まるように切る
 * （切らないと、作った絵を捨ててまた作るのをくり返して、止まらなくなる）。両方の綴じ目の無地は、切らずに最後に置く。
 * 並びは、いまのページ、続けて次のとおり。
 * plan が steps を持つときは、行き先のページと最後に倒れる紙の表と裏、紙か板を1つめくった前後の分。
 * steps のない plan があるときは、plan の紙の表と裏、その下に見えるページ。
 * plan がないときは、紙か板を1つめくった前後の分（その状態のページと、間で動く紙の表と裏）。
 * @param {import('./layout.js').Layout['mode']} mode 見開きか片面か
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {import('./screenView.js').Scene['plan']} plan これから引き始めるかもしれない紙
 * @returns {ImageSpec[]} 重なりのない指定
 */
function fineNeeded(mode, book, plan) {
  const turned = book.turned(mode);
  /**
   * その向きへ1つめくった先の、下に見える面と、めくる紙の表と裏の画像の指定。
   * @param {1 | -1} direction 進むとき +1、戻るとき -1
   * @returns {ImageSpec[]} 画像の指定（その向きに何もなければ空）
   */
  const beside = (direction) => {
    const next = book.nextTurned(mode, direction);
    if (next === null) return [];
    const range = { first: Math.min(turned, next), end: Math.max(turned, next) };
    return [...openImages(mode, book, next, next), ...sheetImages(mode, book, range)];
  };

  let ahead;
  if (plan?.steps) {
    ahead = [...arrivalImages(mode, book, plan), ...beside(1), ...beside(-1)];
  } else if (plan) {
    ahead = [
      ...sheetImages(mode, book, plan),
      ...openImages(mode, book, plan.first, plan.end),
    ];
  } else {
    ahead = [...beside(1), ...beside(-1)];
  }
  const printed = unique([...openImages(mode, book, turned, turned), ...ahead])
    .filter(([number]) => number !== null);
  return [
    ...printed.slice(0, imageLimit(mode, false) - SPINE_SIDES.length),
    ...SPINE_SIDES.map((side) => [null, side]),
  ];
}

/**
 * 止まっている間に作っておく小さい絵の一覧。計画の順の、紙の表と裏で、上限の枚数で切る。
 * 無地は、細かい無地を使うので入れない。
 * @param {import('./layout.js').Layout['mode']} mode 見開きか片面か
 * @param {import('../book/bookState.js').BookState} book 本の状態（読むだけ）
 * @param {ReadonlyArray<import('./screenView.js').Scene['plan']>} plans 続けてめくるかもしれない計画
 *   （null と、steps のない計画は読み飛ばす）
 * @returns {ImageSpec[]} 重なりのない指定
 */
function smallNeeded(mode, book, plans) {
  const specs = plans.flatMap((plan) => plan?.steps?.flatMap(
    (step) => sheetImages(mode, book, step),
  ) ?? []);
  return unique(specs)
    .filter(([number]) => number !== null)
    .slice(0, imageLimit(mode, true));
}

/**
 * ページの画像を選ぶ所を作る。画像の置き場は、ここだけが持つ。
 * @returns {{
 *   take: (scene: import('./screenView.js').Scene,
 *     places: import('./bookPose.js').PosePlace[],
 *     leaves: import('./bookPose.js').PoseLeaf[]) => {
 *       places: HTMLCanvasElement[],
 *       leaves: [HTMLCanvasElement, HTMLCanvasElement][],
 *       lacking: boolean
 *     },
 *   prepare: (scene: import('./screenView.js').Scene,
 *     upcoming: ReadonlyArray<Readonly<import('../book/pageTurn.js').TurnPlan>>) => boolean
 * }} take はこの1コマで置く画像をそろえる。prepare は次に使う画像を1枚作る
 */
export function createImagePicker() {
  const images = createPageImages();

  return {
    /**
     * この1コマで置くページの画像をそろえる。画像を作るのは、返す画像を集める前だけにする
     * （あとで作ると、集めた画像が捨てられることがある）。
     * 浮いている紙（めくっている紙か、覗いて持ち上げた紙）がないときは、足りない細かい絵をすべて作る。
     * 浮いている紙がある間は、1コマに作るのを、細かい絵なら1枚、小さい絵なら SMALL_PER_FRAME 枚までにする。
     * 作る順は、無地がなければ無地、いま見えていてどちらの細かさもない絵、細かい絵が要る面の細かい絵。
     * 残りの手間で作れない絵は飛ばし、作れる次の絵へ進む。
     * ただし、見えている面のうち、一言の入った巻末（scene.epilogue の行がある）で、どちらの細かさもないものは、
     * 上限に数えずに、このコマで細かい絵を作る（無地に代えると、出きった文字が一瞬消えるため）。
     * 続けてめくれている間（scene.leaves があり、plan が steps を持つ）に細かい絵が要るのは、行き先のページと
     * 最後に倒れる紙だけで、通り過ぎる紙は小さい絵にする。ほかのときは、見えている面のすべてに要る。
     * 足りない面は、細かい絵、小さい絵、無地（同じ綴じ目の側がなければ反対の側）の順で代える。
     * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと。
     *   続けてめくれている間は、plan にその計画（PageTurn の riffling）を入れる
     * @param {import('./bookPose.js').PosePlace[]} places 下に寝ている面
     * @param {import('./bookPose.js').PoseLeaf[]} leaves 浮いている紙
     * @returns {{
     *   places: HTMLCanvasElement[],
     *   leaves: [HTMLCanvasElement, HTMLCanvasElement][],
     *   lacking: boolean
     * }} places は寝ている面の順の画像、leaves は紙の順の表と裏の画像。
     *   lacking は、足りずに代えたものがあれば true
     */
    take(scene, places, leaves) {
      const { layout: { mode }, book, plan } = scene;
      const resting = places.map(({ slot, page }) => pageImage(slot.role, page, book));
      const floating = leaves.map((leaf) => faceImages(leaf.faces, book));
      /**
       * 指定の画像を返す。まだなければ作る。
       * @param {ImageSpec} spec 画像の指定
       * @param {boolean} [small] 小さい絵なら true
       * @returns {HTMLCanvasElement} ページの画像
       */
      const get = ([number, spineSide], small) => images.get(scene, number, spineSide, small);
      if (leaves.length === 0) {
        return { places: resting.map((spec) => get(spec)), leaves: [], lacking: false };
      }

      /**
       * 指定の画像があるかを答える。ある画像は「使った」ことにするため、捨てられる順も後ろへ変わる。
       * 画像は作らない。
       * @param {ImageSpec} spec 画像の指定
       * @param {boolean} [small] 小さい絵なら true
       * @returns {boolean} 画像があれば true
       */
      const has = ([number, spineSide], small) => images.keep(scene, number, spineSide, small);
      const shown = [...resting, ...floating.flat()];
      // 覗いているだけ（scene.leaves が空）のときは、plan が steps を持っていても、見えている面は細かくする
      const arrival = scene.leaves.length > 0 && plan?.steps
        ? arrivalImages(mode, book, plan)
        : null;
      const arrivalKeys = arrival && new Set(arrival.map(specKey));
      /**
       * その面に細かい絵が要るかを答える。無地は、いつも細かい絵を使う。
       * @param {ImageSpec} spec 画像の指定
       * @returns {boolean} 要るなら true
       */
      const wantsFine = (spec) => spec[0] === null || !arrivalKeys || arrivalKeys.has(specKey(spec));

      // 作る前に、このコマで使う画像と無地を「使った」ことにする（作るときに捨てられないように）
      for (const spec of [...(arrival ?? []), ...shown]) {
        has(spec);
        has(spec, true);
      }
      const blanks = SPINE_SIDES.filter((side) => has([null, side]));
      /**
       * その面が、一言の入った巻末かを答える。
       * @param {ImageSpec} spec 画像の指定
       * @returns {boolean} 一言の入った画像になる面なら true
       */
      const worded = ([number]) => {
        if (number === null) return false;
        const page = book.pageAt(number);
        return page.type === PAGE_KIND.EPILOGUE && page.epilogue[scene.epilogue] !== undefined;
      };
      for (const spec of shown) {
        if (worded(spec) && !has(spec) && !has(spec, true)) get(spec);
      }

      const missing = shown.filter((spec) => !has(spec) && !has(spec, true));
      /** @type {{ spec: ImageSpec, small: boolean }[]} 作る順の一覧（同じ面は先のものだけを作る） */
      const queue = [
        ...(blanks.length > 0 ? [] : [{ spec: [null, (missing[0] ?? shown[0])[1]], small: false }]),
        ...missing.map((spec) => ({ spec, small: !wantsFine(spec) })),
        ...(arrival ?? shown).filter((spec) => !has(spec)).map((spec) => ({ spec, small: false })),
      ];
      let budget = SMALL_PER_FRAME;
      const made = new Set();
      for (const { spec, small } of queue) {
        if (made.has(specKey(spec))) continue;
        const cost = small ? 1 : FINE_COST;
        if (cost > budget) continue;
        get(spec, small);
        made.add(specKey(spec));
        budget -= cost;
      }

      let lacking = false;
      /**
       * いまある画像から、指定の面に置くものを選ぶ。
       * @param {ImageSpec} spec 画像の指定
       * @returns {HTMLCanvasElement} ページの画像
       */
      const pick = (spec) => {
        if (has(spec)) return get(spec);
        const [number, spineSide] = spec;
        if (number !== null && has(spec, true)) {
          if (wantsFine(spec)) lacking = true;
          return get(spec, true);
        }
        lacking = true;
        const other = SPINE_SIDES.find((side) => side !== spineSide);
        return get([null, has([null, spineSide]) ? spineSide : other]);
      };
      return {
        places: resting.map(pick),
        leaves: floating.map(([front, back]) => [pick(front), pick(back)]),
        lacking,
      };
    },

    /**
     * 次に使うページの画像のうち、まだないものを1枚だけ作る。細かい絵（fineNeeded）を先に、
     * 小さい絵（smallNeeded。plan の紙、upcoming の紙の順）をあとに作る。
     * 無地がどちらの側もないときは、ほかの画像より先に無地を作る。本がないときと、めくっている間は、何もしない。
     * どちらの一覧も上限の枚数で切ってあり、作る前に一覧の画像をすべて「使った」ことにするので、
     * 一覧の画像は捨てられず、呼び続ければ必ず false になる。
     * @param {import('./screenView.js').Scene} scene 描くもの
     * @param {ReadonlyArray<Readonly<import('../book/pageTurn.js').TurnPlan>>} upcoming
     *   これから選ばれるかもしれない計画の並び。いま読んでいるページと layout の mode で作ったものだけを渡す
     * @returns {boolean} 1枚作ったら true、作るものがなければ false
     */
    prepare(scene, upcoming) {
      const { layout: { mode }, book, leaves, plan } = scene;
      if (!book || leaves.length > 0) return false;

      const fine = fineNeeded(mode, book, plan)
        .filter(([number, spineSide]) => !images.keep(scene, number, spineSide));
      const small = smallNeeded(mode, book, [plan, ...upcoming])
        .filter(([number, spineSide]) => !images.keep(scene, number, spineSide, true));
      if (fine.length > 0) {
        const hasBlank = SPINE_SIDES.some((side) => images.keep(scene, null, side));
        const [number, spineSide] = hasBlank ? fine[0] : [null, fine[0][1]];
        images.get(scene, number, spineSide);
        return true;
      }
      if (small.length > 0) {
        const [number, spineSide] = small[0];
        images.get(scene, number, spineSide, true);
        return true;
      }
      return false;
    },
  };
}
