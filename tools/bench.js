/**
 * @file 確認用の道具のページで、エンジンを起動し、道具の項目を箱に並べる。
 */

/*
 * 項目を足すときは、下の ITEMS に { label, build } を1つ足す。
 * label は見出し、build はエンジンの操作の口を受け取って、項目の要素を返す。
 */

import { startBook } from '../js/main.js';
import { createBenchPanel } from './benchPanel.js';
import { createCharSheetPanel } from './charSheetPanel.js';
import { createFeelPanel } from './feelPanel.js';
import { createMemoryPanel } from './memoryPanel.js';
import { createSlowestFrame } from './slowestFrame.js';
import { createDicePresetForm, createTrialPanel } from './trialPanel.js';

/** 切り替えられる本（場所は bench.html から見た相対パス）。先頭の本を最初に開く */
const BOOKS = [
  { label: '物語の本（40項目）', dir: '../books/kienai-hi' },
  { label: '40ページの本', dir: '../books/sample-40' },
  { label: '400ページの本', dir: '../books/sample-400' },
  { label: 'ページのない本', dir: '../books/sample-empty' },
  { label: 'キャラシートの本', dir: '../books/sample-sheet' },
];

/** 描いた回数の表示。起動のときから受け取るので、項目を作る前に用意する */
const drawCountOutput = document.createElement('output');
drawCountOutput.textContent = '0';

/** 直前のめくりで最も長い1コマの表示。描いた回数と同じく、項目を作る前に用意する */
const slowestFrameOutput = document.createElement('output');
slowestFrameOutput.textContent = 'まだ';

const slowestFrame = createSlowestFrame();

/** 冒険の記憶の表示。本を読み込むと onMemory で書き換わるので、描いた回数と同じく起動の前に用意する */
const memoryPanel = createMemoryPanel();

/** キャラシートの表示。本を読み込むと onCharSheet で書き換わるので、冒険の記憶と同じく起動の前に用意する */
const charSheetPanel = createCharSheetPanel();

/** 判定と戦闘の表示。本を読み込むと onTrials で書き換わるので、冒険の記憶と同じく起動の前に用意する */
const trialPanel = createTrialPanel();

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
      return createSelect(choices, BOOKS[0].dir, (dir) => {
        trialPanel.load(dir);
        engine.openBook(dir);
      });
    },
  },
  {
    label: 'ページを開く',
    /**
     * 項目の番号の入力欄とボタンを作る。Enter でも開く。項目のない本では、入れる数は「何番目の中身か」になる。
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
      input.setAttribute('aria-label', '項目の番号');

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
    label: '記録',
    /**
     * いまの本の端末の記録を消すボタンを作る。
     * @param {import('../js/main.js').Engine} engine 操作の口
     * @returns {HTMLElement} ボタン
     */
    build(engine) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '記録を消す';
      button.addEventListener('click', () => engine.clearRecord());
      return button;
    },
  },
  {
    label: '冒険の記憶',
    /**
     * 冒険の記憶の表示を返す。文字は onMemory で書き換わる。
     * @returns {HTMLElement} 記憶の表示
     */
    build() {
      return memoryPanel.element;
    },
  },
  {
    label: 'キャラシート',
    /**
     * キャラシートの値の表示を返す。文字は onCharSheet で書き換わる。
     * @returns {HTMLElement} シートの表示
     */
    build() {
      return charSheetPanel.element;
    },
  },
  {
    label: '次に出る目',
    /**
     * 次に出るダイスの目の入力欄を作る。
     * @param {import('../js/main.js').Engine} engine 操作の口
     * @returns {HTMLElement} 入力欄とボタン
     */
    build(engine) {
      return createDicePresetForm((eyes) => engine.presetDice(eyes));
    },
  },
  {
    label: '判定と戦闘',
    /**
     * 判定の結果と戦闘の途中の表示を返す。文字は onTrials で書き換わる。
     * @returns {HTMLElement} 判定と戦闘の表示
     */
    build() {
      return trialPanel.element;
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
  {
    label: '直前のめくりで最も長い1コマ',
    /**
     * 最も長い1コマの表示を返す。文字は onDraw で書き換わる。
     * @returns {HTMLElement} 長さの表示
     */
    build() {
      return slowestFrameOutput;
    },
  },
  {
    label: '手触り',
    /**
     * 手触りの数字のつまみを作る。動かすと描き直す。
     * @param {import('../js/main.js').Engine} engine 操作の口
     * @returns {HTMLElement} つまみと値の一覧
     */
    build(engine) {
      return createFeelPanel(() => engine.redraw());
    },
  },
];

trialPanel.load(BOOKS[0].dir);

const engine = startBook({
  canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('screen')),
  bookDir: BOOKS[0].dir,
  onDraw: (count, { length, turnId }) => {
    drawCountOutput.textContent = String(count);
    slowestFrame.add(length, turnId);
    if (slowestFrame.length !== null) {
      slowestFrameOutput.textContent = `${slowestFrame.length.toFixed(1)} ミリ秒`;
    }
  },
  onMemory: memoryPanel.show,
  onCharSheet: (snapshot) => {
    charSheetPanel.show(snapshot);
    trialPanel.holdSheet(snapshot);
  },
  onTrials: trialPanel.show,
});

const panel = createBenchPanel();
for (const { label, build } of ITEMS) {
  panel.addItem(label, build(engine));
}
document.body.append(panel.element);
