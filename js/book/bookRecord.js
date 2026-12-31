/**
 * @file 本ごとの、端末に残す記録の形と版を決め、読んだ値を検査し、書き、消す。
 */

import { readStored, removeStored, writeStored } from '../core/storage.js';
import { CHECK_DICE, FIGHT_DICE } from '../core/trialSpec.js';
import { DIE_FACES, STAT_MAX, STAT_MIN, statRange } from '../data/charSheetFormat.js';
import { EPILOGUE, storyStart } from '../data/itemFormat.js';
import { cleanOwnerName } from '../data/ownerName.js';
import { startMemory } from './bookMemory.js';
import { CROSSED_MAX } from './charSheet.js';
import { paperOf, totalSheets } from './sheetOrder.js';
import { LOSS } from './trials.js';

/** @typedef {import('./bookState.js').BookState} BookState */
/** @typedef {import('./bookFolds.js').BookFolds} BookFolds */
/** @typedef {import('./bookFolds.js').SavedFolds} SavedFolds */
/** @typedef {import('./bookMemory.js').SavedMemory} SavedMemory */
/** @typedef {import('./charSheet.js').SavedCharSheet} SavedCharSheet */
/** @typedef {import('./charSheet.js').CharSheetRow} CharSheetRow */
/** @typedef {import('./charSheet.js').StatShift} StatShift */
/** @typedef {import('./trials.js').SavedTrials} SavedTrials */
/** @typedef {import('./trials.js').SavedCheck} SavedCheck */
/** @typedef {import('./trials.js').SavedFight} SavedFight */
/** @typedef {import('./trials.js').Round} Round */
/** @typedef {import('../data/itemFormat.js').Item} Item */
/** @typedef {import('../data/charSheetFormat.js').StatRule} StatRule */
/** @typedef {import('../data/charSheetFormat.js').CharSheetRules} CharSheetRules */

/*
 * 記録は、本1冊につき1つ。名前は 'book:<本の id>'、形は { v, page, folds, creases, explained, owner?, memory?, shown?, sheet?, trials? }。
 * owner は本の持ち主の名前で、名前がないときは項目そのものを持たない。
 * memory は冒険の記憶（bookMemory.js の SavedMemory の形）で、項目を持たない本の記録には書かない。
 * shown は今回の冒険で文を表示した項目の ID の並び（shownItems.js）で、1つもないときと、項目を持たない本の記録には書かない。
 * sheet はキャラシートの数字、持ち物、取った印など（charSheet.js の SavedCharSheet の形）で、シートのない本の記録には書かない。
 * 読むときは使える欄だけを残し、足りない欄の初めの数字は charSheet.js が決める（乱数はここに持ち込まない）。
 * trials は判定と戦闘の途中（trials.js の SavedTrials の形）で、判定も戦闘も1つも残っていないときと、
 * シートのない本の記録には書かない。
 * 版の決まり：後から項目を足すときは、版を変えず、ない項目は最初の値とする。
 * ただし、記録があるのに memory がないときは、場面（place）を分からない（null）とする。
 * memory に reached がないときも、着いた項目（reached）は分からない（null）とする。
 * 今ある項目の意味を変えるときだけ、版を上げる。
 * 項目を足すときは、型 SavedRecord、parseRecord、save、renewedRecord に書き足す。
 *
 * 版 1 と版 2 は、ページ番号の指すページが違う（紙の並びが変わった）。
 * 版 1 の記録からは、explained・owner・memory だけを版 2 と同じ検査で引き継ぎ、
 * page・folds・creases は使わない（続きなし、折り目とシワは空）。shown と sheet と trials は読まない。書くのは、いつも版 2。
 */

/** 記録の版 */
const VERSION = 2;

/** ページ番号の意味が違う、前の版。名前と、説明を出したかと、記憶だけを引き継ぐ */
const FIRST_VERSION = 1;

