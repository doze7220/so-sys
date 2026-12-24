/**
 * @file 確認用の道具のページで、エンジンを起動し、道具の項目を箱に並べる。
 */

/*
 * 項目を足すときは、下の ITEMS に { label, build } を1つ足す。
 * label は見出し、build はエンジンの操作の口を受け取って、項目の要素を返す。
 */

import { DEFAULT_GRID_ID, GRID_CANDIDATES } from '../js/core/pageSpec.js';
import { startBook } from '../js/main.js';
import { createBenchPanel } from './benchPanel.js';

/** 切り替えられる本（場所は bench.html から見た相対パス）。先頭の本を最初に開く */
const BOOKS = [
  { label: '40ページの本', dir: '../books/sample-40' },
  { label: '400ページの本', dir: '../books/sample-400' },
  { label: 'ページのない本', dir: '../books/sample-empty' },
];

/** 描いた回数の表示。起動のときから受け取るので、項目を作る前に用意する */
const drawCountOutput = document.createElement('output');
drawCountOutput.textContent = '0';

/**
 * 選ぶ欄を作る。
 * @param {Array<{ value: string, label: string }>} choices 選べる値と、表示する文字
 * @param {string} initial 最初に選んでおく値
 * @param {(value: string) => void} onSelect 選び直されたときに、選ばれた値を渡して呼ぶ
 * @returns {HTMLSelectElement} 選ぶ欄
 */
function createSelect(choices, initial, onSelect) {
  const select = document.createElement('select');
  // 読み込み直したときに、前の選択が戻って表示とずれないようにする
  select.autocomplete = 'off';
  select.append(...choices.map(({ value, label }) => new Option(label, value)));
  select.value = initial;
  select.addEventListener('change', () => onSelect(select.value));
  return select;
}

/**
 * 道具の項目。
 * @typedef {object} BenchItem
 * @property {string} label 見出し
 * @property {(engine: import('../js/main.js').Engine) => HTMLElement} build 項目の要素を作る
 */

/** @type {BenchItem[]} */
const ITEMS = [
  {
    label: '本',
    /**
     * 開く本を選ぶ欄を作る。
     * @param {import('../js/main.js').Engine} engine 操作の口
     * @returns {HTMLElement} 選ぶ欄
     */
    build(engine) {
      const choices = BOOKS.map(({ label, dir }) => ({ value: dir, label }));
      return createSelect(choices, BOOKS[0].dir, (dir) => engine.openBook(dir));
    },
  },
  {
    label: '文字の大きさ',
    /**
     * 字数・行数の候補を選ぶ欄を作る。
     * @param {import('../js/main.js').Engine} engine 操作の口
     * @returns {HTMLElement} 選ぶ欄
     */
    build(engine) {
      const choices = GRID_CANDIDATES.map(({ id, chars, lines }) => (
        { value: id, label: `${chars}字×${lines}行` }
      ));
      return createSelect(choices, DEFAULT_GRID_ID, (id) => engine.setGrid(id));
    },
  },
  {
    label: 'ページを開く',
    /**
     * ページ番号の入力欄とボタンを作る。Enter でも開く。
     * @param {import('../js/main.js').Engine} engine 操作の口
     * @returns {HTMLElement} 入力欄とボタンの組
     */
    build(engine) {
      const form = document.createElement('form');
      form.className = 'bench-row';

      const input = document.createElement('input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '1';
      input.step = '1';
      input.autocomplete = 'off';
      input.setAttribute('aria-label', 'ページ番号');

      const button = document.createElement('button');
      button.type = 'submit';
      button.textContent = '開く';

      form.noValidate = true;
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        // 空欄は NaN になり、goToPage は動かない
        engine.goToPage(input.valueAsNumber);
      });
      form.append(input, button);
      return form;
    },
  },
  {
    label: '描いた回数',
    /**
     * 描いた回数の表示を返す。文字は onDraw で書き換わる。
     * @returns {HTMLElement} 回数の表示
     */
    build() {
      return drawCountOutput;
    },
  },
];

const engine = startBook({
  canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('screen')),
  bookDir: BOOKS[0].dir,
  onDraw: (count) => {
    drawCountOutput.textContent = String(count);
  },
});

const panel = createBenchPanel();
for (const { label, build } of ITEMS) {
  panel.addItem(label, build(engine));
}
document.body.append(panel.element);
