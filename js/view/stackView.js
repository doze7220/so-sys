/**
 * @file 本の端に重なる紙の厚み（ページの外側に積まれた紙）の形を求めて描き、厚みの上の位置を枚数に訳す。
 * 挟んだ所の紙の隙間の、開き具合を掛ける前の幅と中心を求め、隙間を描く。
 */

import { feel } from '../core/feel.js';

/** 積まれた紙の地の色 */
const STACK_COLOR = '#d8c299';

/** 紙の端の線の色（赤・緑・青） */
const LINE_RGB = '86,56,28';

/** 濃さが 1 の線の不透明度 */
const LINE_ALPHA = 0.6;

/** 紙の端の線の太さ（画素） */
const LINE_PIXELS = 1;

/** 片面の紙1枚の幅の、見開きに対する倍率（feel.sheetOffset は見開きの値） */
const SINGLE_SHEET_RATIO = 0.6;

/** 厚みの幅をいっぱいまで使ったときに、外の端で上下を短くする長さ（ページの幅に対する割合） */
const INSET_RATIO = 0.012;

/** 片側の厚みに描く線の数の上限。本の紙の総数がこれを超えるときは、1本にまとめる枚数を増やす */
const MAX_LINES = 120;

/** 挟んだ所の隙間の色 */
const GAP_COLOR = 'rgba(38,22,10,.8)';

/** 隙間が消える高さ（紙の下の端から上へ、ページの高さに対する割合） */
const GAP_RISE = 0.35;

/** 開き具合を掛ける前の隙間の幅の上限（厚みの幅に対する割合） */
const GAP_MAX_RATIO = 0.5;

/**
 * 紙の端の線1本の位置。
 * @typedef {object} StackLine
 * @property {number} offset ページの外の端から、線の外側までの横の距離（CSS ピクセル。画素の境目の値。広げる倍率を掛けたあと）
 * @property {number} inset 上下それぞれを、ページより短くする長さ（CSS ピクセル。画素の境目の値）
 * @property {number} strength 線の濃さ（0〜1。0 の線は描かない）。厚みを狭めて線の間隔が詰まるときだけ
 * 1 より小さくなる。外の端の線は常に 1
 */

/**
 * 厚みに開く、紙の隙間1つ。
 * @typedef {object} StackGap
 * @property {number} center 隙間の中心の、ページの外の端から外へ向かう距離（CSS ピクセル）。めくっている束の帯では、
 * 表が見えているときの距離
 * @property {number} width 紙の下の端での隙間の幅（CSS ピクセル。開き具合を、`gapAt` の戻り値では掛ける前、
 * `Stack.gaps` では掛けたあと。0 以下なら描かない）
 */

/**
 * 片側に積まれた紙の形。
 * @typedef {object} Stack
 * @property {number} sheetWidth 紙1枚の幅（CSS ピクセル。広げる倍率を掛けたあと。紙がなければ 0）
 * @property {number} thickness 厚みの幅（CSS ピクセル。広げる倍率を掛けたあと）
 * @property {StackLine[]} lines 紙の端の線。内側から外側の順で、最後が厚みの外の端（紙がなければ空）
 * @property {StackGap[]} gaps 挟んだ所の紙の隙間（ないときは空）
 */

/**
 * 紙の端の線の色を返す。紙の端の線の色は、ここだけで決める（折れた角の縁の色は別で、cornerView.js が持つ）。
 * @param {number} strength 線の濃さ（0〜1）
 * @returns {string} CSS の色
 */
export function edgeColor(strength) {
  return `rgba(${LINE_RGB},${LINE_ALPHA * strength})`;
}

/**
 * 片側に積まれた紙の、厚みと線の位置を求める。描画はしない。
 * 紙1枚の幅は本ごとに一定で（枚数の多い本は、総数が edgeWidth に収まる幅に縮める）、厚みは枚数に比例する。
 * 複数枚を1本の線にまとめるのは、幅を縮めたときと、本の紙の総数が MAX_LINES を超えるときだけ。
 * widen は厚みを横へ広げるだけで、まとめる枚数（線の数）と上下を短くする量は、広げる前の幅から決める
 * （広げる途中で線の数が変わらない）。
 * widen が 1 より小さく、線の間隔が詰まるときは、線を間引くように薄くする（線の色で塗りつぶれないように）。
 * 外の端から j 番目の線は、j を2で割り切れる回数が少ないものから先に薄くなる。widen が 1 以上なら、すべて濃さ 1。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {number} sheets この側に積まれた紙の枚数。小数でもよい
 * @param {number} total 本の紙の総数
 * @param {number} [widen] 厚みを横へ広げる倍率（1 より小さければ狭める）
 * @returns {Stack} 積まれた紙の形
 */
