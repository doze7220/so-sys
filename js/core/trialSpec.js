/**
 * @file 判定と戦闘の決まった値（振るダイスの数）と、紙面に収めるための上限（相手の名前、行数、選択肢の字数、欄の数）を決める。
 */

/** 判定で振るダイスの数。 */
export const CHECK_DICE = 2;
/** 戦闘の1回で振るダイスの数。前の半分が読者、後ろの半分が相手。 */
export const FIGHT_DICE = 4;

// 下の上限と画面の関係
// 判定と戦闘のあるページには、ダイス・シート・言葉を同時に置く。
// TRIAL_LINES_MAX（9行）・FIGHT_CHOICE_MAX（6字）・FIGHT_STAT_MAX（3欄）までなら、
// 対象にする画面（縦と横のスマートフォン、タブレット、PC）のどれでも、この3つが重ならない。

/** 相手の名前の字数の上限。 */
export const FOE_NAME_MAX = 8;
/** 判定か戦闘のある項目の、行数の上限。 */
export const TRIAL_LINES_MAX = 9;
/** 戦闘のある項目の、選択肢の文の字数の上限。 */
export const FIGHT_CHOICE_MAX = 6;
/** 戦闘のある本の、数字の欄の数の上限。 */
export const FIGHT_STAT_MAX = 3;
