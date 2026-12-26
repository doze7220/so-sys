/**
 * @file 項目のページを、どの場面でどの姿（絵だけ、薄い絵と文など）で見せるかを決める。
 */

import { openSheets, turnedSheets } from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';
import { PAGE_KIND } from '../core/pageKind.js';

/*
 * 姿を選ぶのは、片面の、絵のある項目のページだけ。ほかのページ（見開きのすべてのページを含む）は、いつも PLAIN。
 * 場面は、ページ番号で見分ける（寝ている面か、浮いている紙の表かでは分けない）。上から順に見て、最初に当てはまるものを使う。
 *   1. いま開いているページ（めくれて去っていく間も同じ）：scene.textFace（省くと READ）
 *   2. 指で覗いているページ：READ
 *   3. 1枚めくりか、表紙を開くめくりの行き先で、文を表示したことがある（scene.seen。省くと、ある）：READ
 *   4. 上に当てはまらない行き先：PICTURE（feel.pictureTime が0より大きく、文を表示したことがなければ HEADING）
 *   5. ほか（続けてめくるときに通り過ぎるページ）：PICTURE
 * 閉じている本の current は読んでいるページではないので、1と2は、本が開いているときだけ当てはめる。
 * 姿を足すときは、FACE、LOOKS、要るなら FALLBACKS に足す。
 */

/** ページの姿の名前 */
export const FACE = Object.freeze({
  PLAIN: 'plain',
  PICTURE: 'picture',
  READ: 'read',
  HEADING: 'heading',
});

/**
 * 姿の中身。紙と番号・見出しは、どの姿にもある。
 * @typedef {object} FaceLook
 * @property {'full' | 'dim' | null} picture 項目の絵（元の濃さ、薄く、描かない）
 * @property {boolean} text 本文と選択肢を描くなら true
 */

/** @type {Readonly<Record<string, Readonly<FaceLook>>>} 姿ごとの中身 */
const LOOKS = Object.freeze({
  [FACE.PLAIN]: Object.freeze({ picture: null, text: true }),
  [FACE.PICTURE]: Object.freeze({ picture: 'full', text: false }),
  [FACE.READ]: Object.freeze({ picture: 'dim', text: true }),
  [FACE.HEADING]: Object.freeze({ picture: null, text: false }),
});

/**
 * 絵の加工が間に合わないときに代える、加工の要らない姿。文が見える姿は、文が見える姿で代える。
 * @type {Readonly<Record<string, string>>}
 */
const FALLBACKS = Object.freeze({
  [FACE.READ]: FACE.PLAIN,
  [FACE.PICTURE]: FACE.HEADING,
});

/**
 * ページ番号から姿を答える関数。
 * @typedef {(page: number) => string} FaceOf
 */

/**
 * めくる動き1つ分の、姿を選ぶのに要ること。
 * @typedef {object} FaceMotion
 * @property {number} destination めくり終えたときに見えるページ
 * @property {boolean} reads 文を表示したことがあれば、めくれてくるときから文を見せる動き（1枚めくりと、
 *   表紙を開くめくり）なら true
 */

/**
 * 姿の中身を答える。
 * @param {string} face 姿（FACE の値）
 * @returns {Readonly<FaceLook>} 中身
 */
export function faceLook(face) {
  return LOOKS[face];
}

/**
 * 絵の加工が間に合わないときの代わりの姿を答える。
 * @param {string} face 姿（FACE の値）
 * @returns {string | null} 代わりの姿。代わりのない姿（絵の加工が要らない姿）は null
 */
export function fallbackFace(face) {
  return FALLBACKS[face] ?? null;
}

/**
 * 姿を選ぶページかを答える。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {number} number ページ番号
 * @returns {boolean} 片面の、絵のある項目のページなら true
 */
function hasFaces({ layout: { mode }, book }, number) {
  if (mode !== 'single') return false;
  const page = book.pageAt(number);
  return page.type === PAGE_KIND.ITEM && Boolean(page.picture);
}

/**
 * いま開いている所のページかを答える。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {number} number 項目のページ番号
 * @returns {boolean} 本が開いていて、そのページを開いていれば true
 */
function isOpen({ layout: { mode }, book }, number) {
  return book.closed === null && turnedSheets(mode, number) === book.turned(mode);
}

/**
 * 片面で、その枚数をめくり終えたときに見えるページ。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {number} turned めくり終えた枚数
 * @returns {number} ページ番号
 */
