/**
 * @file 画面の位置に、本のどこ（挟んだ指とページの角を含む）か、折り目の一覧か、説明のメモが描かれているか、指を挟み始められる所か、浮かぶアイテムか、扉の名前の欄か、ダイスか、相手のメモか、選択肢（シートに覆われたものを含む）か、キャラクターシートかを答える。
 */

import { paperOf, turnedSheets } from '../book/sheetOrder.js';
import { feel } from '../core/feel.js';
import { PAGE_KIND } from '../core/pageKind.js';
import { bookPose } from './bookPose.js';
import { charSheetPartAt, charSheetPlace, coverPlace } from './charSheetPlace.js';
import { cornerAnchor, cornerReach } from './cornerPlace.js';
import { fingerEntryArea } from './fingerEntryPlace.js';
import { foldListPlace } from './foldListPlace.js';
import { foldNotePlace } from './foldNotePlace.js';
import { FOOT_ROOM, isOnPage } from './layout.js';
import { sheetsAt } from './stackView.js';
import { choiceRects, choiceWords, textFrame } from './textPlace.js';
import { floatingThings } from './thingPlace.js';
import { titlePagePlace } from './titlePagePlace.js';
import { placedTrial } from './trialPlace.js';

/**
 * 画面の位置にあるもの。
 * @typedef {object} BookHit
 * @property {'list' | 'note' | 'charSheet' | 'finger' | 'stack' | 'page' | 'cover' | 'desk'} kind 折り目の一覧、
 *   説明のメモ、キャラクターシート、挟んだ指、本の厚み、ページ、閉じた本の表紙か裏表紙、机（本のないところ）のどれか
 * @property {import('./charSheetPlace.js').CharSheetPart['part']} [part] シートのどこか（kind が 'charSheet' の
 *   ときだけ）
 * @property {string} [stat] 欄の名前（part が 'eraser' か 'pencil' のときだけ）
 * @property {number | null} [item] 触れた行の折ったページ。行のない所と紙の外は null（kind が 'list' のときだけ）
 * @property {boolean} [inside] 一覧の紙の上なら true（kind が 'list' のときだけ）
 * @property {number} [page] 指を挟んだページ（kind が 'finger' のときだけ）
 * @property {boolean} [here] いま開いている所に挟んだ指なら true（kind が 'finger' のときだけ）
 * @property {{ x: number } | null} [entry] 指を挟み始められる所なら、挟んだ指を見せる横の位置
 *   （CSS ピクセル）。ほかは null（kind が 'page' と 'desk' のときだけ）
 * @property {'left' | 'right'} [side] どちら側の厚みか（kind が 'stack' のときだけ）
 * @property {number} [grabbed] ページの外の端から、つかんだ所までの枚数（kind が 'stack' のときだけ。紙がなければ 0）
 * @property {boolean} [atSpine] 片面で、ページの右の端から feel.spineTap 以内なら true（kind が 'page' のときだけ）
 * @property {number | null} [corner] 角の反応する範囲なら、そのページ番号。ほかは null（kind が 'page' のときだけ）
 * @property {NameField | null} [nameField] 扉の名前の欄の押せる範囲なら、そのページと入力欄の置き方。
 *   ほかは null（kind が 'page' のときだけ）
 * @property {ChoiceHit | null} [choice] 選択肢の反応する範囲なら、その選択肢。ほかは null（kind が 'page' のときだけ）
 * @property {boolean} [covered] 選択肢に乗るシートに覆われた選択肢の反応する範囲なら true。このとき choice は null
 *   （kind が 'page' のときだけ）
 * @property {ThingHit | null} [thing] 浮かぶアイテムの触れられる範囲なら、そのアイテム。ほかは null
 *   （kind が 'page' のときだけ）
 * @property {boolean} [dice] ダイスの触れられる範囲なら true。このとき entry・thing・corner・nameField・choice は
 *   null、covered と atSpine は false（kind が 'page' のときだけ。ほかでは持たないか false）
 * @property {boolean} [foeMemo] ページに重なる相手のメモの上なら true。このとき thing・corner・nameField・choice は
 *   null、covered と atSpine は false。entry はそのまま（kind が 'page' のときだけ。ほかでは持たないか false）
 * @property {number} spineX いまの綴じ目の横の位置（CSS ピクセル）
 */

