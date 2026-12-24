/**
 * @file めくっている紙と、その紙が下の紙に落とす影を描く。
 */

import { feel } from '../core/feel.js';
import { leafBend, leafShape } from './leafShape.js';

/** 帯1本に使う画像の幅（画素） */
const BAND_PIXELS = 8;

/** 帯の数の上限 */
const MAX_BANDS = 160;

/** 帯のすき間を防ぐために、外の端の側の帯と重ねる幅（画素） */
const OVERLAP_PIXELS = 1;

/** 紙の陰と、下の紙に落ちる影の色（赤・緑・青） */
const SHADE_RGB = '30,18,8';

/** 紙の外の端の線の色（紙が立っているときの濃さ） */
const EDGE_COLOR = 'rgba(86,56,28,.6)';

/** 紙の外の端の線の太さ（画素） */
const EDGE_PIXELS = 1;

/**
 * 紙の、表か裏が続けて見える区間。
 * @typedef {object} Segment
 * @property {boolean} front 表が見える区間なら true
 * @property {number} from 最初の境目の番号
 * @property {number} to 最後の境目の番号
 */

/**
 * 描く紙と、置く場所。長さと位置はすべて画素。
 * @typedef {object} Leaf
 * @property {number} progress 進み具合（0〜1）
 * @property {number} speed 紙の速さ（ページの幅/秒。progress が増える向きが正）
 * @property {number} sheets 動いている紙の枚数（1以上）
 * @property {HTMLCanvasElement} front 表のページの画像（綴じ目は右）
 * @property {HTMLCanvasElement} back 裏のページの画像（綴じ目は左。大きさは表と同じ）
 * @property {number} spine 綴じ目の横の位置
 * @property {number} top ページの上端
 * @property {{ left: number, right: number }} pages ページが並ぶ範囲の左右の端（影はこの中だけに落とす）
 * @property {number} exit 紙が右へ倒れきるまでに、全体を右へずらして画面の外へ出す量（ずらさないときは 0）
 */

/**
 * 影の色。
 * @param {number} alpha 濃さ（0〜1に丸める）
 * @returns {string} CSS の色
 */
function shade(alpha) {
  return `rgba(${SHADE_RGB},${Math.min(1, Math.max(0, alpha)).toFixed(4)})`;
}

/**
 * 紙を、横の進む向きが同じ区間に分ける。横の幅がない帯は、どの区間にも入れない。
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @returns {Segment[]} 綴じ目の側から外の端の順の区間
 */
function segmentsOf(stations) {
  /** @type {Segment[]} */
  const segments = [];
  for (let i = 0; i + 1 < stations.length; i++) {
    const advance = stations[i + 1].x - stations[i].x;
    if (advance === 0) continue;
    const front = advance > 0;
    const last = segments.at(-1);
    if (last && last.front === front && last.to === i) last.to = i + 1;
    else segments.push({ front, from: i, to: i + 1 });
  }
  return segments;
}

/**
 * 区間の輪郭を、いまのパスに足す。表と裏のどちらも同じ回り方でなぞる（重なりに穴をあけないため）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @param {Segment} segment 区間
 * @param {number} spine 綴じ目の横の位置
 * @param {number} center ページの縦の中央
 * @returns {void}
 */
function traceSegment(ctx, stations, { front, from, to }, spine, center) {
  const points = stations.slice(from, to + 1);
  // 画面の左から右の順にそろえる（表の区間は、外の端ほど左にある）
  if (front) points.reverse();

  ctx.moveTo(spine - points[0].x, center - points[0].height / 2);
  for (const { x, height } of points) ctx.lineTo(spine - x, center - height / 2);
  for (let i = points.length - 1; i >= 0; i--) {
    ctx.lineTo(spine - points[i].x, center + points[i].height / 2);
  }
  ctx.closePath();
}

/**
 * 帯を1本描く。画像は反転せず、綴じ目からの距離で切り出す位置を決める。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Leaf} leaf 紙
 * @param {boolean} front 表を描くなら true
 * @param {import('./leafShape.js').LeafStation} inner 綴じ目の側の境目
 * @param {import('./leafShape.js').LeafStation} outer 外の端の側の境目
 * @param {number} spine 綴じ目の横の位置
 * @param {number} center ページの縦の中央
 * @returns {void}
 */
function drawBand(ctx, leaf, front, inner, outer, spine, center) {
  const image = front ? leaf.front : leaf.back;
  // 画像の1画素が、画面で横に何画素になるか（左向きが正）
  const stretch = (outer.x - inner.x) / (outer.u - inner.u);
  // 重ねる分は、切り出す範囲も同じ割合で広げる（置く側だけを広げると、文字が横に伸びる）
  const end = Math.min(image.width, outer.u + OVERLAP_PIXELS / Math.abs(stretch));
  const endX = outer.x + stretch * (end - outer.u);
  const height = Math.max(inner.height, outer.height);

  ctx.drawImage(
    image,
    front ? image.width - end : inner.u,
    0,
    end - inner.u,
    image.height,
    spine - (front ? endX : inner.x),
    center - height / 2,
    Math.abs(endX - inner.x),
    height,
  );
}

