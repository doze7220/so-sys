/**
 * @file 相手のメモ（紙きれ、相手の名前、戦闘に使う2つの欄の名前と数字、線を引いた前の数字）を描く。
 */

import { INK, PENCIL } from './inkColor.js';
import { nameFontOf } from './nameFont.js';
import { drawPaperPiece } from './paperPiece.js';
import { drawPencilNumbers } from './pencilView.js';

/*
 * 紙の位置、大きさ、形は trialPlace.js が決める。中の並びは、形の基本の大きさ（face の大きさ ÷ unit）の座標で
 * ここに書き、unit 倍して置く。欄の名前と相手の名前は、本のデータの値を受け取る。
 */

/** 紙の左右の余白 */
const PADDING = 10;

/** 欄の名前と数字の間と、横に並べる物の間 */
const LABEL_GAP = 6;
const ITEM_GAP = 10;

/**
 * 形ごとの並び。name は相手の名前、skill と life は2つの欄の行の下端の線の位置。
 * inline が true なら、技術の欄の右に、もう1つの欄を続ける。nameRoom は名前に取る幅（null は紙の幅いっぱい）。
 */
const FORMS = Object.freeze({
  three: Object.freeze({
    nameSize: 18, labelSize: 14, numberSize: 20, name: 29, skill: 58, life: 85, inline: false, nameRoom: null,
  }),
  two: Object.freeze({
    nameSize: 16, labelSize: 13, numberSize: 17, name: 20, skill: 42, life: 42, inline: true, nameRoom: null,
  }),
  one: Object.freeze({
    nameSize: 14, labelSize: 11, numberSize: 15, name: 18, skill: 18, life: 18, inline: true, nameRoom: 92,
  }),
});

/** 欄ごとの、数字に引く線の揺れの種のもと */
const SEEDS = Object.freeze({ skill: 1, life: 2 });

/** 名前に引く線の太さ */
const STRIKE_WIDTH = 1.4;

/**
 * 字を、幅に入る大きさまで縮めて書く。
 * @param {CanvasRenderingContext2D} ctx 描く先（色、揃え方は決めておく）
 * @param {string} text 字
 * @param {number} x 左端
 * @param {number} y 下端の線
 * @param {number} size 字の大きさ
 * @param {number} room 収める幅
 * @returns {number} 書いた字の幅
 */
function fit(ctx, text, x, y, size, room) {
  ctx.font = nameFontOf(size);
  const measured = ctx.measureText(text).width;
  if (measured > room && measured > 0) ctx.font = nameFontOf((size * room) / measured);
  ctx.fillText(text, x, y);
  return Math.min(measured, room);
}

/**
 * 相手のメモを描く。濃さは現れた度合い。数字は pencilView.js が濃さを決めるので、現れきってから書く。
 * ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {object} options 描くもの
 * @param {Readonly<import('./trialPlace.js').MemoPlace>} options.memo 紙の位置と形
 * @param {Readonly<import('../book/trials.js').TrialView>} options.view 戦闘の様子（kind は 'fight'）
 * @param {Readonly<import('./charSheetWriting.js').ActiveCharSheetWriting>} options.writing メモの数字の書く動き
 *   （欄の名前は、戦闘に使う欄の名前）
 * @param {number} options.rise 現れた度合い（0〜1）
 * @param {number} options.dpr CSS ピクセル1つあたりの画面の画素数
 * @returns {void}
 */
export function drawFoeMemo(ctx, { memo: { paper, face, form, unit }, view: { foe, stats }, writing, rise, dpr }) {
  if (unit <= 0) return;
  const layout = FORMS[form];
  const width = face.width / unit;
  const progress = writing.writing.find(({ name }) => name === stats.life)?.progress ?? 1;

  ctx.save();
  ctx.globalAlpha = rise;
  drawPaperPiece(ctx, paper, dpr);
  ctx.translate(face.x, face.y);
  ctx.scale(unit, unit);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;

  const nameWidth = fit(ctx, foe.name, PADDING, layout.name, layout.nameSize, layout.nameRoom ?? width - PADDING * 2);
  // 減る数が 0 になった相手は、名前に線を引く（数字を書き直す間に、線も伸びる）
  if (foe.life === 0) {
    const y = layout.name - layout.nameSize * 0.33;
    ctx.strokeStyle = PENCIL;
    ctx.lineWidth = STRIKE_WIDTH;
    ctx.beginPath();
    ctx.moveTo(PADDING - 3, y + 2);
    ctx.lineTo(PADDING - 3 + (nameWidth + 7) * progress, y + 2 - 4 * progress);
    ctx.stroke();
  }

  /**
   * 欄の名前を書き、数字を書き始める横の位置を返す。
   * @param {string} label 欄の名前
   * @param {number} x 左端
   * @param {number} y 下端の線
   * @returns {number} 数字の左端
   */
  const label = (label, x, y) => {
    ctx.globalAlpha = rise;
    ctx.fillStyle = INK;
    return x + fit(ctx, label, x, y, layout.labelSize, width / 3) + LABEL_GAP;
  };

  const skillX = layout.nameRoom === null ? PADDING : PADDING + layout.nameRoom + ITEM_GAP;
  const skillAt = label(stats.skill, skillX, layout.skill);
  ctx.font = nameFontOf(layout.numberSize);
  const lifeX = layout.inline ? skillAt + ctx.measureText(String(foe.skill)).width + ITEM_GAP : PADDING;
  const lifeAt = label(stats.life, lifeX, layout.life);

  if (rise >= 1) {
    drawPencilNumbers(ctx, {
      x: skillAt, y: layout.skill, width: width - PADDING - skillAt,
      crossed: [], value: foe.skill, seed: SEEDS.skill, size: layout.numberSize,
    });
    drawPencilNumbers(ctx, {
      x: lifeAt, y: layout.life, width: width - PADDING - lifeAt,
      crossed: foe.crossed, value: foe.life, seed: SEEDS.life, progress, size: layout.numberSize,
    });
  }
  ctx.restore();
}
