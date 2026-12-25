/**
 * @file 厚みの位置・紙の範囲・傾きから、指しおりの指を描く位置と、挟んだ所の紙の隙間
 * （どの厚みか帯に、どれだけ開くか）を求める（描画はしない）。
 */

import { turnedSheets } from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';
import { gapAt, stackLines } from './stackView.js';

/*
 * このファイルを呼ぶのは bookPose.js だけ。ほかは BookPose の fingers・entryX と、厚みの gaps を読む。
 * 長さと位置の単位は CSS ピクセル。
 */

/** いま開いているページの指の、ページの左の端からの位置（ページの幅の倍率） */
const OPEN_AT = 0.22;

/** 片面で読み終えた側の指の、綴じ目から左への距離（ページの幅の倍率） */
const SPINE_AT = 0.1;

/** 指の太さ（mm） */
const WIDTH_MM = 4.5;

/** 指の太さの下限（CSS ピクセル） */
const MIN_WIDTH = 26;

/** 指の太さの上限（CSS ピクセル） */
const MAX_WIDTH = 36;

/** 指を画面の端に寄せるときに残す幅（CSS ピクセル） */
const SCREEN_MARGIN = 1;

/**
 * 指1本の、近い指を離す前の場所。
 * @typedef {object} FingerSpot
 * @property {number} x 指の中心の横の位置
 * @property {number} coverY 紙に隠れる境の縦の位置
 */

/**
 * 浮いている紙1つ分の、指と隙間の位置に使う値。
 * @typedef {object} FingerLeaf
 * @property {number} first 浮いている最初の紙の番号（板の番号を含む）
 * @property {number} end 浮いている最後の紙の次の番号（板の番号を含む）
 * @property {number} low first を紙の範囲に丸めた値
 * @property {number} high end を紙の範囲に丸めた値
 * @property {number} count 紙の枚数（high - low。板は数えない）
 * @property {number} lean 紙の傾きの横の成分（左に寝て 1、右に寝て -1）
 * @property {number} fallen 紙が右へ倒れた割合（0〜1）
 */

/**
 * 指と隙間の位置を求めるのに使う、本のいまの形。
 * @typedef {object} FingerScene
 * @property {import('./layout.js').Layout} layout 本を描く配置（動いたあと）
 * @property {number} moved 綴じ目が、ずらす前の配置から横へ動いた幅（右が正）
 * @property {number} first 浮いている紙全体の最初の紙の番号（めくっていなければ、めくり終えた枚数）
 * @property {number} end 浮いている紙全体の最後の紙の次の番号（めくっていなければ、めくり終えた枚数）
 * @property {ReadonlyArray<Readonly<FingerLeaf>>} leaves 浮いている紙（紙の番号の小さい順で、番号は続いている。
 *   めくっていなければ空）
 * @property {number} total 本の紙の総数
 * @property {{ left: number, right: number }} stacks 左右に寝ている紙の枚数（浮いている紙と板を除く）
 * @property {import('./bookPose.js').PoseSide} left 左の厚み
 * @property {import('./bookPose.js').PoseSide | null} right 右の厚み
 * @property {number} readShown 片面で本を左へずらしているときの、ずらしの効き具合（0〜1。ほかは 0）
 * @property {number} share 閉じている割合（0〜1）
 * @property {number} travel 指が抜けきるまでに動く長さ
 * @property {ReadonlyArray<number>} pages 指を挟んだページの番号
 * @property {Readonly<import('./fingerSlide.js').ActiveSlide> | null} slide 出し入れしている指
 */

/**
 * 隙間の位置を求めるのに使う、本のいまの形。
 * @typedef {FingerScene & {
 *   restWiden: { left: number, right: number },
 *   bands: ReadonlyArray<import('./stackView.js').Stack>,
 * }} GapScene
 * restWiden は、止まっているときの左右の厚みを横へ広げる倍率。bands は leaves の順の、めくっている束の帯
 */

/**
 * いま開いているページの指の横の位置（近い指を離す前の値）。
 * @param {import('./layout.js').Layout} layout 本を描く配置
 * @returns {number} 横の位置
 */
export function openFingerX({ slots, pageWidth }) {
  return Math.min(...slots.map((slot) => slot.x)) + pageWidth * OPEN_AT;
}

/**
 * 2つの値を混ぜる。割合が 0 と 1 のときは、それぞれの値そのものになる。
 * @param {number} from 割合 0 の値
 * @param {number} to 割合 1 の値
 * @param {number} rate 割合（0〜1）
 * @returns {number} 混ぜた値
 */
function mix(from, to, rate) {
  return from * (1 - rate) + to * rate;
}

