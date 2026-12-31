/**
 * @file キャラクターシートの中身の、たたかいの覚え（見出し、行の線、回ごとの行、最後の行の消しゴム）を描く。
 */

import { LOSS } from '../book/trials.js';
import { CHAR_SHEET_BODY, CHAR_SHEET_LOG } from '../core/charSheetSpec.js';
import { bookFontOf } from './bookFont.js';
import { fightLogPlaces } from './charSheetParts.js';
import { INK, PENCIL } from './inkColor.js';
import { nameFontOf } from './nameFont.js';
import { drawEraser, penIn } from './pencilView.js';

/*
 * 位置は charSheetParts.js の fightLogPlaces が決め、ここでは数え直さない。書き終えた回は、シートの画像に入れ
 * （paintFightLog）、結果を書いている途中の回は、画像の上に毎回描く（penFightLog）。相手の名前と欄の名前は、
 * 本のデータの値を受け取る。
 */

/** 見出し */
const HEADING = 'たたかいの覚え';

/** 行を書き始める、結果の字を書く時間（1とする）の中の位置。前の半分は、ダイスのそばの計算の字の分 */
const ROW_FROM = 0.5;

/**
 * たたかいの覚えに描くもの。
 * @typedef {object} FightLogScene
 * @property {ReadonlyArray<Readonly<import('../book/trials.js').FightOutcome>>} rounds 残してある回（古い順）
 * @property {Readonly<{ round: Readonly<import('../book/trials.js').FightOutcome>, writing: number }> | null}
 *   pending 結果を書いている途中の回と、書いた割合（ActiveDice の writing）。なければ null
 * @property {string} foeName 相手の名前
 * @property {string} lifeName 負けたほうが減る欄の名前
 * @property {boolean} undoable 最後の行を消せるなら true（消しゴムを描く）
 */

/**
 * 回1つを、1行の字にする。
 * @param {Readonly<import('../book/trials.js').FightOutcome>} round 回
 * @param {number} index 何番目の回か（0 が1回目）
 * @param {FightLogScene} fight 相手の名前と欄の名前
 * @returns {string} 行の字
 */
function rowText({ own, foe, result }, index, { foeName, lifeName }) {
  const lost = result === 0 ? '引き分け' : `${result > 0 ? foeName : 'あなた'}の${lifeName} −${LOSS}`;
  return `${index + 1}　${own} 対 ${foe}　${lost}`;
}

/**
 * 行を1つ、幅に入る大きさまで縮めて描く。画像の中の行も、書いている途中の行も、ここで描く（見え方を揃えるため）。
 * ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（紙の左上が 0,0、倍率1の長さ）
 * @param {import('./charSheetParts.js').FightLogRow} row 行の場所
 * @param {string} text 行の字
 * @param {number} [progress] 書いた割合（0〜1。省くか 1 なら、書き終えた形）
 * @returns {void}
 */
function drawRow(ctx, { x, y, width }, text, progress = 1) {
  const { fontSize } = CHAR_SHEET_LOG;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PENCIL;
  ctx.font = nameFontOf(fontSize);
  const measured = ctx.measureText(text).width;
  if (measured > width && measured > 0) ctx.font = nameFontOf((fontSize * width) / measured);
  penIn(ctx, {
    left: x - 2,
    top: y - fontSize * 0.85,
    width: Math.min(measured, width) + 6,
    height: fontSize * 1.7,
    tipY: y + fontSize * 0.15,
    progress,
  }, () => ctx.fillText(text, x, y));
  ctx.restore();
}

/**
 * 回の数（書いている途中の回を含む）。
 * @param {FightLogScene} fight たたかいの覚え
 * @returns {number} 数
 */
function countOf({ rounds, pending }) {
  return rounds.length + (pending ? 1 : 0);
}

/**
 * 見出し、行の線、書き終えた回の行、消しゴムを描く（シートの画像に入る部分）。
 * @param {CanvasRenderingContext2D} ctx 描く先（紙の左上が 0,0、倍率1の長さ）
 * @param {import('./charSheetParts.js').CharSheetParts['body']} body 中身の範囲
 * @param {{ fight: FightLogScene | null }} sheet 描くシート
 * @returns {void}
 */
export function paintFightLog(ctx, { heading, area }, { fight }) {
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.85;
  ctx.font = bookFontOf(CHAR_SHEET_BODY.headingSize);
  ctx.fillText(HEADING, heading.x, heading.y + heading.height / 2);
  ctx.globalAlpha = 1;
  if (!fight) return;

  const { lines, rows, eraser } = fightLogPlaces(area, countOf(fight));
  ctx.strokeStyle = 'rgba(90,58,28,.25)';
  ctx.lineWidth = 1;
  for (const y of lines) {
    ctx.beginPath();
    ctx.moveTo(area.x, y);
    ctx.lineTo(area.x + area.width, y);
    ctx.stroke();
  }
  for (const row of rows) {
    const round = fight.rounds[row.index];
    if (round) drawRow(ctx, row, rowText(round, row.index, fight));
  }
  if (fight.undoable && eraser) drawEraser(ctx, eraser.x + eraser.width / 2, rows.at(-1).y, 1, 0.3);
}

/**
 * 結果を書いている途中の回を、最後の行として、画像の上に描く。書き始めるまでは何も描かない。
 * @param {CanvasRenderingContext2D} ctx 描く先（紙の左上が 0,0、倍率1の長さ）
 * @param {import('./charSheetParts.js').CharSheetParts['body']} body 中身の範囲
 * @param {{ fight: FightLogScene | null }} sheet 描くシート
 * @returns {void}
 */
export function penFightLog(ctx, { area }, { fight }) {
  if (!fight?.pending) return;
  const { round, writing } = fight.pending;
  const progress = Math.min(1, (writing - ROW_FROM) / (1 - ROW_FROM));
  if (progress <= 0) return;
  const row = fightLogPlaces(area, countOf(fight)).rows.at(-1);
  drawRow(ctx, row, rowText(round, row.index, fight), progress);
}