function pageShownAt({ layout: { mode }, book }, turned) {
  return openSheets(mode, book.pageCount, turned, turned).pages.single;
}

/**
 * 場面の決まり（このファイルの先頭）で姿を選ぶ関数を作る。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {FaceMotion | null} motion めくる動き（めくらないときは null）
 * @param {number | null} peeked 覗いている指のページ（覗いていなければ null）
 * @returns {FaceOf} 姿を答える関数
 */
function chooser(scene, motion, peeked) {
  const { layout: { mode }, book, textFace = FACE.READ, seen } = scene;
  return (number) => {
    if (number === null || !hasFaces(scene, number)) return FACE.PLAIN;
    if (isOpen(scene, number)) return textFace;
    if (peeked !== null && turnedSheets(mode, number) === turnedSheets(mode, peeked)) return FACE.READ;
    if (number !== motion?.destination) return FACE.PICTURE;
    const known = seen?.(book.pageAt(number).id) ?? true;
    if (motion.reads && known) return FACE.READ;
    return feel.pictureTime > 0 && !known ? FACE.HEADING : FACE.PICTURE;
  };
}

/**
 * これからめくるかもしれない紙の動き。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {Readonly<import('../book/pageTurn.js').TurnPlan>} plan 計画
 * @returns {FaceMotion} 動き
 */
function motionOfPlan(scene, { steps, first, end, turned }) {
  return {
    destination: pageShownAt(scene, turned),
    reads: !steps && (scene.book.closed !== null || end - first === 1),
  };
}

/**
 * いま浮いている紙の動き。めくり方は、上から順に、続けてめくる（plan が steps を持つ）、表紙か裏表紙を開く
 * （book.closed は、めくり終わるまで閉じた側のまま）、1枚めくり、まとめてめくる、と見分ける。
 * 続けてめくるときのほかの行き先は、浮いている束から求める（引き始めたあとの plan は使わない）。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @returns {FaceMotion | null} 浮いている紙がなければ null
 */
function motionOfLeaves(scene) {
  const { book, leaves, plan } = scene;
  if (leaves.length === 0) return null;
  if (plan?.steps) return motionOfPlan(scene, plan);
  const [{ direction, first, end }] = leaves;
  return {
    destination: pageShownAt(scene, direction > 0 ? end : first),
    reads: book.closed !== null || end - first === 1,
  };
}

/**
 * この1コマで置くページの姿。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @returns {FaceOf} 姿を答える関数
 */
export function shownFaces(scene) {
  const { book, leaves, peek } = scene;
  // 覗きは、めくっている間と閉じた本では効かない（bookPose.js と同じ）
  const peeked = peek && leaves.length === 0 && book.closed === null ? peek.page : null;
  return chooser(scene, motionOfLeaves(scene), peeked);
}

/**
 * 計画のとおりにめくるときの姿（画像を先に作るため）。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {Readonly<import('../book/pageTurn.js').TurnPlan>} plan これからめくるかもしれない計画
 * @returns {FaceOf} 姿を答える関数
 */
export function plannedFaces(scene, plan) {
  return chooser(scene, motionOfPlan(scene, plan), null);
}

/**
 * 紙か板を1つめくるときの姿（画像を先に作るため）。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {number} turned book.nextTurned が答える、めくった先の枚数
 * @returns {FaceOf} 姿を答える関数
 */
export function neighborFaces(scene, turned) {
  return chooser(scene, { destination: pageShownAt(scene, turned), reads: true }, null);
}

/**
 * 着いて文が出たあとの姿（続けてめくる行き先の画像を先に作るため）。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @returns {FaceOf} 姿を答える関数
 */
export function arrivedFaces(scene) {
  return (number) => (number !== null && hasFaces(scene, number) ? FACE.READ : FACE.PLAIN);
}

/**
 * ページを開いたままで見せる姿の並び（画像を先に作るためと、いま開いているページかを見分けるため）。
 * @param {import('./screenView.js').Scene} scene 描くもの。book は null でないこと
 * @param {number | null} number ページ番号
 * @returns {string[]} いま開いている所の、姿を選ぶページなら PICTURE と READ。ほかは空
 */
export function openFaces(scene, number) {
  return number !== null && hasFaces(scene, number) && isOpen(scene, number) ? [FACE.PICTURE, FACE.READ] : [];
}
