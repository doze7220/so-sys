/**
 * @file ダイスの結果の計算の字と、まだ振っていないときのひとことと、当てはまる選択肢の鉛筆の丸を描く
 * （字と丸は、書いている途中の形も描く）。
 */

import { PENCIL } from './inkColor.js';
import { nameFontOf } from './nameFont.js';
import { drawWritingPencil, penIn } from './pencilView.js';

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
 * 書く順。書く時間（feel.trialWrite）を1とした、始まりと終わり。lines は計算の2行、mark は丸。
 * 戦闘の残りの時間（0.5〜1）は、覚えの行の分。
 */
const ORDER = Object.freeze({
  check: Object.freeze({ lines: [[0, 0.35], [0.3, 0.7]], mark: [0.72, 1] }),
  fight: Object.freeze({ lines: [[0, 0.3], [0.25, 0.5]] }),
});

/**
 * 全体の書いた割合から、ある区間の書いた割合を求める。
 * @param {number} writing 全体の書いた割合（0〜1）
 * @param {ReadonlyArray<number>} span 区間の始まりと終わり
 * @returns {number} 区間の書いた割合（0〜1）
 */
function part(writing, [from, to]) {
  return Math.min(1, Math.max(0, (writing - from) / (to - from)));
}

/**
 * 字を、行の幅に入る大きさまで縮めて、中央をそろえて書く。
 * @param {CanvasRenderingContext2D} ctx 描く先（色、揃え方は決めておく）
 * @param {string} text 字
 * @param {Readonly<import('./trialPlace.js').TextSpot>} spot 位置
 * @param {number} size 字の大きさ（幅に入らなければ縮める）
 * @param {number} [progress] 書いた割合（0〜1）。0 なら何も描かず、途中は左から見せて鉛筆を添える
 * @returns {void}
 */
function write(ctx, text, { x, y, width }, size, progress = 1) {
  if (progress <= 0) return;
  ctx.font = nameFontOf(size);
  const measured = ctx.measureText(text).width;
  if (measured > width && measured > 0) ctx.font = nameFontOf((size * width) / measured);
  const shown = Math.min(measured, width);
  penIn(ctx, {
    left: x - shown / 2 - 2,
    top: y - size,
    width: shown + 6,
    height: size * 2,
    tipY: y + size * 0.3,
    progress,
  }, () => ctx.fillText(text, x, y));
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
 * @param {number} progress 書いた割合（0〜1）。0 なら何も描かず、途中は線の先に鉛筆を添える
 * @returns {void}
 */
function circle(ctx, { x, y, radius }, progress) {
  if (progress <= 0) return;
  ctx.strokeStyle = PENCIL;
  ctx.lineWidth = MARK_WIDTH;
  ctx.beginPath();
  let tip = null;
  for (let i = 0; i <= Math.ceil(MARK_STEPS * progress); i += 1) {
    const angle = -1.2 + (i / MARK_STEPS) * 6.9;
    const reach = radius * (1 + i * 0.004);
    tip = [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach * 0.9];
    ctx.lineTo(...tip);
  }
  ctx.stroke();
  if (progress < 1) drawWritingPencil(ctx, ...tip);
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
export function drawTrial(ctx, { place, motion: { outcome, rise, writing }, page, textShown }) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PENCIL;
  if (!outcome) {
    ctx.globalAlpha = HINT_ALPHA * rise;
    write(ctx, HINT, place.hint, place.textSize);
  } else {
    ctx.globalAlpha = TEXT_ALPHA * rise;
    const order = ORDER[outcome.kind];
    sums(outcome).forEach((text, i) => {
      write(ctx, text, place.lines[i], place.textSize, part(writing, order.lines[i]));
    });
    if (outcome.kind === 'check' && textShown) {
      const index = page.choices.findIndex((choice) => Boolean(choice.good) === outcome.won);
      if (place.marks[index]) circle(ctx, place.marks[index], part(writing, order.mark));
    }
  }
  ctx.restore();
}
