/**
 * @file 判定と戦闘の途中（残した目、戦闘の回の並び）を持ち、結果の求め方、消し方、戻し方の決まりを守る。
 */

/*
 * 判定と戦闘の勝ち負け、相手の減る数（life）は、ここだけで求める（ほかで数え直さない）。
 * 相手の減る数（life）と合計と勝ち負けは持たず、残した目と比べる数（skill）と、相手の減った数から、そのつど求める（食い違わないため）。
 * シートの数字は持たず、変えるときは charSheet.js の口を呼ぶ。ルールを破ったかの記憶も持たない（bookMemory.js）。
 */

import { CHECK_DICE, FIGHT_DICE } from '../core/trialSpec.js';
import { CROSSED_MAX } from './charSheet.js';

/** 戦闘の1回で、負けた側の減る数（life）が減る量。 */
export const LOSS = 2;

/**
 * 残してある判定。
 * @typedef {object} SavedCheck
 * @property {string} id 項目の ID
 * @property {number} limit 最初に振る前のシートの数字（振り直しも、この数と比べる）
 * @property {ReadonlyArray<number>} eyes 最後に振った目
 */

/**
 * 戦闘の1回。
 * @typedef {object} Round
 * @property {ReadonlyArray<number>} eyes 目（前の半分が読者、後ろの半分が相手）
 * @property {number} skill そのときの読者の比べる数（skill）
 * @property {number} foeSkill 相手の比べる数（skill）
 * @property {number} foeLost 相手の減る数（life）が実際に減った数（0〜LOSS）
 * @property {Readonly<import('./charSheet.js').StatShift>|null} lost 読者の減る数（life）が実際に動いた数。動いていなければ null
 */

/**
 * 残してある戦闘。
 * @typedef {object} SavedFight
 * @property {string} id 項目の ID
 * @property {Readonly<{value: number, truth: number}>} before 1回目を書く直前の、減る欄のシートの数字と本当の値
 * @property {ReadonlyArray<Readonly<Round>>} rounds 回の並び（1つ以上）
 * @property {boolean} fallen 負けて、損な道を選んで先へ進んだか
 */

/**
 * 端末に残す形。snapshot の形も同じで、中まで凍結した値。
 * @typedef {object} SavedTrials
 * @property {ReadonlyArray<Readonly<SavedCheck>>} checks 判定
 * @property {ReadonlyArray<Readonly<SavedFight>>} fights 戦闘
 */

/**
 * 判定の結果。
 * @typedef {object} CheckOutcome
 * @property {'check'} kind 種類
 * @property {ReadonlyArray<number>} eyes 目
 * @property {number} sum 目の合計
 * @property {string} stat 比べる欄の名前
 * @property {number} limit 比べる数
 * @property {boolean} won 合計が比べる数以下か
 */

/**
 * 戦闘の1回の結果。
 * @typedef {object} FightOutcome
 * @property {'fight'} kind 種類
 * @property {ReadonlyArray<number>} eyes 目
 * @property {number} skill 読者の比べる数（skill）
 * @property {number} foeSkill 相手の比べる数（skill）
 * @property {number} own 読者の合計
 * @property {number} foe 相手の合計
 * @property {1|0|-1} result 読者の勝ちが 1、引き分けが 0、負けが -1
 */

/**
 * 判定か戦闘のいまの様子。
 * @typedef {Readonly<{kind: 'check', dice: number, stat: string, last: CheckOutcome|null}>
 *   |Readonly<{kind: 'fight', dice: number,
 *     foe: Readonly<{name: string, skill: number, life: number, crossed: ReadonlyArray<number>}>,
 *     stats: import('../data/charSheetFormat.js').FightStats,
 *     rounds: ReadonlyArray<FightOutcome>, last: FightOutcome|null, over: boolean}>} TrialView
 */