/**
 * 検査を通した記録。folds・creases・explained は、そのまま createBookFolds に渡せる。
 * @typedef {SavedFolds & { page: number | null, owner?: string, memory?: SavedMemory,
 *   shown?: ReadonlyArray<string>, sheet?: Readonly<Partial<SavedCharSheet>>,
 *   trials?: SavedTrials }} SavedRecord
 *   page は、次に表紙をめくると開くページ（BookState の resume）。続きのページがなければ null
 *   （最初に開くページは、本によって違うので bookState.js が決める）。
 *   owner は、そろえた持ち主の名前（cleanOwnerName の結果）。名前がなければ持たない。
 *   memory は、冒険の記憶。本の項目を渡さずに読んだ記録は持たない。
 *   shown は、今回の冒険で文を表示した、本にある項目の ID（重なりなし）。1つもなければ持たない。
 *   sheet は、キャラシートの数字と持ち物と取った印。本のシートの決め方を渡さずに読んだ記録は持たない。
 *   stats は使える欄だけ（createCharSheet が足りない欄を決める）、belongings は使えるときだけ持つ。
 *   taken と done と fresh は必ず持つ。
 *   trials は、判定と戦闘の途中。本のシートの決め方を渡さずに読んだ記録と、1つも残らない記録は持たない
 */

/**
 * 本1冊の記録の口。
 * @typedef {object} BookRecord
 * @property {Readonly<SavedRecord>} saved 作るときに読んで検査した記録（save しても変わらない）
 * @property {(book: BookState, folds: BookFolds, owner?: string, memory?: SavedMemory,
 *   shown?: ReadonlyArray<string>, charSheet?: SavedCharSheet, trials?: SavedTrials) => void} save
 *   いまの状態を記録の形にして書く
 * @property {() => void} remove この本の記録を消す
 */

/**
 * 本の記録の口を作る。記録は、ここで1回だけ読む。
 * id が空の本では、読まず、書かず、消さない。
 * @param {string} id 本の識別子
 * @param {number} pageCount 本のページ数
 * @param {ReadonlyArray<Item>} [items] 本の項目。省くと（items を持たない本は undefined）、saved は memory と shown を持たない
 * @param {CharSheetRules} [rules] 本のシートの決め方（Book.sheet）。省くと（シートのない本）、saved は sheet と trials を持たない
 * @returns {BookRecord} 記録の口
 */
export function createBookRecord(id, pageCount, items, rules) {
  const key = id === '' ? null : `book:${id}`;
  const saved = parseRecord(key === null ? null : readStored(key), pageCount, items, rules);

  return {
    saved,

    /**
     * いまの状態を書く。書けなくても何もしない。
     * @param {BookState} book この本の状態（読むだけで変えない）
     * @param {BookFolds} folds この本の折り目の状態（読むだけで変えない）
     * @param {string} [owner] そろえた持ち主の名前。記録全体を書き直すので、名前があれば毎回渡す（省くか空の文字列なら、端末の名前は消える）
     * @param {SavedMemory} [memory] 冒険の記憶（BookMemory の snapshot）。省くと書かない。
     *   記録全体を書き直すので、項目を持つ本では毎回渡す（省くと、端末の記憶は消える）
     * @param {ReadonlyArray<string>} [shown] 今回の冒険で文を表示した項目の ID（ShownItems の snapshot）。
     *   省くか空なら書かない。記録全体を書き直すので、項目を持つ本では毎回渡す
     * @param {SavedCharSheet} [charSheet] キャラシートの値（CharSheet の snapshot）。省くと書かない。
     *   記録全体を書き直すので、シートのある本では毎回渡す（省くと、端末の数字と持ち物は消える）
     * @param {SavedTrials} [trials] 判定と戦闘の途中（Trials の snapshot）。省くか、判定も戦闘も1つもなければ書かない。
     *   記録全体を書き直すので、判定か戦闘のある本では毎回渡す（省くと、端末の結果は消える）
     * @returns {void}
     */
    save(book, folds, owner = '', memory, shown = [], charSheet, trials) {
      if (key === null) return;
      writeStored(key, {
        v: VERSION,
        page: book.resume,
        folds: folds.pages,
        creases: folds.creases,
        explained: folds.explained,
        ...(owner === '' ? {} : { owner }),
        ...(memory === undefined ? {} : { memory }),
        ...(shown.length === 0 ? {} : { shown }),
        ...(charSheet === undefined ? {} : { sheet: charSheet }),
        ...(trials === undefined || isEmptyTrials(trials) ? {} : { trials }),
      });
    },

    /**
     * この本の記録を消す。
     * @returns {void}
     */
    remove() {
      if (key !== null) removeStored(key);
    },
  };
}

