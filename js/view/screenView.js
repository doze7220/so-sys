/**
 * @file 画面全体（机、本の下の影、本の厚み、各ページ、途中の文の出方と巻末の一言、ページの角、選択肢の薄い線、
 * 指しおりの指、浮かんだアイテム、相手のメモ、ダイスと計算の字、浮いている紙、キャラシート、取られて動くアイテム、つままれた・転がるダイス、説明のメモ、折り目の一覧）を1枚のキャンバスに組み立てて描く。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { bookPose } from './bookPose.js';
import { charSheetDrop, charSheetPlace } from './charSheetPlace.js';
import { createCharSheetView } from './charSheetView.js';
import { drawChoiceMark } from './choiceMarkView.js';
import { cornerAnchor, cornerSize } from './cornerPlace.js';
import { drawCorner } from './cornerView.js';
import { createDeskView } from './deskView.js';
import { drawDice } from './diceView.js';
import { drawRisingEpilogue } from './epilogueView.js';
import { createFingerView } from './fingerView.js';
import { drawFoeMemo } from './foeMemoView.js';
import { drawFoldList } from './foldListView.js';
import { drawFoldNote } from './foldNoteView.js';
import { createImagePicker } from './imagePicker.js';
import { drawLeaf } from './leafView.js';
import { drawStack } from './stackView.js';
import { createTextFadeView } from './textFadeView.js';
import { textFrame } from './textPlace.js';
import { createThingView } from './thingView.js';
import { placedTrial } from './trialPlace.js';
import { drawTrial } from './trialView.js';

/** 本の下の影の色 */
const SHADOW_COLOR = 'rgba(20,8,2,.65)';

/** 本の下の影のぼかし（CSS ピクセル） */
const SHADOW_BLUR = 34;

/** 本の下の影を下へずらす量（CSS ピクセル） */
const SHADOW_OFFSET_Y = 14;

/**
 * キャンバスの画素数と表示の大きさを配置に合わせる。
 * 画素数を変えるとキャンバスが消えるため、同じ描画の中で続けて描くこと。
 * 表示の拡縮でぼやけないように、表示の大きさは画素数を dpr で割った値にする。
 * @param {HTMLCanvasElement} canvas 画面のキャンバス
 * @param {import('./layout.js').Layout} layout 配置
 * @returns {void}
 */
function fitCanvas(canvas, { width, height, dpr }) {
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  canvas.style.width = `${pixelWidth / dpr}px`;
  canvas.style.height = `${pixelHeight / dpr}px`;
}

/**
 * 机へ落ちる影を1つ描く。塗った面はあとで厚みとページが覆う。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {Pick<import('./layout.js').Layout, 'slots' | 'dpr' | 'pageHeight'>} layout 配置のうち、影に使う項目
 * @param {import('./bookPose.js').PoseShadow} shadow 影の範囲と濃さ
 * @returns {void}
 */
