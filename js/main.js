/**
 * @file エンジンを起動し、各層の部品をつないで、操作の口を返す。
 */

import { createBookFingers } from './book/bookFingers.js';
import { createBookFolds } from './book/bookFolds.js';
import { createBookMemory } from './book/bookMemory.js';
import { createBookRecord, renewedRecord } from './book/bookRecord.js';
import { createBookState } from './book/bookState.js';
import { createCharSheet } from './book/charSheet.js';
import { createDice } from './book/dice.js';
import { createPageTurn } from './book/pageTurn.js';
import { createShownItems } from './book/shownItems.js';
import { createTrials } from './book/trials.js';
import { feel } from './core/feel.js';
import { createLoop } from './core/loop.js';
import { PAGE_KIND } from './core/pageKind.js';
import { PAGE_GRID } from './core/pageSpec.js';
import { createFreshRng } from './core/rng.js';
import { loadBook } from './data/bookLoader.js';
import { bindBook, numberOfItem, pageOfNumber, pageOfTarget } from './data/bookPages.js';
import { storyStart } from './data/itemFormat.js';
import { cleanOwnerName } from './data/ownerName.js';
import { spreadOf } from './data/pageOrder.js';
import { createCharSheetInput } from './input/charSheetInput.js';
import { createChoiceInput } from './input/choiceInput.js';
import { createCornerInput } from './input/cornerInput.js';
import { createDiceInput } from './input/diceInput.js';
import { createFingerInput } from './input/fingerInput.js';
import { createFoldListInput } from './input/foldListInput.js';
import { createFoldNoteInput } from './input/foldNoteInput.js';
import { createNameInput } from './input/nameInput.js';
import { createTextInput } from './input/textInput.js';
import { createThingInput } from './input/thingInput.js';
import { attachTurnInput } from './input/turnInput.js';
import { loadBookFont } from './view/bookFont.js';
import { createBookShift } from './view/bookShift.js';
import { createCharSheetLay } from './view/charSheetLay.js';
import { createCharSheetSlide } from './view/charSheetSlide.js';
import { createCharSheetWriting } from './view/charSheetWriting.js';
import { createChoiceMark } from './view/choiceMark.js';
import { createCornerMotion } from './view/cornerMotion.js';
import { createDiceMotion } from './view/diceMotion.js';
import { createEpilogueFade } from './view/epilogueFade.js';
import { createFingerPeek } from './view/fingerPeek.js';
import { createFingerSlide } from './view/fingerSlide.js';
import { createFoldList } from './view/foldList.js';
import { createFoldNote } from './view/foldNote.js';
import { openFaces } from './view/itemFace.js';
import { computeLayout, readScreen, watchScreen } from './view/layout.js';
import { loadNameFont } from './view/nameFont.js';
import { createScreenHold } from './view/screenHold.js';
import { createScreenView } from './view/screenView.js';
import { createTextFade } from './view/textFade.js';
import { createThingFlight } from './view/thingFlight.js';
import { createThingFloat } from './view/thingFloat.js';

/**
 * 起動したエンジンの操作の口。
 * @typedef {object} Engine
 * @property {(bookDir: string) => Promise<void>} openBook 別の本を、閉じた表紙から表示する
 * @property {(number: number) => void} goToPage 指定の番号の項目へ動く（項目を持たない本では、指定の番目の中身）。
 *   閉じていれば開く
 * @property {() => void} redraw 描き直しを頼む
 * @property {() => void} clearRecord いまの本の端末の記録を消して、記録のないときの閉じた表紙に戻す
 * @property {(eyes: ReadonlyArray<number>) => void} presetDice 次に出るダイスの目を指定する（確認用。
 *   扱いは book/dice.js の preset）
 */

/**
 * 描き終えた1コマの情報。
 * @typedef {object} DrawnFrame
 * @property {number} length コマの長さ（ミリ秒。測り方は core/loop.js）
 * @property {number | null} turnId このコマで動きを進める前にめくっていた紙の、めくりの通し番号
 *   （めくっていなければ null）。倒れきるコマも、そのめくりに入る
 */

/**
 * キャンバスに本を表示する。本を読み込む間は机だけを描く。
 * @param {object} options 起動の指定
 * @param {HTMLCanvasElement} options.canvas 描く先のキャンバス
 * @param {string} options.bookDir 本のフォルダの場所（末尾の '/' はあってもなくてもよい。HTML から見た相対パスでよい）
 * @param {(count: number, frame: DrawnFrame) => void} [options.onDraw] 1回描き終えるたびに、
 *   描いた回数の累計と、そのコマの情報を渡して呼ぶ
 * @param {(memory: import('./book/bookMemory.js').SavedMemory,
 *   numberOf: (id: string) => number | null) => void} [options.onMemory] 本の状態を作り直したあと
 *   （本の切り替え、名前の書き直し、記録を消したとき）と、選択肢を選んだあとに毎回呼ぶ。
 *   冒険の記憶と、いまの並びでの項目の番号を返す関数（本にない ID は null）を渡す
 * @param {(snapshot: import('./book/charSheet.js').SavedCharSheet | null) => void} [options.onCharSheet]
 *   本の状態を作り直したあとと、キャラシートの数字が変わるたびと、選択肢を選んだあとに呼ぶ。
 *   判定と戦闘の途中が変わったときも呼ぶ。いまのシートの値を渡す（シートのない本では null）
 * @param {(snapshot: import('./book/trials.js').SavedTrials | null) => void} [options.onTrials]
 *   本の状態を作り直したあとと、判定と戦闘の途中かキャラシートが変わるたびに呼ぶ。
 *   いまの判定と戦闘の途中を渡す（シートのない本では null）
 * @returns {Engine} 操作の口
 */