/**
 * 持ち主の名前を違う名前にしたときの記録の値を作る。端末には書かない。
 * 名前と、説明を出したかと、渡された記憶だけを引き継ぎ、続きのページはなし（null）、折り目とシワは空にする。
 * 文を表示した項目（shown）と、キャラシートの数字と持ち物（sheet。決め直しになる）と、
 * 判定と戦闘の途中（trials）は引き継がない。
 * @param {string} owner そろえた持ち主の名前（cleanOwnerName の結果）。空の文字列は名前なし
 * @param {boolean} explained 折り目の説明を出したか
 * @param {SavedMemory} [memory] 引き継ぐ記憶（BookMemory の renewed()）。省くと持たない
 * @returns {Readonly<SavedRecord>} 凍結した記録
 */
export function renewedRecord(owner, explained, memory) {
  return Object.freeze({
    page: null,
    folds: Object.freeze([]),
    creases: Object.freeze([]),
    explained,
    ...(owner === '' ? {} : { owner }),
    ...(memory === undefined ? {} : { memory }),
  });
}

/**
 * 読んだ値を検査して、記録にする。版 2 はすべての項目を、版 1 は explained・owner・memory だけを使う。
 * ほかの版の値は、記録がないものとする。
 * @param {unknown} raw 端末から読んだ値（なければ null）
 * @param {number} pageCount 本のページ数
 * @param {ReadonlyArray<Item>} [items] 本の項目。省くと memory と shown を持たせない
 * @param {CharSheetRules} [rules] 本のシートの決め方。省くと sheet と trials を持たせない
 * @returns {Readonly<SavedRecord>} 凍結した記録（使えない値は、最初の値に置き換える）
 */
function parseRecord(raw, pageCount, items, rules) {
  const version = typeof raw === 'object' && raw !== null ? raw.v : undefined;
  const found = version === VERSION || version === FIRST_VERSION;
  const record = found ? raw : {};
  const { explained, owner } = record;
  // ページ番号を持つ項目は、番号の意味が同じ版からだけ読む
  const { page, folds, creases } = version === VERSION ? record : {};
  // shown は版 2 で足した項目なので、版 1 の記録からは読まない
  const shown = parseShown(version === VERSION ? record.shown : undefined, items);
  // そろえ直して変わる名前は、壊れた値として使わない
  const named = typeof owner === 'string' && owner !== '' && cleanOwnerName(owner) === owner;

  /** @type {Map<number, number>} 紙の番号 → 折ったページ（同じ紙は、先にあるほうを残す） */
  const folded = new Map();
  for (const foldedPage of Array.isArray(folds) ? folds : []) {
    const paper = paperOf(pageCount, foldedPage);
    if (paper !== null && !folded.has(paper)) folded.set(paper, foldedPage);
  }

  const paperCount = totalSheets('spread', pageCount);
  const creased = new Set((Array.isArray(creases) ? creases : [])
    .filter((paper) => Number.isInteger(paper) && paper >= 0 && paper < paperCount));
  for (const paper of folded.keys()) creased.add(paper);

  const memory = items === undefined ? undefined : parseMemory(found, record.memory, items);
  // sheet は版 2 で足した項目なので、版 1 の記録からは読まない
  const sheet = rules === undefined
    ? undefined
    : parseSheet(version === VERSION ? record.sheet : undefined, rules, items, memory?.place ?? null);
  // trials は版 2 で足した項目なので、版 1 の記録からは読まない
  const trials = rules === undefined
    ? undefined
    : parseTrials(version === VERSION ? record.trials : undefined, items, rules);

  return Object.freeze({
    page: paperOf(pageCount, page) === null ? null : page,
    folds: Object.freeze([...folded.values()]),
    creases: Object.freeze([...creased]),
    explained: explained === true,
    ...(named ? { owner } : {}),
    ...(memory === undefined ? {} : { memory }),
    ...(shown.length === 0 ? {} : { shown }),
    ...(sheet === undefined ? {} : { sheet }),
    ...(trials === undefined || isEmptyTrials(trials) ? {} : { trials }),
  });
}

