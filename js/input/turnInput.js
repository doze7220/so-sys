/**
 * @file 指とマウスの操作を受け取り、紙をめくる操作と本をずらす操作に訳し、ほかの操作（指しおり、ダイス、角、選択肢、覆われた選択肢でシートを揺らす、アイテムを取る、折り目の一覧、説明のメモ、キャラクターシート、名前を書く、文を消す・出す）は、それぞれの担当のファイルに任せる。
 */

import { feel } from '../core/feel.js';
import { hitBook } from '../view/bookHit.js';
import { peekDistance, spineDrift } from '../view/bookPose.js';
import { gripLength, pullPath, pullProgress, pullRatio, releaseSpeed, releaseTurns } from './pullMath.js';

/** @typedef {import('../book/pageTurn.js').PageTurn} PageTurn */
/** @typedef {import('../book/pageTurn.js').TurnPlan} TurnPlan */
/** @typedef {import('../view/bookHit.js').BookHit} BookHit */
/** @typedef {import('../view/bookShift.js').BookShift} BookShift */
/** @typedef {import('../view/layout.js').Layout} Layout */
/** @typedef {import('../view/screenView.js').Scene} Scene */
/** @typedef {import('./charSheetInput.js').CharSheetInput} CharSheetInput */
/** @typedef {import('./choiceInput.js').ChoiceGrip} ChoiceGrip */
/** @typedef {import('./choiceInput.js').ChoiceInput} ChoiceInput */
/** @typedef {import('./cornerInput.js').CornerGrip} CornerGrip */
/** @typedef {import('./cornerInput.js').CornerInput} CornerInput */
/** @typedef {import('./diceInput.js').DiceInput} DiceInput */
/** @typedef {import('./fingerInput.js').FingerGrip} FingerGrip */
/** @typedef {import('./fingerInput.js').FingerInput} FingerInput */
/** @typedef {import('./foldListInput.js').FoldListInput} FoldListInput */
/** @typedef {import('./foldNoteInput.js').FoldNoteInput} FoldNoteInput */
/** @typedef {import('./nameInput.js').NameInput} NameInput */
/** @typedef {import('./textInput.js').TextInput} TextInput */
/** @typedef {import('./thingInput.js').ThingGrip} ThingGrip */
/** @typedef {import('./thingInput.js').ThingInput} ThingInput */

/**
 * 引いている紙と、引き具合を求めるための値。
 * @typedef {object} Pull
 * @property {PageTurn} turn 引いている紙を持つめくりの状態
 * @property {import('./pullMath.js').PullPath} path 紙の通り道
 * @property {number} direction 進むとき +1、戻るとき -1
 * @property {number} grip gripLength の値（px）
 */

/**
 * いま使っている指（マウスを含む）。離すまで持つ。
 * @typedef {object} Finger
 * @property {number} id pointerId
 * @property {boolean} ignored 離すまで無視するなら true（無視する指は、タップにもしない）
 * @property {Layout} layout 触れたときの配置
 * @property {BookHit | null} hit 触れた所にあるもの（本がなければ null）
 * @property {boolean} shifted 触れたときに本をずらしていたら true
 * @property {boolean} revealed 触れたことで項目の文が出たなら true（この指では、文を消さない）
 * @property {boolean} moving 触れる前に紙がめくれていたか、本がずれていたら true（動きを終わらせる前の値。
 *   true の指では、名前を書き始めず、選択肢も選ばず、アイテムも取らない）
 * @property {Readonly<TurnPlan> | null} plan 厚みをつかんで決めた、まだ引き始めていない紙。
 *   触れたときに1回だけ決め、引き始めたとき、指を離したとき、指を無視させたときに null にする
 * @property {number} x0 触れた所の横の位置（px）
 * @property {number} y0 触れた所の縦の位置（px）
 * @property {Array<{ time: number, x: number }>} points 指が通った点（時刻はイベントの timeStamp）
 * @property {Pull | null} pull 引き始めるまでは null
 * @property {FingerGrip | null} grip 指しおり、ダイス、折り目の一覧、説明のメモ、キャラクターシート、文を消す・出す操作を
 *   任せているときの口（ほかは null）
 * @property {CornerGrip | null} corner 角の操作を任せているときの口（ほかは null）
 * @property {ChoiceGrip | ThingGrip | null} aim 離したときに決まる操作（選択肢、覆われた選択肢のシート揺らし、
 *   アイテムを取る）を任せているときの口（ほかは null）
 */

