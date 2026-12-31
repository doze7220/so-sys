/**
 * @file 次に出るダイスの目の入力欄と、判定の結果・戦闘の途中の表示を作る。
 */

import { createTrials } from '../js/book/trials.js';
import { FIGHT_DICE } from '../js/core/trialSpec.js';
import { loadBook } from '../js/data/bookLoader.js';
import { DIE_FACES } from '../js/data/charSheetFormat.js';

/** 入力欄の、目の区切り（空白と読点。全角は、半角にそろえてから分ける） */
const SEPARATORS = /[\s、,]+/;

/**
 * 判定と戦闘の表示の操作の口。
 * @typedef {object} TrialPanel
 * @property {HTMLElement} element 表示の全体。画面に置くのは呼び出し側が行う
 * @property {(bookDir: string) => Promise<void>} load エンジンで開く本を変えるたびに呼ぶ。名前と数字を引く本を読む
 * @property {(snapshot: import('../js/book/charSheet.js').SavedCharSheet | null) => void} holdSheet
 *   いまのシートの値を覚える（表示は変えない）。続く show より先に呼ぶ
 * @property {(snapshot: import('../js/book/trials.js').SavedTrials | null) => void} show
 *   いまの判定と戦闘の途中に書き換える。シートのない本は null
 */

/**
 * 入力欄の字を、目の並びにする。
 * @param {string} text 入力欄の字
 * @returns {number[] | null} 目の並び（空欄は、空の並び）。1〜DIE_FACES でない値があるか、FIGHT_DICE 個を超えたら null
 */
function parseEyes(text) {
  const eyes = text.normalize('NFKC').split(SEPARATORS).filter((word) => word !== '').map(Number);
  const usable = eyes.every((eye) => Number.isInteger(eye) && eye >= 1 && eye <= DIE_FACES);
  return usable && eyes.length <= FIGHT_DICE ? eyes : null;
}

/**
 * 次に出る目の入力欄とボタンを作る。Enter でも決まる。空で決めると、指定をなくす。
 * 使えない字があるときは、指定を変えずに知らせる。見た目はクラス名（bench-*）を使って、読み込む側の HTML が決める。
 * @param {(eyes: ReadonlyArray<number>) => void} preset 次に出る目を指定する
 * @returns {HTMLElement} 入力欄とボタンと、結果の知らせ
 */
export function createDicePresetForm(preset) {
  const form = document.createElement('form');

  const row = document.createElement('div');
  row.className = 'bench-row';

  const input = document.createElement('input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.placeholder = '3 4 2 1';
  input.setAttribute('aria-label', '次に出る目');

  const button = document.createElement('button');
  button.type = 'submit';
  button.textContent = '決める';

  const status = document.createElement('div');
  status.className = 'bench-memory';
  status.setAttribute('role', 'status');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const eyes = parseEyes(input.value);
    if (eyes === null) {
      status.textContent = `1〜${DIE_FACES} の目を、空白か読点で区切って、${FIGHT_DICE}個まで入れてください`;
      return;
    }
    preset(eyes);
    status.textContent = eyes.length > 0 ? `指定した目: ${eyes.join(' ')}` : '指定なし';
  });

  row.append(input, button);
  form.append(row, status);
  return form;
}

/**
 * 判定の様子を、表示する行にする。
 * @param {string} id 項目の ID
 * @param {Extract<import('../js/book/trials.js').TrialView, { kind: 'check' }>} view 判定の様子（結果のあるもの）
 * @returns {string[]} 表示する行
 */
function formatCheck(id, { stat, last }) {
  return [
    `判定 ${id}（${stat}）`,
    `  目 ${last.eyes.join(' ')}・合計 ${last.sum}・比べた数 ${last.limit}・${last.won ? '成功' : '失敗'}`,
  ];
}

/**
 * 戦闘の様子を、表示する行にする。
 * @param {Readonly<import('../js/book/trials.js').SavedFight>} fight 残してある戦闘
 * @param {Extract<import('../js/book/trials.js').TrialView, { kind: 'fight' }>} view 戦闘の様子
 * @returns {string[]} 表示する行
 */