export function stackLines({ mode, dpr, pageWidth, edgeWidth }, sheets, total, widen = 1) {
  if (sheets <= 0 || total <= 0) return { sheetWidth: 0, thickness: 0, lines: [], gaps: [] };

  // 片面は厚みに使える幅が見開きより狭い（layout.js の EDGE）ので、紙1枚の幅を縮める
  const natural = (feel.sheetOffset / 100) * pageWidth * (mode === 'spread' ? 1 : SINGLE_SHEET_RATIO);
  const shrunk = natural * total > edgeWidth;
  const sheetWidth = shrunk ? edgeWidth / total : natural;
  const group = Math.max(
    shrunk ? Math.ceil(feel.lineGap / sheetWidth) : 1,
    Math.ceil(total / MAX_LINES),
  );

  /**
   * 画素の境目に合わせる。
   * @param {number} value 長さ（CSS ピクセル）
   * @returns {number} 丸めた長さ（CSS ピクセル）
   */
  const snap = (value) => Math.round(value * dpr) / dpr;

  // 広げる前の線の間隔と、線を薄くし始める間隔の基準
  const spacing = group * sheetWidth;
  const baseSpacing = Math.min(feel.lineGap, spacing);

  /**
   * 外の端から数えた順番に応じて、線の濃さを求める。
   * @param {number} index 外の端の線を 0 とした順番
   * @returns {number} 0〜1 の濃さ
   */
  const strengthOf = (index) => {
    if (index === 0) return 1;
    // index & -index は、index を割り切れる最大の2の累乗
    const ratio = (2 * (index & -index) * spacing * widen) / baseSpacing;
    return Math.min(1, Math.max(0, ratio - 1));
  };

  const lines = [];
  // 外の端に必ず1本置くため、外側から数える
  for (let count = sheets; count > 0; count -= group) {
    const offset = count * sheetWidth;
    lines.push({
      offset: snap(offset * widen),
      inset: snap((offset / edgeWidth) * pageWidth * INSET_RATIO),
      strength: strengthOf(lines.length),
    });
  }
  lines.reverse();

  return {
    sheetWidth: sheetWidth * widen,
    thickness: Math.min(sheets * sheetWidth, edgeWidth) * widen,
    lines,
    gaps: [],
  };
}

/**
 * 閉じた本と、開け閉めの途中の、片側に積まれた紙の形を求める。描画はしない。
 * 線の本数とまとめ方は stackLines と同じで、本全体（total 枚）の厚みが thickness になるように横へ狭める
 * （広げる）。share で、開いているときの形（0）と閉じた本の形（1）の間を混ぜる。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {number} sheets 形を求める紙の枚数（その側に見せる枚数か、めくっている束の枚数）。小数でもよい。
 * 0 以下なら空の形になる
 * @param {number} total 本の紙の総数
 * @param {number} thickness 閉じた本の厚み（CSS ピクセル）
 * @param {number} share 閉じている割合（0〜1）
 * @returns {Stack} 積まれた紙の形
 */
export function closedStack(layout, sheets, total, thickness, share) {
  const open = stackLines(layout, total, total).thickness;
  // 紙のない本（total が 0 以下）は厚みが 0 なので、割らずに空の形を返す
  const widen = open > 0 ? 1 + (thickness / open - 1) * share : 1;
  return stackLines(layout, sheets, total, widen);
}

/**
 * 積まれた紙の上をつかんだとき、外の端から何枚分かを答える。
 * @param {Stack} stack 積まれた紙の形（stackLines の結果）
 * @param {number} sheets この側に積まれた紙の枚数（整数）
 * @param {number} distance ページの外の端から外へ向かう、つかんだ所までの距離（CSS ピクセル）
 * @returns {number} 1〜sheets の枚数。厚みより外は sheets。紙がなければ 0
 */
export function sheetsAt({ sheetWidth }, sheets, distance) {
  if (sheets <= 0) return 0;
  return Math.min(sheets, Math.max(1, Math.ceil(distance / sheetWidth)));
}

/**
 * 挟んだ所の隙間の、開き具合を掛ける前の幅と中心を求める。描画はしない。
 * 隙間の幅と中心はここだけで求める（開き具合は、呼ぶ側が幅に掛ける）。
 * 中心は、隙間が厚みの中に収まる範囲へ丸める。厚みの幅は変えない。
 * @param {Stack} stack 積まれた紙の形（stackLines か closedStack の結果）
 * @param {number} sheets ページの外の端から、挟んだ所までの紙の枚数。小数でもよい
 * @param {number} scale 紙面の 1mm あたりの CSS ピクセル
 * @returns {StackGap} 隙間。厚みがなければ幅も中心も 0
 */