/**
 * 当たった選択肢。
 * @typedef {object} ChoiceHit
 * @property {number} page 選択肢のあるページ番号
 * @property {number} index ページの中で何番目の選択肢か（Page.choices の番号）
 * @property {string} to 行き先の項目の ID、または ENDING（ページ番号ではない）
 */

/**
 * 当たったアイテム。
 * @typedef {object} ThingHit
 * @property {number} page アイテムのある面のページ番号
 * @property {number} index ページの中で何番目のアイテムか（Page.things の番号）
 * @property {string} id アイテムのある項目の ID
 * @property {string} name 持ち物の名前
 * @property {import('../data/pictureFormat.js').Picture} picture 絵
 * @property {import('./thingPlace.js').ThingSpot} spot 置き場所
 */

/**
 * 扉の名前の欄に当たったときの、入力欄の置き方。
 * @typedef {object} NameField
 * @property {number} page 扉のページ番号
 * @property {number} x 入力欄の左端（CSS ピクセル）
 * @property {number} y 入力欄の上端（CSS ピクセル）
 * @property {number} width 入力欄の幅（CSS ピクセル）
 * @property {number} em 入力欄の文字の大きさ（CSS ピクセル）
 */

/**
 * 画面の位置にある指を返す。指に触れられるのは、横は指の中心から左右に feel.fingerTouch の半分か
 * 太さの半分の広いほう、縦は紙に隠れる境から、ページの下の端の FOOT_ROOM 下まで。
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {import('./bookPose.js').PoseFinger | null} 当たった指（複数なら横の位置が近いほう。なければ null）
 */
function fingerAt({ layout: { slots, pageHeight }, fingers }, x, y) {
  const floor = slots[0].y + pageHeight + FOOT_ROOM;
  let found = null;
  for (const finger of fingers) {
    const distance = Math.abs(x - finger.x);
    const reach = Math.max(feel.fingerTouch, finger.width) / 2;
    if (distance > reach || y < finger.coverY || y > floor) continue;
    if (!found || distance < Math.abs(x - found.x)) found = finger;
  }
  return found;
}

/**
 * 画面の位置がシートの紙の上なら、そのどこかを返す。シートの位置は本の動き（ずらしとめくり）に関わらないので、
 * ずらす前の配置から求める。行き先が画面の外の間は当たらない。道具は、行き先が出きった所のときと、
 * 選択肢に乗っている（lay の行き先が 1 の）ときだけ答える。たたかいの覚えの消しゴムは、選択肢に乗っていて、
 * 消せる（fight の undoable）ときだけ答える。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {import('./charSheetPlace.js').CharSheetPart | null} 紙の上でなければ null
 */
function charSheetAt({ layout, grid, charSheet }, x, y) {
  if (!charSheet || charSheet.goal === -1) return null;
  const { statCount, amount, rise, goal, lay, stats, fight } = charSheet;
  const place = charSheetPlace(layout, { grid, statCount, amount, rise, lay });
  const tools = goal === 1 || lay?.goal === 1;
  const undoRows = lay?.goal === 1 && fight?.undoable ? fight.rounds.length : 0;
  return charSheetPartAt(place, { names: stats.map(({ name }) => name), tools, undoRows }, x, y);
}

/**
 * 選択肢に乗るシートに覆われて選べない選択肢を、選択肢ごとに答える。行き先の位置（coverPlace の位置にずらした量を
 * 足した所。揺れは入れない）の紙が、選択肢の字の範囲（textPlace.js の choiceWords）に少しでも重なれば覆われている。
 * 覆われたかどうかは、ここだけで決める。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @returns {boolean[]} 乗せる項目の文のページの、choices の順の並び。シートの行き先が選択肢の上でなければ全部 false
 *   （乗せるページがなければ空の並び）
 */
export function coveredChoices({ layout, grid, charSheet }) {
  const lay = charSheet?.lay;
  if (!lay?.page.choices?.length) return [];
  const none = lay.page.choices.map(() => false);
  if (charSheet.goal === -1 || lay.goal !== 1) return none;
  const { statCount } = charSheet;
  const { paper } = coverPlace(layout, { grid, statCount, page: lay.page });
  const left = paper.x + lay.dx;
  const top = paper.y + lay.dy;
  const { ranges } = choiceWords(textFrame(layout.slots[0], layout.scale, grid), lay.page);
  return ranges.map((range) => range !== null
    && range.x < left + paper.width && left < range.x + range.width
    && range.y < top + paper.height && top < range.y + range.height);
}

