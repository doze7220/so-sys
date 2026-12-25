/**
 * @file 浮いている紙（めくっている紙か、覗いて持ち上げた紙。重ねた紙の端の帯と、折れた角を含む）と、
 * その紙が下の紙に落とす影を描く。
 */

import { feel } from '../core/feel.js';
import { cutShape, cutAt, edgeCut } from './cornerShape.js';
import { drawCorner } from './cornerView.js';
import { leafBend, leafPoint, leafShape } from './leafShape.js';
import { drawStack, edgeColor } from './stackView.js';

/** 帯1本に使う画像の幅（画素） */
const BAND_PIXELS = 8;

/** 帯の数の上限 */
const MAX_BANDS = 160;

/** 帯のすき間を防ぐために、外の端の側の帯と重ねる幅（画素） */
const OVERLAP_PIXELS = 1;

/** 紙の陰と、下の紙に落ちる影の色（赤・緑・青） */
const SHADE_RGB = '30,18,8';

/** 紙の外の端の線の太さ（画素） */
const EDGE_PIXELS = 1;

/** 硬い板の外の端の線（板の厚み）の色（板が立っているときの濃さ） */
const BOARD_EDGE_COLOR = 'rgba(38,16,10,.95)';

/** 硬い板の外の端の線の太さ（ページの幅に対する割合） */
const BOARD_EDGE_RATIO = 0.012;

/**
 * 紙の、表か裏が続けて見える区間。区間を描くときの横の位置は faceStations で求める。
 * @typedef {object} Segment
 * @property {boolean} front 表が見える区間なら true
 * @property {number} from 最初の境目の番号
 * @property {number} to 最後の境目の番号
 */

/**
 * 描く紙と、置く場所。長さと位置はすべて画面の画素（画像の画素ではない。画像は、ページの大きさとの比で切り出す）。
 * @typedef {object} Leaf
 * @property {number} progress 進み具合（0〜1）
 * @property {number} speed 紙の速さ（ページの幅/秒。progress が増える向きが正）
 * @property {number} sheets 動いている紙の枚数（1以上）
 * @property {boolean} rigid 硬い板なら true（たわまず、外の端を板の厚みの色と太さで描く）
 * @property {import('./stackView.js').Stack} stack 動いている紙を重ねた厚みの形
 * @property {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @property {HTMLCanvasElement} front 表のページの画像（綴じ目は右）
 * @property {HTMLCanvasElement} back 裏のページの画像（綴じ目は左。細かさは表と違ってよい）
 * @property {number} width ページの幅
 * @property {number} height ページの高さ
 * @property {{ front: import('./cornerPlace.js').PoseCorner | null,
 *   back: import('./cornerPlace.js').PoseCorner | null }} corners 紙の表と裏の角の見え方
 * @property {boolean} backed 角の欠けの向こうに、束の次の紙か板があれば true（輪郭を欠かさない）
 * @property {number} cornerSize 角の1辺
 * @property {number} spine 綴じ目の横の位置
 * @property {number} top ページの上端
 * @property {{ left: number, right: number } | null} over 下の紙がある範囲の左右の端（影はこの中だけに落とす。
 *   null なら下の紙への影を描かない）
 * @property {number} exit 紙が右へ倒れきるまでに、全体を右へずらして画面の外へ出す量（ずらさないときは 0）。
 *   片面で本を左へずらしているとき（behind）は、読み終えた側の紙の位置まで動かす量になる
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
 * 紙を、表が見える区間と裏が見える区間に分ける。表の面の位置 x が増える帯は表、裏の面の位置 backX が
 * 減る帯は裏が見える。どちらでもない帯（ほぼ真上を向いた所）は、どの区間にも入れない。
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @returns {Segment[]} 綴じ目の側から外の端の順の区間
 */
function segmentsOf(stations) {
  /** @type {Segment[]} */
  const segments = [];
  for (let i = 0; i + 1 < stations.length; i++) {
    const front = stations[i + 1].x > stations[i].x;
    if (!front && !(stations[i + 1].backX < stations[i].backX)) continue;
    const last = segments.at(-1);
    if (last && last.front === front && last.to === i) last.to = i + 1;
    else segments.push({ front, from: i, to: i + 1 });
  }
  return segments;
}

/**
 * 区間の境目を、見えている面の位置にして返す（裏が見える区間は、x を backX に置き換える）。
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @param {Segment} segment 区間
 * @returns {import('./leafShape.js').LeafStation[]} 区間の境目。x は見えている面の位置
 */