function drawBookShadow(ctx, { slots, dpr, pageHeight }, shadow) {
  const { left, right, leftOuter, rightOuter, strength } = shadow;
  const top = slots[0].y;
  const bottom = top + pageHeight;

  ctx.save();
  ctx.globalAlpha = strength;
  // 影のぼかしとずれは座標の変換が掛からないため、dpr を掛けて画素で指定する
  ctx.shadowColor = SHADOW_COLOR;
  ctx.shadowBlur = SHADOW_BLUR * dpr;
  ctx.shadowOffsetY = SHADOW_OFFSET_Y * dpr;
  ctx.fillStyle = '#35160f';
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right + rightOuter.offset, top + rightOuter.inset);
  ctx.lineTo(right + rightOuter.offset, bottom - rightOuter.inset);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.lineTo(left - leftOuter.offset, bottom - leftOuter.inset);
  ctx.lineTo(left - leftOuter.offset, top + leftOuter.inset);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 画面に描くもの。
 * @typedef {object} Scene
 * @property {import('./layout.js').Layout} layout 配置
 * @property {import('../book/bookState.js').BookState | null} book 本の状態（読むだけ）。null は読み込み中
 * @property {ReadonlyArray<Readonly<import('../book/pageTurn.js').ActiveTurn>>} leaves 浮いている紙
 *   （PageTurn の leaves。紙の番号の小さい順。めくっていなければ空。本がなければ空）
 * @property {Readonly<import('./bookShift.js').ActiveShift> | null} shift 本を横へずらしている状態
 *   （ずらしていなければ null。片面のときだけ持つ）
 * @property {Readonly<import('./fingerSlide.js').ActiveSlide> | null} slide 出し入れしている指（していなければ null）
 * @property {Readonly<import('./fingerPeek.js').ActivePeek> | null} peek 覗いている指（覗いていなければ null）
 * @property {ReadonlyArray<number>} fingers 指を挟んだページの番号（本がなければ空の並び）
 * @property {import('../book/bookFolds.js').BookFolds | null} folds 折り目とシワの状態（読むだけ。本がなければ null）
 * @property {Readonly<import('./cornerMotion.js').ActiveCorner> | null} corner 動いている途中の角（なければ null）
 * @property {Readonly<import('./choiceMark.js').ActiveMark> | null} mark 薄い線を出している選択肢（なければ null）
 * @property {Readonly<import('./foldList.js').ActiveList> | null} list 折り目の一覧（なければ null）
 * @property {Readonly<import('./foldNote.js').ActiveNote> | null} note 説明のメモ（なければ null）
 * @property {{ chars: number, lines: number }} grid 字数・行数
 * @property {boolean} fontLoaded 本の書体を読み終えていれば true
 * @property {boolean} nameFontLoaded 名前の書体を読み終えていれば true
 * @property {boolean} writing 名前を書いている間は true
 * @property {string | null} [epilogue] 画像に入れる巻末の一言の種類（EpilogueFade の shown）。
 *   省くか null なら、巻末のページは白い。ScreenView の draw と prepare には、同じ値を渡す（片方にだけ渡すと、
 *   描くたびに巻末のページの画像を捨てて作り直すことになる）
 * @property {Readonly<import('./epilogueFade.js').RisingEpilogue> | null} [rising] 浮かび上がる途中の巻末の一言
 *   （EpilogueFade の rising）。省くか null なら、何も重ねない。画像には入らないので、prepare は使わない
 * @property {string} [textFace] いま開いているページの姿（itemFace.js の FACE の値）。省くと READ（薄い絵と文）。
 *   片面の、絵のある項目のページだけに効く
 * @property {(id: string) => boolean} [seen] その項目の文を表示したことがあるかを答える。省くと、どれもある
 * @property {boolean} [textShown] いま開いているページの文が出きっていれば true（TextFade の textShown）。
 *   false の間は、選択肢に触れられない。省くと true
 * @property {Readonly<import('./textFade.js').TextMotion> | null} [textMotion] 動いている途中の文の出方
 *   （TextFade の motion）。省くか null なら、途中ではない
 * @property {Readonly<import('../book/pageTurn.js').TurnPlan> | null} plan これから引き始めるかもしれない紙（なければ null）。
 *   画像を先に作るためと、描く画像の細かさの判断に使う。続けてめくれている間は、その計画（PageTurn の riffling）を
 *   入れる。いま読んでいるページと layout の mode で作ったものだけを渡す
 * @property {Readonly<import('./charSheetView.js').CharSheetScene> | null} [charSheet] キャラシート。省くか null なら、
 *   描かない（シートがないか、すっかり隠れている）
 * @property {Readonly<{ id: string, taken: ReadonlyArray<string>, amount: number, lift: number }> | null} [things]
 *   浮かんでいるアイテム。id は開いている項目、taken はその項目で取ったアイテムの名前、amount は浮かび上がった
 *   度合い（0〜1）、lift は紙からの高さ（mm）。省くか null なら、浮かんでいない
 * @property {ReadonlyArray<Readonly<import('./thingFlight.js').ActiveFlight>>} [flights] 取られてシートへ動く途中の
 *   アイテム（ThingFlight の flights）。省くか空なら、描かない
 * @property {Readonly<{ id: string, view: import('../book/trials.js').TrialView,
 *   dice: Readonly<import('./diceMotion.js').ActiveDice> | null, statCount: number,
 *   foeWriting: Readonly<import('./charSheetWriting.js').ActiveCharSheetWriting> }> | null} [trial] 開いている
 *   判定か戦闘の項目。id は項目、view は trials.of の値、dice はダイスの様子、statCount はシートの数字の欄の数、
 *   foeWriting は相手のメモの数字の書く動き。省くか null なら、ダイスも計算の字も相手のメモもない
 */

/**
 * 画面全体の描画を作る。
 * 描画の中では本の状態を読むだけで、状態を変える口（goTo など）は呼ばない。
 * @param {HTMLCanvasElement} canvas 画面のキャンバス
 * @returns {{
 *   draw: (scene: Scene) => boolean,
 *   prepare: (scene: Scene,
 *     upcoming?: ReadonlyArray<Readonly<import('../book/pageTurn.js').TurnPlan>>) => boolean,
 *   pictureReady: (scene: Scene) => boolean
 * }} draw は画面全体を描き直す（描き残しがあれば true）。prepare は、文の出方の透明な層を作るか、次に使う
 *   ページの画像の仕事を、1つ進める。pictureReady はいま開いているページの絵の姿の画像があるかを答える
 */
