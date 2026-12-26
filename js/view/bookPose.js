/**
 * @file 配置・本・折り目・めくり・ずらし・指・覗きから、本の各部（挟んだ指、紙の隙間、覗いて浮かせた紙、折れた角を含む）をいま描く位置と、
 * 見せる厚みを求める（描画はしない）。影の範囲（机と、浮いている紙の影）、本をずらすときの動かす幅、
 * めくり終えるまでに綴じ目が動く幅も求める。
 */

import {
  bundleFaces, floatSheets, openSheets, sheetFaces, totalSheets, turnedSheets,
} from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';
import { faceCorner } from './cornerPlace.js';
import { openFingerX, placeFingers, placeGaps } from './fingerPlace.js';
import { closedSpineX, FOOT_ROOM, peekOffset, shiftLayout } from './layout.js';
import { closedStack, stackLines } from './stackView.js';

/** 厚みのない側の、影の外の端（広がりがない） */
const NO_OUTER = Object.freeze({ offset: 0, inset: 0 });

/**
 * 片側の厚みの、いまの見え方。
 * @typedef {object} PoseSide
 * @property {import('./stackView.js').Stack} stack 厚みの形
 * @property {number} sheets 見せる枚数。めくっている間は小数になる
 * @property {number} edge ページの外の端の横の位置（CSS ピクセル）
 */

/**
 * 下に寝ている面1つと、その場所。
 * @typedef {object} PosePlace
 * @property {import('./layout.js').Slot} slot 面を置く場所
 * @property {number | null} page ページ番号（無地なら null）
 * @property {import('./cornerPlace.js').PoseCorner | null} corner 面の角の見え方（折れてもシワもなければ null）
 */

/**
 * 厚みの外の端の、ページの端からの広がり（厚みの形の、いちばん外の線の位置）。
 * @typedef {Pick<import('./stackView.js').StackLine, 'offset' | 'inset'>} ShadowOuter
 */

/**
 * 机に落ちる影1つの範囲。縦はページの高さ。長さと位置は CSS ピクセル。
 * @typedef {object} PoseShadow
 * @property {number} left 面の範囲の左の端
 * @property {number} right 面の範囲の右の端
 * @property {ShadowOuter} leftOuter 左の厚みの外の端（厚みがなければ 0 と 0）
 * @property {ShadowOuter} rightOuter 右の厚みの外の端（厚みがなければ 0 と 0）
 * @property {number} strength 影の濃さに掛ける割合（0〜1）
 */

/**
 * 浮いている紙（めくっている紙か、覗いて持ち上げた紙）1つ分の、いまの見え方。
 * @typedef {object} PoseLeaf
 * @property {number} first 浮いている最初の紙の番号（この紙に乗る指は、PoseFinger.on がこの値）
 * @property {number} progress 進み具合（0〜1）
 * @property {number} speed 紙の速さ（ページの幅/秒）
 * @property {number} sheets 動いている紙の枚数（1以上。たわみを求めるための値で、厚みの枚数ではない。
 *   板だけが動くときは 1）
 * @property {boolean} rigid 硬い板（表紙か裏表紙を含む）なら true
 * @property {import('../book/sheetOrder.js').SheetFaces} faces 紙の表と裏のページ
 * @property {{ front: import('./cornerPlace.js').PoseCorner | null,
 *   back: import('./cornerPlace.js').PoseCorner | null }} corners 紙の表と裏の角の見え方
 * @property {boolean} backed 浮いている紙が2枚以上か、硬い板を含むなら true
 *   （角の欠けの向こうに、束の次の紙か板がある）
 * @property {import('./stackView.js').Stack} stack 動いている紙を重ねた厚みの形（覗いている紙は、
 *   左右の厚みが止まっているときのままなので、空の形）
 * @property {number} exit 紙が右へ倒れきるまでに、全体を右へずらして画面の外へ出す量（CSS ピクセル。ずらさないときは 0）。
 *   片面で本を左へずらしているとき（behind）は、読み終えた側の紙の位置まで動かす量になる
 * @property {{ left: number, right: number } | null} over 紙の影を落としてよい範囲の左右の端（CSS ピクセル）。
 *   places の範囲で、面が1つもなければ null
 */