function faceStations(stations, { front, from, to }) {
  return facing(stations.slice(from, to + 1), front);
}

/**
 * 境目を、見えている面の位置にして返す。
 * @param {import('./leafShape.js').LeafStation[]} points 境目
 * @param {boolean} front 表が見えるなら true
 * @returns {import('./leafShape.js').LeafStation[]} 境目。x は見えている面の位置
 */
function facing(points, front) {
  return front ? points : points.map((point) => ({ ...point, x: point.backX }));
}

/**
 * 角が欠けた区間の輪郭の境目を作る。帯の境目に、欠けの縁の折れ線の頂点（外の端から τ と角の1辺の所）を足し
 * （境目だけを結ぶと、欠け始めに外の端の帯1本分が三角に欠ける）、それぞれに上の縁を下げる量（drop）を持たせる。
 * @param {Leaf} leaf 紙
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @param {Segment} segment 区間
 * @param {number} amount 折れた度合い（0 より大きい）
 * @returns {(import('./leafShape.js').LeafStation & { drop: number })[]} 区間の境目。x は見えている面の位置
 */
function notchedStations(leaf, stations, { front, from, to }, amount) {
  const { cornerSize: size } = leaf;
  const { width, height } = leaf;
  const [, [a], [tau]] = cutShape(size, amount);
  const added = [width - a, width - tau]
    .filter((u) => u > stations[from].u && u < stations[to].u)
    .map((u) => leafPoint(stations, u));
  const points = [...stations.slice(from, to + 1), ...added]
    .sort((one, other) => one.u - other.u)
    .map((point) => ({
      ...point,
      drop: (cutAt(width - point.u, size, amount) * point.height) / height,
    }));
  return facing(points, front);
}

/**
 * 区間の輪郭を、いまのパスに足す。表と裏のどちらも同じ回り方でなぞる（重なりに穴をあけないため）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {(import('./leafShape.js').LeafStation & { drop?: number })[]} face 区間の境目
 *   （faceStations か notchedStations の結果。drop があれば、上の縁をその分だけ下げる）
 * @param {boolean} front 表が見える区間なら true
 * @param {number} spine 綴じ目の横の位置
 * @param {number} center ページの縦の中央
 * @returns {void}
 */
