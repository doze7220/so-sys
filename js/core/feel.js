/**
 * @file 触り心地で変える数字の一覧と、いまの値を持つ。
 */

/*
 * 触り心地で変える数字はこのファイルにだけ書く。
 * 数字を足すときは、FEEL_ITEMS に1行足し、使う所で feel.<key> を読む。つまみは自動で増える。
 * 使う側は使うたびに feel.<key> を読む。別の定数に写すと、つまみで変えた値が効かなくなる。
 * initial は、min から step の整数倍の所に置く（ずれると、つまみの表示と合わない）。
 */

/**
 * 手触りの数字1つ分の定義。
 * @typedef {object} FeelItem
 * @property {string} key feel と setFeel で使う名前
 * @property {string} label 日本語の名前
 * @property {string} unit 単位（割合などの単位がない数字は空文字列）
 * @property {number} initial 最初の値
 * @property {number} min 下限
 * @property {number} max 上限
 * @property {number} step つまみの刻み
 */

/**
 * 手触りの数字の一覧。並びは、つまみを並べる順。
 * @type {ReadonlyArray<Readonly<FeelItem>>}
 */
export const FEEL_ITEMS = Object.freeze([
  { key: 'dragStart', label: 'ドラッグとみなす距離', unit: 'px', initial: 7, min: 2, max: 30, step: 1 },
  { key: 'gripMin', label: 'つかむ所から綴じ目までの長さの下限', unit: 'ページの幅の倍率', initial: 0.3, min: 0.1, max: 1, step: 0.05 },
  { key: 'commitRatio', label: 'めくれると判断する割合', unit: '', initial: 0.5, min: 0.1, max: 0.9, step: 0.05 },
  { key: 'enterRatio', label: '片面で戻る紙が、画面の外から綴じ目に現れるまでに引く割合', unit: '', initial: 0.25, min: 0.1, max: 0.5, step: 0.05 },
  { key: 'flickSpeed', label: '払ったとみなす速さ', unit: 'px/秒', initial: 380, min: 100, max: 1500, step: 20 },
  { key: 'flickWindow', label: '速さを測る時間', unit: '秒', initial: 0.1, min: 0.04, max: 0.3, step: 0.01 },
  { key: 'settleMax', label: '離してから倒れきるまでの秒数', unit: '秒', initial: 0.42, min: 0.1, max: 1.5, step: 0.02 },
  { key: 'settleMin', label: '倒れきるまでの秒数の下限', unit: '秒', initial: 0.1, min: 0.02, max: 0.5, step: 0.02 },
  { key: 'settleEase', label: '倒れぎわのゆるやかさ', unit: '', initial: 2.4, min: 1, max: 5, step: 0.1 },
  // curl の max は 2 未満にする。たわみが 2 以上になると、紙の傾きが 0〜π に収まらない
  // （たわみは curl より大きくならない。view/leafShape.js の leafBend）。
  { key: 'curl', label: '紙のたわみの最大の大きさ', unit: 'ラジアン', initial: 1.4, min: 0, max: 1.9, step: 0.05 },
  { key: 'curlSpeed', label: 'たわみが最大の約6割になる速さ', unit: 'ページの幅/秒', initial: 4, min: 0.5, max: 20, step: 0.5 },
  { key: 'curlFollow', label: 'たわみが速さに追いつく時間', unit: '秒', initial: 0.12, min: 0.02, max: 0.5, step: 0.02 },
  { key: 'curlStiffness', label: '枚数が増えるほど硬くなる度合い', unit: '', initial: 0.4, min: 0, max: 1, step: 0.05 },
  { key: 'lift', label: '持ち上がった紙が大きく見える度合い', unit: '', initial: 0.15, min: 0, max: 0.4, step: 0.01 },
  { key: 'leafShadow', label: '下の紙に落ちる影の濃さ', unit: '', initial: 0.34, min: 0, max: 0.8, step: 0.02 },
  { key: 'shadowReach', label: '下の紙に落ちる影の広がり', unit: 'ページの幅の倍率', initial: 0.2, min: 0, max: 0.6, step: 0.02 },
  { key: 'leafShade', label: 'めくっている紙の陰の濃さ', unit: '', initial: 0.3, min: 0, max: 0.8, step: 0.02 },
  // sheetOffset の max は 0.34 より大きくしない。40項目の本（紙41枚）の見開きの厚みは、41 × 0.34% で
  // ページの幅の 13.94%（約 8.8mm）になり、見開きの厚みに使える幅 9mm（view/layout.js の EDGE）に収まる。
  // この範囲なら、40項目の本は厚みが縮まず（ページの幅が画面の245画素以上のとき）、400要素の本より薄く、
  // 線も1枚に1本のままになる。0.36 以上にすると約 9.3mm になり、40項目の本も縮める側に入る。
  { key: 'sheetOffset', label: '紙1枚ごとのずれ幅（見開き）', unit: 'ページの幅の%', initial: 0.34, min: 0.1, max: 0.34, step: 0.02 },
  { key: 'lineGap', label: 'まとめた線の間隔', unit: 'px', initial: 1.5, min: 0.5, max: 4, step: 0.1 },
  { key: 'aimSpread', label: '狙った所から、開く所がずれる範囲', unit: '枚', initial: 3, min: 0, max: 10, step: 1 },
  { key: 'edgeGrab', label: '厚みをつかめる幅の下限', unit: 'px', initial: 44, min: 16, max: 120, step: 2 },
  { key: 'peekSpread', label: 'ずらしたときに厚みを広げる倍率', unit: '倍', initial: 3, min: 1, max: 4, step: 0.5 },
  // mm は紙面の長さ（core/pageSpec.js のページの幅に対する長さ）
  { key: 'peekMargin', label: 'ずらしたときの、画面の端との間', unit: 'mm', initial: 6, min: 0, max: 20, step: 1 },
  { key: 'peekTime', label: '本がずれる秒数', unit: '秒', initial: 0.3, min: 0.1, max: 1, step: 0.02 },
  { key: 'spineTap', label: '片面で、タップで戻る側を見せる右のふちの幅', unit: 'px', initial: 40, min: 12, max: 100, step: 2 },
  { key: 'closedMin', label: '閉じた本の最低の厚み', unit: 'mm', initial: 1.5, min: 0.5, max: 3, step: 0.5 },
  // closedMax の max は 7.5 より大きくしない。片面の配置は、ページの幅の 1.12 倍（約 70.6mm）を
  // 画面の幅に収めるので、7.5mm までなら、閉じた本の全体（63mm＋厚み）がはみ出さない。
  // view/layout.js の片面の EDGE（EDGE.single。7mm）と SPINE_GAP を変えるときは、ここも見直す
  // （見開きの EDGE は、この計算に関わらない）。
  { key: 'closedMax', label: '閉じた本の最高の厚み', unit: 'mm', initial: 7, min: 3, max: 7.5, step: 0.5 },
  { key: 'closedSheets', label: '最高の厚みになる枚数', unit: '枚', initial: 200, min: 25, max: 500, step: 25 },
  { key: 'fingerMax', label: '挟める指の本数', unit: '本', initial: 2, min: 1, max: 4, step: 1 },
  { key: 'fingerHold', label: '指の短い押しと長い押しを分ける時間', unit: '秒', initial: 0.4, min: 0.2, max: 1, step: 0.05 },
  { key: 'fingerReach', label: '挟み始められる、下の縁から内側の幅', unit: 'mm', initial: 10, min: 0, max: 20, step: 1 },
  { key: 'fingerZone', label: '挟み始められる、左の端からの幅', unit: 'ページの幅の倍率', initial: 0.5, min: 0.2, max: 1, step: 0.05 },
  { key: 'fingerEnter', label: '指が挟まる深さ（滑らせる距離）', unit: 'px', initial: 24, min: 8, max: 80, step: 2 },
  { key: 'fingerDepth', label: '挟んだ指の先が、紙の上へ出る長さ', unit: 'mm', initial: 6, min: 3, max: 14, step: 1 },
  { key: 'fingerPull', label: '指が抜ける距離', unit: 'px', initial: 16, min: 8, max: 60, step: 2 },
  { key: 'fingerGap', label: '挟んだ所の隙間の開き', unit: 'mm', initial: 2, min: 0.5, max: 5, step: 0.5 },
  // fingerPeekLift の max は 0.5 未満にする。0.5 は紙が立つ所なので、覗く紙はその手前で止める。
  { key: 'fingerPeekLift', label: '覗くときの、紙の持ち上がり', unit: '', initial: 0.4, min: 0.1, max: 0.45, step: 0.05 },
  // fingerPeekReturn の min は 0.5 より大きくする。紙が綴じ目を越えないと、表が見えない。
  { key: 'fingerPeekReturn', label: '片面で読み終えた側を覗くときの、紙の戻り', unit: '', initial: 0.75, min: 0.55, max: 0.9, step: 0.05 },
  { key: 'fingerPeekTime', label: '覗く紙が持ち上がる秒数', unit: '秒', initial: 0.24, min: 0.06, max: 0.6, step: 0.02 },
  { key: 'fingerTime', label: '指が入りきる・抜けきる秒数', unit: '秒', initial: 0.18, min: 0.06, max: 0.6, step: 0.02 },
  { key: 'fingerTouch', label: '指に触れられる幅の下限', unit: 'px', initial: 44, min: 24, max: 80, step: 2 },
  { key: 'fingerSpace', label: '近い指を離す間隔', unit: 'px', initial: 40, min: 20, max: 80, step: 2 },
  { key: 'foldSize', label: '折れる角の1辺', unit: 'mm', initial: 6, min: 3, max: 12, step: 0.5 },
  { key: 'foldReach', label: '角として反応する範囲の1辺', unit: 'mm', initial: 10, min: 5, max: 20, step: 1 },
  { key: 'foldTouch', label: '角として反応する範囲の下限', unit: 'px', initial: 44, min: 24, max: 80, step: 2 },
  { key: 'foldTap', label: '折る・戻すとみなす短い押しの時間', unit: '秒', initial: 0.4, min: 0.2, max: 1, step: 0.05 },
  { key: 'foldHold', label: '一覧が開くまで押し続ける時間', unit: '秒', initial: 3, min: 1, max: 6, step: 0.5 },
  // foldLift の max は 0.5 未満にする。0.5 は角が折り目の線まで来る所で、その先は折れて見える。
  { key: 'foldLift', label: '押している間の、角の持ち上がり', unit: '', initial: 0.3, min: 0.1, max: 0.45, step: 0.05 },
  { key: 'foldTime', label: '角が折れる・戻る秒数', unit: '秒', initial: 0.24, min: 0.06, max: 0.6, step: 0.02 },
  { key: 'listTime', label: '一覧が開く・閉じる秒数', unit: '秒', initial: 0.2, min: 0.06, max: 0.6, step: 0.02 },
  { key: 'listTouch', label: '一覧の1行の幅の下限', unit: 'px', initial: 44, min: 24, max: 80, step: 2 },
  { key: 'noteStay', label: '説明のメモが出ている時間', unit: '秒', initial: 6, min: 2, max: 15, step: 1 },
  { key: 'noteTime', label: '説明のメモが滑る秒数', unit: '秒', initial: 0.5, min: 0.1, max: 1.5, step: 0.05 },
  { key: 'nameStay', label: '名前を書いてから、めくれ始めるまでの時間', unit: '秒', initial: 0.6, min: 0, max: 2, step: 0.1 },
  { key: 'epilogueWait', label: '紙が止まってから、巻末の一言が浮かび始めるまでの時間', unit: '秒', initial: 0.6, min: 0, max: 3, step: 0.1 },
  { key: 'epilogueTime', label: '巻末の一言が浮かび上がる秒数', unit: '秒', initial: 2, min: 0.5, max: 6, step: 0.1 },
  { key: 'textWait', label: '紙が止まってから、絵だけを見せる時間', unit: '秒', initial: 0.8, min: 0, max: 3, step: 0.1 },
  { key: 'textTime', label: '文が浮かび上がる秒数（0ですぐ）', unit: '秒', initial: 0.4, min: 0, max: 2, step: 0.05 },
  { key: 'pictureDim', label: '文を重ねたときの、絵の濃さ', unit: '', initial: 0.5, min: 0, max: 1, step: 0.05 },
  { key: 'pictureTime', label: '絵が紙に見えてくるまでの秒数（0なら、めくれてくるときから見える）', unit: '秒', initial: 0, min: 0, max: 2, step: 0.1 },
  // mm は紙面の長さ
  { key: 'swipeShift', label: '払ったときに、文が動く大きさ', unit: 'mm', initial: 4, min: 0, max: 20, step: 1 },
  { key: 'swipeTime', label: '払ったときに、文が消える・現れる秒数', unit: '秒', initial: 0.2, min: 0, max: 1, step: 0.05 },
  { key: 'swipeStart', label: '上下に払ったとみなす距離', unit: 'px', initial: 30, min: 10, max: 100, step: 5 },
  { key: 'riffleNear', label: '選択肢と、名前を書いたあとに、隣へ1枚めくる秒数', unit: '秒', initial: 0.52, min: 0.2, max: 1.5, step: 0.02 },
  { key: 'riffleFull', label: '選択肢と、名前を書いたあとに、いちばん遠くへめくる秒数', unit: '秒', initial: 1.3, min: 0.5, max: 3, step: 0.05 },
  { key: 'riffleFar', label: 'いちばん長い秒数になる距離', unit: '枚', initial: 30, min: 5, max: 100, step: 5 },
  { key: 'riffleGrow', label: '距離で秒数が延びる曲がり具合（小さいほど、近いうちに延びる）', unit: '', initial: 0.6, min: 0.2, max: 1.5, step: 0.1 },
  { key: 'riffleEase', label: '紙が浮く間隔のかたより（大きいほど、出だしが速い）', unit: '', initial: 1.75, min: 1, max: 4, step: 0.05 },
  { key: 'riffleFirst', label: '続けてめくれるときの、最初の紙が倒れる秒数', unit: '秒', initial: 0.26, min: 0.1, max: 1, step: 0.02 },
  { key: 'riffleLast', label: '続けてめくれるときの、最後の紙が倒れる秒数', unit: '秒', initial: 0.46, min: 0.1, max: 1.5, step: 0.02 },
  { key: 'riffleAir', label: '同時に浮く紙の上限', unit: '枚', initial: 24, min: 4, max: 40, step: 2 },
  { key: 'riffleCount', label: '続けてめくれる回数の上限', unit: '回', initial: 45, min: 5, max: 100, step: 5 },
  { key: 'charSheetEdge', label: 'しまったシートの、端が見えている長さ', unit: 'px', initial: 44, min: 44, max: 120, step: 2 },
  { key: 'charSheetTime', label: 'シートが出る・戻る秒数', unit: '秒', initial: 0.3, min: 0.1, max: 1, step: 0.02 },
  { key: 'charSheetCommit', label: 'シートが出る・戻ると判断する割合', unit: '', initial: 0.25, min: 0.05, max: 0.9, step: 0.05 },
  { key: 'charSheetJoin', label: '続けて書いたとみなす時間', unit: '秒', initial: 1.6, min: 0.2, max: 4, step: 0.1 },
  { key: 'charSheetWrite', label: '鉛筆で数字を書く秒数', unit: '秒', initial: 0.4, min: 0, max: 2, step: 0.05 },
  { key: 'charSheetNod', label: 'しまったシートが、顔を出す高さ', unit: 'px', initial: 72, min: 0, max: 200, step: 4 },
  { key: 'charSheetNodTime', label: '顔を出して戻る秒数', unit: '秒', initial: 1.5, min: 0.3, max: 4, step: 0.1 },
  { key: 'charSheetLayTime', label: '戦闘のときに、シートが出てくる・戻る秒数', unit: '秒', initial: 0.4, min: 0.1, max: 1.5, step: 0.02 },
  { key: 'charSheetShake', label: 'シートが揺れる幅（0で揺れない）', unit: 'px', initial: 16, min: 0, max: 40, step: 1 },
  { key: 'charSheetShakeTime', label: 'シートが揺れる時間', unit: '秒', initial: 0.62, min: 0.2, max: 1.5, step: 0.02 },
  { key: 'diceRise', label: 'ダイスと相手のメモが現れる秒数（0ですぐ）', unit: '秒', initial: 0.2, min: 0, max: 1, step: 0.05 },
  { key: 'diceTime', label: 'ダイスが転がる時間', unit: '秒', initial: 1.15, min: 0.3, max: 3, step: 0.05 },
  { key: 'diceSpread', label: 'ダイスごとの、止まる時間の差', unit: '秒', initial: 0.28, min: 0, max: 1, step: 0.02 },
  { key: 'diceFar', label: 'ダイスが転がる距離', unit: 'px', initial: 620, min: 100, max: 1500, step: 20 },
  { key: 'diceEase', label: '転がる速さの減り方（大きいほど、止まりぎわがゆるやか）', unit: '', initial: 2.5, min: 1, max: 5, step: 0.1 },
  { key: 'diceHop', label: 'ダイスが跳ねる高さ', unit: 'px', initial: 46, min: 0, max: 120, step: 2 },
  { key: 'trialWrite', label: '結果の字を書く時間', unit: '秒', initial: 1.25, min: 0, max: 3, step: 0.05 },
  { key: 'thingWait', label: '紙が止まり、文が出てから、アイテムが浮かび始めるまでの時間', unit: '秒', initial: 0.4, min: 0, max: 3, step: 0.1 },
  { key: 'thingRise', label: 'アイテムが浮かび上がる秒数（0ですぐ）', unit: '秒', initial: 0.3, min: 0, max: 2, step: 0.05 },
  // thingSway の max は、次の2つを両方満たす値にする（値は core/thingSpec.js の THING_SPEC、長さは mm）。
  // ・浮く高さ hover より小さい。
  // ・触れられる範囲の余白（box ×（1 − pictureRate）÷ 2 ＝ 約1.17mm）を超えない（超えると、絵が範囲からはみ出す）。
  { key: 'thingSway', label: '浮かんだアイテムが上下する大きさ（0で止まる）', unit: 'mm', initial: 0.6, min: 0, max: 1, step: 0.1 },
  { key: 'thingSwayTime', label: '浮かんだアイテムが1回上下する秒数', unit: '秒', initial: 3, min: 1, max: 8, step: 0.5 },
  { key: 'thingFly', label: '取ったアイテムが、シートに届くまでの秒数', unit: '秒', initial: 0.5, min: 0.1, max: 2, step: 0.05 },
].map((item) => Object.freeze(item)));