/**
 * 描く指1本。長さと位置は CSS ピクセル。
 * @typedef {object} PoseFinger
 * @property {number} page 挟んだページ
 * @property {number} x 指の中心の横の位置
 * @property {number} width 指の太さ
 * @property {number} length 指の先から根元までの長さ（抜けている度合いによらず一定）
 * @property {number} tipY いまの指の先の縦の位置。根元は tipY + length
 * @property {number} coverY 紙に隠れる境の縦の位置。これより下だけを描く
 * @property {number} alpha 濃さ（0〜1）
 * @property {number | null} on 浮いている紙に乗っていれば、その紙の first（その紙の直後に描く）。
 *   乗っていなければ null（浮いている紙より先に描く）
 */

/**
 * 本の各部の、いま描く位置と枚数。
 * @typedef {object} BookPose
 * @property {import('./layout.js').Layout} layout 本を描く配置（本をずらしているときと、閉じた本・開け閉めの途中は、
 *   slots と spineX が動いている）
 * @property {PosePlace[]} places 下に寝ている面。layout の slots の順、読み終えた側の順。
 *   面のない場所（openSheets の pages に鍵がない場所）は入れない
 * @property {PoseSide} left 左の厚み
 * @property {PoseSide | null} right 右の厚み（見せないときは null）
 * @property {import('./layout.js').Slot | null} readSide 片面で読み終えた側を見せるときの、その面の場所
 *   （本を左へずらしたときは無地の紙、裏表紙を開け閉めするときと閉じたときは、その下の面か裏表紙。
 *   右の厚みは、この面の外の端に積まれる。ないときは null）
 * @property {PoseShadow[]} shadows 机に落ちる影。並びの順に描く
 * @property {PoseLeaf[]} leaves 浮いている紙。下から描く順（紙が立っているほど上。めくっても覗いてもいなければ空）
 * @property {PoseFinger[]} fingers 挟んだ指と、出し入れしている指（ページの大きい順。ないときは空）
 * @property {number | null} entryX いま開いているページに、これから挟む指を見せる横の位置（近い指を離す前の値。
 *   めくっている間と、閉じた本では null）
 */

/**
 * 閉じた本の厚み。feel.closedSheets 枚までは紙の枚数に比例して feel.closedMin から feel.closedMax へ増える。
 * 閉じた本の厚みはここだけで求める。
 * @param {import('./layout.js').Layout} layout 配置
 * @param {number} sheets 本の紙の総数（sheetOrder.js の totalSheets）
 * @returns {number} 厚み（CSS ピクセル）
 */
function closedThickness({ scale }, sheets) {
  const rate = Math.min(1, sheets / feel.closedSheets);
  return (feel.closedMin + (feel.closedMax - feel.closedMin) * rate) * scale;
}

/**
 * 指が、挟まった位置（抜けている度合い 0）からすっかり外（1）まで動く長さ。指の先から根元までの長さでもある。
 * この長さはここだけで求める。
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {number} 長さ（CSS ピクセル）
 */
export function fingerTravel({ scale }) {
  return feel.fingerDepth * scale + FOOT_ROOM;
}

/**
 * 覗いて持ち上げる紙を求める。覗く紙は、いま開いている所と、指のページを開く所の間の紙。
 * 残りの側は左に寝た姿勢（進み具合 0）から、読み終えた側は右に寝た姿勢（1）から、覗いた度合いの分だけ起こす。
 * 片面の読み終えた側は、画面の外に出ている紙を、feel.fingerPeekReturn まで戻す。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @returns {{ first: number, end: number, progress: number } | null} 浮かせる紙の範囲と進み具合
 *   （覗いていないとき、めくっている間、本が閉じているとき、指のページがいま開いている所にあるときは null）
 */
