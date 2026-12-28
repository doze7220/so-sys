/**
 * @file ページに浮かぶアイテムの大きさと余白、アイテムのある項目の行と数の上限を決める。
 */

// 上限の根拠
// - 片面で本文の左に空く幅は、項目が9行で 17.5mm、10行で 13mm、11行で 8.4mm。
//   幅360の画面（1mm が 5.1px）では、11行だと 43px になり、触れられる範囲の下限 44px を下回る。
// - アイテムは4つまでなら、想定する画面のどれでも、縦（片面）と横（見開き）に重ならずに並ぶ。
// - 1ページの字数・行数や余白を変えるときは、この上限を見直す。

/**
 * アイテムの大きさと置き方。box（絵の大きさ）、gap（間）、hover（紙面から浮く高さ）は紙面の mm、
 * minTouch（触れられる範囲の下限）は CSS ピクセル、pictureRate（絵の割合）と
 * spreadCenterY（見開きで置く縦の位置）は割合。
 */
export const THING_SPEC = Object.freeze({
  box: 13,
  minTouch: 44,
  gap: 1.5,
  hover: 1.5,
  pictureRate: 0.82,
  spreadCenterY: 0.74,
});

/** アイテムのある項目の行の数の上限。超えると、道具が注意する。 */
export const THING_LINES_MAX = 10;
/** 1つの項目のアイテムの数の上限。超えると、道具が注意する。 */
export const THING_COUNT_MAX = 4;