/** いまの値の置き場。書き換えるのは setFeel と resetFeel だけ。 */
const values = Object.fromEntries(FEEL_ITEMS.map((item) => [item.key, item.initial]));

/**
 * いまの値。読むだけで、変えるときは setFeel か resetFeel を呼ぶ（代入すると例外になる）。
 * @type {Readonly<Record<string, number>>}
 */
export const feel = Object.freeze(Object.defineProperties({}, Object.fromEntries(
  FEEL_ITEMS.map(({ key }) => [key, { get: () => values[key], enumerable: true }]),
)));

/**
 * 値を1つ変える。範囲の外の値は、下限か上限に丸める（刻みには合わせない）。
 * 知らない名前と、数でない値（NaN と文字列を含む）は無視する。
 * @param {string} key FEEL_ITEMS の key
 * @param {number} value 新しい値
 * @returns {void}
 */
export function setFeel(key, value) {
  const item = FEEL_ITEMS.find((candidate) => candidate.key === key);
  if (!item || typeof value !== 'number' || Number.isNaN(value)) return;
  values[key] = Math.min(item.max, Math.max(item.min, value));
}

/**
 * すべての値を、最初の値に戻す。
 * @returns {void}
 */
export function resetFeel() {
  for (const item of FEEL_ITEMS) values[item.key] = item.initial;
}
