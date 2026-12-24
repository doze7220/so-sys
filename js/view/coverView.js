/**
 * @file 表紙と裏表紙の革・金の枠・題名を描く。
 */

import { createRng } from '../core/rng.js';
import { fillGrain } from './texture.js';
import { drawGlyph } from './verticalText.js';

/** 本の指定がないときの革の色 */
const DEFAULT_LEATHER = '#4d2219';

/** 革の明るいむらの色は、地の色をこの倍率で明るくする */
const GLOW_GAIN = 2.5;

/** 革のかすれの乱数の種 */
const LEATHER_SEED = 5;

/** かすれ1本あたりの革の面積（CSS ピクセルの2乗） */
const SCUFF_AREA = 90;

/** 傷の乱数の種 */
const SCRATCH_SEED = 9;

/** 細かい傷の本数 */
const SCRATCH_COUNT = 14;

/** 金の色 */
const GOLD = '#d6ac5c';

/** 線の太さと位置の単位は、ページの幅をこの数で割った長さ */
const WIDTH_UNITS = 420;

/** 金の枠の外の線の、ページの端からの距離（ページの幅に対する割合） */
const FRAME_MARGIN = 0.06;

/** 背の陰の幅（ページの幅に対する割合） */
const SPINE_SHADE_WIDTH = 0.1;

/** 背の溝の中心の、背の端からの距離（ページの幅に対する割合。金の枠より外に置く） */
const GROOVE_AT = 0.035;

/** 背の溝の幅（ページの幅に対する割合） */
const GROOVE_WIDTH = 0.012;

/** 題名の字の大きさの上限（ページの幅に対する割合） */
const TITLE_EM = 0.088;

/** 題名の上の端（ページの高さに対する割合） */
const TITLE_TOP = 0.12;

/** 題名に使える長さ（ページの高さに対する割合） */
const TITLE_LENGTH = 0.66;

/**
 * 色を、色味を保ったまま明るくする。
 * @param {string} color '#rrggbb' の形の色
 * @param {number} gain 明るさの倍率
 * @returns {string} 'r,g,b' の形の色（各値は 255 まで）
 */
function brighten(color, gain) {
  return [1, 3, 5]
    .map((at) => Math.min(255, Math.round(parseInt(color.slice(at, at + 2), 16) * gain)))
    .join(',');
}

/**
 * 革の地の色、明るさのむら、ざらつき、かすれを描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（原点はページの左上）
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @param {string} color 革の色 '#rrggbb'
 * @returns {void}
 */