/**
 * 読んだ、項目の ID の並び（文を表示した項目、シートの書き直しが済んだ項目、着いた項目）を検査する。
 * 本にない ID、文字列でない値、重なりは捨てる。
 * @param {unknown} raw 記録の shown、sheet.done、memory.reached の値
 * @param {ReadonlyArray<Item>} [items] 本の項目。省くと、何も残さない
 * @returns {ReadonlyArray<string>} 凍結した並び（並びでない値は空）
 */
function parseShown(raw, items = []) {
  const known = new Set(items.map((item) => item.id));
  const ids = Array.isArray(raw) ? raw.filter((id) => known.has(id)) : [];
  return Object.freeze([...new Set(ids)]);
}

/**
 * 読んだ、着いた項目を検査する。欠けや壊れがあると、着いた所を着いていないとみなしかねないので、
 * 場面が使えないとき、並びでないとき、文字列でない値が混ざるとき、いまの場面が入っていないときは、分からないとする。
 * @param {unknown} raw 記録の memory.reached の値
 * @param {string|null} place 検査した、いま居る場面（分からなければ null）
 * @param {ReadonlyArray<Item>} items 本の項目
 * @returns {ReadonlyArray<string>|null} 本にない ID と重なりを除いた凍結した並び。分からなければ null
 */
function parseReached(raw, place, items) {
  const usable = place !== null && Array.isArray(raw)
    && raw.every((id) => typeof id === 'string') && raw.includes(place);
  return usable ? parseShown(raw, items) : null;
}

/**
 * 読んだ記憶を検査する。記録そのものがなければ、始めて開いた本の値にする。
 * 記録はあるのに場面が使えないときは、場面を分からない（null）、破っていないとする
 * （守って読んだ人に「破った」と言わないため）。
 * @param {boolean} found 使える記録があったか
 * @param {unknown} raw 記録の memory の値
 * @param {ReadonlyArray<Item>} items 本の項目
 * @returns {SavedMemory} 凍結した記憶
 */
function parseMemory(found, raw, items) {
  const first = startMemory(items);
  if (!found) return first;
  const { place, reached, broken, adventures, epilogue, visits, picks } =
    typeof raw === 'object' && raw !== null ? raw : {};
  const known = items.some((item) => item.id === place);

  return Object.freeze({
    place: known ? place : null,
    reached: parseReached(reached, known ? place : null, items),
    broken: known && broken === true,
    adventures: isCount(adventures) ? adventures : first.adventures,
    epilogue: Object.values(EPILOGUE).includes(epilogue) ? epilogue : first.epilogue,
    // 本にない ID の行も捨てない（本を直して項目が戻ったときに、累計が残るように）
    visits: parseRows(visits,
      ({ id, arrived, read }) => (isId(id) && isCount(arrived) && isCount(read) ? { id, arrived, read } : null),
      ({ id }) => [id]),
    picks: parseRows(picks,
      ({ from, to, nth, count }) => (isId(from) && isId(to) && isCount(nth) && nth >= 1 && isCount(count)
        ? { from, to, nth, count }
        : null),
      ({ from, to, nth }) => [from, to, nth]),
  });
}

/**
 * 読んだキャラシートの値を検査し、使える分だけを残す。足りない欄と持ち物は持たせない
 * （createCharSheet が決める。ここでは乱数を引かない）。
 * 取った印（taken）は、本にある項目の ID と、空でない名前の行だけを残し、同じ組は先のものを残す。
 * lawful は false のときだけ false にする。持ち物が使えないときは、印も空にする
 * （持ち物だけが初めに戻って印が残ると、そのアイテムが二度と浮かばず、守って読んだ人が「持たずに選んだ」ことになるため）。
 * fresh が真偽でないとき（値がない、壊れているときを含む）は、いま居る場面が物語の始まりかで決める。
 * 前の記録を途中で開いた人は、始まりへ戻って選んだときに初めに戻り、始まりに居る人は、書き換えた数字が消えない。
 * @param {unknown} raw 記録の sheet の値
 * @param {CharSheetRules} rules 本のシートの決め方
 * @param {ReadonlyArray<Item>} [items] 本の項目
 * @param {string|null} place 検査した、いま居る場面（分からなければ null）
 * @returns {Readonly<Partial<SavedCharSheet>>} 凍結した値
 */