/**
 * キャンバスの上の指とマウスで、紙をめくれるようにし、片面では本をずらせるようにする。
 * ページを引くと1枚、本の厚みを引くと、つかんだ所までの紙がまとめてめくれる。
 * タップ（feel.dragStart を超えて動かず、打ち切りも cancel もされずに離す）では、次のようにする。
 * - ずらしていないとき（片面だけ）：めくる紙のある左の厚みは残りを見る側へ、ページの右のふちは、
 *   読み終えた紙があれば読み終えた側を見る側へ、本をずらす。
 * - ずらしているとき：めくる紙のある厚みのほかをタップすると、元の位置へ戻す。
 * ずらしている間は、ページを引いてもめくれない（厚みは引ける）。
 * 閉じた本では、表紙と裏表紙を引いて開ける。厚みを引く操作と、タップは効かない。
 * ページの角（BookHit.corner）に触れたときは、角の操作を cornerInput.js に任せ、タップにはしない。
 * feel.dragStart を超えて動いたら角の操作をやめて、ほかの所と同じドラッグにする（やめられないと
 * 返ったら、離すまで無視する）。
 * 選択肢（BookHit.choice）に触れたときは、選択肢の操作を choiceInput.js に任せ、タップにはしない。
 * feel.dragStart を超えて動いたら選ぶのをやめて、ほかの所と同じドラッグにする。ただし、紙か本が動いている間に
 * 触れた指では、選択肢を選ばず、線も出さない。指を置いていないマウスの動きと、キャンバスの外へ出たことも、
 * choiceInput.js に渡す。
 * キャラクターシートに覆われた選択肢の、見えている所（BookHit.covered）に触れたときは、選択肢と同じ条件で、
 * charSheetInput.js の holdCovered に任せる（短いタップでシートが揺れる。動かせば、ほかの所と同じドラッグになる）。
 * 浮かぶアイテム（BookHit.thing）に触れたときは、取る操作を thingInput.js に任せ、選択肢と同じく扱う
 * （タップにはしないので、文を消していれば消えたまま。feel.dragStart を超えて動いたら取るのをやめて、
 * ほかの所と同じドラッグにする。紙か本が動いている間に触れた指と、触れたことで文が出た指では、取らない）。
 * ダイス（BookHit.dice）に触れたときは、diceInput.js に任せ、指しおりと同じく、離すまでその指では紙も本のずらしも
 * 動かさない。ただし、紙か本が動いている間に触れた指と、触れたことで文が出た指では、つままない。
 * 相手のメモ（BookHit.foeMemo）のタップは、何もしない。ドラッグは、ほかのページの上と同じ。
 * 指しおりの操作は fingerInput.js に任せ、離すまでその指では紙も本のずらしも動かさない。
 * - 挟んである指に触れたとき（折り目の一覧と説明のメモの次に優先する）。ただし、本をずらしている間は任せない
 *   （タップは本を元の位置へ戻すだけで、ドラッグは無視する）。
 * - 指を挟み始められる所（BookHit.entry）から、上へ（縦が横より大きく）ドラッグしたとき。
 *   ドラッグとみなしたときに1回だけ決め、途中で変えない。挟み始めないときは、離すまで無視する。
 * ほかの、縦が横より大きいドラッグは、文を消す・出す操作として textInput.js に任せ、離すまでその指では紙も
 * 本のずらしも動かさない。任せられない所（textInput.js が決める）なら、離すまで無視する。これも、ドラッグと
 * みなしたときに1回だけ決める。
 * 文が出ていないページの短いタップは、textInput.js が文を出し、そのタップではほかのことをしない
 * （本をずらしている間のタップは、本を元の位置へ戻すだけにする）。
 * 上へ払って文を消したページのタップが、これに当たる。開いた項目の文が出きる前（絵だけを見せている間と、
 * 浮かび上がる途中）のタップは当たらない。触れた時点で revealText が文を出し、そのタップで
 * 右のふちの本のずらしなど、ほかのことも起きる。
 * 折り目の一覧が開いている間に触れたとき（BookHit.kind が 'list'）は、foldListInput.js に任せ、
 * 同じく、離すまでその指では紙も本のずらしも動かさない。
 * 説明のメモに触れたとき（BookHit.kind が 'note'）は、foldNoteInput.js に任せ、同じく、離すまでその指では
 * 紙も本のずらしも動かさない。このときは finishMotion を呼ばず、動いている紙や本はそのまま動き続ける。
 * キャラクターシートに触れたとき（BookHit.kind が 'charSheet'）は、charSheetInput.js に任せ、説明のメモと同じく
 * finishMotion を呼ばず、離すまでその指では紙も本のずらしも動かさない。動きを終わらせてから尋ね直した答えが
 * シートのときも、同じ操作に任せる。片面の右のふちや右の厚みに重なる所でも、ほかの操作には届かない。
 * 挟んである指、ダイス、ページの角、選択肢（覆われたものを含む）、浮かぶアイテム、折り目の一覧、説明のメモ、
 * キャラクターシートに触れている間は、端末のメニュー（contextmenu）を出さない。
 * 名前を書くのは nameInput.js に任せる。扉の名前の欄（BookHit.nameField）のタップで書き始める。ただし、
 * 紙か本が動いている間に触れた指では書き始めない。書いている間に触れた指は、書き終えるだけにして、
 * 離すまで無視する（紙や本の動きも終わらせない）。
 * 紙が続けてめくれている間と、名前を書き終えてめくれ始めるのを待っている間（nameInput.plan がある）に
 * 触れた指は、メモとシートのほかは、finishMotion で行き先のページを開くだけにして、離すまで無視する。
 * 指やマウスの左ボタンが触れるたびに、ほかの何よりも先に revealEpilogue を呼ぶ（説明のメモやシートに触れた指と、
 * 先に置いた指を離さないまま足した2本目の指を含む）。画面のどこに何で触れても、巻末の一言の全部の文字が
 * すぐ見えるようにするため。
 * 続けて、同じく何よりも先に revealText を呼ぶ。それで項目の文が出た指には、選択肢を持たせない
 * （見えていなかった選択肢を、そのまま選ばないため）。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {HTMLCanvasElement} options.canvas 操作を受けるキャンバス
 * @param {() => Scene} options.getScene いま画面に描いているものを返す
 * @param {() => PageTurn | null} options.getTurn いまの本のめくりの状態を返す（本がない間は null）
 * @param {() => void} options.requestDraw 描き直しを頼む（紙かページか本のずらしが変わったときだけ呼ぶ。
 *   指しおりの指が変わるときは fingerInput.js が、角が変わるときは cornerInput.js が、
 *   選択肢の線が変わるときと続けてめくり始めるときは choiceInput.js が、
 *   折り目の一覧が変わるときは cornerInput.js と foldListInput.js が、説明のメモが変わるときは
 *   foldNoteInput.js が、シートの出入りと数字が変わるときは charSheetInput.js が頼む）
 * @param {() => void} options.requestPrepare 描かずに画像の準備を頼む（getPlan の値が変わったときに呼ぶ。
 *   指しおりと折り目の一覧の操作の紙が変わったときも呼ぶ。引き始めたときは、描き直しが続くので呼ばない）
 * @param {BookShift} options.shift 本のずらしの状態（ここから開き閉じする）
 * @param {() => boolean} options.finishMotion 指が触れたときに、紙と本と指と角と折り目の一覧の動きをその場で終わらせる
 *   （何かを終わらせたら true）
 * @param {FingerInput} options.fingerInput 指しおりの操作
 * @param {CornerInput} options.cornerInput 角の操作
 * @param {DiceInput} options.diceInput ダイスの操作
 * @param {ChoiceInput} options.choiceInput 選択肢の操作
 * @param {ThingInput} options.thingInput アイテムを取る操作
 * @param {FoldListInput} options.foldListInput 折り目の一覧の操作
 * @param {FoldNoteInput} options.foldNoteInput 説明のメモの操作
 * @param {CharSheetInput} options.charSheetInput キャラクターシートの操作
 * @param {NameInput} options.nameInput 名前を書く操作
 * @param {TextInput} options.textInput 文を消す・出す操作
 * @param {() => void} options.revealEpilogue 間を置いている途中と、浮かび上がる途中の巻末の一言を、すぐ全部見せる
 * @param {() => boolean} options.revealText 開いている項目の、出きる前の文をすぐ見せる（出したら true。
 *   紙が動いている間は何もせず false）
 * @returns {{ cancel: () => void, getPlan: () => Readonly<TurnPlan> | null, isPressing: () => boolean }}
 *   cancel は、いまの指を離すまで無視する。画面の大きさが変わるときと、この操作のほかでページが動くときは、
 *   呼ぶ側が先に cancel を呼び、続けて文の出方の途中の段階を片付け（TextFade の settle）、PageTurn の finish と、
 *   見え方の状態（本のずらし、指の出し入れ、覗き、角の動き、選択肢の薄い線、折り目の一覧）の reset を呼び、
 *   巻末の一言を出きらせる（main.js の endTurn が呼ぶ EpilogueFade の finish。cancel は紙を動かさない）。
 *   getPlan は、指が持っている、まだ引き始めていない紙（指しおりの指のページまでの紙と、
 *   一覧の行の近くまでの紙を含む）を返す（選択肢の行き先の紙は choiceInput.js の plan が持つ）。
 *   isPressing は、指かマウスのボタンを置いていれば true を返す
 */
