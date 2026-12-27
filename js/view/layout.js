/**
 * @file 画面の大きさから、片面・見開きと、ページや綴じ目など各部の位置と大きさを決める。
 * 端末の帯の余地を読み、本を横へずらすときの動かす幅と配置、閉じた本の綴じ目の位置も、ここで求める。
 */

import { PAGE_RATIO, PAGE_WIDTH } from '../core/pageSpec.js';

/*
 * 画面の大きさと devicePixelRatio と帯の余地（safe-area-inset）は、このファイルだけで読む。
 * ほかの場所で innerWidth・innerHeight・devicePixelRatio・env(safe-area-inset-*) を読まない。
 * 長さの単位は CSS ピクセル。
 */

/**
 * 本の厚みを描くために小口の外に残す幅（ページの幅に対する割合）。見せ方ごとに持つ（見開きは 9mm 分、片面は 7mm 分）。
 * core/feel.js の sheetOffset と closedMax の上限は、この値を前提にする。
 */
const EDGE = Object.freeze({ spread: 9 / PAGE_WIDTH, single: 7 / PAGE_WIDTH });

/** 片面で、綴じ目の右に残す幅（ページの幅に対する割合） */
const SPINE_GAP = 0.009;

/** 丸めで切り捨てるときに、浮動小数点の誤差で1画素小さくならないための余裕（画素） */
const ROUNDING_SLACK = 1e-6;

/** 本の下にいつも空ける高さ（CSS ピクセル） */
export const FOOT_ROOM = 44;

/**
 * 帯の余地を読むために html 要素に置く CSS の変数。値の env() は、getComputedStyle で読むと長さに置き換わる。
 */
const SAFE_VARIABLES = Object.freeze({ bottom: '--so-safe-bottom', right: '--so-safe-right' });

/** SAFE_VARIABLES を置いたら true */
let safeVariablesPlaced = false;

/**
 * 画面の大きさ。
 * @typedef {object} Screen
 * @property {number} width 表示領域の幅（CSS ピクセル）
 * @property {number} height 表示領域の高さ（CSS ピクセル）
 * @property {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @property {number} [safeBottom] 画面の下の端の、端末の帯の高さ（CSS ピクセル。帯がなければ 0）
 * @property {number} [safeRight] 画面の右の端の、端末の帯やカメラの穴の幅（CSS ピクセル。なければ 0）
 */

/**
 * ページ1枚を置く場所。
 * @typedef {object} Slot
 * @property {'right' | 'left' | 'single'} role 見開きの右、見開きの左、片面のどれか
 * @property {number} x ページの左端
 * @property {number} y ページの上端
 * @property {number} width ページの幅
 * @property {number} height ページの高さ
 * @property {'left' | 'right'} spineSide ページのどちら側が綴じ目か
 */

/**
 * 画面への配置。
 * @typedef {object} Layout
 * @property {'spread' | 'single'} mode 見開きか片面か
 * @property {number} width 表示領域の幅
 * @property {number} height 表示領域の高さ
 * @property {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @property {number} safeBottom 画面の下の端の、端末の帯の高さ（帯がなければ 0。本の大きさと位置には使わない）
 * @property {number} safeRight 画面の右の端の、端末の帯やカメラの穴の幅（なければ 0。本の大きさと位置には使わない）
 * @property {number} scale 紙面の 1mm あたりの CSS ピクセル
 * @property {number} pageWidth ページの幅
 * @property {number} pageHeight ページの高さ
 * @property {number} spineX 綴じ目の横の位置
 * @property {number} edgeWidth ページの外側で、本の厚みに使える幅
 * @property {Slot[]} slots ページを置く場所（見開きは右・左の順に2つ、片面は1つ）
 */

/**
 * いまの帯の余地を読む。最初の1回だけ、html 要素のスタイルに SAFE_VARIABLES を置く（DOM の要素は増やさない）。
 * 読めないときは 0 にする。
 * @returns {{ safeBottom: number, safeRight: number }} 下と右の余地（CSS ピクセル）
 */