function peekedLeaf({ layout: { mode }, book, leaves, peek }) {
  if (!peek || leaves.length > 0 || book.closed) return null;
  const turned = book.turned(mode);
  const target = turnedSheets(mode, peek.page);
  if (target === turned) return null;
  if (target > turned) {
    return { first: turned, end: target, progress: peek.amount * feel.fingerPeekLift };
  }
  const reach = mode === 'spread' ? feel.fingerPeekLift : feel.fingerPeekReturn;
  return { first: target, end: turned, progress: 1 - peek.amount * reach };
}

/**
 * 本の各部の、いま描く位置と、見せる厚みを求める。状態は変えない。
 * 画面に描く側と、つかんだ所を答える側は、どちらもこの結果を使い、枚数や位置を数え直さない。
 *
 * 厚みが急に変わって見えないように、浮いている紙の枚数は、紙の傾きに合わせて左右へ少しずつ移す
 * （紙が立っている間は、どちらにも数えない）。進み具合が 0 と 1 のときは、めくる前・めくった後に
 * 止まっているときの枚数と同じになる。
 *
 * 片面で本をずらしているとき（scene.shift）は、紙をめくるにつれて本が元の位置へ戻る。'ahead' は紙が右へ、
 * 'behind' は紙が左へ倒れきると、ずらしが効かなくなる（元の位置に戻り、厚みの幅も元になる）。
 * そのあとで shift を外しても、絵は変わらない。
 *
 * 閉じた本と開け閉めの途中は、めくっていなければ book.closed、めくっていれば浮いている紙の board だけから決める。
 * 板をめくる間は、紙が右へ倒れた割合で、綴じ目の位置と、厚みの閉じ具合を混ぜる。進み具合が 0 と 1 のときは、
 * 開閉の前後で止まっているときの位置・厚み・影の範囲と同じになる。
 * 浮いている紙が何枚もあるとき（続けてめくれる動き）は、枚数を floatSheets で数え、左右の厚みには
 * 紙ごとの傾きの分を足す。影・折れた角・シワ・たわみ・画面の外へのずれは、紙ごとに求める。板と本のずらしは
 * 紙が1つのときだけ起こるので、綴じ目・閉じている割合・ずらし・机の影は、並びの先頭の紙で求める。
 *
 * 続きを開くめくりは、表紙の板と一緒に間の紙が浮く。間の紙は、板に付いて動く帯（PoseLeaf.stack）として見せ、
 * 右の厚みは倒れきるまで増やさない（帯が同じ幅で同じ位置に描かれるので、見た目は続く）。
 *
 * 指のページを覗いている間（scene.peek。めくっている間と閉じた本では無視する）は、下に見えるページと、
 * 浮いている紙（leaves）と、指の on だけを、覗いて持ち上げた紙から決める。左右の厚み・綴じ目・影・指の位置・
 * 紙の隙間は、止まっているときのまま。覗いた度合いが 0 のときは、止まっているときの絵と同じになる。
 *
 * 面の角の見え方は cornerPlace.js の faceCorner に尋ねる。片面の無地の裏は、その紙の表のページで尋ねる
 * （倒れきった瞬間に、角の欠けが消えないようにする）。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @returns {BookPose} いまの位置と枚数
 */