/**
 * 紙の左右の端から外へぼかした影を、ページの範囲の中に塗る。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Leaf} leaf 紙
 * @param {number} height ページの高さ
 * @param {number} leftEnd 紙の左の端の横の位置
 * @param {number} rightEnd 紙の右の端の横の位置
 * @param {number} lifted 紙の持ち上がり具合（0〜1）
 * @param {number} pageWidth ページの幅
 * @returns {void}
 */
function drawShadow(ctx, { pages, top }, height, leftEnd, rightEnd, lifted, pageWidth) {
  const reach = feel.shadowReach * pageWidth * lifted;
  const alpha = feel.leafShadow * lifted;
  if (reach <= 0 || alpha <= 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(pages.left, top, pages.right - pages.left, height);
  ctx.clip();
  for (const [edge, side] of [[leftEnd, -1], [rightEnd, 1]]) {
    const gradient = ctx.createLinearGradient(edge, 0, edge + side * reach, 0);
    gradient.addColorStop(0, shade(alpha));
    gradient.addColorStop(1, shade(0));
    ctx.fillStyle = gradient;
    ctx.fillRect(Math.min(edge, edge + side * reach), top, reach, height);
  }
  ctx.restore();
}

/**
 * 区間に、紙自体の陰を1つの横向きのグラデーションで重ねる（帯ごとに塗ると、重なりに筋が出る）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @param {Segment} segment 区間
 * @param {number} spine 綴じ目の横の位置
 * @param {number} center ページの縦の中央
 * @returns {void}
 */
function shadeSegment(ctx, stations, segment, spine, center) {
  const { front, from, to } = segment;
  const points = stations.slice(from, to + 1);
  const screenX = points.map(({ x }) => spine - x);
  const left = Math.min(...screenX);
  const span = Math.max(...screenX) - left;

  const gradient = ctx.createLinearGradient(left, 0, left + span, 0);
  points.forEach(({ angle }, i) => {
    const alpha = feel.leafShade * (front ? 1 - Math.cos(angle) : 1 + Math.cos(angle));
    gradient.addColorStop(Math.min(1, Math.max(0, (screenX[i] - left) / span)), shade(alpha));
  });
  ctx.fillStyle = gradient;
  ctx.beginPath();
  traceSegment(ctx, stations, segment, spine, center);
  ctx.fill();
}

/**
 * めくっている紙を、下の紙に落ちる影、紙の順に描く。下に見えているページを描いたあとに呼ぶ。
 * progress が 0 と 1 のときは、左か右に寝たページと画素まで同じになる。
 * @param {CanvasRenderingContext2D} ctx 描く先（座標の変換は画素の単位）
 * @param {Leaf} leaf 紙
 * @returns {void}
 */
export function drawLeaf(ctx, leaf) {
  const { progress, speed, sheets, front, top, exit } = leaf;
  const { width, height } = front;
  const count = Math.min(MAX_BANDS, Math.ceil(width / BAND_PIXELS));
  const stations = leafShape({ progress, bend: leafBend(speed, sheets), width, height, count });
  const segments = segmentsOf(stations);

  // 右へ倒れていく後半に、なめらかにずらす
  const t = Math.min(1, Math.max(0, progress - 0.5) * 2);
  const spine = leaf.spine + exit * t * t * (3 - 2 * t);
  const center = top + height / 2;
  const lifted = Math.max(0, Math.sin(Math.PI * progress));

  const across = stations.map(({ x }) => spine - x);
  drawShadow(ctx, leaf, height, Math.min(...across), Math.max(...across), lifted, width);

  ctx.save();
  ctx.beginPath();
  for (const segment of segments) traceSegment(ctx, stations, segment, spine, center);
  ctx.clip();
  // 外の端ほど高い所にあるので、綴じ目の側から描いて重ねる
  for (const segment of segments) {
    for (let i = segment.from; i < segment.to; i++) {
      drawBand(ctx, leaf, segment.front, stations[i], stations[i + 1], spine, center);
    }
    shadeSegment(ctx, stations, segment, spine, center);
  }
  ctx.restore();

  const outer = stations.at(-1);
  const outerFront = segments.at(-1)?.front ?? true;
  ctx.save();
  ctx.globalAlpha = lifted;
  ctx.fillStyle = EDGE_COLOR;
  // 寝たときは線を消す（sin(π) は誤差で 0 にならないので、ごく薄いものは描かない）
  if (lifted > 1e-6) {
    ctx.fillRect(
      spine - outer.x - (outerFront ? 0 : EDGE_PIXELS),
      center - outer.height / 2,
      EDGE_PIXELS,
      outer.height,
    );
  }
  ctx.restore();
}
