/**
 * @file 続けてめくれる動きの、紙の分け方と、1回ごとに浮く時刻と倒れる時間を決める（状態は持たない）。
 */

import { feel } from '../core/feel.js';
import { pagesPerSheet } from './sheetOrder.js';

/*
 * めくる紙の枚数を n、何回に分けて浮かせるか（回数）を L とする。紙の1回分は、続いた紙のひとまとまり。
 * k 番目（0 から、動く順）の回の割合は u = k ÷ (L − 1)（L が 1 なら 1）。
 *
 * 全体の時間   T = riffleNear + (riffleFull − riffleNear)
 *                  × min(1, (n − 1) × 紙1枚のページ数 ÷ riffleFar) ^ riffleGrow
 * 浮く時刻     start = max(0, T − riffleLast) × u ^ riffleEase
 * 倒れる時間   riffleFirst から riffleLast へ u で直線に変える。終わりが前の回より早くなるときは、
 *              前の回の終わりまで延ばす（紙が追い越さない）。
 * 終わる時刻   最後の回の start + duration（T より早くなることはなく、つまみによっては遅くなる）。
 *
 * 距離は、めくる枚数をページの数に直して数える（紙1枚は、見開き2ページ、片面1ページ）。
 * 隣の1枚は見開きでも片面でも riffleNear になり、本の端から端も同じ時間になるので、
 * 画面の向きによらず、同じ所へ行く時間がほぼ同じになる。枚数だけで数えると、見開きの薄い本は
 * いちばん長い時間に届かず、ページの差をそのまま使うと、見開きの隣が riffleNear にならない。
 *
 * まとめ方     L は min(n, riffleCount) から始め、同時に浮く回の数が riffleAir を超える間は1ずつ減らす
 *              （下限 1）。最後の回は1枚（L が 1 のときを除く）。残りの枚数はできるだけ等しく分け、
 *              多い分は先の回に入れる。
 */

/**
 * 続けてめくれる動きの1回分。紙 first 以上 end 未満が、ひとまとまりで倒れる。
 * @typedef {object} RiffleStep
 * @property {number} first この回の最初の紙の番号
 * @property {number} end この回の最後の紙の次の番号
 * @property {number} start 動き始めから、この回が浮くまでの秒数
 * @property {number} duration この回が倒れきるまでの秒数（0より大きい）
 */

/**
 * 紙 first 以上 end 未満を続けてめくるときの、分け方と時刻を、動く順に返す。
 * 進む向きは番号の小さい紙から、戻る向きは番号の大きい紙から動く。
 * start も start + duration も、並びの順に小さくならない。
 * 動き全体の終わる時刻は、最後の要素の start + duration。使う側で全体の時間を計算し直さない。
 * @param {import('./sheetOrder.js').SheetMode} mode 紙の見せ方
 * @param {number} first 動く最初の紙の番号（板は含めない）
 * @param {number} end 動く最後の紙の次の番号
 * @param {1 | -1} direction 進むとき +1、戻るとき -1
 * @returns {RiffleStep[]} 回の並び（動く紙がなければ空）
 */
export function riffleSteps(mode, first, end, direction) {
  const sheets = end - first;
  if (sheets <= 0) return [];
  const total = totalTime(mode, sheets);
  const air = Math.round(feel.riffleAir);
  let count = Math.min(sheets, Math.round(feel.riffleCount));
  let times = stepTimes(total, count);
  while (count > 1 && mostFloating(times) > air) {
    count -= 1;
    times = stepTimes(total, count);
  }

  let moved = 0;
  return times.map(({ start, duration }, index) => {
    const size = stepSize(sheets, count, index);
    const low = direction > 0 ? first + moved : end - moved - size;
    moved += size;
    return { first: low, end: low + size, start, duration };
  });
}

/**
 * 動き始めから elapsed 秒たったときの、その回の紙が倒れた割合。出だしと終わりがゆるやかになる。
 * @param {Readonly<RiffleStep>} step 1回分
 * @param {number} elapsed 動き始めからの秒数
 * @returns {number} 0（浮く前）〜1（倒れきった）
 */
export function stepProgress(step, elapsed) {
  // 終わる時刻ちょうどでは、割り算の丸めによらず 1 にする
  if (elapsed >= step.start + step.duration) return 1;
  const u = Math.max(0, (elapsed - step.start) / step.duration);
  return u * u * (3 - 2 * u);
}

/**
 * めくる距離で決まる、全体の時間。
 * @param {import('./sheetOrder.js').SheetMode} mode 紙の見せ方
 * @param {number} sheets めくる紙の枚数（1以上）
 * @returns {number} 秒数
 */
function totalTime(mode, sheets) {
  const distance = (sheets - 1) * pagesPerSheet(mode);
  const ratio = Math.min(1, distance / feel.riffleFar) ** feel.riffleGrow;
  return feel.riffleNear + (feel.riffleFull - feel.riffleNear) * ratio;
}

/**
 * count 回に分けるときの、回ごとの浮く時刻と倒れる時間。
 * @param {number} total 全体の時間
 * @param {number} count 回数（1以上）
 * @returns {{start: number, duration: number}[]} 動く順の時刻
 */
function stepTimes(total, count) {
  const times = [];
  let lastEnd = 0;
  for (let k = 0; k < count; k += 1) {
    const u = count > 1 ? k / (count - 1) : 1;
    const start = Math.max(0, total - feel.riffleLast) * u ** feel.riffleEase;
    let duration = feel.riffleFirst + (feel.riffleLast - feel.riffleFirst) * u;
    if (start + duration < lastEnd) {
      duration = lastEnd - start;
      // 引いて足し直すと、丸めで前の回の終わりにわずかに届かないことがある
      if (start + duration < lastEnd) duration += Number.EPSILON * Math.max(1, lastEnd);
    }
    lastEnd = start + duration;
    times.push({ start, duration });
  }
  return times;
}

/**
 * 同時に浮く回の数の最大。浮く数が増えるのは、回が浮く時刻だけである。
 * @param {ReadonlyArray<{start: number, duration: number}>} times stepTimes の返り値
 * @returns {number} 最大の数
 */
function mostFloating(times) {
  let most = 0;
  let landed = 0;
  times.forEach(({ start }, index) => {
    // 終わる時刻は順に並ぶので、倒れきった回は先頭から数える
    while (landed < index && times[landed].start + times[landed].duration <= start) landed += 1;
    most = Math.max(most, index - landed + 1);
  });
  return most;
}

/**
 * index 番目の回の紙の枚数。最後の回は1枚にし、残りをできるだけ等しく分けて、多い分は先の回に入れる。
 * @param {number} sheets めくる紙の枚数
 * @param {number} count 回数（1以上 sheets 以下）
 * @param {number} index 何番目の回か（0から）
 * @returns {number} 枚数
 */
function stepSize(sheets, count, index) {
  if (count === 1) return sheets;
  if (index === count - 1) return 1;
  const rest = sheets - 1;
  const groups = count - 1;
  return Math.floor(rest / groups) + (index < rest % groups ? 1 : 0);
}
