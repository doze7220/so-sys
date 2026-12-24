/**
 * @file 道具の項目を並べる、畳める箱を作る。
 */

/**
 * 畳める箱の操作の口。
 * @typedef {object} BenchPanel
 * @property {HTMLElement} element 箱の全体。画面に置くのは呼び出し側が行う
 * @property {(label: string, element: HTMLElement) => void} addItem 見出しを付けて項目を足す
 */

/**
 * 畳んだ状態の箱を作る。開け閉めのボタンと、項目を並べる中身を持つ。
 * 見た目はクラス名（bench-*）を使って、読み込む側の HTML が決める。
 * @returns {BenchPanel} 箱の操作の口
 */
export function createBenchPanel() {
  const root = document.createElement('div');
  root.className = 'bench-panel';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'bench-toggle';

  const body = document.createElement('div');
  body.className = 'bench-body';

  /**
   * 中身の開け閉めを切り替え、ボタンの文字を合わせる。
   * @param {boolean} open 開くなら true
   * @returns {void}
   */
  function setOpen(open) {
    body.hidden = !open;
    toggle.textContent = open ? '道具を畳む' : '道具';
    toggle.setAttribute('aria-expanded', String(open));
  }

  toggle.addEventListener('click', () => setOpen(body.hidden));
  setOpen(false);
  root.append(toggle, body);

  return {
    element: root,

    /**
     * 見出しを付けて、項目を末尾に足す。
     * @param {string} label 項目の見出し
     * @param {HTMLElement} element 項目の中身
     * @returns {void}
     */
    addItem(label, element) {
      const item = document.createElement('div');
      item.className = 'bench-item';
      item.setAttribute('role', 'group');
      item.setAttribute('aria-label', label);

      const heading = document.createElement('div');
      heading.className = 'bench-label';
      heading.textContent = label;

      item.append(heading, element);
      body.append(item);
    },
  };
}
