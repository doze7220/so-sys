/**
 * @file 手触りの数字のつまみと、いまの値の一覧を作る。
 */

import { FEEL_ITEMS, feel, resetFeel, setFeel } from '../js/core/feel.js';

/**
 * いまの値を、刻みの小数の桁数にそろえた文字にする。
 * @param {Readonly<import('../js/core/feel.js').FeelItem>} item 数字の定義
 * @returns {string} 表示する値
 */
function formatValue({ key, step }) {
  const decimals = String(step).split('.')[1]?.length ?? 0;
  return feel[key].toFixed(decimals);
}

/**
 * 値の一覧の1行を作る。
 * @param {Readonly<import('../js/core/feel.js').FeelItem>} item 数字の定義
 * @returns {string} 「key: 値, // 名前（単位）」の形の行（単位がない数字は、かっこを付けない）
 */
function formatLine(item) {
  const unit = item.unit ? `（${item.unit}）` : '';
  return `${item.key}: ${formatValue(item)}, // ${item.label}${unit}`;
}

/**
 * ボタンを作る。
 * @param {string} text ボタンの文字
 * @param {() => void} onClick 押されたときに呼ぶ
 * @returns {HTMLButtonElement} ボタン
 */
function createButton(text, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

/**
 * 要素の文字を、すべて選んだ状態にする。
 * @param {HTMLElement} element 選ぶ要素
 * @returns {void}
 */
function selectContents(element) {
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * 一覧の文字をクリップボードへ写す。
 * 直接写せないときは、一覧を選んでから写す。それも失敗したら、一覧は選んだままにする。
 * @param {HTMLElement} list 値の一覧
 * @returns {Promise<boolean>} 写せたら true
 */
async function copyList(list) {
  try {
    await navigator.clipboard.writeText(list.textContent);
    return true;
  } catch {
    // クリップボードの口がない環境と、断られた場合は、下の方法を試す
  }
  selectContents(list);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

/**
 * FEEL_ITEMS のすべての数字のつまみと、値の一覧、コピーと戻すボタンを作る。
 * 見た目はクラス名（bench-*）を使って、読み込む側の HTML が決める。
 * @param {() => void} onChange 値を変えたあとに呼ぶ
 * @returns {HTMLElement} つまみと一覧の全体
 */
export function createFeelPanel(onChange) {
  const root = document.createElement('div');
  root.className = 'bench-feel';

  const list = document.createElement('pre');
  list.className = 'bench-feel-list';

  const status = document.createElement('div');
  status.className = 'bench-feel-status';
  status.setAttribute('role', 'status');

  const knobs = FEEL_ITEMS.map((item) => {
    const row = document.createElement('div');
    row.className = 'bench-feel-item';

    const name = document.createElement('div');
    name.className = 'bench-feel-name';
    name.textContent = item.unit ? `${item.label}（${item.unit}）` : item.label;

    const output = document.createElement('output');

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(item.min);
    input.max = String(item.max);
    input.step = String(item.step);
    // 読み込み直したときに、前の位置が戻って値とずれないようにする
    input.autocomplete = 'off';
    input.setAttribute('aria-label', item.label);
    input.addEventListener('input', () => {
      setFeel(item.key, Number(input.value));
      show();
      onChange();
    });

    row.append(name, output, input);
    root.append(row);
    return { item, input, output };
  });

  /**
   * つまみの位置、値の表示、一覧を、いまの値に合わせる。コピーの結果の表示は消す。
   * @returns {void}
   */
  function show() {
    for (const { item, input, output } of knobs) {
      input.value = String(feel[item.key]);
      output.textContent = formatValue(item);
    }
    list.textContent = FEEL_ITEMS.map(formatLine).join('\n');
    status.textContent = '';
  }

  const buttons = document.createElement('div');
  buttons.className = 'bench-row';
  buttons.append(
    createButton('コピー', async () => {
      status.textContent = '';
      const copied = await copyList(list);
      status.textContent = copied ? 'コピーしました' : '長押しでコピーしてください';
      // 表示は箱の末尾にあるので、隠れているときは見える所まで送る
      status.scrollIntoView({ block: 'nearest' });
    }),
    createButton('最初の値に戻す', () => {
      resetFeel();
      show();
      onChange();
    }),
  );

  show();
  root.append(list, buttons, status);
  return root;
}
