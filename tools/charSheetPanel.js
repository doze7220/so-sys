/**
 * @file キャラシートの値の表示を作る。
 */

/**
 * キャラシートの表示の操作の口。
 * @typedef {object} CharSheetPanel
 * @property {HTMLElement} element 表示の全体。画面に置くのは呼び出し側が行う
 * @property {(snapshot: import('../js/book/charSheet.js').SavedCharSheet | null) => void} show
 *   いまの値に書き換える。シートのない本は null
 */

/**
 * 取ったアイテムの印を、表示する語にする。
 * @param {Readonly<import('../js/book/charSheet.js').TakenMark>} mark 取った印
 * @returns {string} 「名前（項目の ID・取り方）」
 */
function formatTaken({ id, name, lawful }) {
  return `${name}（${id}・${lawful ? 'ルールどおり' : 'ルールに反して'}）`;
}

/**
 * シートの値を、表示する行にする。
 * @param {import('../js/book/charSheet.js').SavedCharSheet} snapshot シートの値
 * @returns {string[]} 表示する行
 */
function formatCharSheet({ stats, belongings, taken, done }) {
  return [
    ...stats.map(({ name, value, truth, first }) => `${name}: シート ${value}・本当 ${truth}・初め ${first}`),
    `持ち物: ${belongings.length > 0 ? belongings.join('、') : 'なし'}`,
    `取ったアイテム: ${taken.length > 0 ? taken.map(formatTaken).join('、') : 'なし'}`,
    `書き直しが済んだ項目: ${done.length > 0 ? done.join('、') : 'なし'}`,
  ];
}

/**
 * キャラシートの表示を作る。最初に show を呼ぶまでは「まだ」と出す。
 * 見た目はクラス名（bench-memory）を使って、読み込む側の HTML が決める。
 * @returns {CharSheetPanel} 表示の操作の口
 */
export function createCharSheetPanel() {
  const element = document.createElement('div');
  element.className = 'bench-memory';
  element.textContent = 'まだ';

  return {
    element,

    /**
     * いまの値に書き換える。
     * @param {import('../js/book/charSheet.js').SavedCharSheet | null} snapshot シートの値。シートのない本は null
     * @returns {void}
     */
    show(snapshot) {
      element.textContent = snapshot === null ? 'なし' : formatCharSheet(snapshot).join('\n');
    },
  };
}