export function startBook({ canvas, bookDir, onDraw, onMemory, onCharSheet, onTrials }) {
  let layout = computeLayout(readScreen());
  let book = null;
  /** いまの本のめくりの状態。book と組で作り替える（本を読み込む前は null） */
  let turn = null;
  /** いまの本に挟んだ指。book と組で作り替える（本を読み込む前は null） */
  let fingers = null;
  /** いまの本の折り目とシワ。book と組で作り替える（本を読み込む前は null） */
  let folds = null;
  /** いまの本の冒険の記憶。book と組で作り替える（本を読み込む前は null） */
  let memory = null;
  /** いまの本のキャラシートの数字と持ち物。book と組で作り替える（本を読み込む前は null） */
  let charSheet = null;
  /** いまの本の判定と戦闘の途中。book と組で作り替える（本を読み込む前は null） */
  let trials = null;
  /** ダイスの目。起動で1回だけ作り、本を替えても使い続ける。乱数は、目を決めることだけに使う */
  const dice = createDice(createFreshRng());
  /** シートが数字を初めに戻したら true（onChoose が、選ぶ前に false にする） */
  let restored = false;
  /** いまの本の、今回の冒険で文を表示した項目。book と組で作り替える（本を読み込む前は null） */
  let shownItems = null;
  /**
   * いまの本の、読み込んだままのデータ、持ち主の名前の並びの本（bindBook の結果。book と組で作り替える）、
   * 端末の記録の口、持ち主の名前（本を読み込む前は null）。
   * data の pages は名前のない並びなので、読んでいる本のページは book から、選択肢の行き先は bound から読む。
   * @type {{ data: import('./data/bookFormat.js').Book, bound: import('./data/bookFormat.js').Book,
   *   record: import('./book/bookRecord.js').BookRecord, owner: string } | null}
   */
  let current = null;
  /** openBook を呼んだ通し番号。読み終えた順ではなく、呼んだ順で採用する本を決める */
  let openCount = 0;
  /** @type {number | null} いまのコマで動きを進める前の、めくりの通し番号 */
  let frameTurnId = null;

  /** 本の書体を読み終えたら true */
  let fontLoaded = false;
  /** 名前の書体を読み終えたら true */
  let nameFontLoaded = false;
  /** 名前の書体の読み込みを始めたら true */
  let nameFontRequested = false;

  const screen = createScreenView(canvas);
  const shift = createBookShift();
  const slide = createFingerSlide();
  const peek = createFingerPeek();
  const corner = createCornerMotion();
  const mark = createChoiceMark();
  const list = createFoldList();
  const note = createFoldNote();
  const epilogue = createEpilogueFade();
  const textFade = createTextFade();
  const charSheetSlide = createCharSheetSlide();
  const charSheetLay = createCharSheetLay();
  const charSheetWriting = createCharSheetWriting();
  /** 相手のメモの数字の書く動き */
  const foeWriting = createCharSheetWriting();
  const thingFloat = createThingFloat();
  const thingFlight = createThingFlight();
  // 転がり方で引く回数が出る目に影響しないように、目の乱数（dice）とは分ける
  const diceMotion = createDiceMotion({ random: createFreshRng() });
  /** いまのコマで続いている動きが、アイテムの浮かぶ動きだけなら true */
  let drifting = false;

  /**
   * キャラシートが見える場面かどうか。
   * @returns {boolean} 本にシートがあり、開いていて、いまのページが扉でなければ true
   */
  function isCharSheetVisible() {
    return Boolean(current?.data.sheet) && book.closed === null && book.pageAt(book.current).type !== PAGE_KIND.TITLE;
  }

  /**
   * いま画面に描くキャラシート。
   * @returns {import('./view/charSheetView.js').CharSheetScene | null} シートがないか、すっかり隠れていれば null
   */
  function charSheetScene() {
    const motion = charSheetSlide.active;
    if (!motion || !current?.data.sheet) return null;
    const { stats, belongings } = charSheet.snapshot;
    return {
      ...motion,
      lay: charSheetLay.active,
      statCount: stats.length,
      stats,
      owner: current.owner,
      // 取ったアイテムは、シートに届くまで書かない
      belongings: thingFlight.shownBelongings(belongings),
      penned: thingFlight.writing,
      ...charSheetWriting.active,
      face: 'front',
      // 戦闘のときの置き方がある間（いつもの所へ戻りきるまで）は、持ち物の代わりに、たたかいの覚え
      body: charSheetLay.active ? 'fight' : 'belongings',
      fight: charSheetLay.active ? fightLogScene(charSheetLay.active.page.id) : null,
    };
  }

  /**
   * シートに描く、たたかいの覚え。
   * @param {string} id 乗せている項目の ID
   * @returns {import('./view/fightLogView.js').FightLogScene | null} 戦闘のない項目は null
   */
  function fightLogScene(id) {
    const view = trials.of(id);
    if (view?.kind !== 'fight') return null;
    const motion = diceMotion.active;
    // 結果を書いている途中の回は、まだ残していないので、最後の行として別に渡す（その間は消せない）
    const pending = motion?.id === id && (motion.phase === 'writing' || motion.phase === 'written')
      ? { round: motion.outcome, writing: motion.writing }
      : null;
    return {
      rounds: view.rounds,
      pending,
      foeName: view.foe.name,
      lifeName: view.stats.life,
      undoable: pending === null && view.rounds.length > 0,
    };
  }

  /**
   * その項目で取ったアイテムの名前。
   * @param {string} id 項目の ID
   * @returns {string[]} 取った印のある名前の並び
   */
  function takenThings(id) {
    return charSheet.snapshot.taken.filter((mark) => mark.id === id).map((mark) => mark.name);
  }

  /**
   * いま画面に描く、浮かんでいるアイテム。
   * @returns {import('./view/screenView.js').Scene['things']} 浮かんでいなければ null
   */
  function thingScene() {
    const active = thingFloat.active;
    return active && { ...active, taken: takenThings(active.id) };
  }

  /**
   * 開いている判定か戦闘の項目と、そのダイス。
   * @returns {import('./view/screenView.js').Scene['trial']} restingItem() が判定か戦闘の項目でなければ null
   */
  function trialScene() {
    const id = restingItem()?.id;
    const view = id === undefined ? null : trials.of(id);
    return view && {
      id, view, dice: diceMotion.active, statCount: charSheet.snapshot.stats.length, foeWriting: foeWriting.active,
    };
  }

  /**
   * いま画面に描くもの。
   * @returns {Parameters<typeof screen.draw>[0]} 画面の組み立てに渡す値
   */
  const scene = () => ({
    layout,
    book,
    leaves: turn?.leaves ?? [],
    shift: shift.active,
    slide: slide.active,
    peek: peek.active,
    fingers: fingers?.pages ?? [],
    folds,
    corner: corner.active,
    mark: mark.active,
    list: list.active,
    note: note.active,
    epilogue: epilogue.shown,
    rising: epilogue.rising,
    textFace: textFade.face,
    seen: (id) => shownItems.has(id),
    textShown: textFade.textShown,
    textMotion: textFade.motion,
    grid: PAGE_GRID,
    fontLoaded,
    nameFontLoaded,
    writing: nameInput.writing,
    plan: turn?.riffling ?? input.getPlan() ?? nameInput.plan ?? choiceInput.plan,
    charSheet: charSheetScene(),
    things: thingScene(),
    flights: thingFlight.flights,
    trial: trialScene(),
  });

  /**
   * 扉が開いているか、キャラシートが見える場面で、名前の書体をまだ読み込んでいなければ、読み込みを始める
   * （始めるのは1回だけ）。閉じた表紙の current も扉のページ番号になるので、開いていることも条件にする。
   * @returns {void}
   */
  function requestNameFont() {
    if (nameFontRequested || !book || book.closed !== null) return;
    if (book.pageAt(book.current).type !== PAGE_KIND.TITLE && !isCharSheetVisible()) return;
    nameFontRequested = true;
    loadNameFont().then((loaded) => {
      if (!loaded) return;
      nameFontLoaded = true;
      loop.request();
    });
  }

  /**
   * 一言のある巻末が開いているかどうか。
   * @returns {boolean} 本が開いていて、いまのページが、決まった一言の行がある巻末なら true
   */
  function isEpilogueOpen() {
    if (!book || book.closed !== null) return false;
    const page = book.pageAt(book.current);
    return page.type === PAGE_KIND.EPILOGUE && page.epilogue[memory.snapshot.epilogue] !== undefined;
  }

  /**
   * 浮いている紙がなければ、巻末の一言に紙が止まったことを知らせる。間を置き始めたら、
   * 描かずに feel.epilogueWait 秒待ってから、浮かび上がらせる。
   * @returns {void}
   */
  function arriveEpilogue() {
    if (turn?.active) return;
    const ticket = epilogue.arrive(isEpilogueOpen());
    if (ticket === null) return;
    loop.wait(feel.epilogueWait, () => {
      if (epilogue.rise(ticket)) loop.request();
    });
  }

  /**
   * 画面に触れたときに、間を置いている途中と浮かび上がる途中の巻末の一言を、すぐ出きらせる。
   * @returns {void}
   */
  function revealEpilogue() {
    if (epilogue.finish()) loop.request();
  }

  /**
   * 浮いている紙がなければ、文の出方に、開いているページに紙が止まっていることを知らせる。
   * @returns {void}
   */
  function arriveText() {
    if (!book || turn.active) return;
    const page = book.closed === null ? book.current : null;
    const now = scene();
    // 姿を選ぶページ（片面の、絵のある項目）だけが、文を遅れて出す
    const fades = openFaces(now, page).length > 0;
    textFade.arrive(page, {
      fades,
      seen: fades && shownItems.has(book.pageAt(page).id),
      ready: fades && screen.pictureReady(now),
    });
  }

  /**
   * 文の出方が待ち始めるなら、描かずに feel.textWait 秒待ってから、浮かび上がらせる。
   * @returns {void}
   */
  function waitText() {
    const ticket = textFade.startWait();
    if (ticket === null) return;
    loop.wait(feel.textWait, () => {
      // 紙を引き始めてから次のコマの settle までの間に待ちが切れたら、浮かび上がらせない（去っていくページの姿を
      // 変えないため）。何もしないと、次のコマの前に紙が戻ったとき（finishMotion）に、番号を渡し済みの waiting の
      // まま残って文が出なくなるので、settle で pending に戻して、紙が止まったあとに待ち直す
      if (turn.active) textFade.settle();
      else if (textFade.rise(ticket)) loop.request();
    });
  }

  /**
   * 画面に触れたときに、開いている項目の出きる前の文を、すぐ出す。紙が動いている間は何もしない
   * （去っていくページの姿を変えず、前の項目を、文を表示した項目に足さないため）。
   * @returns {boolean} 文を出したら true
   */
  function revealText() {
    if (turn?.active || !textFade.reveal()) return false;
    // このあとすぐ紙を引き始めると step では足せないので、ここで足す
    addShown();
    loop.request();
    return true;
  }

  /**
   * 下へ払ったときと、文を出すタップのときに、開いている項目の文を出す。紙が動いている間は何もしない。
   * @returns {boolean} 文の出方の段階が変わったら true
   */
  function showText() {
    if (turn?.active || !textFade.show()) return false;
    // このあとすぐ紙を引き始めると step では足せないので、ここで足す
    addShown();
    loop.request();
    return true;
  }

  /**
   * 上へ払ったときに、開いている項目の文を消し始める。紙が動いている間は何もしない。
   * @returns {boolean} 文の出方の段階が変わったら true
   */
  function hideText() {
    if (turn?.active || !textFade.hide()) return false;
    // 別のポインタを載せたマウスの薄い線は、押している間は調べ直されず、線の描画は文の有無を見ないので、
    // ここで消す。文が出きって紙面が止まれば、step の refresh で戻る
    choiceInput.reset();
    loop.request();
    return true;
  }

  /**
   * 開いている項目のページ。見開きでは、右（文）と左（絵）のどちらを読んでいることになっていても、同じ項目を開いている。
   * @returns {Readonly<import('./book/bookState.js').Page> | null} 本が閉じているか、項目を開いていなければ null
   */
  function openItem() {
    if (!book || book.closed !== null) return null;
    const page = book.pageAt(book.current);
    if (page.type === PAGE_KIND.ITEM || (layout.mode === 'spread' && page.type === PAGE_KIND.PICTURE)) return page;
    return null;
  }

  /**
   * 開いている項目のうち、浮いている紙がなく、文が一度は出きっているもの。指のページを覗いている間も答える。
   * step の中で、textFade.advance と peek.advance のあとに呼ぶ。textFade.advance は文が出きったコマで、
   * peek.advance は覗き終えたコマで false を返すので、先に呼ぶと、そのコマではまだ条件がそろわず、次のコマも
   * 来ないで、項目に物が現れないため。
   * @returns {Readonly<import('./book/bookState.js').Page> | null} openItem() のページ。条件がそろわなければ null
   */
  function openedItem() {
    return turn?.active || !textFade.emerged ? null : openItem();
  }

  /**
   * openedItem() のうち、指のページを覗いていないもの。項目の上に現れる物（アイテムとダイス）の条件は、ここだけに書く。
   * @returns {Readonly<import('./book/bookState.js').Page> | null} 条件がそろわなければ null
   */
  function restingItem() {
    return peek.active ? null : openedItem();
  }

  /**
   * シートを選択肢の上に乗せる、開いている戦闘の項目の文のページ。呼ぶ時は openedItem() と同じ。
   * 見開きで絵のページを読んでいることになっていても、向かいの文のページ（data/pageOrder.js の見開きの右）。
   * @returns {Readonly<import('./book/bookState.js').Page> | null} 戦闘の項目を開いていなければ null
   */
  function openedFight() {
    const page = openedItem();
    if (!page || trials.of(page.id)?.kind !== 'fight') return null;
    return book.pageAt(spreadOf(book.current).right);
  }

  /**
   * アイテムに、浮かぶ項目を知らせる。浮かぶのは、restingItem() に、まだ取っていないアイテムがあるとき。
   * 間を置き始めたら、描かずに feel.thingWait 秒待ってから、浮かび上がらせる。
   * step の中で、openedItem() に書いた順を守り、thingFloat.advance の前に呼ぶ（紙が動いているコマでも
   * 呼び、null を渡す）。
   * @returns {void}
   */
  function arriveThings() {
    const page = restingItem();
    let id = null;
    if (page?.things) {
      const taken = takenThings(page.id);
      if (page.things.some((thing) => !taken.includes(thing.name))) id = page.id;
    }
    const ticket = thingFloat.arrive(id);
    if (ticket === null) return;
    loop.wait(feel.thingWait, () => {
      if (thingFloat.rise(ticket)) loop.request();
    });
  }

  /**
   * 開いている項目の文が見え始めていて、浮いている紙がなければ、その項目を、文を表示した項目に足す。
   * 見開きの文はいつも見えている。
   * 紙が止まるたび（step と finishMotion）と、触れて文を出したときに呼ぶ。紙が止まったときは、arriveText の
   * あとに呼ぶ（前のページの段階を見ないため）。
   * @returns {void}
   */
  function addShown() {
    const page = openItem();
    if (!page || turn.active || !textFade.opened) return;
    shownItems.add(page.id);
  }

  /**
   * 紙と本と指と角と折り目の一覧と説明のメモと巻末の一言と文の出方と浮かぶアイテムとダイスと相手のメモと取ったアイテムとキャラシート（出入りと置き方）の動きを進める。めくりが終わって読むページが変わったら、本のずらしをなくす
   * （めくり終えた紙の位置は、ずらしていないときの位置と同じなので、絵は飛ばない）。
   * @param {number} dt 進める秒数
   * @returns {boolean} 紙か本か指か角か一覧かメモか一言か文かアイテムかダイスか相手のメモかシートのどれかが、まだ動くなら true
   */
  function step(dt) {
    // 紙が増えるのは操作の受け取りの中だけなので、進める前を見れば、このコマのめくりが分かる
    frameTurnId = turn?.active?.id ?? null;
    const page = book?.current;
    const turning = turn?.advance(dt) ?? false;
    if (book?.current !== page) shift.reset();
    requestNameFont();
    let fading = false;
    if (turn?.active) {
      textFade.settle();
    } else {
      arriveText();
      fading = textFade.advance(dt);
      waitText();
    }
    addShown();
    arriveEpilogue();
    const shifting = shift.advance(dt);
    const sliding = slide.advance(dt);
    const peeking = peek.advance(dt);
    arriveThings();
    const floating = thingFloat.advance(dt);
    // 進めてから知らせる（置き直したコマは、diceInput が続きのコマを頼む）
    const dicing = diceMotion.advance(dt);
    diceInput.attend(restingItem()?.id ?? null);
    const cornering = corner.advance(dt);
    const listing = list.advance(dt);
    const noting = note.advance(dt);
    const rising = epilogue.advance(dt);
    // 文の出方を進めたあとに呼ぶ（本の書き直しは、紙が止まり、文が出きってから見せる）
    const settled = Boolean(turn) && !turn.active && textFade.textShown;
    charSheetInput.attend({
      visible: isCharSheetVisible(), turnId: frameTurnId, settled, fight: openedFight(),
    });
    const laying = charSheetLay.advance(dt);
    const penning = charSheetWriting.advance(dt);
    // diceInput.attend が始めた回を進めるように、そのあとに呼ぶ
    const foePenning = foeWriting.advance(dt);
    // 届いたコマから顔を出し始めるように、シートの出入りを進める前に、この順で呼ぶ
    const taking = thingFlight.advance(dt);
    thingInput.attend();
    const sheeting = charSheetSlide.advance(dt);
    const busy = turning || shifting || sliding || peeking || cornering || listing || noting || rising || fading
      || penning || foePenning || taking || sheeting || laying || dicing;
    // 止まった紙面で、マウスの下の選択肢を調べ直す（アイテムが浮かんでいる間も、紙面は止まっている）
    if (!busy) choiceInput.refresh();
    drifting = !busy && floating;
    return busy || floating;
  }

  /**
   * 描き終えたコマの情報を、外へ渡す。
   * @param {number} count 描いた回数の累計
   * @param {number} length コマの長さ（ミリ秒）
   * @returns {void}
   */
  function reportDraw(count, length) {
    onDraw?.(count, { length, turnId: frameTurnId });
  }

  /**
   * いまの本の冒険の記憶を、外へ渡す。
   * @returns {void}
   */
  function reportMemory() {
    const { bound } = current;
    onMemory?.(memory.snapshot, (id) => numberOfItem(bound, id));
  }

  /**
   * いまの本のキャラシートの値を、外へ渡す。シートのない本では null。
   * @returns {void}
   */
  function reportCharSheet() {
    onCharSheet?.(current.data.sheet ? charSheet.snapshot : null);
  }

  /**
   * いまの本の判定と戦闘の途中を、外へ渡す。シートのない本では null。
   * @returns {void}
   */
  function reportTrials() {
    onTrials?.(current.data.sheet ? trials.snapshot : null);
  }

  const loop = createLoop({
    step,
    draw: () => screen.draw(scene()),
    prepare: () => screen.prepare(scene(), choiceInput.plans()),
    onDraw: reportDraw,
    isDrifting: () => drifting,
  });

  const fingerInput = createFingerInput({
    getTurn: () => turn,
    getFingers: () => fingers,
    slide,
    peek,
    requestDraw: loop.request,
    wait: loop.wait,
  });

  const foldNoteInput = createFoldNoteInput({
    note,
    requestDraw: loop.request,
    wait: loop.wait,
  });

  const charSheetInput = createCharSheetInput({
    slide: charSheetSlide,
    lay: charSheetLay,
    writing: charSheetWriting,
    getSheet: () => charSheet,
    // diceInput は、このあとで作る（呼ぶのは指の操作のときだけ）
    undo: (id) => diceInput.undo(id),
    requestDraw: loop.request,
    wait: loop.wait,
  });

  const thingInput = createThingInput({
    // 記憶とシートが変わると、それぞれの onChange がその場で記録に書く
    take: (id, name) => {
      const taken = charSheet.take(id, name, () => memory.take(id));
      if (taken) reportMemory();
      return taken;
    },
    float: thingFloat,
    flight: thingFlight,
    slide: charSheetSlide,
    requestDraw: loop.request,
  });

  const diceInput = createDiceInput({
    motion: diceMotion,
    dice,
    getTrials: () => trials,
    getSheet: () => charSheet,
    rewrite: charSheetInput.rewrite,
    foeWriting,
    getScene: scene,
    lay: charSheetLay,
    requestDraw: loop.request,
  });

  const cornerInput = createCornerInput({
    getFolds: () => folds,
    corner,
    list,
    noteInput: foldNoteInput,
    requestDraw: loop.request,
    wait: loop.wait,
  });

  const foldListInput = createFoldListInput({
    getTurn: () => turn,
    list,
    requestDraw: loop.request,
  });

  const choiceInput = createChoiceInput({
    getScene: scene,
    getBook: () => book,
    getTurn: () => turn,
    pageOf: (to) => (current ? pageOfTarget(current.bound, to) : null),
    // 記憶が変わると、その onChange がその場で記録に書く
    onChoose: (page, index) => {
      // 途中の回を先に残す。得な道の条件（trials.choose）は、残した結果で調べる
      diceInput.finish();
      const chosen = book.pageAt(page);
      let renewed = false;
      const { to, uses, good = false } = chosen.choices[index];
      // 順は、diceInput.finish、trials.choose、charSheet.choose（中の judge で memory.choose）、charSheetWriting.hold。
      // trials.choose は、得な道の条件を変える前の値で調べ、シートの数字を戻すことがあるので、charSheet.choose より先に呼ぶ。
      // 本の書き直しと数字の比べと記憶の判定の順は、charSheet.choose が持つ
      const judged = trials.choose({ from: chosen.id, to, good, place: memory.snapshot.place });
      restored = false;
      const rewritten = charSheet.choose(chosen.id, to, (raised, unmet) => {
        renewed = memory.choose(chosen, index, raised, unmet || judged.unmet);
      }, uses);
      // シートの数字はもう変わっている。見せるのは、行き先に着いて文が出きってから。
      // 同じ欄は後ろが勝つので、trials の行（いちばん前の数字）を後ろに置く。
      // 数字が初めに戻ったときは、戻す前の数字からの書き直しを見せないように、trials の行は渡さない
      charSheetWriting.hold(restored ? rewritten : [...rewritten, ...judged.rewritten]);
      if (renewed) shownItems.restart(storyStart(current.data.items));
      reportMemory();
      if (epilogue.decide(memory.snapshot.epilogue, renewed)) loop.request();
    },
    mark,
    isPressing: () => input.isPressing(),
    requestDraw: loop.request,
    requestPrepare: loop.prepare,
  });

  const screenHold = createScreenHold({
    getLayout: () => layout,
    relayout: () => {
      endTurn();
      layout = computeLayout(readScreen());
      charSheetLay.recenter();
      // 置き方が変わるので、置く所へ戻す（途中の回は endTurn が終わらせている）
      diceMotion.recenter();
      loop.request();
    },
    wait: loop.wait,
  });

  const nameInput = createNameInput({
    canvas,
    getTurn: () => turn,
    getLayout: () => layout,
    rename,
    screenHold,
    requestDraw: loop.request,
    wait: loop.wait,
  });

  const textInput = createTextInput({ showText, hideText });

  const input = attachTurnInput({
    canvas,
    getScene: scene,
    getTurn: () => turn,
    requestDraw: loop.request,
    requestPrepare: loop.prepare,
    shift,
    finishMotion,
    fingerInput,
    cornerInput,
    diceInput,
    choiceInput,
    thingInput,
    foldListInput,
    foldNoteInput,
    charSheetInput,
    nameInput,
    textInput,
    revealEpilogue,
    revealText,
  });

  /**
   * 指が触れたときに、紙と本と指と角と一覧の動きをその場で終わらせる。めくり終わって読むページが変わったら本のずらしをなくし、
   * 変わらなければ、ずれる途中の本を行き先にする。名前を書いたあとのめくりを待っていれば、始めて終わらせる。
   * @returns {boolean} 紙か本か指か角か一覧の動きを終わらせたら（ずれていた本を戻したときを含む）true
   */
  function finishMotion() {
    nameInput.hurry();
    const page = book?.current;
    const finished = turn?.finish() ?? false;
    // このあとの操作が着いた項目の段階を見るように、次のコマを待たずに知らせる。
    // このあとすぐ紙を引き始めると step では足せないので、止まったここで足す
    arriveText();
    addShown();
    const shifted = book?.current !== page ? shift.reset() : shift.finish();
    const slid = slide.finish();
    const peeked = peek.finish();
    const cornered = corner.finish();
    const listed = list.finish();
    return finished || shifted || slid || peeked || cornered || listed;
  }

  /**
   * 指の操作のほかでページや配置が変わる前に、いまの指を無視させ、ダイスの途中の回を残し、めくりを終わらせて、
   * 本のずらし、指の出し入れ、覗き、角の動き、選択肢の薄い線、折り目の一覧をなくす。
   * 間を置いている途中と浮かび上がる途中の巻末の一言は、出きらせる。文の出方の途中の段階は、片付ける。
   * 引いている途中の紙は、めくる前に戻る。名前を書いたあとのめくりを待っていれば、始めて終わらせる。
   * @returns {boolean} 紙の動きを終わらせたか、ずれていた本を戻したか、出し入れや覗きの指、動いている角、薄い線、一覧の
   *   どれかをなくしたか、一言を出きらせたか、文の出方の段階を変えたら true
   */
  function endTurn() {
    nameInput.hurry();
    input.cancel();
    // 指を無視させたあとで呼ぶ（つまんだままのダイスは、振らなかったことになる）
    diceInput.finish();
    const settled = textFade.settle();
    const finished = turn?.finish() ?? false;
    const shifted = shift.reset();
    const slid = slide.reset();
    const peeked = peek.reset();
    const cornered = corner.reset();
    const unmarked = choiceInput.reset();
    const listed = list.reset();
    const revealed = epilogue.finish();
    return finished || shifted || slid || peeked || cornered || unmarked || listed || revealed || settled;
  }

  /**
   * 読んだ本の状態を記録から作り、いまの本を置き換える。ページは、記録の持ち主の名前の並びに作り直す。
   * 前の本のめくりは、呼ぶ前に終わらせる。出ている説明のメモと、書いている途中の名前と、出ているキャラシートは、
   * ここで消す。
   * 記録で決まっている巻末の一言は、はじめから全部見える状態にする。
   * 作る間は onChange が呼ばれないので、読み込みだけでは記録は変わらない。
   * @param {import('./data/bookFormat.js').Book} data 読み込んだままの、整えた本
   * @param {Readonly<import('./book/bookRecord.js').SavedRecord>} [saved] 状態のもとにする記録。
   *   省くと、端末の記録
   * @returns {void}
   */
  function setBook(data, saved) {
    nameInput.reset();
    foldNoteInput.reset();
    charSheetInput.reset();
    const record = createBookRecord(data.id, data.pages.length, data.items, data.sheet);
    const source = saved ?? record.saved;
    const owner = source.owner ?? '';
    /**
     * この回に作った本の状態と持ち主の名前と冒険の記憶と文を表示した項目とキャラシートと判定と戦闘の途中を、記録に書く。
     * 項目を持たない本の記録には、記憶も文を表示した項目も書かない。シートのない本の記録には、シートを書かない。
     * main.js の変数を後から読むと、本を切り替えたときに別の本の状態を書くので、この回に作った組を渡す。
     * @returns {void}
     */
    const save = () => record.save(
      nextBook,
      nextFolds,
      owner,
      data.items && nextMemory.snapshot,
      data.items && nextShown.snapshot,
      data.sheet && nextCharSheet.snapshot,
      nextTrials.snapshot,
    );
    /**
     * シートか判定と戦闘の途中が変わったときに、記録に書いて、外へ知らせる。
     * @returns {void}
     */
    const changed = () => {
      save();
      reportCharSheet();
      reportTrials();
    };
    const bound = bindBook(data, owner);
    const nextBook = createBookState(bound, { resume: source.page, onChange: save });
    const nextFolds = createBookFolds(nextBook.pageCount, source, save);
    const nextMemory = createBookMemory(data.items, source.memory, save);
    const nextShown = createShownItems(source.shown, save);
    const nextCharSheet = createCharSheet({
      rules: data.sheet,
      items: data.items,
      saved: source.sheet,
      random: createFreshRng(),
      onChange: changed,
      // 判定と戦闘は、シートと一緒に初めに戻す。onChange は、続くシートのものが呼ぶ
      onRestore: () => {
        nextTrials.restart();
        restored = true;
      },
    });
    const nextTrials = createTrials({
      items: data.items,
      stats: data.sheet?.fight,
      saved: source.trials,
      sheet: nextCharSheet,
      onChange: changed,
    });
    current = { data, bound, record, owner };
    book = nextBook;
    folds = nextFolds;
    memory = nextMemory;
    shownItems = nextShown;
    charSheet = nextCharSheet;
    trials = nextTrials;
    epilogue.reset(nextMemory.snapshot.epilogue);
    textFade.reset();
    thingFloat.reset();
    thingFlight.reset();
    diceMotion.reset();
    foeWriting.reset();
    fingers = createBookFingers(book);
    turn = createPageTurn(book, fingers, createFreshRng());
    reportMemory();
    reportCharSheet();
    reportTrials();
  }

  /**
   * 書かれた字を持ち主の名前にそろえ、違う名前なら、その名前の本に作り直して、読んでいたページ（扉）を開く。
   * 折り目、シワ、指はなくなり、冒険の記憶は BookMemory の renewed() の値になる。名前は、扉を開いたときの記録に残る。
   * @param {string} text 入力欄に書かれた字
   * @returns {number | null} 最初の項目のページ番号。そろえた名前が空か、いまと同じで、何も変えなければ null
   */
  function rename(text) {
    if (!current) return null;
    const owner = cleanOwnerName(text);
    if (owner === '' || owner === current.owner) return null;
    const { data } = current;
    endTurn();
    const reading = book.current;
    setBook(data, renewedRecord(owner, folds.explained, memory.renewed()));
    book.goTo(reading);
    return pageOfNumber(data, 1);
  }

  /**
   * 本を読んで、閉じた表紙から表示する。読み終えるまでは、いまの表示のままにする。
   * 続けて呼ばれたときは、最後に呼ばれた本だけを採用する。
   * @param {string} dir 本のフォルダの場所
   * @returns {Promise<void>} 読み込みが終わると解決する（読めない本は、ページが1枚もない本になる）
   */
  async function openBook(dir) {
    openCount += 1;
    const serial = openCount;
    const data = await loadBook(dir);
    if (serial !== openCount) return;
    endTurn();
    setBook(data);
    loop.request();
  }

  watchScreen(screenHold.changed);
  loop.request();
  openBook(bookDir);
  loadBookFont().then((loaded) => {
    if (!loaded) return;
    fontLoaded = true;
    loop.request();
  });

  return {
    openBook,

    /**
     * いまの本の指定の番号へ動く。閉じていれば開く。本を読み込み中のときは何もしない。
     * 番号に当たるページは data/bookPages.js の pageOfNumber が決める。
     * @param {number} number 移る先の項目の番号（項目を持たない本では、何番目の中身か）。
     *   範囲の外は端に丸める。整数でなければ動かない
     * @returns {void}
     */
    goToPage(number) {
      if (!book || !current) return;
      // ページが同じでも紙や本が動くことがあるので、両方を呼んでから判断する
      const ended = endTurn();
      const page = pageOfNumber(current.data, number);
      const moved = page !== null && book.goTo(page);
      if (ended || moved) loop.request();
    },

    /**
     * 描き直しを頼む。描画に使う値を、外から変えたあとに呼ぶ。
     * @returns {void}
     */
    redraw() {
      loop.request();
    },

    /**
     * いまの本の端末の記録を消し、同じ本のデータから状態を作り直す。指はすべて抜け、折り目とシワが
     * なくなり、冒険の記憶は最初の値になり、閉じた表紙に戻る。本を読み込む前は何もしない。
     * 順は、endTurn、記録を消す、setBook にする。先に消すと、途中のめくりを終わらせたときに書き戻される。
     * 消したあとも前の状態が変われば書くので、setBook で必ず作り直す。
     * @returns {void}
     */
    clearRecord() {
      if (!current) return;
      const { data, record } = current;
      endTurn();
      record.remove();
      setBook(data);
      loop.request();
    },

    /**
     * 次に出るダイスの目を指定する（確認用）。
     * @param {ReadonlyArray<number>} eyes 目の並び
     * @returns {void}
     */
    presetDice(eyes) {
      dice.preset(eyes);
    },
  };
}
