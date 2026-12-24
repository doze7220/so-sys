/**
 * @file ページの紙と、見返しの絵を描く（ページの中身は描かない）。
 */

import { createRng } from '../core/rng.js';
import { createSheet, fillGrain } from './texture.js';

/** 紙の繊維の乱数の種（綴じ目の側ごと。向かい合う2ページを同じ絵にしないため） */
const PAPER_SEEDS = Object.freeze({ left: 11, right: 23 });

/** 紙に散らす繊維の本数 */
const FIBER_COUNT = 90;

/** 片面表示で、綴じ目の影を弱める係数 */
const SINGLE_SHADE = 0.62;

/** 見返しの網目を横に割る数（ページの幅あたり） */
const MESH_COLUMNS = 13;

/** 網目の波線1本を結ぶ区間の数 */
const WAVE_STEPS = 26;

/**
 * 紙の地の色、明るさのむら、ざらつき、繊維を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @param {number} seed 繊維の乱数の種
 * @returns {void}
 */
function paintSurface(ctx, width, height, seed) {
  ctx.fillStyle = '#ecdcb9';
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(
    width * 0.45, height * 0.4, width * 0.1,
    width * 0.5, height * 0.5, height * 0.78,
  );
  glow.addColorStop(0, 'rgba(255,248,224,.6)');
  glow.addColorStop(0.6, 'rgba(236,218,180,.1)');
  glow.addColorStop(1, 'rgba(150,104,52,.36)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  fillGrain(ctx, 0, 0, width, height);

  const random = createRng(seed);
  for (let i = 0; i < FIBER_COUNT; i++) {
    const angle = random() * 6.3;
    const length = 4 + random() * 12;
    const x = random() * width;
    const y = random() * height;
    const dx = Math.cos(angle) * length;
    const dy = Math.sin(angle) * length;
    ctx.strokeStyle = `rgba(110,76,40,${0.05 + random() * 0.12})`;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * 0.5 + 2, y + dy * 0.5, x + dx, y + dy);
    ctx.stroke();
  }
}

/**
 * 綴じ目へ落ちこむ影と、小口側の焼けを重ねる。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @param {'left' | 'right'} spineSide ページのどちら側が綴じ目か
 * @param {number} strength 綴じ目の影の濃さの係数
 * @returns {void}
 */
function paintShade(ctx, width, height, spineSide, strength) {
  const spineX = spineSide === 'left' ? 0 : width;
  // 綴じ目から小口へ向かう向き
  const toEdge = spineSide === 'left' ? 1 : -1;

  const spine = ctx.createLinearGradient(spineX, 0, spineX + toEdge * width * 0.2, 0);
  spine.addColorStop(0, `rgba(52,30,12,${0.62 * strength})`);
  spine.addColorStop(0.16, `rgba(72,44,18,${0.28 * strength})`);
  spine.addColorStop(0.5, `rgba(90,58,26,${0.08 * strength})`);
  spine.addColorStop(1, 'rgba(90,58,26,0)');
  ctx.fillStyle = spine;
  ctx.fillRect(0, 0, width, height);

  const edge = ctx.createLinearGradient(spineX + toEdge * width, 0, spineX + toEdge * width * 0.93, 0);
  edge.addColorStop(0, 'rgba(120,78,34,.30)');
  edge.addColorStop(1, 'rgba(120,78,34,0)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, width, height);
}

/**
 * 見返しの色味（少し濃くした紙に、薄い網目模様）を重ねる。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} width ページの幅
 * @param {number} height ページの高さ
 * @returns {void}
 */
function paintMesh(ctx, width, height) {
  ctx.fillStyle = 'rgba(150,100,50,.20)';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(110,66,30,.16)';
  ctx.lineWidth = 0.8;

  const cell = width / MESH_COLUMNS;
  const gap = cell * 0.5;
  // 大きさが0のときは gap も0になり、下の繰り返しが終わらないため描かない
  if (!(gap > 0)) return;

  for (let y = -cell; y < height + cell; y += gap) {
    // 1本おきに波の向きを逆にして、網の目にする
    const phase = (Math.round(y / gap) % 2) * Math.PI;
    ctx.beginPath();
    for (let i = 0; i <= WAVE_STEPS; i++) {
      const px = (i * width) / WAVE_STEPS;
      const py = y + Math.sin((i * Math.PI) / 2 + phase) * cell * 0.2;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
}

/**
 * 紙の描画を作る。絵は裏のキャンバスに描いて使い回し、ページの大きさ・dpr・片面か見開きか
 * （綴じ目の影の濃さが変わる）が変わったときは作り直す。綴じ目の側ごとに別の絵を持つ。
 * @returns {{
 *   drawPaper: (ctx: CanvasRenderingContext2D, slot: import('./layout.js').Slot,
 *     layout: { mode: 'spread' | 'single', dpr: number }) => void,
 *   drawEndpaper: (ctx: CanvasRenderingContext2D, slot: import('./layout.js').Slot,
 *     layout: { mode: 'spread' | 'single', dpr: number }) => void
 * }} drawPaper は白紙のページを、drawEndpaper は見返しのページを slot の場所に描く
 */
export function createPaperView() {
  /** @type {Map<string, HTMLCanvasElement>} 描いておいた絵（種類と綴じ目の側ごと） */
  const sheets = new Map();
  /** sheets の絵を作ったときの条件 */
  let builtFor = '';

  /**
   * slot の場所に絵を描く。条件に合う絵がなければ作る。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {import('./layout.js').Slot} slot ページを置く場所
   * @param {{ mode: 'spread' | 'single', dpr: number }} layout 配置
   * @param {boolean} endpaper 見返しなら true
   * @returns {void}
   */
  function draw(ctx, slot, layout, endpaper) {
    const { x, y, width, height, spineSide } = slot;
    const { mode, dpr } = layout;

    const condition = `${width}x${height}@${dpr}:${mode}`;
    if (condition !== builtFor) {
      sheets.clear();
      builtFor = condition;
    }

    const key = `${endpaper ? 'endpaper' : 'paper'}:${spineSide}`;
    let canvas = sheets.get(key);
    if (!canvas) {
      const sheet = createSheet(width, height, dpr);
      paintSurface(sheet.ctx, width, height, PAPER_SEEDS[spineSide]);
      paintShade(sheet.ctx, width, height, spineSide, mode === 'single' ? SINGLE_SHADE : 1);
      if (endpaper) paintMesh(sheet.ctx, width, height);
      canvas = sheet.canvas;
      sheets.set(key, canvas);
    }
    ctx.drawImage(canvas, x, y, width, height);
  }

  return {
    /**
     * 白紙のページを描く。
     * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
     * @param {import('./layout.js').Slot} slot ページを置く場所
     * @param {{ mode: 'spread' | 'single', dpr: number }} layout 配置（computeLayout の結果を渡せる）
     * @returns {void}
     */
    drawPaper(ctx, slot, layout) {
      draw(ctx, slot, layout, false);
    },

    /**
     * 見返しのページを描く。
     * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
     * @param {import('./layout.js').Slot} slot ページを置く場所
     * @param {{ mode: 'spread' | 'single', dpr: number }} layout 配置（computeLayout の結果を渡せる）
     * @returns {void}
     */
    drawEndpaper(ctx, slot, layout) {
      draw(ctx, slot, layout, true);
    },
  };
}