function formatFight({ id, before, fallen }, { foe, stats, rounds }) {
  const results = { 1: '勝ち', 0: '引き分け', [-1]: '負け' };
  return [
    `戦闘 ${id}（相手: ${foe.name}）`,
    `  相手の${stats.life}: ${foe.life}`,
    `  戦闘の前の${stats.life}: シート ${before.value}・本当 ${before.truth}`,
    `  fallen: ${fallen ? 'はい' : 'いいえ'}`,
    ...rounds.map(({ eyes, own, foe: theirs, result }, index) => {
      const half = eyes.length / 2;
      return `  ${index + 1}回目: 目 ${eyes.slice(0, half).join(' ')} ／ ${eyes.slice(half).join(' ')}`
        + `・合計 ${own} 対 ${theirs}・${results[result]}`;
    }),
  ];
}

/**
 * 判定と戦闘の表示を作る。最初に show を呼ぶまでは「まだ」と出す。
 * 合計、成否、勝ち負け、相手の残りは、ここでは数えない。本の項目と渡された値から createTrials を作り、その of に尋ねる
 * （求め方は book/trials.js だけが持つ）。of はシートを読むだけなので、シートには snapshot だけを渡す。
 * 見た目はクラス名（bench-memory）を使って、読み込む側の HTML が決める。
 * @returns {TrialPanel} 表示の操作の口
 */
export function createTrialPanel() {
  const element = document.createElement('div');
  element.className = 'bench-memory';
  element.textContent = 'まだ';

  /** @type {import('../js/data/bookFormat.js').Book | null} 名前と数字を引く本。読み込み中は null */
  let book = null;
  /** load を呼んだ通し番号。最後に呼んだ本だけを使う */
  let loadCount = 0;
  let sheet = null;
  /** @type {import('../js/book/trials.js').SavedTrials | null | undefined} undefined は、まだ受け取っていない */
  let trials;

  /**
   * いま持っている値で、表示を書き直す。
   * @returns {void}
   */
  function render() {
    if (trials === undefined) return;
    if (trials === null) {
      element.textContent = 'なし';
      return;
    }
    if (book === null) {
      element.textContent = '本を読み込み中';
      return;
    }
    const views = createTrials({
      items: book.items,
      stats: book.sheet?.fight,
      saved: trials,
      sheet: /** @type {import('../js/book/charSheet.js').CharSheet} */ ({ snapshot: sheet }),
    });
    // 本を切り替える間は、本と値が食い違うことがあるので、様子の取れない行は出さない
    const lines = [
      ...trials.checks.flatMap(({ id }) => {
        const view = views.of(id);
        return view?.kind === 'check' ? formatCheck(id, view) : [];
      }),
      ...trials.fights.flatMap((fight) => {
        const view = views.of(fight.id);
        return view?.kind === 'fight' ? formatFight(fight, view) : [];
      }),
    ];
    element.textContent = lines.length > 0 ? lines.join('\n') : '残した結果はなし';
  }

  return {
    element,

    /**
     * 名前と数字を引く本を読む。
     * @param {string} bookDir 本のフォルダの場所
     * @returns {Promise<void>} 読み込みが終わると解決する
     */
    async load(bookDir) {
      loadCount += 1;
      const serial = loadCount;
      book = null;
      const data = await loadBook(bookDir);
      if (serial !== loadCount) return;
      book = data;
      render();
    },

    /**
     * いまのシートの値を覚える。
     * @param {import('../js/book/charSheet.js').SavedCharSheet | null} snapshot シートの値。シートのない本は null
     * @returns {void}
     */
    holdSheet(snapshot) {
      sheet = snapshot;
    },

    /**
     * いまの判定と戦闘の途中に書き換える。
     * @param {import('../js/book/trials.js').SavedTrials | null} snapshot 判定と戦闘の途中。シートのない本は null
     * @returns {void}
     */
    show(snapshot) {
      trials = snapshot;
      render();
    },
  };
}
