/**
 * @file 仮の操作。キャンバスを押した側で、ページを進めるか戻すかを決めて本の状態に伝える。
 */

/*
 * 取り除くときは、このファイルと、main.js の attachTempControls の呼び出し（と import）を消す。
 */

/**
 * キャンバスのクリックでページを移せるようにする。
 * 右綴じなので、画面の左半分を押すと進み、右半分を押すと戻る。
 * 見開きは見開き単位で、片面は1ページずつ動く。
 * @param {object} options 受け取る先と、参照の取り方
 * @param {HTMLCanvasElement} options.canvas クリックを受けるキャンバス
 * @param {() => import('../view/layout.js').Layout} options.getLayout いまの配置を返す
 * @param {() => import('../book/bookState.js').BookState | null} options.getBook
 *   いまの本の状態を返す（読み込み中は null）
 * @param {() => void} options.requestDraw 描き直しを頼む（ページが変わったときだけ呼ぶ）
 * @returns {void}
 */
export function attachTempControls({ canvas, getLayout, getBook, requestDraw }) {
  canvas.addEventListener('click', (event) => {
    const book = getBook();
    if (!book) return;

    const { mode, width } = getLayout();
    const direction = event.offsetX < width / 2 ? 1 : -1;
    const moved = mode === 'spread' ? book.moveSpread(direction) : book.movePage(direction);
    if (moved) requestDraw();
  });
}