/**
 * 判定と戦闘の途中と、その口。
 * @typedef {object} Trials
 * @property {SavedTrials} snapshot いまの値（読み取り専用。凍結した値）
 * @property {(id: string) => TrialView|null} of 項目のいまの様子。判定も戦闘もない項目は null
 * @property {(id: string, eyes: ReadonlyArray<number>) => CheckOutcome|FightOutcome|null} outcome その目の結果
 * @property {(id: string, outcome: CheckOutcome|FightOutcome|null) => void} commit 書き終えた結果を残す
 * @property {(id: string) => boolean} undo 戦闘の最後の1回を消す
 * @property {(move: {from: string, to: string, good: boolean, place: string|null}) =>
 *   {unmet: boolean, rewritten: ReadonlyArray<Readonly<import('./charSheet.js').CharSheetRow>>}} choose
 *   選択肢を選んだときに呼ぶ
 * @property {() => void} restart 全部なくす
 */

/**
 * 判定の結果を作る。
 * @param {ReadonlyArray<number>} eyes 目
 * @param {string} stat 比べる欄の名前
 * @param {number} limit 比べる数
 * @returns {Readonly<CheckOutcome>} 凍結した結果
 */
function checkOutcome(eyes, stat, limit) {
  const sum = eyes.reduce((total, eye) => total + eye, 0);
  return Object.freeze({ kind: 'check', eyes: Object.freeze([...eyes]), sum, stat, limit, won: sum <= limit });
}

/**
 * 戦闘の1回の結果を作る。
 * @param {ReadonlyArray<number>} eyes 目（前の半分が読者、後ろの半分が相手）
 * @param {number} skill 読者の比べる数（skill）
 * @param {number} foeSkill 相手の比べる数（skill）
 * @returns {Readonly<FightOutcome>} 凍結した結果
 */
function fightOutcome(eyes, skill, foeSkill) {
  const half = eyes.length / 2;
  const total = (list, base) => list.reduce((sum, eye) => sum + eye, base);
  const own = total(eyes.slice(0, half), skill);
  const foe = total(eyes.slice(half), foeSkill);
  return Object.freeze({
    kind: 'fight', eyes: Object.freeze([...eyes]), skill, foeSkill, own, foe, result: Math.sign(own - foe),
  });
}

/**
 * 相手のいまの減る数（life）と、線を引いた前の数字を、回の並びから求める。
 * @param {number} life 本のデータの相手の減る数（life）
 * @param {ReadonlyArray<Round>} rounds 回の並び
 * @returns {{life: number, crossed: ReadonlyArray<number>}} いまの減る数（life）と、前の数字（古い順。CROSSED_MAX 個まで）
 */
function foeLife(life, rounds) {
  let now = life;
  const crossed = [];
  for (const { foeLost } of rounds) {
    if (foeLost === 0) continue;
    crossed.push(now);
    now = Math.max(0, now - foeLost);
  }
  return { life: now, crossed: Object.freeze(crossed.slice(-CROSSED_MAX)) };
}

/**
 * 判定の行を、呼び出し側の値を共有しない凍結した写しにする。
 * @param {SavedCheck} check 判定の行（書き換えない）
 * @returns {Readonly<SavedCheck>} 凍結した写し
 */
function freezeCheck({ id, limit, eyes }) {
  return Object.freeze({ id, limit, eyes: Object.freeze([...eyes]) });
}

/**
 * 戦闘の行を、呼び出し側の値を共有しない凍結した写しにする。
 * @param {SavedFight} fight 戦闘の行（書き換えない）
 * @returns {Readonly<SavedFight>} 凍結した写し
 */
function freezeFight({ id, before, rounds, fallen }) {
  const freezeLost = (lost) => (lost === null ? null : Object.freeze({
    ...lost,
    before: Object.freeze({ value: lost.before.value, crossed: Object.freeze([...lost.before.crossed]) }),
  }));
  return Object.freeze({
    id,
    before: Object.freeze({ value: before.value, truth: before.truth }),
    rounds: Object.freeze(rounds.map((round) => Object.freeze({
      ...round, eyes: Object.freeze([...round.eyes]), lost: freezeLost(round.lost),
    }))),
    fallen,
  });
}