function parseSheet(raw, rules, items = [], place) {
  const { stats, belongings, taken, done, fresh } = typeof raw === 'object' && raw !== null ? raw : {};
  const rows = Array.isArray(stats) ? stats : [];
  const listed = Array.isArray(belongings)
    && belongings.every((name) => typeof name === 'string' && name !== '');
  const known = new Set(items.map((item) => item.id));

  return Object.freeze({
    stats: Object.freeze(rules.stats
      .map((rule) => parseStatRow(rows.find((row) => row?.name === rule.name), rule))
      .filter((row) => row !== null)),
    ...(listed ? { belongings: Object.freeze([...belongings]) } : {}),
    taken: parseRows(listed ? taken : [],
      ({ id, name, lawful }) => (known.has(id) && isId(name) ? { id, name, lawful: lawful !== false } : null),
      ({ id, name }) => [id, name]),
    done: parseShown(done, items),
    fresh: typeof fresh === 'boolean' ? fresh : place !== null && place === storyStart(items),
  });
}

/**
 * 読んだ数字の欄の行を検査する。初めの数字が、いまの決め方の範囲になければ使わない。
 * シートの数字か本当の値が使えなければ、両方を初めの数字にして前の数字をなくす
 * （シートの数字だけが残って、本当の値より大きくならないように）。
 * @param {object|undefined} row 欄の名前が合う行（なければ undefined）
 * @param {StatRule} rule 欄の決め方
 * @returns {Readonly<CharSheetRow>|null} 凍結した行。使えなければ null
 */
function parseStatRow(row, rule) {
  if (row === undefined) return null;
  const { first, value, truth, crossed } = row;
  const { min, max } = statRange(rule);
  if (!Number.isInteger(first) || first < min || first > max) return null;
  const whole = isStat(value) && isStat(truth);

  return Object.freeze({
    name: rule.name,
    first,
    value: whole ? value : first,
    truth: whole ? truth : first,
    crossed: Object.freeze(whole && Array.isArray(crossed) ? crossed.filter(isStat).slice(-CROSSED_MAX) : []),
  });
}

/**
 * 判定も戦闘も1つも残っていないか。
 * @param {SavedTrials} trials 判定と戦闘の途中
 * @returns {boolean} 1つもなければ true
 */
function isEmptyTrials({ checks, fights }) {
  return checks.length === 0 && fights.length === 0;
}

/**
 * 読んだ判定と戦闘の途中を検査する。本にある項目で、判定（戦闘）を持つものの行だけを残し、同じ ID は先のものを残す。
 * 戦闘は、使えない回が1つでもあれば、その戦闘ごと捨てる
 * （途中の回だけを捨てると、消したときに戻る数が合わなくなるため）。
 * @param {unknown} raw 記録の trials の値
 * @param {ReadonlyArray<Item>|undefined} items 本の項目。省くと、何も残さない
 * @param {CharSheetRules} rules 本のシートの決め方。戦闘の欄（fight）がなければ、戦闘は残さない
 * @returns {SavedTrials} 中まで凍結した値
 */
function parseTrials(raw, items = [], rules) {
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const { checks, fights } = typeof raw === 'object' && raw !== null ? raw : {};

  return Object.freeze({
    checks: parseRows(checks,
      (row) => (itemsById.get(row.id)?.check === undefined ? null : parseCheckRow(row)),
      ({ id }) => [id]),
    fights: parseRows(rules.fight === undefined ? [] : fights,
      (row) => (itemsById.get(row.id)?.fight === undefined ? null : parseFightRow(row, rules.fight.life)),
      ({ id }) => [id]),
  });
}

/**
 * 残してある判定の1行を検査する。
 * @param {object} row 読んだ行
 * @returns {SavedCheck|null} 知っている項目だけの行。使えなければ null
 */
function parseCheckRow({ id, limit, eyes }) {
  const kept = parseEyes(eyes, CHECK_DICE);
  return isStat(limit) && kept !== null ? { id, limit, eyes: kept } : null;
}

/**
 * 残してある戦闘の1行を検査する。
 * @param {object} row 読んだ行
 * @param {string} lifeName 戦闘で減る欄の名前
 * @returns {SavedFight|null} 知っている項目だけの行。どこか1つでも使えなければ null
 */
