/**
 * @file 本を置く机の絵（木の板と、ランタンの明かり）を描く。
 */

import { createRng } from '../core/rng.js';
import { createSheet } from './texture.js';

/** 木目の乱数の種 */
const DESK_SEED = 31;

/** 板1枚の高さの下限（CSS ピクセル） */
const PLANK_MIN_HEIGHT = 120;

/** 画面の高さに並べる板の枚数の目安 */
const PLANK_COUNT = 5;

/**
 * 板を上から順に並べ、木目と継ぎ目を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} width 机の幅
 * @param {number} height 机の高さ
 * @returns {void}
 */
function paintPlanks(ctx, width, height) {
  const random = createRng(DESK_SEED);
  const plank = Math.max(PLANK_MIN_HEIGHT, height / PLANK_COUNT);

  for (let i = 0; i * plank < height; i++) {
    const top = i * plank;
    const tone = 40 + random() * 9;
    ctx.fillStyle = `rgb(${tone + 22},${tone + 1},${tone - 15})`;
    ctx.fillRect(0, top, width, plank + 1);

    // 木目
    for (let k = 0; k < plank / 3; k++) {
      const y = top + random() * plank;
      const alpha = 0.05 + random() * 0.13;
      ctx.strokeStyle = random() > 0.4 ? `rgba(18,9,4,${alpha})` : `rgba(150,96,54,${alpha * 0.6})`;
      ctx.lineWidth = 0.6 + random() * 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, y);
      ctx.bezierCurveTo(
        width * 0.3, y + (random() - 0.5) * 16,
        width * 0.7, y + (random() - 0.5) * 16,
        width + 10, y + (random() - 0.5) * 8,
      );
      ctx.stroke();
    }

    // 板の継ぎ目の影と、その下の照り返し
    ctx.fillStyle = 'rgba(10,5,2,.55)';
    ctx.fillRect(0, top, width, 2);
    ctx.fillStyle = 'rgba(190,130,80,.10)';
    ctx.fillRect(0, top + 2, width, 1.5);
  }
}

/**
 * 左上からのランタンの明かりと、まわりの暗がりを重ねる。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} width 机の幅
 * @param {number} height 机の高さ
 * @returns {void}
 */
function paintLight(ctx, width, height) {
  const cx = width * 0.42;
  const cy = height * 0.3;
  const light = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.75);
  light.addColorStop(0, 'rgba(255,186,104,.24)');
  light.addColorStop(0.5, 'rgba(255,160,80,.05)');
  light.addColorStop(1, 'rgba(0,0,0,.6)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
}

/**
 * 机の描画を作る。絵は裏のキャンバスに描いて使い回し、
 * 画面の大きさか dpr が変わったときだけ作り直す。
 * @returns {{ draw: (ctx: CanvasRenderingContext2D, screen: { width: number, height: number, dpr: number }) => void }}
 *   draw は画面全体に机を描く
 */
export function createDeskView() {
  /** @type {HTMLCanvasElement | null} 描いておいた机 */
  let desk = null;
  /** desk を作ったときの大きさと dpr */
  let builtFor = '';

  return {
    /**
     * 画面全体に机を描く。
     * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
     * @param {{ width: number, height: number, dpr: number }} screen 画面の大きさ（配置をそのまま渡せる）
     * @returns {void}
     */
    draw(ctx, screen) {
      const { width, height, dpr } = screen;
      const key = `${width}x${height}@${dpr}`;
      if (key !== builtFor) {
        const sheet = createSheet(width, height, dpr);
        paintPlanks(sheet.ctx, width, height);
        paintLight(sheet.ctx, width, height);
        desk = sheet.canvas;
        builtFor = key;
      }
      ctx.drawImage(desk, 0, 0, width, height);
    },
  };
}