export function gapAt({ sheetWidth, thickness }, sheets, scale) {
  const width = Math.max(0, Math.min(feel.fingerGap * scale, thickness * GAP_MAX_RATIO));
  const center = Math.min(thickness - width / 2, Math.max(width / 2, sheets * sheetWidth));
  return { center, width };
}

/**
 * 片側の積まれた紙を描く。座標は画素で指定する。
 * 紙の端の線を描いたあとに、隙間（stack.gaps）を、厚みの幅の中だけに描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（座標の変換は画素の単位）
 * @param {Stack} stack 積まれた紙の形
 * @param {object} side 描く側
 * @param {number} side.edge ページの外の端の横の位置（画素）
 * @param {-1 | 1} side.direction 外へ向かう向き（左は -1、右は 1）
 * @param {number} side.top ページの上端（画素）
 * @param {number} side.height ページの高さ（画素）
 * @param {number} side.dpr CSS ピクセル1つあたりの画面の画素数
 * @param {number} [side.taper] 上下を短くする量へ掛ける係数
 * @param {boolean} [side.flip] 隙間の位置を、厚みの反対の端から測るなら true（めくっている束の帯で、裏が見えるとき）
 * @returns {void}
 */
export function drawStack(ctx, { lines, gaps }, { edge, direction, top, height, dpr, taper = 1, flip = false }) {
  // 塗った帯の、外の側の位置（画素）と、上下を短くした長さ（画素）。内側から順
  const bands = [];
  // 1本前に描いた線の位置（画素）。まだ描いていなければ -1
  let drawn = -1;
  // 内側から順に、1本前の線からこの線までの帯だけを塗る
  for (const [index, line] of lines.entries()) {
    const offset = Math.round(line.offset * dpr);
    // 同じ位置の線が続くときは、いちばん内側（上下がいちばん長い）の1本だけを描く
    if (offset === drawn) continue;
    // 濃さは、同じ位置の線のうちいちばん濃いものにする（外の端の線が薄くならないように）
    let { strength } = line;
    for (let next = index + 1; next < lines.length && Math.round(lines[next].offset * dpr) === offset; next += 1) {
      strength = Math.max(strength, lines[next].strength);
    }
    if (strength <= 0) continue;
    const inset = Math.round(line.inset * taper * dpr);
    const inner = edge + direction * Math.max(drawn, 0);
    const outer = edge + direction * offset;
    const y = top + inset;
    const length = height - 2 * inset;

    ctx.fillStyle = STACK_COLOR;
    ctx.fillRect(Math.min(inner, outer), y, Math.abs(outer - inner), length);
    ctx.fillStyle = edgeColor(strength);
    ctx.fillRect(direction < 0 ? outer : outer - LINE_PIXELS, y, LINE_PIXELS, length);
    drawn = offset;
    bands.push({ offset, inset });
  }
  if (gaps.length && drawn > 0) drawGaps(ctx, gaps, bands, { edge, direction, top, height, dpr, flip });
}

/**
 * 積まれた紙の隙間を描く。紙の下の端で隙間の幅を持ち、上へ行くほど細くなる、暗いくさびの形にする。
 * 厚みの幅（いちばん外の帯まで）の中だけに描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（座標の変換は画素の単位）
 * @param {StackGap[]} gaps 隙間
 * @param {{ offset: number, inset: number }[]} bands 塗った帯（drawStack が塗ったもの。内側から順で、空でない）
 * @param {object} side 描く側（drawStack の side と同じ。taper は bands に掛けてある）
 * @returns {void}
 */
function drawGaps(ctx, gaps, bands, { edge, direction, top, height, dpr, flip }) {
  const extent = bands.at(-1).offset;

  /**
   * 紙の下の端の縦の位置を、その場所の帯に合わせて求める。
   * @param {number} distance ページの外の端からの距離（画素）
   * @returns {number} 縦の位置（画素）
   */
  const bottomAt = (distance) => top + height - (bands.find((band) => band.offset >= distance) ?? bands.at(-1)).inset;

  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.min(edge, edge + direction * extent), top, extent, height);
  ctx.clip();
  ctx.fillStyle = GAP_COLOR;
  for (const { center, width } of gaps) {
    if (width <= 0) continue;
    const middle = flip ? extent - center * dpr : center * dpr;
    const half = (width * dpr) / 2;
    ctx.beginPath();
    ctx.moveTo(edge + direction * (middle - half), bottomAt(middle - half));
    ctx.lineTo(edge + direction * middle, bottomAt(middle) - height * GAP_RISE);
    ctx.lineTo(edge + direction * (middle + half), bottomAt(middle + half));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