function parseFightRow({ id, before, rounds, fallen }, lifeName) {
  if (!isStat(before?.value) || !isStat(before?.truth) || !Array.isArray(rounds) || rounds.length === 0) return null;
  const kept = rounds.map((round) => parseRound(round, lifeName));
  if (kept.includes(null)) return null;

  return {
    id,
    before: Object.freeze({ value: before.value, truth: before.truth }),
    rounds: Object.freeze(kept),
    fallen: fallen === true,
  };
}

/**
 * 戦闘の1回を検査する。
 * @param {unknown} raw 読んだ回
 * @param {string} lifeName 戦闘で減る欄の名前
 * @returns {Readonly<Round>|null} 凍結した回。使えなければ null
 */
function parseRound(raw, lifeName) {
  const { eyes, skill, foeSkill, foeLost, lost } = typeof raw === 'object' && raw !== null ? raw : {};
  const kept = parseEyes(eyes, FIGHT_DICE);
  const shift = lost === null ? null : parseShift(lost, lifeName);
  const usable = kept !== null && isStat(skill) && isStat(foeSkill)
    && Number.isInteger(foeLost) && foeLost >= 0 && foeLost <= LOSS
    && (lost === null || shift !== null);
  return usable ? Object.freeze({ eyes: kept, skill, foeSkill, foeLost, lost: shift }) : null;
}

/**
 * 戦闘の1回で、読者の数字が実際に動いた数を検査する。
 * @param {unknown} raw 読んだ値
 * @param {string} lifeName 戦闘で減る欄の名前
 * @returns {Readonly<StatShift>|null} 凍結した値。使えなければ null
 */
function parseShift(raw, lifeName) {
  const { name, value, truth, before } = typeof raw === 'object' && raw !== null ? raw : {};
  const isMoved = (number) => Number.isInteger(number) && number >= -LOSS && number <= 0;
  const usable = name === lifeName && isMoved(value) && isMoved(truth) && isStat(before?.value)
    && Array.isArray(before.crossed) && before.crossed.length <= CROSSED_MAX && before.crossed.every(isStat);

  return usable
    ? Object.freeze({
      name,
      value,
      truth,
      before: Object.freeze({ value: before.value, crossed: Object.freeze([...before.crossed]) }),
    })
    : null;
}

/**
 * 残してあるダイスの目を検査する。
 * @param {unknown} raw 読んだ値
 * @param {number} count 目の個数
 * @returns {ReadonlyArray<number>|null} 凍結した写し。個数が違うか、1〜DIE_FACES の整数でない値があれば null
 */
function parseEyes(raw, count) {
  const usable = Array.isArray(raw) && raw.length === count
    && raw.every((eye) => Number.isInteger(eye) && eye >= 1 && eye <= DIE_FACES);
  return usable ? Object.freeze([...raw]) : null;
}

/**
 * 欄の数字として使える値か。
 * @param {unknown} value 調べる値
 * @returns {boolean} STAT_MIN〜STAT_MAX の整数なら true
 */
function isStat(value) {
  return Number.isInteger(value) && value >= STAT_MIN && value <= STAT_MAX;
}

/**
 * 累計、取った印、判定と戦闘の並びを1行ずつ検査する。使えない行は捨て、同じものを指す行は先のものを残す。
 * @template {object} Row
 * @param {unknown} raw 記録の並びの値
 * @param {(row: object) => Row|null} clean 行の中身を検査し、知っている項目だけの行にする（使えなければ null）
 * @param {(row: Row) => unknown[]} keyOf その行が何を指すかを表す値の並び
 * @returns {ReadonlyArray<Readonly<Row>>} 凍結した並び
 */
function parseRows(raw, clean, keyOf) {
  const rows = new Map();
  for (const value of Array.isArray(raw) ? raw : []) {
    const row = typeof value === 'object' && value !== null ? clean(value) : null;
    if (row === null) continue;
    const key = JSON.stringify(keyOf(row));
    if (!rows.has(key)) rows.set(key, Object.freeze(row));
  }
  return Object.freeze([...rows.values()]);
}

/**
 * 累計の ID として使える値か。
 * @param {unknown} value 調べる値
 * @returns {boolean} 空でない文字列なら true
 */
function isId(value) {
  return typeof value === 'string' && value !== '';
}

/**
 * 回数として使える値か。
 * @param {unknown} value 調べる値
 * @returns {boolean} 0 以上の安全な整数なら true
 */
function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}