/**
 * 判定と戦闘の途中を作る。作るときは onChange を呼ばない。
 * @param {object} options 作るもとの値
 * @param {ReadonlyArray<import('../data/itemFormat.js').Item>} [options.items] 本の項目
 *   （items を持たない本は undefined）
 * @param {import('../data/charSheetFormat.js').FightStats} [options.stats] 戦闘に使う欄（Book.sheet?.fight）
 * @param {SavedTrials} [options.saved] 保存してあった値。検査を通した値を渡す（ここでは検査し直さない。書き換えない）
 * @param {import('./charSheet.js').CharSheet} options.sheet シートの数字と持ち物
 * @param {() => void} [options.onChange] 値を変えたあとに、1回呼ぶ
 * @returns {Trials} 新しい状態
 */
export function createTrials({ items = [], stats, saved, sheet, onChange = () => {} }) {
  const itemsById = new Map(items.map((item) => [item.id, item]));
  let state = freezeState(saved?.checks ?? [], saved?.fights ?? []);

  /**
   * 判定と戦闘の並びから、凍結した値を作る。
   * @param {ReadonlyArray<SavedCheck>} checks 判定
   * @param {ReadonlyArray<SavedFight>} fights 戦闘
   * @returns {SavedTrials} 凍結した値
   */
  function freezeState(checks, fights) {
    return Object.freeze({
      checks: Object.freeze(checks.map(freezeCheck)),
      fights: Object.freeze(fights.map(freezeFight)),
    });
  }

  /**
   * 名前の欄のいまの行を返す。
   * @param {string} name 欄の名前
   * @returns {Readonly<import('./charSheet.js').CharSheetRow>|undefined} 行。その欄がなければ undefined
   */
  const rowOf = (name) => sheet.snapshot.stats.find((row) => row.name === name);

  /**
   * 項目の判定か戦闘の決まりを返す。使う欄がシートにないものは、ないものとする。
   * @param {string} id 項目の ID
   * @returns {{check: import('../data/trialFormat.js').CheckRule}
   *   |{fight: import('../data/trialFormat.js').FightRule}|null} 決まり。どちらもなければ null
   */
  function ruleOf(id) {
    const { check, fight } = itemsById.get(id) ?? {};
    if (check !== undefined && rowOf(check.stat) !== undefined) return { check };
    if (fight !== undefined && stats !== undefined
      && rowOf(stats.skill) !== undefined && rowOf(stats.life) !== undefined) return { fight };
    return null;
  }

  /**
   * 残してある判定の行を返す。
   * @param {string} id 項目の ID
   * @returns {Readonly<SavedCheck>|undefined} 行
   */
  const checkOf = (id) => state.checks.find((check) => check.id === id);

  /**
   * 残してある戦闘の行を返す。
   * @param {string} id 項目の ID
   * @returns {Readonly<SavedFight>|undefined} 行
   */
  const fightOf = (id) => state.fights.find((fight) => fight.id === id);

  /**
   * 同じ ID の行を差し替える（なければ末尾に足し、null なら取り除く）。onChange は呼ばない。
   * @param {'checks'|'fights'} key 並びの名前
   * @param {string} id 項目の ID
   * @param {SavedCheck|SavedFight|null} next 新しい行
   * @returns {void}
   */
  function put(key, id, next) {
    const list = state[key];
    const found = list.some((row) => row.id === id);
    let rows;
    if (next === null) rows = list.filter((row) => row.id !== id);
    else rows = found ? list.map((row) => (row.id === id ? next : row)) : [...list, next];
    const lists = { ...state, [key]: rows };
    state = freezeState(lists.checks, lists.fights);
  }

  /**
   * 読者が戦闘に負けているか（最後の1回が負けで、シートの減る数（life）が 0）。
   * @param {Readonly<SavedFight>|undefined} fight 戦闘の行
   * @returns {boolean} 負けていれば true
   */
  function isDefeated(fight) {
    const last = fight?.rounds.at(-1);
    if (last === undefined) return false;
    return fightOutcome(last.eyes, last.skill, last.foeSkill).result === -1 && rowOf(stats.life).value === 0;
  }

  /**
   * 戦闘の決着がついているか（相手の減る数（life）が 0 か、読者が負けている）。
   * 減る数（life）が 0 のまま始めた戦闘も、1回は振れる（読者が自分で 0 と書いた場合に、振れなくならないように）。
   * @param {import('../data/trialFormat.js').FightRule} rule 相手
   * @param {Readonly<SavedFight>|undefined} fight 戦闘の行
   * @returns {boolean} 決着がついていれば true
   */
  const isOver = (rule, fight) => foeLife(rule.life, fight?.rounds ?? []).life === 0 || isDefeated(fight);

  /**
   * いまの値で、得な道を選ぶ条件を満たしていないかを返す。
   * @param {string} id 項目の ID
   * @returns {boolean} 判定は結果がないか失敗、戦闘は相手の減る数（life）が残っていれば true。どちらもない項目は false
   */
  function isUnmet(id) {
    const rule = ruleOf(id);
    if (rule === null) return false;
    if (rule.check !== undefined) {
      const kept = checkOf(id);
      return kept === undefined || !checkOutcome(kept.eyes, rule.check.stat, kept.limit).won;
    }
    return foeLife(rule.fight.life, fightOf(id)?.rounds ?? []).life > 0;
  }

  return {
    /**
     * いまの値。
     * @returns {SavedTrials} 凍結した値
     */
    get snapshot() {
      return state;
    },

    /**
     * 項目のいまの様子。
     * @param {string} id 項目の ID
     * @returns {TrialView|null} 凍結した値。判定も戦闘もない項目は null
     */
    of(id) {
      const rule = ruleOf(id);
      if (rule === null) return null;
      if (rule.check !== undefined) {
        const { stat } = rule.check;
        const kept = checkOf(id);
        const last = kept === undefined ? null : checkOutcome(kept.eyes, stat, kept.limit);
        return Object.freeze({ kind: 'check', dice: CHECK_DICE, stat, last });
      }
      const { name, skill, life } = rule.fight;
      const fight = fightOf(id);
      const rounds = Object.freeze((fight?.rounds ?? [])
        .map((round) => fightOutcome(round.eyes, round.skill, round.foeSkill)));
      return Object.freeze({
        kind: 'fight',
        dice: FIGHT_DICE,
        foe: Object.freeze({ name, skill, ...foeLife(life, fight?.rounds ?? []) }),
        stats: Object.freeze({ ...stats }),
        rounds,
        last: rounds.at(-1) ?? null,
        over: isOver(rule.fight, fight),
      });
    },

    /**
     * その目の結果を返す。状態は変えない。
     * @param {string} id 項目の ID
     * @param {ReadonlyArray<number>} eyes 目（判定は CHECK_DICE 個、戦闘は FIGHT_DICE 個）
     * @returns {CheckOutcome|FightOutcome|null} 凍結した結果。判定も戦闘もない項目と、決着のあとの戦闘は null
     */
    outcome(id, eyes) {
      const rule = ruleOf(id);
      if (rule === null) return null;
      if (rule.check !== undefined) {
        const { stat } = rule.check;
        return checkOutcome(eyes, stat, checkOf(id)?.limit ?? rowOf(stat).value);
      }
      if (isOver(rule.fight, fightOf(id))) return null;
      return fightOutcome(eyes, rowOf(stats.skill).value, rule.fight.skill);
    },

    /**
     * 書き終えた結果を残す。振ったときの1回につき、1回だけ呼ぶ。
     * 判定は、初めてのときだけ比べる数を残して cost を減らし、目は毎回上書きする。戦闘は1回を足す。
     * null と、決着のあとの戦闘では、何もしない。
     * @param {string} id 項目の ID
     * @param {CheckOutcome|FightOutcome|null} outcome outcome が返した値
     * @returns {void}
     */
    commit(id, outcome) {
      const rule = ruleOf(id);
      if (rule === null || outcome === null) return;
      if (rule.check !== undefined) {
        const kept = checkOf(id);
        put('checks', id, { id, limit: kept?.limit ?? outcome.limit, eyes: outcome.eyes });
        if (kept === undefined && rule.check.cost > 0) sheet.adjust(rule.check.stat, -rule.check.cost);
        onChange();
        return;
      }
      const fight = fightOf(id);
      if (isOver(rule.fight, fight)) return;
      const { value, truth } = rowOf(stats.life);
      const foeLost = outcome.result === 1
        ? Math.min(LOSS, foeLife(rule.fight.life, fight?.rounds ?? []).life)
        : 0;
      const lost = outcome.result === -1 ? sheet.adjust(stats.life, -LOSS) : null;
      const round = { eyes: outcome.eyes, skill: outcome.skill, foeSkill: outcome.foeSkill, foeLost, lost };
      put('fights', id, {
        id,
        before: fight?.before ?? { value, truth },
        rounds: [...(fight?.rounds ?? []), round],
        fallen: false,
      });
      onChange();
    },

    /**
     * 戦闘の最後の1回を消す。読者の減る数（life）が減った回なら、シートの数字を戻す。1回も残らなければ、初めの形にする。
     * @param {string} id 項目の ID
     * @returns {boolean} 消したら true（消したら onChange を呼ぶ）
     */
    undo(id) {
      const fight = fightOf(id);
      if (fight === undefined) return false;
      const rounds = fight.rounds.slice(0, -1);
      const { lost } = fight.rounds.at(-1);
      put('fights', id, rounds.length === 0 ? null : { ...fight, rounds, fallen: false });
      if (lost !== null) sheet.revert(lost);
      onChange();
      return true;
    },

    /**
     * 選択肢を選んだときに、charSheet.choose より先に1回呼ぶ。次の順に行う。
     * 1. unmet を、変える前の値で決める：good で、かつ、判定なら結果がないか失敗、戦闘なら相手の減る数（life）が残っている。
     *    good でない道と、判定も戦闘もない項目は false。
     * 2. 前へ戻って別の道へ進むとき（place が分かっていて、from も to も place でない）、fallen の戦闘の、減る欄の数字を
     *    1回目の前の数字に戻し、その戦闘を始まる前の形にする。
     * 3. from が戦闘で、good でない道を選び、読者が負けていれば、その戦闘を fallen にする。
     * 呼ぶ側は、返した unmet と charSheet.choose の unmet のどちらかが true なら、破ったかの判定に true を渡す。
     * @param {object} move 選んだ選択肢
     * @param {string} move.from 選択肢のある項目の ID
     * @param {string} move.to 行き先の項目の ID か、ENDING
     * @param {boolean} move.good 得な道か
     * @param {string|null} move.place いま居る場面（bookMemory の値。分からなければ null）
     * @returns {{unmet: boolean, rewritten: ReadonlyArray<Readonly<import('./charSheet.js').CharSheetRow>>}}
     *   unmet は 1 の値。rewritten は、2 でシートの数字が変わった欄の、戻す前の行（凍結。多くて1つ）
     */
    choose({ from, to, good, place }) {
      const unmet = good && isUnmet(from);
      let changed = false;
      let rewritten = null;
      if (place !== null && from !== place && to !== place) {
        // 新しいほうから戻し、いちばん古い戦闘の前の数字が残るようにする。
        for (const { id, before, fallen } of [...state.fights].reverse()) {
          if (!fallen) continue;
          put('fights', id, null);
          const old = stats === undefined ? null : sheet.setBack(stats.life, before);
          rewritten ??= old;
          changed = true;
        }
      }
      const fight = fightOf(from);
      if (!good && fight !== undefined && ruleOf(from) !== null && isDefeated(fight)) {
        put('fights', from, { ...fight, fallen: true });
        changed = true;
      }
      if (changed) onChange();
      return { unmet, rewritten: Object.freeze(rewritten === null ? [] : [rewritten]) };
    },

    /**
     * 判定と戦闘を全部なくす。charSheet.js の onRestore から呼ぶ。
     * onRestore は charSheet の choose の途中で呼ばれ、1回の choose で2回呼ばれることもあるので、
     * ここからシートの口は呼ばない。onChange も呼ばない（続けて charSheet の onChange が記録に書くため）。
     * @returns {void}
     */
    restart() {
      state = freezeState([], []);
    },
  };
}