/**
 * 画面の位置が指を挟み始められる所なら、挟んだ指を見せる横の位置を返す。範囲は fingerEntryPlace.js の
 * fingerEntryArea に尋ねる。本をずらしている間と、BookPose.entryX がないとき（閉じた本とめくっている間）はない。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {{ x: number } | null} 挟み始められる所でなければ null
 */
function entryAt({ shift }, { layout, entryX }, x, y) {
  if (shift || entryX === null) return null;
  const { left, right, top, bottom } = fingerEntryArea(layout);
  const inside = x >= left && x <= right && y >= top && y <= bottom;
  return inside ? { x: entryX } : null;
}

/**
 * 画面の位置がページの角の反応する範囲なら、そのページ番号を返す。範囲は、角の位置（cornerAnchor）から
 * 内側と下へ cornerReach の正方形。紙の面でないページ（見返し）、本をずらしている間、
 * 読み終えた側の面にはない。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {number | null} 角の範囲でなければ null
 */
function cornerAt({ shift, book }, { layout, places, readSide }, x, y) {
  if (shift) return null;
  const reach = cornerReach(layout);
  for (const { slot, page } of places) {
    if (slot === readSide || paperOf(book.pageCount, page) === null) continue;
    const anchor = cornerAnchor(slot);
    const inside = (x - anchor.x) * anchor.inward;
    const below = y - anchor.y;
    if (inside >= 0 && inside <= reach && below >= 0 && below <= reach) return page;
  }
  return null;
}

/**
 * 画面の位置がダイスの触れられる範囲かどうか。範囲は trialPlace.js の placedTrial の touch。ダイスを描いていない間
 * （本をずらしている間、紙が浮いている間、ダイスがない間）はない。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {boolean} ダイスの範囲なら true
 */
function diceAt(scene, pose, x, y) {
  const { shift, leaves, trial } = scene;
  if (shift || leaves.length > 0 || !trial?.dice || trial.dice.id !== trial.id) return false;
  const place = placedTrial(scene, pose);
  return place !== null && isInRect(place.touch, x, y);
}

/**
 * 画面の位置が、ページに重ねて描く相手のメモの紙の上かどうか。範囲は trialPlace.js の placedTrial の memo。
 * 本に差し込む形（tucked）は、ページの上では紙に隠れるので答えない。メモを描いていない間（本をずらしている間、
 * 紙が浮いている間、ダイスがない間）はない。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {boolean} メモの上なら true
 */
function foeMemoAt(scene, pose, x, y) {
  const { shift, leaves, trial } = scene;
  if (shift || leaves.length > 0 || !trial?.dice || trial.dice.id !== trial.id) return false;
  const memo = placedTrial(scene, pose)?.memo;
  return Boolean(memo) && !memo.tucked && isInRect(memo.paper, x, y);
}

/**
 * 画面の位置が浮かぶアイテムの触れられる範囲なら、そのアイテムを返す。範囲は thingPlace.js の floatingThings に
 * 尋ねる。本をずらしている間はない。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {ThingHit | null} アイテムの範囲でなければ null
 */
function thingAt(scene, pose, x, y) {
  if (scene.shift) return null;
  const found = floatingThings(scene, pose).find(({ spot }) => isInRect(spot.touch, x, y));
  return found ? { ...found, id: scene.things.id } : null;
}

/**
 * 画面の位置が扉の名前の欄の押せる範囲なら、入力欄の置き方を返す。本をずらしている間と、
 * 読み終えた側の面にはない。アイテムと角の範囲が先なので、呼ぶ側はどちらでもないときだけ尋ねる。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {NameField | null} 欄でなければ null
 */
function nameFieldAt({ shift, book }, { layout, places, readSide }, x, y) {
  if (shift) return null;
  for (const { slot, page } of places) {
    if (slot === readSide) continue;
    const content = book.pageAt(page);
    if (content.type !== PAGE_KIND.TITLE) continue;
    const { hit, input } = titlePagePlace(layout, slot, content);
    if (isInRect(hit, x, y)) return { page, ...input };
  }
  return null;
}