export function attachTurnInput({
  canvas, getScene, getTurn, requestDraw, requestPrepare, shift, finishMotion, fingerInput,
  cornerInput, diceInput, choiceInput, thingInput, foldListInput, foldNoteInput, charSheetInput, nameInput, textInput,
  revealEpilogue, revealText,
}) {
  /** @type {Finger | null} */
  let finger = null;

  /**
   * 指が持っている、まだ引き始めていない紙を捨てて、前後のページの画像の準備を頼み直す。
   * @param {Finger} active いまの指
   * @returns {void}
   */
  function discardPlan(active) {
    if (active.plan === null) return;
    active.plan = null;
    requestPrepare();
  }

  /**
   * 指しおりかダイスか一覧かメモかシートの操作の紙が、呼び出しの前と変わっていたら、画像の準備を頼み直す。
   * @param {FingerGrip} grip 指しおりかダイスか一覧かメモかシートの操作の口
   * @param {Readonly<TurnPlan> | null} before 呼び出しの前の grip.plan
   * @returns {void}
   */
  function prepareIfChanged(grip, before) {
    if (grip.plan !== before) requestPrepare();
  }

  /**
   * 指しおりかダイスか一覧かメモかシートの操作を打ち切る。
   * @param {FingerGrip} grip 指しおりかダイスか一覧かメモかシートの操作の口
   * @returns {void}
   */
  function cancelGrip(grip) {
    const { plan } = grip;
    grip.cancel();
    prepareIfChanged(grip, plan);
  }

  /**
   * 角の操作を任せていれば、やめる。
   * @param {Finger} active いまの指
   * @returns {boolean} そのままほかの操作に進んでよければ true（角の操作がないときも true）
   */
  function leaveCorner(active) {
    const { corner } = active;
    if (!corner) return true;
    active.corner = null;
    return corner.leave();
  }

  /**
   * 選択肢かアイテムの操作を任せていれば、選ぶ（取る）のをやめる。
   * @param {Finger} active いまの指
   * @returns {void}
   */
  function leaveAim(active) {
    active.aim?.leave();
    active.aim = null;
  }

  /**
   * 指を、離すまで無視する。
   * @param {Finger} active いまの指
   * @returns {void}
   */
  function ignore(active) {
    active.ignored = true;
    if (active.grip) cancelGrip(active.grip);
    active.grip = null;
    leaveCorner(active);
    leaveAim(active);
    discardPlan(active);
  }

  /**
   * ドラッグとみなす距離を超えた指で、紙を引き始める。引けないときは、その指を離すまで無視する。
   * @param {Finger} active いまの指
   * @param {number} dx 触れた所から横に動いた距離（px）
   * @param {number} dy 触れた所から縦に動いた距離（px）
   * @returns {void}
   */
  function startPull(active, dx, dy) {
    const { layout, x0, hit, shifted } = active;
    const { mode, pageWidth } = layout;
    const { spineX } = hit;
    const direction = dx > 0 ? 1 : -1;
    const fromStack = active.plan !== null;
    // 引けるのは、めくる紙のある厚みと、ずらしていないときのページ・表紙・裏表紙だけ
    const onFace = hit.kind === 'page' || hit.kind === 'cover';
    if (!fromStack && (!onFace || shifted)) {
      ignore(active);
      return;
    }
    // 厚みは、つかんだ紙が進む向きへだけ引ける。
    // 見開きのページは、左の紙は右へ（進む）、右の紙は左へ（戻る）だけ引ける
    let reversed = false;
    if (fromStack) {
      reversed = direction !== active.plan.direction;
    } else if (mode === 'spread') {
      reversed = direction !== (x0 < spineX ? 1 : -1);
    }
    const turn = getTurn();
    const vertical = Math.abs(dy) >= Math.abs(dx);
    let plan = null;
    if (!vertical && !reversed && turn) {
      plan = active.plan ?? turn.plan(mode, direction);
    }
    if (!plan || !turn.begin(plan)) {
      ignore(active);
      return;
    }
    active.plan = null;
    const rightShown = (fromStack && direction < 0) || plan.board === 'back' || plan.board === 'both';
    const path = pullPath({ mode, direction, rightShown });
    const drift = spineDrift(getScene(), plan);
    const grip = gripLength({ path, x: x0, spineX, pageWidth, drift });
    active.pull = { turn, path, direction, grip };
  }

  /**
   * ドラッグとみなす距離を超えた指を、何の操作にするかを1回だけ決める。指を挟み始められる所から
   * 上へ動いたら指を挟み、ほかの縦のドラッグは文を消す・出す操作にし、残りは紙を引く。
   * @param {Finger} active いまの指
   * @param {number} dx 触れた所から横に動いた距離（px）
   * @param {number} dy 触れた所から縦に動いた距離（px）
   * @returns {void}
   */
  function startDrag(active, dx, dy) {
    const { hit, x0, revealed } = active;
    if (Math.abs(dy) <= Math.abs(dx)) {
      startPull(active, dx, dy);
      return;
    }
    active.grip = hit.entry && dy < 0
      ? fingerInput.enter(getScene(), hit, x0)
      : textInput.enter(getScene(), hit, revealed);
    if (!active.grip) ignore(active);
  }

  /**
   * タップを、名前を書き始める操作か、文を出す操作か、本をずらす操作に訳す。何もしないタップもある。
   * @param {Finger} active タップした指（ignored でなく、引き始めていないもの）
   * @returns {void}
   */
  function tap(active) {
    const { layout: { mode }, hit, shifted, moving, plan } = active;
    if (hit.nameField && !moving) {
      nameInput.start(getScene(), hit);
      return;
    }
    // 相手のメモのタップは、何もしない（文を出すことも、本をずらすこともしない）
    if (hit.foeMemo) return;
    // plan があるのは、めくる紙のある厚みに触れた指
    if (shifted) {
      if (plan) return;
      shift.close();
    } else {
      if (mode !== 'single' || textInput.tap(getScene(), hit)) return;
      let side = null;
      if (plan) {
        side = 'ahead';
      } else if (hit.atSpine) {
        // 表紙を閉じる紙しかないときは、読み終えた側に見せるものがない
        const back = getTurn().plan(mode, -1);
        if (back && !back.board) side = 'behind';
      }
      if (!side) return;
      shift.open(side, peekDistance(getScene(), side));
    }
    requestDraw();
  }

  /**
   * 指を使い終える。引いていれば手を離して、紙を倒し始める。指しおり、一覧、メモ、シート、角、選択肢、アイテムの操作が
   * 残っていれば打ち切る。
   * @param {(pull: Pull) => boolean} decide 引いている紙を、めくり終わる側へ倒すなら true を返す
   * @returns {void}
   */
  function end(decide) {
    const { ignored, pull, grip } = finger;
    if (grip) cancelGrip(grip);
    leaveCorner(finger);
    leaveAim(finger);
    discardPlan(finger);
    finger = null;
    // 描き直しを頼まないと倒れる動きが進まず、紙が途中で止まる
    if (!ignored && pull && pull.turn.release(decide(pull))) requestDraw();
  }

  /**
   * いまの指のイベントかどうか。
   * @param {PointerEvent} event イベント
   * @returns {boolean} いまの指なら true
   */
  function isCurrent(event) {
    return finger !== null && finger.id === event.pointerId;
  }

  /**
   * 触れたポインタを、離すまで無視する指として使い始める。
   * @param {PointerEvent} event pointerdown のイベント
   * @returns {void}
   */
  function holdIgnored(event) {
    const { offsetX: x, offsetY: y } = event;
    canvas.setPointerCapture(event.pointerId);
    finger = {
      id: event.pointerId,
      ignored: true,
      layout: getScene().layout,
      hit: null,
      shifted: false,
      revealed: false,
      moving: false,
      plan: null,
      x0: x,
      y0: y,
      points: [{ time: event.timeStamp, x }],
      pull: null,
      grip: null,
      corner: null,
      aim: null,
    };
  }

  /**
   * ポインタを置いた。先に revealEpilogue と revealText を呼び、いまの指がなければ、この指を使い始め、触れた所にあるものを調べる。
   * @param {PointerEvent} event イベント
   * @returns {void}
   */
  function press(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // 使っている指があるときの2本目の指と、メモやシートに触れる指でも呼ぶので、ほかの判断より先に置く
    revealEpilogue();
    // 紙の動きを終わらせる前に呼ぶ。動いている途中の指では、着いた先の文を出さない
    const revealed = revealText();
    if (finger !== null) return;

    const { offsetX: x, offsetY: y } = event;
    // 名前を書いている間の指は、書き終えるだけにする
    if (nameInput.finish()) {
      holdIgnored(event);
      return;
    }
    // メモとシートは本の操作と関わらないので、先に調べて、どちらかなら紙や本の動きを終わらせない
    const first = getTurn() ? hitBook(getScene(), x, y) : null;
    const overBook = first?.kind === 'note' || first?.kind === 'charSheet';
    // 続けてめくれている途中と、名前のあとの待ちの指は、行き先を開くだけにする
    if (!overBook && (getTurn()?.riffling || nameInput.plan)) {
      if (finishMotion()) requestDraw();
      holdIgnored(event);
      return;
    }
    // 動きを終わらせたあとでは見分けられないので、先に覚える
    const moving = Boolean(getTurn()?.active) || getScene().shift !== null;
    // ほかは、紙と本が止まってからの位置で、何の上かを調べ直す
    if (!overBook && finishMotion()) requestDraw();
    canvas.setPointerCapture(event.pointerId);

    const scene = getScene();
    const { layout } = scene;
    const turn = getTurn();
    let hit = null;
    if (turn) hit = overBook ? first : hitBook(scene, x, y);
    // 狙いのずれは呼ぶたびに変わるので、厚みの上の紙は、ここで1回だけ決める。
    // 左の厚みは進む紙、右の厚みは戻る紙
    const plan = hit?.kind === 'stack'
      ? turn.plan(layout.mode, hit.side === 'left' ? 1 : -1, hit.grabbed)
      : null;
    const shifted = scene.shift !== null;
    const cornerPage = hit?.corner ?? null;
    const choice = revealed ? null : hit?.choice ?? null;
    const thing = revealed ? null : hit?.thing ?? null;
    let aim = null;
    if (!moving && choice !== null) aim = choiceInput.hold(scene, choice);
    else if (!moving && thing !== null) aim = thingInput.hold(thing, layout.scale);
    else if (!moving && !revealed && hit?.covered) aim = charSheetInput.holdCovered();
    let grip = null;
    if (hit?.kind === 'list') {
      grip = foldListInput.hold(scene, hit);
    } else if (hit?.kind === 'note') {
      grip = foldNoteInput.hold();
    } else if (hit?.kind === 'charSheet') {
      grip = charSheetInput.hold(scene, hit);
    } else if (hit?.kind === 'finger' && !shifted) {
      grip = fingerInput.hold(scene, hit);
    } else if (hit?.dice && !moving && !revealed) {
      grip = diceInput.hold(scene, x, y, event.timeStamp);
    }
    finger = {
      id: event.pointerId,
      ignored: hit === null,
      layout,
      hit,
      shifted,
      revealed,
      moving,
      plan,
      x0: x,
      y0: y,
      points: [{ time: event.timeStamp, x }],
      pull: null,
      grip,
      corner: cornerPage === null ? null : cornerInput.hold(scene, cornerPage),
      aim,
    };
    if (plan || finger.grip?.plan) requestPrepare();
  }

  /**
   * いまの指が動いた。ドラッグとみなしたら（角と選択肢とアイテムの操作はやめて）操作を決めて、紙か指しおりの指か一覧かシートかダイスを動かす（メモは動かさない）。
   * 指を置いていないマウスの動きは、選択肢の操作に渡す。
   * @param {PointerEvent} event イベント
   * @returns {void}
   */
  function moveFinger(event) {
    if (finger === null && event.pointerType === 'mouse') choiceInput.hover(event.offsetX, event.offsetY);
    if (!isCurrent(event) || finger.ignored) return;

    const x = event.offsetX;
    finger.points.push({ time: event.timeStamp, x });
    const dx = x - finger.x0;
    const dy = event.offsetY - finger.y0;
    if (!finger.pull && !finger.grip) {
      if (Math.hypot(dx, dy) <= feel.dragStart) return;
      leaveAim(finger);
      if (!leaveCorner(finger)) {
        ignore(finger);
        return;
      }
      startDrag(finger, dx, dy);
    }
    if (finger.grip) {
      const { plan } = finger.grip;
      finger.grip.drag(dx, dy, event.timeStamp);
      prepareIfChanged(finger.grip, plan);
      return;
    }
    if (!finger.pull) return;

    const { turn, path, direction, grip } = finger.pull;
    const ratio = pullRatio(path, direction * (x - finger.x0), grip);
    if (turn.pull(pullProgress(path, direction, ratio))) requestDraw();
  }

  /**
   * いまの指を離した。指しおり、ダイス、一覧、メモ、シート、角、選択肢、アイテムの操作かタップを行い、引いている紙を倒し始める。
   * マウスは、離した位置を選択肢の操作に渡す。
   * @param {PointerEvent} event イベント
   * @returns {void}
   */
  function lift(event) {
    if (!isCurrent(event)) return;

    const { points, x0, y0 } = finger;
    const moved = Math.hypot(event.offsetX - x0, event.offsetY - y0);
    const seconds = (event.timeStamp - points[0].time) / 1000;
    if (finger.grip) {
      const { plan } = finger.grip;
      finger.grip.release(event.offsetX - x0, event.offsetY - y0, seconds, event.timeStamp);
      prepareIfChanged(finger.grip, plan);
      finger.grip = null;
    } else if (finger.corner) {
      finger.corner.release(moved, seconds);
      finger.corner = null;
    } else if (finger.aim) {
      finger.aim.release(moved);
      finger.aim = null;
    } else if (!finger.ignored && !finger.pull && moved <= feel.dragStart) {
      tap(finger);
    }
    end(({ path, direction, grip }) => {
      /**
       * 指が通った点を、めくる向きに動いた距離に直す。
       * @param {{ time: number, x: number }} point 指が通った点
       * @returns {import('./pullMath.js').PullSample} 時刻と距離
       */
      const toSample = ({ time, x }) => ({ time, travel: direction * (x - x0) });
      const release = toSample({ time: event.timeStamp, x: event.offsetX });
      const speed = releaseSpeed(points.map(toSample), release);
      return releaseTurns(speed, pullRatio(path, release.travel, grip));
    });
    // 指を使い終えてから渡す（置いている間は、載せた線を出さないため）
    if (event.pointerType === 'mouse') choiceInput.hover(event.offsetX, event.offsetY);
  }

  /**
   * 指を離さずに操作が打ち切られたときは、引いている紙を元へ戻す。
   * @param {PointerEvent} event イベント
   * @returns {void}
   */
  function abort(event) {
    if (isCurrent(event)) end(() => false);
  }

  /**
   * マウスがキャンバスの外へ出たことを、選択肢の操作に渡す。
   * @param {PointerEvent} event pointerleave のイベント
   * @returns {void}
   */
  function leave(event) {
    if (event.pointerType === 'mouse') choiceInput.leaveHover();
  }

  /**
   * 挟んである指、ダイス、ページの角、選択肢（覆われたものを含む）、浮かぶアイテム、折り目の一覧、説明のメモ、シートに触れている間は、長押しで端末のメニューを
   * 出さない。
   * @param {Event} event contextmenu のイベント
   * @returns {void}
   */
  function suppressMenu(event) {
    const hit = finger?.hit;
    const held = hit?.kind === 'finger' || hit?.kind === 'list' || hit?.kind === 'note' || hit?.kind === 'charSheet'
      || (hit?.corner ?? null) !== null || (hit?.choice ?? null) !== null
      || (hit?.thing ?? null) !== null || hit?.covered === true || hit?.dice === true;
    if (held) event.preventDefault();
  }

  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointermove', moveFinger);
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('contextmenu', suppressMenu);
  canvas.addEventListener('pointercancel', abort);
  canvas.addEventListener('lostpointercapture', abort);

  return {
    /**
     * いまの指を、離すまで無視する。指を使っていなければ何もしない。
     * @returns {void}
     */
    cancel() {
      if (finger !== null) ignore(finger);
    },

    /**
     * 指が持っている、まだ引き始めていない紙。画像を先に作るために使う。
     * @returns {Readonly<TurnPlan> | null} 指がないとき、無視しているとき、引き始めたあと、
     *   指しおりか一覧かメモかシートの操作が紙を持たないときは null
     */
    getPlan() {
      return finger?.plan ?? finger?.grip?.plan ?? null;
    },

    /**
     * 指かマウスのボタンを置いているかどうか（無視している指を含む）。
     * @returns {boolean} 置いていれば true
     */
    isPressing() {
      return finger !== null;
    },
  };
}