function traceSegment(ctx, face, front, spine, center) {
  // 画面の左から右の順にそろえる（表の区間は、外の端ほど左にある）
  const points = front ? [...face].reverse() : face;

  ctx.moveTo(spine - points[0].x, center - points[0].height / 2 + (points[0].drop ?? 0));
  for (const { x, height, drop = 0 } of points) ctx.lineTo(spine - x, center - height / 2 + drop);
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
  // ページの1画素が、画面で横に何画素になるか（左向きが正）
  const stretch = (outer.x - inner.x) / (outer.u - inner.u);
  // 重ねる分は、切り出す範囲も同じ割合で広げる（置く側だけを広げると、文字が横に伸びる）
  const end = Math.min(leaf.width, outer.u + OVERLAP_PIXELS / Math.abs(stretch));
  const endX = outer.x + stretch * (end - outer.u);
  const height = Math.max(inner.height, outer.height);
  // ページの1画素が、画像で何画素になるか（細かい絵は 1）
  const detail = image.width / leaf.width;

  ctx.drawImage(
    image,
    (front ? leaf.width - end : inner.u) * detail,
    0,
    (end - inner.u) * detail,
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
 * @param {number} leftEnd 紙の左の端の横の位置（端の帯を含む）
 * @param {number} rightEnd 紙の右の端の横の位置
 * @param {number} lifted 紙の持ち上がり具合（0〜1）
 * @param {number} pageWidth ページの幅
 * @returns {void}
 */
function drawShadow(ctx, { over, top }, height, leftEnd, rightEnd, lifted, pageWidth) {
  const reach = feel.shadowReach * pageWidth * lifted;
  const alpha = feel.leafShadow * lifted;
  if (!over || reach <= 0 || alpha <= 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(over.left, top, over.right - over.left, height);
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
 * @param {import('./leafShape.js').LeafStation[]} points 区間の境目（faceStations の結果）
 * @param {boolean} front 表が見える区間なら true
 * @param {number} spine 綴じ目の横の位置
 * @param {number} center ページの縦の中央
 * @returns {void}
 */
function shadeSegment(ctx, points, front, spine, center) {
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
  traceSegment(ctx, points, front, spine, center);
  ctx.fill();
}

/**
 * 浮いている紙の角の上の位置を、画面の画素の位置に直す関数を作る。
 * @param {Leaf} leaf 紙
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @param {boolean} front 表の面なら true
 * @param {number} spine 綴じ目の横の位置
 * @param {number} center ページの縦の中央
 * @returns {import('./cornerView.js').CornerToScreen} 画面の位置に直す関数
 */
function leafToScreen(leaf, stations, front, spine, center) {
  const { width, height } = leaf;
  return (d, v) => {
    const point = leafPoint(stations, width - d);
    return [
      spine - (front ? point.x : point.backX),
      center - point.height / 2 + (v * point.height) / height,
    ];
  };
}

/**
 * 本当に欠ける角（backed でない紙）の欠けの陰を、紙が寝ていた所の下のページに描く（引き始めに急に消えないように）。
 * 紙が持ち上がるほど薄くする。半分より手前は左に寝た表の角、半分より先は右に寝た裏の角の位置に描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Leaf} leaf 紙
 * @param {number} spine 綴じ目の横の位置
 * @param {number} lifted 紙の持ち上がり具合（0〜1）
 * @returns {void}
 */
function drawCutBelow(ctx, leaf, spine, lifted) {
  const { progress, over, top, backed, corners, cornerSize: size } = leaf;
  const front = progress < 0.5;
  const corner = front ? corners.front : corners.back;
  if (backed || !over || !corner || corner.amount <= 0 || lifted >= 1) return;

  const { width, height } = leaf;
  // 紙の外の端から内側へ向かう向き
  const inward = front ? 1 : -1;
  const edge = spine - inward * width;
  ctx.save();
  ctx.beginPath();
  ctx.rect(over.left, top, over.right - over.left, height);
  ctx.clip();
  ctx.globalAlpha *= 1 - lifted;
  drawCorner(
    ctx,
    { ...corner, flap: false, creased: false },
    (d, v) => [edge + inward * d, top + v],
    size,
  );
  ctx.restore();
}

/**
 * 区間を1つ、区間の輪郭で切り抜いて描く。画像の帯を綴じ目の側から並べ、角を描き、紙の陰を重ねる。
 * backed でない紙の角が折れている間は、輪郭を欠かす（欠けた所は下のページが見える）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Leaf} leaf 紙
 * @param {import('./leafShape.js').LeafStation[]} stations 帯の境目
 * @param {Segment} segment 区間
 * @param {number} spine 綴じ目の横の位置
 * @param {number} center ページの縦の中央
 * @returns {void}
 */
function drawSegment(ctx, leaf, stations, segment, spine, center) {
  const { front } = segment;
  const points = faceStations(stations, segment);
  const corner = front ? leaf.corners.front : leaf.corners.back;
  const outline = corner && !leaf.backed && corner.amount > 0
    ? notchedStations(leaf, stations, segment, corner.amount)
    : points;

  ctx.save();
  ctx.beginPath();
  traceSegment(ctx, outline, front, spine, center);
  ctx.clip();
  // 外の端ほど高い所にあるので、綴じ目の側から描いて重ねる
  for (let i = 0; i + 1 < points.length; i++) {
    drawBand(ctx, leaf, front, points[i], points[i + 1], spine, center);
  }
  // 角のある所を含まない区間には描かない（別の区間の上に重なるため）
  if (corner && stations[segment.to].u > leaf.width - leaf.cornerSize) {
    drawCorner(ctx, corner, leafToScreen(leaf, stations, front, spine, center), leaf.cornerSize);
  }
  shadeSegment(ctx, points, front, spine, center);
  ctx.restore();
}

/**
 * 浮いている紙（めくっている紙か、覗いて持ち上げた紙）を描く。下に見えているページを描いたあとに呼ぶ。
 * 何枚重ねても、描くのは表の面、裏の面、重なった紙の端の帯だけで、1枚のときも同じ描き方を通す。
 * 描く順は、下のページの欠けの陰、下の紙に落ちる影、外の端を含まない区間（綴じ目の側から）、端の帯、外の端を含む区間、
 * 外の端の線（外の端を含む区間がないときは、帯を区間のあとに描く）。
 *
 * 端の帯と線は、外の端の傾き φ で見えている面の端に置く。cos φ が 0 以上なら表の端（x）から左へ、
 * 0 未満なら裏の端（backX）から右へ、紙の厚みの幅だけ帯を描く（φ が 90 度の所で、帯の範囲はつながる）。
 * 硬い板（rigid）は、速さによらずたわませず、外の端の線を板の厚みの色と太さにする。
 * progress が 0 と 1 のときは、紙の面は左か右に寝たページと、帯は寝ている厚み（drawStack）と同じ形になる。
 * 角は区間の中に描く。backed でない紙の欠けた角では、端の帯と外の端の線の上の端も下げる。
 * @param {CanvasRenderingContext2D} ctx 描く先（座標の変換は画素の単位）
 * @param {Leaf} leaf 紙
 * @returns {void}
 */
export function drawLeaf(ctx, leaf) {
  const { progress, speed, sheets, rigid, stack, dpr, front, back, width, height, top, exit } = leaf;
  // 帯の数は、粗いほうの絵に合わせる
  const count = Math.min(MAX_BANDS, Math.ceil(Math.min(front.width, back.width) / BAND_PIXELS));
  // 端の帯の幅（drawStack が、いちばん外の線を置く位置）
  const thickness = Math.round((stack.lines.at(-1)?.offset ?? 0) * dpr);
  const stations = leafShape({
    progress, bend: rigid ? 0 : leafBend(speed, sheets), width, height, count, thickness,
  });
  const segments = segmentsOf(stations);

  // 右へ倒れていく後半に、なめらかにずらす
  const t = Math.min(1, Math.max(0, progress - 0.5) * 2);
  const spine = leaf.spine + exit * t * t * (3 - 2 * t);
  const center = top + height / 2;
  const lifted = Math.max(0, Math.sin(Math.PI * progress));

  const outer = stations.at(-1);
  const lean = Math.cos(outer.angle);
  const outerFront = lean >= 0;
  // 見えている面の端の横の位置と、そこから紙の外へ向かう向き
  const edge = spine - (outerFront ? outer.x : outer.backX);
  const direction = outerFront ? -1 : 1;

  const across = stations.flatMap(({ x, backX }) => [spine - x, spine - backX]);
  across.push(edge + direction * thickness);
  drawCutBelow(ctx, leaf, spine, lifted);
  drawShadow(ctx, leaf, height, Math.min(...across), Math.max(...across), lifted, width);

  // 欠けた角の分だけ、端の帯と外の端の線の上の端を下げる量
  const edgeCorner = outerFront ? leaf.corners.front : leaf.corners.back;
  const drop = edgeCorner && !leaf.backed
    ? (edgeCut(leaf.cornerSize, edgeCorner.amount) * outer.height) / height
    : 0;

  /**
   * 重なった紙の端の帯を描く。厚みが1画素に満たないときは描かない（線が紙の面に掛かるため）。
   * @returns {void}
   */
  const drawEdgeBand = () => {
    if (thickness <= 0) return;
    // 寝ているときは下げない（置いてある厚みとずれないように）
    const bandDrop = Math.round(drop * lifted);
    drawStack(ctx, stack, {
      edge: Math.round(edge),
      direction,
      top: Math.round(center - outer.height / 2) + bandDrop,
      height: Math.round(outer.height) - bandDrop,
      dpr,
      taper: Math.abs(lean),
      // 裏の側に帯を描くときは、隙間の位置を帯の反対の端から測る
      flip: !outerFront,
    });
  };

  const outerSegment = segments.at(-1)?.to === count ? segments.at(-1) : null;
  for (const segment of segments) {
    if (segment !== outerSegment) drawSegment(ctx, leaf, stations, segment, spine, center);
  }
  drawEdgeBand();
  if (outerSegment) drawSegment(ctx, leaf, stations, outerSegment, spine, center);

  ctx.save();
  ctx.globalAlpha = lifted;
  // 紙の線の濃さは、立っているときの値（寝るにつれて globalAlpha で消える）
  ctx.fillStyle = rigid ? BOARD_EDGE_COLOR : edgeColor(1);
  const line = rigid ? Math.max(EDGE_PIXELS, Math.round(width * BOARD_EDGE_RATIO)) : EDGE_PIXELS;
  // 寝たときは線を消す（sin(π) は誤差で 0 にならないので、ごく薄いものは描かない）
  if (lifted > 1e-6) {
    ctx.fillRect(
      edge - (outerFront ? 0 : line),
      center - outer.height / 2 + drop,
      line,
      outer.height - drop,
    );
  }
  ctx.restore();
}