/**
 * 2つの場所を混ぜる。
 * @param {FingerSpot} from 割合 0 の場所
 * @param {FingerSpot} to 割合 1 の場所
 * @param {number} rate 割合（0〜1）
 * @returns {FingerSpot} 混ぜた場所
 */
function mixSpot(from, to, rate) {
  return { x: mix(from.x, to.x, rate), coverY: mix(from.coverY, to.coverY, rate) };
}

/**
 * 厚みの上の、ページの外の端から distance の所で、紙の下の端がページの下の端より上がっている長さ。
 * drawStack が塗る帯（線の内側）と同じ値になる。
 * @param {import('./stackView.js').Stack} stack 厚みの形
 * @param {number} distance ページの外の端からの距離
 * @returns {number} 長さ（厚みがなければ 0）
 */
function insetAt({ lines }, distance) {
  return (lines.find((line) => line.offset >= distance) ?? lines.at(-1))?.inset ?? 0;
}

/**
 * ページの外の端から、指までの紙の枚数を求める。指の位置も隙間の位置も、この式だけを使う。
 * 浮いている全体より外の端の側に寝ている紙と、浮いている紙（板は数えない）のうち、傾いている側の厚みの上に
 * ある分を数える。
 * @param {FingerScene} scene 本のいまの形
 * @param {number} t 指のページを開いたときの、めくり終えた枚数
 * @param {'left' | 'right'} side 指のある側の厚み
 * @returns {number} 枚数（0 以上。小数のこともある）
 */
function outerSheets({ total, stacks, leaves }, t, side) {
  if (side === 'left') {
    return leaves.reduce((sum, { low, high, count, lean }) => (t <= low
      ? sum
      : sum + Math.max(0, Math.min(t, high) - high + count * Math.max(0, lean))
    ), Math.max(0, t - (total - stacks.left)));
  }
  return leaves.reduce((sum, { low, high, count, lean }) => (t >= high
    ? sum
    : sum + Math.max(0, low - Math.max(t, low) + count * Math.max(0, -lean))
  ), Math.max(0, stacks.right - t));
}

/**
 * 挟んだページごとの、紙の上の場所を求める関数を作る。
 * 紙が倒れた割合を番号の順に f0 ≥ f1 ≥ …、めくり終えた枚数の止まる所を T0 = first、T(i+1) = 紙 i の end として、
 * Tj で止まっているときの場所を、重み 1 - f0、f(j-1) - fj、…、最後の f で混ぜる（重みの合計は 1）。
 * 表紙の板をめくるとき、浮くのは板だけとは限らない（続きを開くめくりは、間の紙も一緒に浮き、end は
 * 続きのページを開く枚数になる）。閉じた本に指はないので、このめくりで位置を求める指はない。
 * @param {FingerScene} scene 本のいまの形
 * @param {number} tip 挟まっている指の先の縦の位置
 * @returns {(t: number) => FingerSpot} 指のページを開いたときの、めくり終えた枚数 t から場所を返す
 */
function spotFinder(scene, tip) {
  const { layout, first, leaves, left, right, readShown } = scene;
  const { mode, spineX, pageWidth, pageHeight, slots } = layout;
  const bottom = slots[0].y + pageHeight;

  /**
   * 厚みの下の場所。
   * @param {import('./bookPose.js').PoseSide} pose 指のある側の厚み
   * @param {-1 | 1} direction ページの外へ向かう向き
   * @param {number} sheets ページの外の端から、指までの紙の枚数
   * @returns {FingerSpot} 場所
   */
  const under = ({ stack, edge }, direction, sheets) => {
    const distance = sheets * stack.sheetWidth;
    return { x: edge + direction * distance, coverY: bottom - insetAt(stack, distance) };
  };

  /**
   * 残りの側の場所。
   * @param {number} t 指のページを開いたときの、めくり終えた枚数
   * @returns {FingerSpot} 場所
   */
  const ahead = (t) => under(left, -1, outerSheets(scene, t, 'left'));

  /**
   * 読み終えた側の場所。片面では綴じ目のそばに置き、本を左へずらした分だけ、右の厚みの下へ寄せる。
   * @param {number} t 指のページを開いたときの、めくり終えた枚数
   * @returns {FingerSpot} 場所
   */
  const read = (t) => {
    const sheets = outerSheets(scene, t, 'right');
    if (mode === 'spread') return under(right, 1, sheets);
    const spine = { x: spineX - pageWidth * SPINE_AT, coverY: bottom };
    return right && readShown > 0 ? mixSpot(spine, under(right, 1, sheets), readShown) : spine;
  };

  /**
   * めくり終えた枚数が turned で止まっているときの場所。
   * @param {number} t 指のページを開いたときの、めくり終えた枚数
   * @param {number} turned めくり終えた枚数
   * @returns {FingerSpot} 場所
   */
  const restingAt = (t, turned) => {
    if (t > turned) return ahead(t);
    if (t < turned) return read(t);
    return { x: openFingerX(layout), coverY: tip };
  };

  // 止まる所（めくり終えた枚数）と、そこの場所を混ぜる重み
  const stops = [first, ...leaves.map((leaf) => leaf.end)];
  const shares = [1, ...leaves.map((leaf) => leaf.fallen), 0];

  return (t) => stops.reduce((spot, turned, i) => {
    const { x, coverY } = restingAt(t, turned);
    const weight = shares[i] - shares[i + 1];
    return { x: spot.x + x * weight, coverY: spot.coverY + coverY * weight };
  }, { x: 0, coverY: 0 });
}