function paintLeather(ctx, width, height, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(
    width * 0.4, height * 0.3, 0,
    width * 0.5, height * 0.5, height * 0.8,
  );
  glow.addColorStop(0, `rgba(${brighten(color, GLOW_GAIN)},.34)`);
  glow.addColorStop(1, 'rgba(16,5,3,.5)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  fillGrain(ctx, 0, 0, width, height);

  const random = createRng(LEATHER_SEED);
  ctx.lineWidth = 0.7;
  for (let i = 0; i < (width * height) / SCUFF_AREA; i++) {
    const x = random() * width;
    const y = random() * height;
    const radius = 0.8 + random() * 2.6;
    const angle = random() * 6;
    ctx.strokeStyle = random() > 0.5 ? 'rgba(20,6,3,.17)' : 'rgba(210,130,90,.08)';
    ctx.beginPath();
    ctx.arc(x, y, radius, angle, angle + 1.5);
    ctx.stroke();
  }
}

/**
 * 背の側の陰と、細い溝を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（原点はページの左上）
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @param {'left' | 'right'} spineSide ページのどちら側が背か
 * @returns {void}
 */
function paintSpine(ctx, width, height, spineSide) {
  const spineX = spineSide === 'left' ? 0 : width;
  // 背から外の端へ向かう向き
  const toEdge = spineSide === 'left' ? 1 : -1;

  const shade = ctx.createLinearGradient(spineX, 0, spineX + toEdge * width * SPINE_SHADE_WIDTH, 0);
  shade.addColorStop(0, 'rgba(10,3,1,.55)');
  shade.addColorStop(1, 'rgba(10,3,1,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  const center = spineX + toEdge * width * GROOVE_AT;
  const groove = width * GROOVE_WIDTH;
  ctx.fillStyle = 'rgba(10,3,1,.5)';
  ctx.fillRect(center - groove / 2, 0, groove, height);
  // 溝の外の端の側の縁に、光の当たる細い線を添える
  const lip = groove * 0.35;
  ctx.fillStyle = 'rgba(230,160,115,.18)';
  ctx.fillRect(center + (toEdge * (groove + lip)) / 2 - lip / 2, 0, lip, height);
}

/**
 * 金の二重線の枠と、四隅の飾りを描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（原点はページの左上）
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @returns {void}
 */
function paintFrame(ctx, width, height) {
  const unit = width / WIDTH_UNITS;
  const margin = width * FRAME_MARGIN;
  const inner = margin + 6 * unit;

  ctx.strokeStyle = GOLD;
  ctx.fillStyle = GOLD;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 2.2 * unit;
  ctx.strokeRect(margin, margin, width - margin * 2, height - margin * 2);
  ctx.lineWidth = 0.9 * unit;
  ctx.strokeRect(inner, inner, width - inner * 2, height - inner * 2);

  const corners = [
    [margin, margin, 1, 1],
    [width - margin, margin, -1, 1],
    [margin, height - margin, 1, -1],
    [width - margin, height - margin, -1, -1],
  ];
  for (const [x, y, sx, sy] of corners) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx * unit, sy * unit);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(10, 52);
    ctx.bezierCurveTo(12, 22, 22, 12, 52, 10);
    ctx.moveTo(10, 34);
    ctx.bezierCurveTo(26, 34, 34, 26, 34, 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(20, 20, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * 角のすり切れと、細かい傷を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（原点はページの左上）
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @returns {void}
 */
function paintWear(ctx, width, height) {
  const unit = width / WIDTH_UNITS;
  const radius = width * 0.06;

  ctx.globalAlpha = 1;
  for (const [x, y] of [[0, 0], [width, 0], [0, height], [width, height]]) {
    const worn = ctx.createRadialGradient(x, y, 0, x, y, radius);
    worn.addColorStop(0, 'rgba(196,146,100,.5)');
    worn.addColorStop(1, 'rgba(196,146,100,0)');
    ctx.fillStyle = worn;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  const random = createRng(SCRATCH_SEED);
  ctx.lineWidth = 0.7 * unit;
  for (let i = 0; i < SCRATCH_COUNT; i++) {
    ctx.strokeStyle = `rgba(216,170,120,${0.06 + random() * 0.1})`;
    const x = random() * width;
    const y = random() * height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 60 * unit, y + (random() - 0.5) * 30 * unit);
    ctx.stroke();
  }
}

/**
 * 題名を、横の中央に縦1行で描く。改行は空白にする。題名がないか、空白だけなら何も描かない。
 * @param {CanvasRenderingContext2D} ctx 描く先（原点はページの左上）
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @param {string | null | undefined} title 題名
 * @returns {void}
 */
function paintTitle(ctx, width, height, title) {
  const chars = Array.from((title ?? '').replace(/\r\n|\r|\n/g, ' ').trim());
  if (chars.length === 0) return;

  const unit = width / WIDTH_UNITS;
  const em = Math.min(width * TITLE_EM, (height * TITLE_LENGTH) / chars.length);

  /**
   * 題名の全部の字を、決まった位置から少しずらして描く。
   * @param {number} dx 横のずれ
   * @param {number} dy 縦のずれ
   * @returns {void}
   */
  const line = (dx, dy) => {
    chars.forEach((ch, index) => {
      drawGlyph(ctx, ch, width / 2 + dx, height * TITLE_TOP + em * (index + 0.5) + dy, em);
    });
  };

  ctx.globalAlpha = 0.96;
  ctx.fillStyle = 'rgba(20,6,2,.6)';
  line(unit, 2 * unit);
  ctx.fillStyle = GOLD;
  line(0, 0);
  // 少しずらして重ね、字を太らせる
  line(0.5 * unit, 0);
}

/**
 * 表紙か裏表紙の1面を slot の場所に描く。背の側は slot.spineSide で決まる。
 * ページのデータは書き換えない。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {object} target 描くものと場所
 * @param {import('./layout.js').Slot} target.slot ページを置く場所
 * @param {import('./layout.js').Layout} target.layout 配置（絵はページの大きさだけで決まるので、使わない）
 * @param {Readonly<import('../data/bookFormat.js').Page>} target.page 表紙のページ（COVER）
 * @returns {void}
 */
export function drawCover(ctx, { slot, page }) {
  const { x, y, width, height, spineSide } = slot;

  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  paintLeather(ctx, width, height, page.leather ?? DEFAULT_LEATHER);
  paintSpine(ctx, width, height, spineSide);
  paintFrame(ctx, width, height);
  paintWear(ctx, width, height);
  paintTitle(ctx, width, height, page.title);
  ctx.restore();
}