function readSafeArea() {
  const root = document.documentElement;
  if (!safeVariablesPlaced) {
    for (const [side, name] of Object.entries(SAFE_VARIABLES)) {
      root.style.setProperty(name, `env(safe-area-inset-${side}, 0px)`);
    }
    safeVariablesPlaced = true;
  }
  const style = getComputedStyle(root);
  /**
   * 変数の値を長さにする。
   * @param {string} name 変数の名前
   * @returns {number} 長さ（CSS ピクセル。数でなければ 0）
   */
  const read = (name) => parseFloat(style.getPropertyValue(name)) || 0;
  return { safeBottom: read(SAFE_VARIABLES.bottom), safeRight: read(SAFE_VARIABLES.right) };
}

/**
 * いまの画面の大きさと、帯の余地を読む。
 * @returns {Screen} 画面の大きさ
 */
export function readScreen() {
  return { width: innerWidth, height: innerHeight, dpr: devicePixelRatio || 1, ...readSafeArea() };
}

/**
 * 画面の大きさか devicePixelRatio が変わるたびに知らせる。
 * 1回の変化で2回知らせることがある。
 * @param {() => void} onChange 変わったときに呼ぶ
 * @returns {void}
 */
export function watchScreen(onChange) {
  /**
   * いまの devicePixelRatio から変わるのを1回だけ待つ。
   * 条件の文に値が入るため、変わるたびに登録し直す。
   * @returns {void}
   */
  function watchResolution() {
    const query = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    query.addEventListener('change', () => {
      watchResolution();
      onChange();
    }, { once: true });
  }

  addEventListener('resize', () => onChange());
  watchResolution();
}

/**
 * 画面の大きさから配置を求める。横が縦より長ければ見開き、ほかは片面にする。
 * ページは縦横比を保ったまま、本の下に FOOT_ROOM を空けて画面に収まる最大の大きさにし、
 * 厚みの幅と合わせて中央に置く。中央に置くと下が FOOT_ROOM に足りないときは、大きさを変えずに上へ寄せる。
 * 画面の高さが FOOT_ROOM 以下なら、ページの大きさは 0 になる。
 * ページの左上と大きさは、dpr を掛けると整数になる値へ切り捨てる。
 * @param {Screen} screen 画面の大きさ
 * @returns {Layout} 配置
 */
export function computeLayout(screen) {
  const { width, height, dpr, safeBottom = 0, safeRight = 0 } = screen;
  const mode = width > height ? 'spread' : 'single';

  /**
   * 画面の画素の境目に合うように切り捨てる。
   * @param {number} value 長さか位置（CSS ピクセル）
   * @returns {number} 切り捨てた値（CSS ピクセル）
   */
  const snap = (value) => Math.floor(value * dpr + ROUNDING_SLACK) / dpr;

  // ページの幅を 1 としたときの、厚みの幅とページを合わせた全体の幅
  const span = mode === 'spread' ? 2 * (1 + EDGE.spread) : 1 + EDGE.single + SPINE_GAP;
  const fitWidth = Math.min(width / span, Math.max(0, height - FOOT_ROOM) / PAGE_RATIO);
  const pageWidth = snap(fitWidth);
  // 高さは丸める前の幅から求める（丸めた幅から求めると、使える高さいっぱいに届かない）
  const pageHeight = snap(fitWidth * PAGE_RATIO);
  const left = (width - pageWidth * span) / 2;
  const x = snap(left + pageWidth * EDGE[mode]);
  const y = snap(Math.min((height - pageHeight) / 2, height - FOOT_ROOM - pageHeight));

  /**
   * ページ1枚を置く場所を作る。
   * @param {Slot['role']} role 場所の役割
   * @param {number} slotX ページの左端
   * @param {Slot['spineSide']} spineSide 綴じ目の側
   * @returns {Slot} 場所
   */
  const slot = (role, slotX, spineSide) => (
    { role, x: slotX, y, width: pageWidth, height: pageHeight, spineSide }
  );

  // 右綴じなので、見開きの右のページは左側が綴じ目になる
  const slots = mode === 'spread'
    ? [slot('right', x + pageWidth, 'left'), slot('left', x, 'right')]
    : [slot('single', x, 'right')];

  return {
    mode,
    width,
    height,
    dpr,
    safeBottom,
    safeRight,
    scale: pageWidth / PAGE_WIDTH,
    pageWidth,
    pageHeight,
    // 見開きの2ページの間も、片面のページの右端も、左端のページの右端が綴じ目になる
    spineX: x + pageWidth,
    edgeWidth: snap(pageWidth * EDGE[mode]),
    slots,
  };
}