/**
 * 近い指を離し、画面の中へ寄せる。並びの順と、隣との間隔を保つ。
 * @param {number[]} xs 左から順の、指の横の位置
 * @param {number[]} spaces 隣との間隔（i 番目は、i 番目と i + 1 番目の間）
 * @param {number} low 指の中心を置ける左の端
 * @param {number} high 指の中心を置ける右の端
 * @returns {number[]} 離したあとの横の位置
 */
function spread(xs, spaces, low, high) {
  // 左から押し広げた位置と、右から押し広げた位置の中間にする
  const fromLeft = [];
  xs.forEach((x, i) => fromLeft.push(i === 0 ? x : Math.max(x, fromLeft[i - 1] + spaces[i - 1])));
  const fromRight = [...xs];
  for (let i = xs.length - 2; i >= 0; i -= 1) {
    fromRight[i] = Math.min(xs[i], fromRight[i + 1] - spaces[i]);
  }
  const result = fromLeft.map((x, i) => (x + fromRight[i]) / 2);

  for (let i = 0; i < result.length; i += 1) {
    result[i] = Math.max(result[i], i === 0 ? low : result[i - 1] + spaces[i - 1]);
  }
  for (let i = result.length - 1; i >= 0; i -= 1) {
    result[i] = Math.min(result[i], i === result.length - 1 ? high : result[i + 1] - spaces[i]);
  }
  return result;
}

/**
 * 指と隙間を描くページを返す。挟んである指と、出し入れしている指（まだ挟んでいないか、もう抜いた指を含む）。
 * @param {FingerScene} scene 本のいまの形
 * @returns {number[]} ページ番号（大きい順）
 */
function shownPages({ pages, slide }) {
  const shown = slide && !pages.includes(slide.page) ? [...pages, slide.page] : [...pages];
  return shown.sort((a, b) => b - a);
}

/**
 * 指の抜けている度合い。出し入れの抜け具合と、本が閉じる分の抜け具合を重ねる。
 * @param {FingerScene} scene 本のいまの形
 * @param {number} page 指のページ
 * @returns {number} 0（挟まった位置）〜1（すっかり外）
 */
function outOf({ slide, share }, page) {
  const sliding = slide?.page === page ? slide.out : 0;
  return 1 - (1 - sliding) * (1 - share);
}

/**
 * 描く指の位置を求める。描く指は、挟んである指と、出し入れしている指。
 * @param {FingerScene} scene 本のいまの形
 * @returns {import('./bookPose.js').PoseFinger[]} 指（ページの大きい順。左から右の並び）
 */
export function placeFingers(scene) {
  const { layout, moved, leaves, travel, slide } = scene;
  const { mode, scale, width: screenWidth, pageHeight, slots } = layout;
  const shown = shownPages(scene);
  if (shown.length === 0) return [];

  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, WIDTH_MM * scale));
  const tip = slots[0].y + pageHeight - feel.fingerDepth * scale;
  const spotOf = spotFinder(scene, tip);

  const fingers = shown.map((page) => {
    const t = turnedSheets(mode, page);
    return {
      page,
      ...spotOf(t),
      out: outOf(scene, page),
      dx: slide?.page === page ? slide.dx : 0,
      on: leaves.some((leaf) => leaf.first === t) ? t : null,
    };
  });

  // 抜けかけの指ほど間隔を狭くする（指が出入りするときに、ほかの指が飛ばないように）
  const spaces = fingers.slice(1).map((finger, i) => (
    feel.fingerSpace * Math.min(1 - fingers[i].out, 1 - finger.out)
  ));
  // 本が横へ動いた分は、動いた向きの側へ範囲を広げる（画面の外へ出た指を引き戻さない）
  const low = width / 2 + SCREEN_MARGIN + Math.min(0, moved);
  const high = screenWidth - width / 2 - SCREEN_MARGIN + Math.max(0, moved);
  const xs = spread(fingers.map((finger) => finger.x), spaces, low, high);

  return fingers.map(({ page, coverY, out, dx, on }, i) => ({
    page,
    x: xs[i] + dx,
    width,
    length: travel,
    tipY: tip + out * travel,
    coverY,
    alpha: Math.min(1, 2 * (1 - out)),
    on,
  }));
}

