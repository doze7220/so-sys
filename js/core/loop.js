/**
 * @file 頼まれたときと、動くものや描き残しがある間だけ描き、止まったあと・頼まれたとき・紙面の変わらない小さな動きだけの間に準備の仕事を少しずつ回し、描いたコマの長さを測る。
 * 頼まれた時間を、描かずに待つ。
 */

/** 1回に進める時間の上限（秒）。更新の間が空いても、動きを一度に進めない */
const MAX_DT = 0.05;

/**
 * 描画ループを作る。描く依頼も準備の仕事もない間は、何も予約しない。
 * 時刻の取得、描画の予約、時間を待つことはこのファイルだけで行う。
 * ほかの場所で requestAnimationFrame・performance.now・Date.now・setTimeout を呼ばない。
 * 時間を待つときは、返す wait を使う。
 *
 * コマの長さ（ミリ秒）は、続けて描いているときは、前の更新からの間隔（dt の上限で切らない）と、
 * その更新の step・draw にかかった時間の、大きい方。描き始めのコマは、かかった時間だけとする
 * （描画が止まっていた時間は入れない）。
 *
 * 描く更新では step、draw、onDraw の順に呼ぶ。step か draw が true の間は、次の更新でも描く。
 * 両方が false になったら描くのをやめ、次の更新から、prepare が false を返すまで1回ずつ呼ぶ。
 * 続いている動きが、紙面の変わらない小さな動きだけ（isDrifting が true）の間は、描き残しがなければ、
 * 描いたあとに prepare を1回呼ぶ（動きが止まらなくても、次に使うものの準備が進むように）。
 * @param {object} jobs ループで行う仕事
 * @param {(dt: number) => boolean} jobs.step 動きを dt 秒進める（まだ動くなら true）。dt は前の更新からの秒数で、
 *   動き始めの1回目は 0、上限は 0.05。状態を変えるのはここで行い、draw では変えない
 * @param {() => boolean} jobs.draw 1回分の描画（描き残しがあれば true。step が false でも次の更新で描く）
 * @param {() => boolean} jobs.prepare 次に使うものを1つ準備する（準備したら true、することがなければ false）。描画はしない
 * @param {(count: number, length: number) => void} [jobs.onDraw] 描き終えるたびに、描いた回数の累計と、
 *   そのコマの長さ（ミリ秒）を渡して呼ぶ
 * @param {() => boolean} [jobs.isDrifting] いま続いている動きが、紙面の変わらない小さな動きだけなら true
 * @returns {{
 *   request: () => void,
 *   prepare: () => void,
 *   wait: (seconds: number, action: () => void) => () => void
 * }} request は描き直しの依頼。次の更新までに何度呼んでも、描くのは1回。prepare は準備だけの依頼。
 *   wait は描かずに時間を待つ口
 */
export function createLoop({ step, draw, prepare, onDraw, isDrifting }) {
  /** 次の更新を予約済みなら true */
  let scheduled = false;
  /** 次の更新で描くなら true */
  let drawing = false;
  /** 描く依頼がなければ、次の更新で prepare を呼ぶなら true */
  let preparing = false;
  /** @type {number | null} 動きが続いているときの、前の更新の時刻（ミリ秒） */
  let lastTime = null;
  /**
   * @type {number | null} 続けて描くときの、前の描いた更新の時刻（ミリ秒）。次が描き始めなら null。
   * 描き残しを埋めるだけの更新も続きに数えるので、lastTime とは別に持つ
   */
  let drawnTime = null;
  let count = 0;

  /**
   * 次の画面の更新を予約する。予約済みなら何もしない。
   * @returns {void}
   */
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(frame);
  }

  /**
   * 予約した1回分を行う。仕事を呼ぶ前に予約を解くので、仕事が失敗しても次の依頼は受け付ける。
   * @param {number} time この更新の時刻（ミリ秒）
   * @returns {void}
   */
  function frame(time) {
    scheduled = false;

    if (!drawing) {
      if (!preparing) return;
      preparing = false;
      if (prepare()) {
        preparing = true;
        schedule();
      }
      return;
    }

    const dt = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, MAX_DT);
    const interval = drawnTime === null ? 0 : time - drawnTime;
    drawing = false;
    preparing = false;
    lastTime = null;
    drawnTime = null;

    const started = performance.now();
    const moving = step(dt);
    const unfinished = draw();
    const length = Math.max(interval, performance.now() - started);
    count += 1;
    if (onDraw) onDraw(count, length);
    if (moving && !unfinished && isDrifting?.()) prepare();

    // 描き残しを埋めるだけの更新は、動きの続きではないので、時刻を持ち越さない
    if (moving) lastTime = time;
    if (moving || unfinished) {
      drawing = true;
      drawnTime = time;
    } else {
      preparing = true;
    }
    schedule();
  }

  return {
    /**
     * 次の画面の更新で描く予約をする。
     * @returns {void}
     */
    request() {
      drawing = true;
      schedule();
    },

    /**
     * 描かずに、準備の仕事だけを頼む。次の画面の更新から、jobs.prepare が false を返すまで1回ずつ呼ぶ。
     * 描く予約があるときは何もしない（描いたあとに準備へ進むため）。
     * @returns {void}
     */
    prepare() {
      if (drawing) return;
      preparing = true;
      schedule();
    },

    /**
     * seconds 秒たったら action を1回だけ呼ぶ。待つ間は、描画も準備も予約しない。
     * action の中で描き直しや準備が要るときは、action が request・prepare を呼ぶ。
     * @param {number} seconds 待つ秒数
     * @param {() => void} action 時間がたったら呼ぶ仕事
     * @returns {() => void} 取り消す関数。呼んだあとは action を呼ばない。action を呼んだあとや、
     *   2回目以降に呼んでも何もしない
     */
    wait(seconds, action) {
      const timer = setTimeout(action, seconds * 1000);
      return () => clearTimeout(timer);
    },
  };
}