export function bookPose(scene) {
  const { layout: base, book, leaves: turnLeaves, shift, fingers, slide } = scene;
  const { mode, width } = base;
  const { pageCount } = book;
  const turned = book.turned(mode);
  // 宙に浮いている紙は、下に見えるページと、寝ている枚数から除く
  const { first, end, pages, stacks, spans } = floatSheets(mode, pageCount, turned, turnLeaves);
  // 紙の番号がいちばん小さい紙。板と本のずらしは紙が1つのときだけ起こるので、この紙で求める
  const head = turnLeaves[0] ?? null;
  // 覗いて持ち上げる紙。下に見えるページだけに使い、厚みの枚数（stacks）には使わない
  const peeked = peekedLeaf(scene);
  const shownPages = peeked ? openSheets(mode, pageCount, peeked.first, peeked.end).pages : pages;
  const total = totalSheets(mode, pageCount);

  /**
   * 面の角の見え方を求める。無地の面は、その紙の表のページで尋ねる。
   * @param {number | null} page 面のページ番号（無地なら null）
   * @param {number} sheet 無地のときの紙の番号（ページのある面では使わない）
   * @returns {import('./cornerPlace.js').PoseCorner | null} 角の見え方
   */
  const cornerOf = (page, sheet) => (page === null
    ? faceCorner(scene, sheetFaces(mode, pageCount, sheet).front, true)
    : faceCorner(scene, page, false));

  // 浮いている紙ごとの、枚数（板は数えない）と傾き。紙の番号の小さい順
  const moving = turnLeaves.map((turn, i) => {
    const { low, high } = spans[i];
    // 紙の傾きの横の成分。左に寝ていて 1、立って 0、右に寝て -1
    const slope = Math.cos(Math.PI * turn.progress);
    return {
      turn,
      first: turn.first,
      end: turn.end,
      low,
      high,
      count: high - low,
      lean: slope,
      // 紙が右へ倒れた割合。左に寝て 0、右に寝て 1
      fallen: (1 - slope) / 2,
    };
  });
  // 先頭の紙の傾きと、倒れた割合（めくっていなければ 0）
  const lean = moving[0]?.lean ?? 0;
  const fallen = moving[0]?.fallen ?? 0;

  // めくっている板（板がなければ null）と、めくっていないときに閉じている側
  const board = head?.board ?? null;
  const closed = head ? null : book.closed;
  // 閉じている割合。厚みの形を、開いているとき（0）と閉じた本（1）の間で混ぜる
  let share = closed ? 1 : 0;
  if (board === 'front') share = 1 - fallen;
  else if (board === 'back') share = fallen;
  else if (board === 'both') share = 1;

  const thickness = closedThickness(base, total);
  const closedFront = closedSpineX(base, 'front', thickness);
  const closedBack = closedSpineX(base, 'back', thickness);
  /**
   * 板が左に寝たときと右に寝たときの綴じ目を、倒れた割合で混ぜる。
   * @param {number} from 左に寝たときの綴じ目
   * @param {number} to 右に寝たときの綴じ目
   * @returns {number} いまの綴じ目
   */
  const between = (from, to) => from + (to - from) * fallen;
  let spine = base.spineX;
  if (board === 'front') spine = between(closedFront, base.spineX);
  else if (board === 'back') spine = between(base.spineX, closedBack);
  else if (board === 'both') spine = between(closedFront, closedBack);
  else if (closed) spine = closed === 'front' ? closedFront : closedBack;

  const ahead = shift?.side === 'ahead';
  const behind = shift?.side === 'behind';
  // めくっている紙の傾きで、ずらしを残す割合
  let keep = 1;
  if (head) keep = behind ? (1 - lean) / 2 : (1 + lean) / 2;
  // ずらしが効いている量
  const amount = shift ? shift.amount * keep : 0;
  // 見せる側の厚みと、動いている紙の厚みを広げる倍率
  const widen = 1 + (feel.peekSpread - 1) * amount;
  const offset = spine - base.spineX
    + (shift ? (behind ? -1 : 1) * shift.distance * amount : 0);
  const layout = offset === 0 ? base : shiftLayout(base, offset);
  const { spineX, slots, pageWidth } = layout;
  // 綴じ目の右の、ずらす前の画面の端までの幅。この分だけ離れたものは、画面の外になる
  const outside = width - base.spineX;

  // 読み終えた側の面を、どれだけ出すか（出さないときは null）。both は影の右の端を板から求めるので出さない
  let shown = null;
  if (mode === 'single' && board !== 'both') {
    if (board === 'back') shown = fallen;
    else if (closed === 'back') shown = 1;
    else if (behind) shown = amount;
  }
  const readSide = shown === null ? null : {
    role: 'right',
    x: spineX + outside * (1 - shown),
    y: slots[0].y,
    width: pageWidth,
    height: layout.pageHeight,
    spineSide: 'left',
  };

  // 面があるかは openSheets の鍵で決まる。鍵のない場所は入れない
  // 無地の面は、下に見えるページを決めた紙の範囲の、すぐ手前の紙の裏
  const blankSheet = (peeked?.first ?? first) - 1;
  const places = (readSide ? [...slots, readSide] : slots)
    .filter((slot) => Object.hasOwn(shownPages, slot.role))
    .map((slot) => {
      const page = shownPages[slot.role];
      return { slot, page, corner: cornerOf(page, blankSheet) };
    });
  const over = places.length > 0 ? {
    left: Math.min(...places.map(({ slot }) => slot.x)),
    right: Math.max(...places.map(({ slot }) => slot.x + slot.width)),
  } : null;
  // 左と右に寝ている面の場所（なければ undefined）。片面の右は、読み終えた側の面だけ
  const leftFace = places.find(({ slot }) => slot.role !== 'right')?.slot;
  const rightFace = places.find(({ slot }) => slot.role === 'right')?.slot;

  // ページが1枚もない本は、紙が1枚あるとみなして、帯の形だけを借りる
  const paperless = total === 0;

  /**
   * 紙を重ねた厚みの形を求める。
   * @param {number} sheets 枚数
   * @param {number} scale 開いているときに、厚みを横へ広げる倍率
   * @returns {import('./stackView.js').Stack} 厚みの形
   */
  const shape = (sheets, scale) => {
    const whole = paperless ? 1 : total;
    return share > 0
      ? closedStack(layout, sheets, whole, thickness, share)
      : stackLines(layout, sheets, whole, scale);
  };

  /**
   * 片側の寝ている厚みを求める。その側に寝ている面がなければ、厚みもない。
   * @param {import('./layout.js').Slot | undefined} face その側に寝ている面の場所
   * @param {number} count 寝ている紙の枚数（浮いている紙の傾き分を含む）
   * @param {number} edge ページの外の端の横の位置
   * @param {number} [scale] 厚みを横へ広げる倍率
   * @returns {PoseSide} 厚み
   */
  const side = (face, count, edge, scale = 1) => {
    let sheets = 0;
    if (face) sheets = paperless ? 1 : count;
    return { stack: shape(sheets, scale), sheets, edge };
  };

  const leftEdge = Math.min(...slots.map((slot) => slot.x));
  const rightEdge = Math.max(...slots.map((slot) => slot.x + slot.width));

  const left = side(
    leftFace,
    moving.reduce((sum, item) => sum + item.count * Math.max(0, item.lean), stacks.left),
    leftEdge,
    ahead ? widen : 1,
  );

  // 片面は、読み終えた側の面を出したときだけ、右の厚みがある
  let right = null;
  if (mode === 'spread' || readSide) {
    right = side(
      rightFace,
      moving.reduce((sum, item) => sum + item.count * Math.max(0, -item.lean), stacks.right),
      readSide ? readSide.x + readSide.width : rightEdge,
      readSide ? widen : 1,
    );
  }
  // 片面は綴じ目の右に机が見えるため、紙を画面の外まで出す。読み終えた側の紙があるときは、その紙の上へ倒す。
  // 裏表紙を含む板は、画面の中に倒れる
  let exit = 0;
  if (mode === 'single' && board !== 'back' && board !== 'both') {
    exit = behind ? outside * (1 - shift.amount) : outside;
  }

  // 動いている紙ごとの厚みの形。板そのものは枚数に数えない
  const bands = moving.map((item) => {
    let carried = item.count;
    if (board === 'back') carried = item.count * (1 - item.fallen);
    if (paperless) carried = board === 'both' ? 1 : 0;
    return shape(carried, widen);
  });

  /**
   * 厚みの外の端を返す。
   * @param {PoseSide | null} pose 片側の厚み
   * @returns {ShadowOuter} いちばん外の線の位置（厚みがなければ広がりなし）
   */
  const outerOf = (pose) => pose?.stack.lines.at(-1) ?? NO_OUTER;

  /**
   * 寝ている面のない側の、影の外の端。浮いている板の厚みを、傾きの分だけ縮める。
   * @param {boolean} falls 板がこの側へ傾いていれば true（back 以外の板は、傾いている側にだけ付ける）
   * @returns {ShadowOuter} 広がり（板がなければ広がりなし）
   */
  const floatingOuter = (falls) => {
    const line = bands[0]?.lines.at(-1);
    if (!line || board === null || (board !== 'back' && !falls)) return NO_OUTER;
    return { offset: line.offset * Math.abs(lean), inset: line.inset * Math.abs(lean) };
  };

  // 影の左右の端。寝ている面があればその端、なければ浮いている板の下まで
  const spreadRight = mode === 'spread' ? rightFace : undefined;
  const reachesRight = board === 'both' || (mode === 'spread' && board !== null);
  let rightOuter = NO_OUTER;
  if (!readSide) {
    // 右の端まで影が伸びないとき（片面の表紙の板）は、帯の分の広がりも付けない
    if (spreadRight) rightOuter = outerOf(right);
    else if (reachesRight) rightOuter = floatingOuter(lean < 0);
  }

  // 読み終えた側の面は本から離れることがあるので、その分の影は分ける
  const shadows = [{
    left: leftFace ? leftFace.x : spineX - pageWidth * (board === null ? 0 : Math.max(0, lean)),
    right: spreadRight
      ? spreadRight.x + spreadRight.width
      : spineX + pageWidth * (reachesRight ? Math.max(0, -lean) : 0),
    leftOuter: leftFace ? outerOf(left) : floatingOuter(lean > 0),
    rightOuter,
    strength: 1,
  }];
  if (readSide) {
    shadows.push({
      left: readSide.x,
      right: readSide.x + readSide.width,
      leftOuter: NO_OUTER,
      rightOuter: outerOf(right),
      strength: shown,
    });
  }

  // 指と隙間の位置を求めるのに使う、本のいまの形
  const fingerScene = {
    layout,
    moved: layout.spineX - base.spineX,
    first,
    end,
    leaves: moving,
    total,
    stacks,
    left,
    right,
    readShown: behind ? amount : 0,
    share,
    travel: fingerTravel(layout),
    pages: fingers,
    slide,
  };
  // ずらしが効ききっているときの倍率。止まっているときに広げる側は、'ahead' が左、'behind' が右
  const spreadFull = shift ? 1 + (feel.peekSpread - 1) * shift.amount : 1;
  const gaps = placeGaps({
    ...fingerScene,
    restWiden: { left: ahead ? spreadFull : 1, right: behind ? spreadFull : 1 },
    bands,
  });

  /**
   * 厚みに隙間を入れる。
   * @param {PoseSide} pose 片側の厚み
   * @param {import('./stackView.js').StackGap[]} list 隙間
   * @returns {PoseSide} 隙間を入れた厚み
   */
  const gapped = (pose, list) => ({ ...pose, stack: { ...pose.stack, gaps: list } });

  /**
   * 浮いている紙の束の、表と裏のページと、角の見え方を求める。
   * @param {number} from 束の最初の紙の番号
   * @param {number} to 束の最後の紙の次の番号
   * @returns {Pick<PoseLeaf, 'faces' | 'corners'>} 表と裏
   */
  const bundle = (from, to) => {
    const faces = bundleFaces(mode, pageCount, from, to);
    return {
      faces,
      corners: { front: cornerOf(faces.front, from), back: cornerOf(faces.back, to - 1) },
    };
  };

  let leaves = moving.map((item, i) => ({
    first: item.first,
    progress: item.turn.progress,
    speed: item.turn.speed,
    sheets: Math.max(1, item.count),
    rigid: board !== null,
    ...bundle(item.first, item.end),
    backed: board !== null || item.count >= 2,
    stack: { ...bands[i], gaps: gaps.bands[i] },
    exit,
    over,
  }));
  // 紙が立っているほど上に描く（同じなら紙の番号の順）。左の側では番号の小さい紙、右の側では大きい紙が上になる
  leaves.sort((a, b) => Math.abs(b.progress - 0.5) - Math.abs(a.progress - 0.5) || a.first - b.first);
  if (peeked) {
    // 速さは 0（たわませない）。覗く紙の厚みは左右の厚みに残したままなので、帯は持たない
    leaves = [{
      first: peeked.first,
      progress: peeked.progress,
      speed: 0,
      sheets: peeked.end - peeked.first,
      rigid: false,
      ...bundle(peeked.first, peeked.end),
      backed: peeked.end - peeked.first >= 2,
      stack: shape(0, 1),
      exit,
      over,
    }];
  }

  // 指の位置は止まっているときのままにし、浮かせた紙の表に乗る指（on）だけを、その紙の first で決める
  const placed = placeFingers(fingerScene);
  const shownFingers = peeked
    ? placed.map((finger) => ({
      ...finger,
      on: turnedSheets(mode, finger.page) === peeked.first ? peeked.first : null,
    }))
    : placed;

  return {
    layout,
    places,
    left: gapped(left, gaps.left),
    right: right && gapped(right, gaps.right),
    readSide,
    shadows,
    leaves,
    fingers: shownFingers,
    entryX: head || closed ? null : openFingerX(layout),
  };
}