/**
 * 画面の位置が、ページの上かどうかを答える。厚みの部分と机は含まない。
 * @param {Layout} layout 配置
 * @param {number} x 横の位置
 * @param {number} y 縦の位置
 * @returns {boolean} どれかのページの上なら true
 */
export function isOnPage({ slots }, x, y) {
  return slots.some((slot) => x >= slot.x && x < slot.x + slot.width
    && y >= slot.y && y < slot.y + slot.height);
}

/**
 * 片面で本を横へずらすときに、動かす幅を求める。
 * 見せる側の厚みの外の端と、画面の端との間が margin になる幅。すでに空いていれば 0。
 * 'ahead' は本を右へ動かして左の厚みを見せ、'behind' は本を左へ動かして、綴じ目の右に置くページ1枚分の紙と、
 * その外の厚みを見せる。
 * @param {Layout} layout ずらす前の配置
 * @param {'ahead' | 'behind'} side ずらす向き
 * @param {number} reach 見せる側で、ページの外に要る幅（CSS ピクセル）
 * @param {number} margin 画面の端との間（CSS ピクセル）
 * @returns {number} 動かす幅（CSS ピクセル。向きによらず 0 以上）
 */
export function peekOffset({ slots, spineX, pageWidth, width }, side, reach, margin) {
  if (side === 'ahead') {
    const left = Math.min(...slots.map((slot) => slot.x));
    return Math.max(0, margin + reach - left);
  }
  return Math.max(0, spineX + pageWidth + reach + margin - width);
}

/**
 * 閉じた本の綴じ目の横の位置を求める。ページの幅と閉じた厚みを合わせた全体が、画面の中央に来る位置。
 * 画素の境目には合わせない（本を動かすときに shiftLayout が合わせる）。
 * @param {Layout} layout 配置。使うのは画面の幅とページの幅だけなので、ずらす前後どちらでもよい
 * @param {'front' | 'back'} side 閉じている側（表紙が閉じていれば 'front'、裏表紙なら 'back'）
 * @param {number} thickness 閉じた本の厚み（CSS ピクセル）
 * @returns {number} 綴じ目の横の位置（CSS ピクセル）
 */
export function closedSpineX({ width, pageWidth }, side, thickness) {
  const whole = pageWidth + thickness;
  return side === 'front' ? (width + whole) / 2 : (width - whole) / 2;
}

/**
 * 本を横へ動かした配置を作る。動かす幅は、画面の端との間が狭くならないように、
 * 画素の境目へ、大きさを切り上げて合わせる。元の配置は変えない。
 * @param {Layout} layout ずらす前の配置
 * @param {number} offset 動かす幅（CSS ピクセル。右が正、左が負）
 * @returns {Layout} slots の x と spineX を動かした新しい配置
 */
export function shiftLayout(layout, offset) {
  const { dpr, spineX, slots } = layout;
  const shift = Math.sign(offset) * Math.ceil(Math.abs(offset) * dpr - ROUNDING_SLACK) / dpr;
  return {
    ...layout,
    spineX: spineX + shift,
    slots: slots.map((slot) => ({ ...slot, x: slot.x + shift })),
  };
}