/**
 * 挟んだ所の紙の隙間を、左右の厚みと、めくっている束の帯に分けて求める。
 * 幅と中心は stackView.js の gapAt で求め、幅に開き具合を掛ける。
 * めくっている間も同じ側に残る指の開き具合は 1、左から離れる・左へ着く指は紙が左へ傾いている分、
 * 右は右へ傾いている分。どれも、指が抜けている分だけ閉じる。
 * 束の帯の隙間は紙ごとに求める。紙が左へ傾いていればその紙の first で止まっているときの左の隙間、右へ傾いて
 * いれば end で止まっているときの右の隙間を写す（引き始めと倒れきりで、帯に重なる厚みの隙間と一致させる）。
 * 写す元の厚みと位置には、左はその紙より番号の小さい紙、右は番号の大きい紙の、傾いている分の枚数を足す
 * （紙が加わる瞬間に、帯と厚みの隙間を合わせる）。
 * @param {GapScene} scene 本のいまの形
 * @returns {{ left: import('./stackView.js').StackGap[], right: import('./stackView.js').StackGap[],
 *   bands: import('./stackView.js').StackGap[][] }} 左の厚み・右の厚み・束の帯（leaves の順）の隙間
 *   （開いていないものは入れない）。束の帯の center は、表が見えているときの、ページの外の端からの距離
 */
export function placeGaps(scene) {
  const { layout, first, end, leaves, total, left, right, restWiden, bands } = scene;
  const { scale } = layout;
  const gaps = { left: [], right: [], bands: leaves.map(() => []) };
  const pages = shownPages(scene);

  // 紙ごとの、束の帯へ写す元の厚み（指が1本もないときは求めない）
  const rests = pages.length === 0 ? [] : leaves.map((leaf, i) => {
    const onLeft = leaf.lean >= 0;
    const others = onLeft ? leaves.slice(0, i) : leaves.slice(i + 1);
    const carried = others.reduce((sum, other) => (
      sum + other.count * Math.max(0, onLeft ? other.lean : -other.lean)
    ), 0);
    const sheets = onLeft ? total - leaf.low + carried : leaf.high + carried;
    const widen = onLeft ? restWiden.left : restWiden.right;
    return { onLeft, carried, stack: stackLines(layout, sheets, total, widen) };
  });

  /**
   * 開いている隙間を1つ足す。
   * @param {import('./stackView.js').StackGap[]} list 足す先
   * @param {import('./stackView.js').Stack} stack 隙間の位置を求める厚みの形
   * @param {number} sheets ページの外の端から、挟んだ所までの紙の枚数
   * @param {number} openness 開き具合（0〜1）
   * @param {number | null} [across] 中心を厚みの反対の端から測り直すときの、厚みの幅（直さないときは null）
   * @returns {void}
   */
  const add = (list, stack, sheets, openness, across = null) => {
    const { center, width } = gapAt(stack, sheets, scale);
    if (width * openness <= 0) return;
    list.push({ center: across === null ? center : across - center, width: width * openness });
  };

  for (const page of pages) {
    const t = turnedSheets(layout.mode, page);
    const inside = 1 - outOf(scene, page);

    if (t > first) {
      const passed = leaves.find((leaf) => leaf.first < t && t <= leaf.end);
      const openness = inside * (t > end ? 1 : Math.max(0, passed?.lean ?? 0));
      add(gaps.left, left.stack, outerSheets(scene, t, 'left'), openness);
    }
    if (right && t < end) {
      const passed = leaves.find((leaf) => leaf.first <= t && t < leaf.end);
      const openness = inside * (t < first ? 1 : Math.max(0, -(passed?.lean ?? 0)));
      add(gaps.right, right.stack, outerSheets(scene, t, 'right'), openness);
    }

    rests.forEach(({ onLeft, carried, stack }, i) => {
      const leaf = leaves[i];
      if (onLeft) {
        if (t > leaf.first) add(gaps.bands[i], stack, t - leaf.low + carried, inside * leaf.lean);
      } else if (t < leaf.end) {
        // 帯の位置は、表が見えているときの外の端（左）から測るので、右の隙間は反対の端から測り直す
        const across = bands[i].lines.at(-1)?.offset ?? 0;
        add(gaps.bands[i], stack, leaf.high - t + carried, inside * -leaf.lean, across);
      }
    });
  }
  return gaps;
}
