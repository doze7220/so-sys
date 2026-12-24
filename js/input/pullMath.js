/**
 * @file 指の位置と速さから、紙の進み具合と、離したときにめくれるかを求める（純粋な計算）。
 */

import { feel } from '../core/feel.js';

/** 速さを割る経過時間の下限（ミリ秒）。経過が短すぎるときに、速さが跳ね上がらないようにする。 */
const MIN_ELAPSED = 16;

/**
 * 指が通った点。
 * @typedef {object} PullSample
 * @property {number} time 時刻（ミリ秒。イベントの timeStamp）
 * @property {number} travel 引き始めた所から、めくる向きに動いた距離（px。逆向きは負）
 */

/**
 * 値を 0〜1 に丸める。
 * @param {number} value 値
 * @returns {number} 0〜1 の値
 */
function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

/**
 * 紙の通り道。指が動く距離と進み具合の関係を決める。
 * 'across' は綴じ目をまたいで反対側まで、'out' は片面で画面の外へ、'in' は片面で画面の外から戻る。
 * @typedef {'across' | 'out' | 'in'} PullPath
 */

/**
 * 紙の通り道を決める。見開きはすべて 'across'。片面は、右に倒れた紙が画面の中に見えるなら 'across'、
 * そうでなければ、進むとき 'out'、戻るとき 'in'。
 * @param {object} grab つかんだときの様子
 * @param {'spread' | 'single'} grab.mode 紙の見せ方
 * @param {number} grab.direction 進むとき +1、戻るとき -1
 * @param {boolean} grab.rightShown 片面で、右に倒れた紙が画面の中に見えるなら true
 *   （厚みから戻るときと、裏表紙を含む板）
 * @returns {PullPath} 通り道
 */
export function pullPath({ mode, direction, rightShown }) {
  if (mode === 'spread' || rightShown) return 'across';
  return direction > 0 ? 'out' : 'in';
}

/**
 * つかんだ所の長さ（grip）を求める。
 * 'in' はページの左端までの距離から drift を引き、ほかは綴じ目までの距離から drift の半分を引く
 * （引くと本が一緒に動くので、指の動く距離はその分変わる。'in' は、引き終わりまでに本が動ききる）。
 * feel.gripMin * pageWidth を下限とする。
 * @param {object} grab つかんだときの様子
 * @param {PullPath} grab.path 紙の通り道
 * @param {number} grab.x つかんだ所の横の位置（px）
 * @param {number} grab.spineX 綴じ目の横の位置（px）
 * @param {number} grab.pageWidth ページの幅（px）
 * @param {number} grab.drift めくり終えるまでに、綴じ目が指と逆向きへ動く幅（px。同じ向きなら負、動かなければ 0）
 * @returns {number} 長さ（px）
 */
export function gripLength({ path, x, spineX, pageWidth, drift }) {
  const length = path === 'in'
    ? x - (spineX - pageWidth) - drift
    : Math.abs(spineX - x) - drift / 2;
  return Math.max(feel.gripMin * pageWidth, length);
}

/**
 * 引いた割合を求める。'across' は grip の2倍、ほかは grip だけ動くと 1 になる。
 * @param {PullPath} path 紙の通り道
 * @param {number} travel めくる向きに動いた距離（px。逆向きは負）
 * @param {number} grip gripLength の値（px）
 * @returns {number} 0〜1 の割合
 */
export function pullRatio(path, travel, grip) {
  return clamp01(travel / (path === 'across' ? 2 * grip : grip));
}

/**
 * 引いた割合から、紙の進み具合（0 は左に寝ている、1 は右に倒れきった）を求める。
 * 割合 0 では、進むとき 0、戻るとき 1（PageTurn の begin の始めの値と同じ）になる。
 * 'across' では、つかんだ点の横の位置が指の位置に合う。
 * 'out' は 0〜0.5 を動く（その先は画面の外なので、指では動かさない）。
 * 'in' は、画面の外（1）から始まり、割合が feel.enterRatio に届くまでに綴じ目の上へ続けて動く。
 * @param {PullPath} path 紙の通り道
 * @param {number} direction 進むとき +1、戻るとき -1
 * @param {number} ratio pullRatio の値
 * @returns {number} 進み具合
 */
export function pullProgress(path, direction, ratio) {
  if (path === 'across') {
    const angle = Math.acos(1 - 2 * ratio) / Math.PI;
    return direction > 0 ? angle : 1 - angle;
  }
  if (path === 'out') {
    return Math.acos(1 - ratio) / Math.PI;
  }
  const u = Math.min(1, ratio / feel.enterRatio);
  const entered = u * u * (3 - 2 * u);
  return Math.acos(ratio) / Math.PI + 0.5 * (1 - entered);
}

/**
 * 指を離したときの、めくる向きの速さを求める。
 * 離した時刻から feel.flickWindow 秒以内の、いちばん古い点と比べる。該当する点がなければ 0
 * （指を止めてから離したときは 0 になる）。
 * @param {ReadonlyArray<PullSample>} samples 引いている間に指が通った点
 * @param {PullSample} release 指を離した点
 * @returns {number} 速さ（px/秒。逆向きは負）
 */
export function releaseSpeed(samples, release) {
  const limit = feel.flickWindow * 1000;
  let oldest = null;
  for (const sample of samples) {
    if (release.time - sample.time <= limit && (oldest === null || sample.time < oldest.time)) {
      oldest = sample;
    }
  }
  if (oldest === null) {
    return 0;
  }
  const elapsed = Math.max(MIN_ELAPSED, release.time - oldest.time);
  return (release.travel - oldest.travel) / elapsed * 1000;
}

/**
 * 指を離したときに、めくるかを決める。
 * 速く払ったら（feel.flickSpeed 以上）その向きに従い、そうでなければ feel.commitRatio まで引いたかで決める。
 * @param {number} speed releaseSpeed の値（px/秒）
 * @param {number} ratio 離したときの pullRatio の値
 * @returns {boolean} めくるなら true
 */
export function releaseTurns(speed, ratio) {
  if (speed >= feel.flickSpeed) {
    return true;
  }
  if (speed <= -feel.flickSpeed) {
    return false;
  }
  return ratio >= feel.commitRatio;
}