/**
 * 画面の位置が選択肢の反応する範囲なら、その選択肢を返す。シートに覆われた選択肢（coveredChoices）は、choice では
 * 答えず、covered で答える。本をずらしている間と、読み終えた側の面と、文が出ていない間（scene.textShown が false）
 * にはない。
 * アイテムと角の範囲が先なので、呼ぶ側はどちらでもないときだけ尋ねる。
 * @param {import('./screenView.js').Scene} scene 描いているもの
 * @param {import('./bookPose.js').BookPose} pose 本の各部のいまの位置
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {{ choice: ChoiceHit | null, covered: boolean }} 選択肢の範囲でなければ、choice は null で covered は false
 */
function choiceAt(scene, { layout, places, readSide }, x, y) {
  const { shift, book, grid, textShown, charSheet } = scene;
  const missed = { choice: null, covered: false };
  if (shift || textShown === false) return missed;
  for (const { slot, page } of places) {
    if (slot === readSide) continue;
    const content = book.pageAt(page);
    const rects = choiceRects(textFrame(slot, layout.scale, grid), content);
    const index = rects.findIndex((rect) => rect !== null && isInRect(rect, x, y));
    if (index < 0) continue;
    if (content === charSheet?.lay?.page && coveredChoices(scene)[index]) return { choice: null, covered: true };
    return { choice: { page, index, to: content.choices[index].to }, covered: false };
  }
  return missed;
}

/**
 * 画面の位置が範囲の中かどうか。右と下の端は含まない（大きさが 0 の範囲には当たらない）。
 * @param {{ x: number, y: number, width: number, height: number }} rect 範囲
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {boolean} 中なら true
 */
