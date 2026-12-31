/**
 * @file ダイスの結果の計算の字と、まだ振っていないときのひとことと、当てはまる選択肢の鉛筆の丸を描く。
 */

import { PENCIL } from './inkColor.js';
import { nameFontOf } from './nameFont.js';

/** まだ振っていないときのひとこと */
const HINT = 'つまんで投げる';

/** ひとことの濃さと、結果の字の濃さ */
const HINT_ALPHA = 0.55;
const TEXT_ALPHA = 0.92;

/** 読者の行の終わりに付ける、比べた印（FightOutcome の result ごと） */
const SIGNS = Object.freeze({ 1: '＞', 0: '＝', '-1': '＜' });

/** 丸の線の太さと、点の数 */
const MARK_WIDTH = 1.7;
const MARK_STEPS = 40;

/**
 * 字を、行の幅に入る大きさまで縮めて、中央をそろえて書く。
 * @param {CanvasRenderingContext2D} ctx 描く先（色、揃え方は決めておく）
 * @param {string} text 字
 * @param {Readonly<import('./trialPlace.js').TextSpot>} spot 位置
 * @param {number} size 字の大きさ（幅に入らなければ縮める）
 * @returns {void}
 */
function write(ctx, text, { x, y, width }, size) {
  ctx.font = nameFontOf(size);
  const measured = ctx.measureText(text).width;
  if (measured > width && measured > 0) ctx.font = nameFontOf((size * width) / measured);
  ctx.fillText(text, x, y);
}

/**
 * 結果を、計算の2行の字にする。
 * @param {NonNullable<import('./diceMotion.js').ActiveDice['outcome']>} outcome 結果
 * @returns {[string, string]} 判定は式と比べた数、戦闘は読者の行と相手の行
 */
function sums(outcome) {
  if (outcome.kind === 'check') {
    const { eyes, sum, stat, limit, won } = outcome;
    return [`${eyes.join('+')}=${sum}`, `${stat} ${limit} ${won ? '以下' : 'より上'}`];
  }
  const { eyes, skill, foeSkill, own, foe, result } = outcome;
  const half = eyes.length / 2;
  return [
    `${[...eyes.slice(0, half), skill].join('+')}=${own} ${SIGNS[result]}`,
    `${[...eyes.slice(half), foeSkill].join('+')}=${foe}`,
  ];
}

/**
 * 手で書いたような丸を描く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ x: number, y: number, radius: number }} mark 丸の位置
 * @returns {void}
 */
function circle(ctx, { x, y, radius }) {
  ctx.strokeStyle = PENCIL;
  ctx.lineWidth = MARK_WIDTH;
  ctx.beginPath();
  for (let i = 0; i <= MARK_STEPS; i += 1) {
    const angle = -1.2 + (i / MARK_STEPS) * 6.9;
    const reach = radius * (1 + i * 0.004);
    ctx.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach * 0.9);
  }
  ctx.stroke();
}

/**
 * ダイスのそばの字と丸を描く。濃さはダイスの現れた度合い。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（CSS ピクセルの座標で描ける状態にしておく）
 * @param {object} options 描くもの
 * @param {Readonly<import('./trialPlace.js').TrialPlace>} options.place 置き方
 * @param {Readonly<import('./diceMotion.js').ActiveDice>} options.motion ダイスの様子
 * @param {Readonly<import('../book/bookState.js').Page>} options.page 項目の文のページ
 * @param {boolean} options.textShown 文が出きっていれば true（文を消している間は、丸を描かない）
 * @returns {void}
 */
export function drawTrial(ctx, { place, motion: { outcome, rise }, page, textShown }) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PENCIL;
  if (!outcome) {
    ctx.globalAlpha = HINT_ALPHA * rise;
    write(ctx, HINT, place.hint, place.textSize);
  } else {
    ctx.globalAlpha = TEXT_ALPHA * rise;
    sums(outcome).forEach((text, i) => write(ctx, text, place.lines[i], place.textSize));
    if (outcome.kind === 'check' && textShown) {
      const index = page.choices.findIndex((choice) => Boolean(choice.good) === outcome.won);
      if (place.marks[index]) circle(ctx, place.marks[index]);
    }
  }
  ctx.restore();
}
