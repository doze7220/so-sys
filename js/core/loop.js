/**
 * @file 頼まれたときだけ、次の画面の更新で1回描く。
 */

/**
 * 描画ループを作る。動くものがない間は、何も予約しない。
 * 時刻の取得と描画の予約はこのファイルだけで行う。
 * ほかの場所で requestAnimationFrame・performance.now・Date.now を呼ばない。
 * @param {() => void} draw 1回分の描画
 * @param {(count: number) => void} [onDraw] 描き終えるたびに、描いた回数の累計を渡して呼ぶ
 * @returns {{ request: () => void }} request は描き直しの依頼。予約済みなら何もしない
 */
export function createLoop(draw, onDraw) {
  let pending = false;
  let count = 0;

  /**
   * 予約した1回分を描く。描く前に予約を解くので、描画が失敗しても次の依頼は受け付ける。
   * @returns {void}
   */
  function frame() {
    pending = false;
    draw();
    count += 1;
    if (onDraw) onDraw(count);
  }

  return {
    /**
     * 次の画面の更新で draw を1回だけ呼ぶ予約をする。
     * @returns {void}
     */
    request() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(frame);
    },
  };
}