/**
 * めくり終えるまでに、綴じ目が指と逆向きへ動く幅を求める（同じ向きに動くなら負）。状態は変えない。
 * 指はめくる向きに動くので、進むときは綴じ目が左へ、戻るときは右へ動く幅が正になる。
 * ずらしが戻る分も、板をめくって本が動く分も、ここだけで求める。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book は null でないこと。leaves は使わない
 *   （めくる前の、止まっているときの位置から数える）
 * @param {Readonly<import('../book/pageTurn.js').TurnPlan>} plan これからめくる紙
 * @returns {number} 動く幅（CSS ピクセル）
 */
export function spineDrift(scene, plan) {
  const { direction } = plan;
  const progress = direction > 0 ? 1 : 0;
  const now = bookPose({ ...scene, leaves: [] }).layout.spineX;
  const done = bookPose({ ...scene, leaves: [{ ...plan, progress, speed: 0 }] }).layout.spineX;
  return direction * (now - done);
}

/**
 * 片面で本をずらすときに、動かす幅を求める。状態は変えない。
 * 見せる側の厚み（'ahead' は残り、'behind' は読み終えた側）を feel.peekSpread 倍に広げた幅と、
 * feel.edgeGrab の広いほうが、画面の端から feel.peekMargin（mm）離れて収まる幅。
 * いま読んでいるページの、寝ている紙で求めるので、紙が動いていない状態で尋ねる。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book は null でないこと。layout はずらす前の配置
 * @param {import('./bookShift.js').ShiftSide} side ずらす向き
 * @returns {number} 動かす幅（CSS ピクセル。向きによらず 0 以上）
 */
export function peekDistance({ layout, book }, side) {
  const { mode, scale } = layout;
  const { pageCount } = book;
  const turned = book.turned(mode);
  const { stacks } = openSheets(mode, pageCount, turned, turned);
  const sheets = side === 'ahead' ? stacks.left : stacks.right;
  const { thickness } = stackLines(layout, sheets, totalSheets(mode, pageCount), feel.peekSpread);
  return peekOffset(layout, side, Math.max(thickness, feel.edgeGrab), feel.peekMargin * scale);
}