function isInRect(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

/**
 * 開いている一覧の、どこに当たるかを返す。行は、紙の余白の内側（inner）の中だけで調べる
 * （行の位置は inner の外に出ることがある）。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book と list は null でないこと
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {{ inside: boolean, item: number | null }} 紙の上かと、触れた行のページ番号
 */
function listAt({ layout, list, book }, x, y) {
  const { paper, inner, rows } = foldListPlace(layout, list, book.pageCount);
  const row = isInRect(inner, x, y) ? rows.find(({ left, width }) => x >= left && x < left + width) : undefined;
  return { inside: isInRect(paper, x, y), item: row?.page ?? null };
}

/**
 * 画面の位置に、本のどこが描かれているかを答える。状態は変えない。
 * 描く側と同じ bookPose の位置と枚数から答える。操作の受け取りは、配置から計算し直さず、ここに尋ねる。
 * 一覧とメモは本の手前にあるので、本が閉じていても、一覧の紙、説明のメモ、一覧の紙の外の順に調べる。
 * キャラクターシートはその次で、本のどの部分よりも先に調べる。帯の中の紙も 'charSheet'（part が 'none'）と答える。
 * ただし、しまってある（出た度合いが 0。顔を出している間も同じ）シートは、挟んである指に当たる所だけは指に譲り、
 * 'finger' と答える。片面の右のふちと右の厚みに重なる所は、譲らずにシートと答える。
 * 選択肢に乗っているシートは、指に譲らない。
 * 折り目の一覧が開いている間（開く途中を含み、閉じる途中を除く）は、メモのほかのどの位置でも 'list' と
 * 答える。閉じる途中の一覧は、ないものとする。説明のメモは、出る途中と戻る途中も 'note' と答える。
 * 指（BookPose.fingers）は、一覧とメモとキャラクターシートの次に調べ、本を左へずらしている間も 'finger' と答える。
 * 閉じた本では指を答えない。
 * 厚みは、縦はページの高さの範囲、横はページの外の端から外へ、厚みの幅か feel.edgeGrab の広いほうまで。
 * ページの上は、端の近くでもページとする。ページの角は 'page' のうちで、corner にページ番号を持つ
 * （角のすぐ外の厚みは 'stack'）。選択肢も 'page' のうちで、choice を持つ。角と重なる所は角とし、
 * 片面の右のふちと重なる所は選択肢とする（atSpine は false）。シートに覆われた選択肢の範囲は、choice が null で
 * covered が true（角と右のふちとの重なりは、選択肢と同じ）。
 * ダイスも 'page' のうちで、dice を持つ。指を挟み始められる所と重なる所もダイスとする。
 * 相手のメモも、ページに重なる所は 'page' のうちで、foeMemo を持つ。机の上のメモは机と答え、厚みに重なる所は
 * 厚みと答える。
 * 浮かぶアイテムも 'page' のうちで、thing を持つ。当たりは、挟んである指、ダイス、相手のメモ、アイテム、角、
 * 扉の名前の欄と選択肢の順に決め、アイテムに当たれば corner・nameField・choice は null、covered と atSpine は false。
 * 片面で本を左へずらしている間の厚みは、右（読み終えた側）だけで、左の厚みの所と、読み終えた側の無地の紙の上は
 * 机と答える。
 * 閉じている本は、表紙か裏表紙の上なら 'cover'、ほかは厚みの上も含めて机と答える。
 * @param {import('./screenView.js').Scene} scene 描いているもの。book が null のときは机と答える。
 *   grabbed は寝ている紙を数えるので、紙が動いていない状態で尋ねる。紙や本が動いている間に尋ねてよいのは、
 *   'note' と 'charSheet' かどうかだけ
 * @param {number} x 横の位置（CSS ピクセル）
 * @param {number} y 縦の位置（CSS ピクセル）
 * @returns {BookHit} その位置にあるもの
 */
export function hitBook(scene, x, y) {
  if (!scene.book) return { kind: 'desk', entry: null, spineX: scene.layout.spineX };
  const listed = scene.list && !scene.list.closing ? listAt(scene, x, y) : null;
  if (!listed?.inside && scene.note
    && isInRect(foldNotePlace(scene.layout, scene.note.amount).paper, x, y)) {
    return { kind: 'note', spineX: scene.layout.spineX };
  }
  if (listed) return { kind: 'list', ...listed, spineX: scene.layout.spineX };

  const sheet = charSheetAt(scene, x, y);
  const pose = bookPose(scene);
  if (sheet) {
    const { amount, lay } = scene.charSheet;
    const yields = amount === 0 && lay?.goal !== 1 && !scene.book.closed && fingerAt(pose, x, y) !== null;
    if (!yields) return { kind: 'charSheet', ...sheet, spineX: scene.layout.spineX };
  }
  const { layout, places, left, right, readSide } = pose;
  const { mode, spineX, slots, pageHeight } = layout;
  const base = { spineX };
  if (scene.book.closed) {
    // 片面の裏表紙は読み終えた側の場所にあるので、すべての面で調べる
    const covers = places.map(({ slot }) => slot);
    if (isOnPage({ ...layout, slots: covers }, x, y)) return { kind: 'cover', ...base };
    return { kind: 'desk', entry: null, ...base };
  }
  const finger = fingerAt(pose, x, y);
  if (finger) {
    const here = turnedSheets(mode, finger.page) === scene.book.turned(mode);
    return { kind: 'finger', page: finger.page, here, ...base };
  }
  if (diceAt(scene, pose, x, y)) {
    return {
      kind: 'page', dice: true, atSpine: false, entry: null, thing: null, corner: null, nameField: null,
      choice: null, covered: false, ...base,
    };
  }
  const entry = entryAt(scene, pose, x, y);
  // 読み終えた側の紙は、ページとしては答えない
  const pageSlots = places.map(({ slot }) => slot).filter((slot) => slot !== readSide);
  if (isOnPage({ ...layout, slots: pageSlots }, x, y)) {
    if (foeMemoAt(scene, pose, x, y)) {
      return {
        kind: 'page', foeMemo: true, atSpine: false, entry, thing: null, corner: null, nameField: null,
        choice: null, covered: false, ...base,
      };
    }
    const thing = thingAt(scene, pose, x, y);
    const corner = thing === null ? cornerAt(scene, pose, x, y) : null;
    const free = thing === null && corner === null;
    const nameField = free ? nameFieldAt(scene, pose, x, y) : null;
    const { choice, covered } = free ? choiceAt(scene, pose, x, y) : { choice: null, covered: false };
    const atSpine = thing === null && choice === null && !covered && mode === 'single'
      && x >= slots[0].x + slots[0].width - feel.spineTap;
    return { kind: 'page', atSpine, entry, thing, corner, nameField, choice, covered, ...base };
  }

  const top = slots[0].y;
  if (y < top || y >= top + pageHeight) return { kind: 'desk', entry, ...base };

  const sides = [['left', readSide ? null : left, -1], ['right', right, 1]];
  for (const [side, pose, outward] of sides) {
    if (!pose) continue;
    const distance = (x - pose.edge) * outward;
    if (distance >= 0 && distance <= Math.max(pose.stack.thickness, feel.edgeGrab)) {
      return { kind: 'stack', side, grabbed: sheetsAt(pose.stack, pose.sheets, distance), ...base };
    }
  }
  return { kind: 'desk', entry, ...base };
}