export function createScreenView(canvas) {
  const ctx = canvas.getContext('2d');
  const desk = createDeskView();
  const picker = createImagePicker();
  const fingerView = createFingerView();
  const textFadeView = createTextFadeView();
  const charSheetView = createCharSheetView();
  const thingView = createThingView();

  /**
   * 取られて動く途中のアイテムを描く。届く所は毎コマ求めるので、シートが動いていても届く。
   * @param {Scene} scene 描くもの
   * @returns {void}
   */
  function drawThingFlights({ layout, grid, charSheet, flights }) {
    if (!flights || flights.length === 0) return;
    let to = null;
    if (charSheet) {
      const { statCount, amount, rise, lay } = charSheet;
      to = charSheetDrop(charSheetPlace(layout, { grid, statCount, amount, rise, lay }), amount);
    }
    thingView.drawFlights(ctx, { layout, flights, to });
  }

  /**
   * 指を描く。指の位置は CSS ピクセルなので、その座標にして描き、ctx の状態は元に戻す。
   * @param {import('./bookPose.js').PoseFinger[]} fingers 指
   * @param {number | null} on 描く指が乗っている紙の first（どの紙にも乗っていない指を描くときは null）
   * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
   * @returns {void}
   */
  function drawFingers(fingers, on, dpr) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const finger of fingers) {
      if (finger.on === on) fingerView.draw(ctx, finger, dpr);
    }
    ctx.restore();
  }

  /**
   * 下に寝ている面の角を描く。面の画像を置いたあとに、画素の座標で呼ぶ。
   * @param {import('./bookPose.js').PosePlace[]} places 下に寝ている面
   * @param {import('./layout.js').Layout} layout 本を描く配置
   * @returns {void}
   */
  function drawPlaceCorners(places, layout) {
    const { dpr } = layout;
    const size = cornerSize(layout) * dpr;
    for (const { slot, corner } of places) {
      if (!corner) continue;
      const anchor = cornerAnchor(slot);
      // ページの画像の端と画素がずれないように、画像を置く位置を丸めてから、面の中の位置を足す
      const x = Math.round(slot.x * dpr) + Math.round((anchor.x - slot.x) * dpr);
      const y = Math.round(anchor.y * dpr);
      drawCorner(ctx, corner, (d, v) => [x + anchor.inward * d, y + v], size);
    }
  }

  /**
   * ダイスと、置かれているときのそばの字と丸を描く。つままれている・転がるダイスは、シートより手前に描くので、
   * 呼ぶ側が over を分けて2回呼ぶ。ダイスの項目が、知らされた項目と違う間（次のコマで置き直すまで）は描かない。
   * 指の位置と同じ CSS ピクセルの座標にして描き、ctx の状態は元に戻す。
   * @param {Scene} scene 描くもの。book は null でないこと
   * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
   * @param {boolean} over シートより手前に描く回なら true（つままれている・転がるダイスだけを描く）
   * @returns {void}
   */
  function drawTrialThings(scene, pose, over) {
    const { trial, textShown = true } = scene;
    if (!trial?.dice || trial.dice.id !== trial.id) return;
    const { phase, thrown, outcome } = trial.dice;
    if ((phase === 'held' || phase === 'rolling') !== over) return;
    const place = placedTrial(scene, pose);
    if (!place) return;
    const { dpr } = pose.layout;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // ひとことは、まだ振っていないときだけ。振ったあとで結果がなければ、目だけを見せる
    if (!over && (outcome || !thrown)) {
      drawTrial(ctx, { place, motion: trial.dice, page: place.page, textShown });
    }
    drawDice(ctx, { place, motion: trial.dice, kind: trial.view.kind });
    ctx.restore();
  }

  /**
   * 戦闘の項目の相手のメモを描く。本に差し込む形（tucked）はページより先に、ほかは置かれているダイスと同じ所で
   * 描くので、呼ぶ側が tucked を分けて2回呼ぶ。濃さは、ダイスの現れた度合い。ctx の状態は元に戻す。
   * @param {Scene} scene 描くもの。book は null でないこと
   * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
   * @param {boolean} tucked 本に差し込む形を描く回なら true
   * @returns {void}
   */
  function drawTrialMemo(scene, pose, tucked) {
    const { trial } = scene;
    if (!trial?.dice || trial.dice.id !== trial.id) return;
    const memo = placedTrial(scene, pose)?.memo;
    if (!memo || memo.tucked !== tucked) return;
    const { dpr } = pose.layout;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFoeMemo(ctx, { memo, view: trial.view, writing: trial.foeWriting, rise: trial.dice.rise, dpr });
    ctx.restore();
  }

  /**
   * 選択肢の薄い線を描く。紙が浮いている間と、線のページが下に寝ている面にないとき
   * （読み終えた側の面を含む）は描かない。
   * @param {Scene} scene 描くもの。book は null でないこと
   * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
   * @returns {void}
   */
  function drawMark({ book, mark, grid }, { layout, places, leaves, readSide }) {
    if (!mark || leaves.length > 0) return;
    const place = places.find(({ slot, page }) => slot !== readSide && page === mark.page);
    if (!place) return;
    drawChoiceMark(ctx, {
      frame: textFrame(place.slot, layout.scale, grid),
      page: book.pageAt(mark.page),
      index: mark.index,
      dpr: layout.dpr,
    });
  }

  /**
   * 浮かび上がる途中の巻末の一言を、巻末のページの画像の上に重ねる。面の画像を置いたあと、角より前に呼ぶ
   * （折れた角が字を隠す順を、一言の入った画像のときと同じにする）。紙が浮いている間と、
   * 巻末のページが下に寝ている面にないとき（読み終えた側の面を含む）は描かない。
   * @param {Scene} scene 描くもの。book は null でないこと
   * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
   * @returns {void}
   */
  function drawEpilogue({ book, rising, grid }, { layout, places, leaves, readSide }) {
    if (!rising || leaves.length > 0) return;
    for (const { slot, page: number } of places) {
      if (slot === readSide || number === null) continue;
      const page = book.pageAt(number);
      const rows = page.type === PAGE_KIND.EPILOGUE ? page.epilogue[rising.kind] : undefined;
      if (!rows) continue;
      drawRisingEpilogue(ctx, {
        slot,
        scale: layout.scale,
        dpr: layout.dpr,
        rows,
        grid,
        amount: rising.amount,
      });
    }
  }

  /**
   * 文の出方の途中を、開いているページの画像の上に重ねる。面の画像を置いたあと、角より前に呼ぶ。
   * 重ねる面と画像は imagePicker が決める（紙が浮いている間などは null）。
   * @param {Scene} scene 描くもの。book は null でないこと
   * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
   * @param {{ at: number, image: HTMLCanvasElement } | null} over 重ねる画像と、重ねる面
   * @returns {void}
   */
  function drawTextMotion({ book, textMotion, grid, fontLoaded }, { layout, places }, over) {
    if (!over) return;
    const { slot, page: number } = places[over.at];
    textFadeView.draw(ctx, {
      book, number, slot, layout, grid, fontLoaded, motion: textMotion, image: over.image,
    });
  }

  return {
    /**
     * 画面全体を描き直す。キャンバスの大きさも配置に合わせる。
     * ページは、画像を画素の整数の位置へ、ページの画素数の幅と高さで置く（細かい絵は等倍になり、小さい絵は広がる）。
     * 描く順は、机、本の下の影、本に差し込む形の相手のメモ、厚み、下に見えているページと読み終えた側の紙、途中の文の出方、
     * 浮かび上がる途中の巻末の一言、それらの角、選択肢の薄い線、寝ている紙に挟んだ指、浮かんでいるアイテム、
     * 差し込まない形の相手のメモ、置かれているダイスと計算の字（相手のメモとダイスは、紙が浮いている間は描かない）、浮いている紙（BookPose の leaves の順に、紙ごとの影、紙、その紙の表に乗っている指）、
     * キャラシート、取られて動く途中のアイテム、つままれている・転がるダイス、説明のメモ、折り目の一覧。
     * @param {Scene} scene 描くもの。book が null のときは机だけを描く
     * @returns {boolean} 作りきれない画像か、絵の加工を待つ画像を、小さい絵か代わりの姿か無地で代えたら true
     *   （次のコマで描き直す。姿が HEADING のページの絵を待つ間も true）
     */
    draw(scene) {
      const { layout, book } = scene;
      fitCanvas(canvas, layout);
      ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
      desk.draw(ctx, layout);
      if (!book) return false;

      // 本の位置と枚数は bookPose が求める。ここでは描くだけにする
      const pose = bookPose(scene);
      const { places, left, right, shadows, leaves } = pose;
      const { dpr, slots, pageHeight, spineX } = pose.layout;

      for (const shadow of shadows) drawBookShadow(ctx, pose.layout, shadow);
      // 端が厚みとページの下に隠れるように、先に描く
      if (leaves.length === 0) drawTrialMemo(scene, pose, true);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const side = {
        top: Math.round(slots[0].y * dpr),
        height: Math.round(pageHeight * dpr),
        dpr,
      };
      drawStack(ctx, left.stack, { ...side, edge: Math.round(left.edge * dpr), direction: -1 });
      if (right) {
        drawStack(ctx, right.stack, { ...side, edge: Math.round(right.edge * dpr), direction: 1 });
      }
      const taken = picker.take(scene, places, leaves);
      // ページの画素数。細かい絵の画素数と同じになる
      const pagePixels = {
        width: Math.max(1, Math.round(pose.layout.pageWidth * dpr)),
        height: Math.max(1, Math.round(pageHeight * dpr)),
      };
      places.forEach(({ slot: { x, y } }, i) => {
        ctx.drawImage(
          taken.places[i],
          Math.round(x * dpr),
          Math.round(y * dpr),
          pagePixels.width,
          pagePixels.height,
        );
      });
      drawTextMotion(scene, pose, taken.over);
      drawEpilogue(scene, pose);
      drawPlaceCorners(places, pose.layout);
      drawMark(scene, pose);
      drawFingers(pose.fingers, null, dpr);
      if (leaves.length === 0) {
        thingView.drawFloating(ctx, scene, pose);
        drawTrialMemo(scene, pose, false);
        drawTrialThings(scene, pose, false);
      }
      const spine = Math.round(spineX * dpr);
      leaves.forEach((leaf, i) => {
        const [front, back] = taken.leaves[i];
        drawLeaf(ctx, {
          progress: leaf.progress,
          speed: leaf.speed,
          sheets: leaf.sheets,
          rigid: leaf.rigid,
          stack: leaf.stack,
          dpr,
          front,
          back,
          ...pagePixels,
          corners: leaf.corners,
          backed: leaf.backed,
          cornerSize: cornerSize(pose.layout) * dpr,
          spine,
          top: side.top,
          over: leaf.over && {
            left: Math.round(leaf.over.left * dpr),
            right: Math.round(leaf.over.right * dpr),
          },
          // 位置にしてから画素に丸める（画面の右の端まで出すときに、画素がずれないように）
          exit: Math.round((spineX + leaf.exit) * dpr) - spine,
        });
        drawFingers(pose.fingers, leaf.first, dpr);
      });
      ctx.restore();
      // シート、動くアイテム、メモ、一覧は本の上に出るので、最後に、この順に描く。本のずらしに合わせないため、ずらす前の配置を渡す
      if (scene.charSheet) {
        charSheetView.draw(ctx, {
          layout,
          grid: scene.grid,
          sheet: scene.charSheet,
          fontLoaded: scene.fontLoaded,
          nameFontLoaded: scene.nameFontLoaded,
        });
      }
      // シートに届く所を見せるため、シートより手前に描く
      drawThingFlights(scene);
      // 指についてきて、シートの上も通る
      if (leaves.length === 0) drawTrialThings(scene, pose, true);
      if (scene.note) drawFoldNote(ctx, { layout, note: scene.note });
      if (scene.list) drawFoldList(ctx, { layout, list: scene.list, pageCount: book.pageCount });
      return taken.lacking;
    },

    /**
     * 次に使う画像のための仕事（文の出方の透明な層、ページの画像1枚、絵の加工の一部のどれか）を1つだけ進める
     * （ページの画像を何をどの順で作るかは imagePicker）。
     * 画面には描かない。本がないときと、めくっている間は、何もしない。
     * @param {Scene} scene 描くもの
     * @param {ReadonlyArray<Readonly<import('../book/pageTurn.js').TurnPlan>>} [upcoming]
     *   これから選ばれるかもしれない計画の並び（小さい絵を先に作るためだけに使う）
     * @returns {boolean} 仕事をしたら true、することがなければ false
     */
    prepare(scene, upcoming = []) {
      return textFadeView.prepare(scene) || picker.prepare(scene, upcoming);
    },

    /**
     * 片面で、いま開いているページの、絵の姿の画像があるかを答える（imagePicker の pictureReady）。画像は作らない。
     * @param {Scene} scene 描くもの
     * @returns {boolean} 画像があれば true
     */
    pictureReady(scene) {
      return picker.pictureReady(scene);
    },
  };
}
