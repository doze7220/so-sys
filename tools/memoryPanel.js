/**
 * @file 冒険の記憶の表示を作る。
 */

import { ENDING } from '../js/data/itemFormat.js';

/**
 * 冒険の記憶の表示の操作の口。
 * @typedef {object} MemoryPanel
 * @property {HTMLElement} element 表示の全体。画面に置くのは呼び出し側が行う
 * @property {(memory: import('../js/book/bookMemory.js').SavedMemory,
 *   numberOf: (id: string) => number | null) => void} show いまの記憶に書き換える。
 *   numberOf は、いまの並びでの項目の番号を返す（本にない ID は null）
 */

/**
 * 項目の ID に、いまの番号を添える。
 * @param {string} id 項目の ID
 * @param {(id: string) => number | null} numberOf 項目の番号を返す（本にない ID は null）
 * @returns {string} 「ID（番号）」か「ID（本にない）」
 */
function formatItem(id, numberOf) {
  return `${id}（${numberOf(id) ?? '本にない'}）`;
}

/**
 * 今回の冒険で着いた項目を、表示する語にする。
 * @param {ReadonlyArray<string>|null} reached 着いた項目の ID。null は「分からない」
 * @param {(id: string) => number | null} numberOf 項目の番号を返す（本にない ID は null）
 * @returns {string} 「ID（番号）」の並びか、「なし」か「分からない」
 */
function formatReached(reached, numberOf) {
  if (reached === null) return '分からない';
  return reached.length > 0 ? reached.map((id) => formatItem(id, numberOf)).join('、') : 'なし';
}

/**
 * 記憶を、表示する行にする。回数が0だけの累計は出さない。
 * @param {import('../js/book/bookMemory.js').SavedMemory} memory 冒険の記憶
 * @param {(id: string) => number | null} numberOf 項目の番号を返す（本にない ID は null）
 * @returns {string[]} 表示する行
 */
function formatMemory({ place, reached, broken, adventures, visits, picks }, numberOf) {
  const visitLines = visits
    .filter(({ arrived, read }) => arrived > 0 || read > 0)
    .map(({ id, arrived, read }) => `  ${formatItem(id, numberOf)}: 着いた ${arrived}・読んだ ${read}`);
  const pickLines = picks
    .filter(({ count }) => count > 0)
    .map(({ from, to, nth, count }) => {
      // 巻末は項目ではないので、番号を尋ねない
      const target = to === ENDING ? ENDING : formatItem(to, numberOf);
      const order = nth >= 2 ? `（${nth}番目）` : '';
      return `  ${formatItem(from, numberOf)} → ${target}${order}: ${count}`;
    });
  return [
    `いま居る場面: ${place === null ? '分からない' : formatItem(place, numberOf)}`,
    `今回の冒険で着いた項目: ${formatReached(reached, numberOf)}`,
    `ルールを破った: ${broken ? 'はい' : 'いいえ'}`,
    `冒険した回数: ${adventures}`,
    '項目ごと:',
    ...(visitLines.length > 0 ? visitLines : ['  なし']),
    '選択肢ごと:',
    ...(pickLines.length > 0 ? pickLines : ['  なし']),
  ];
}

/**
 * 冒険の記憶の表示を作る。最初に show を呼ぶまでは「まだ」と出す。
 * 見た目はクラス名（bench-memory）を使って、読み込む側の HTML が決める。
 * @returns {MemoryPanel} 表示の操作の口
 */
export function createMemoryPanel() {
  const element = document.createElement('div');
  element.className = 'bench-memory';
  element.textContent = 'まだ';

  return {
    element,

    /**
     * いまの記憶に書き換える。
     * @param {import('../js/book/bookMemory.js').SavedMemory} memory 冒険の記憶
     * @param {(id: string) => number | null} numberOf 項目の番号を返す（本にない ID は null）
     * @returns {void}
     */
    show(memory, numberOf) {
      element.textContent = formatMemory(memory, numberOf).join('\n');
    },
  };
}
