/**
 * @file ダイスの動きの段階（なし、置かれている、つままれている、転がる、止まった、書いている、書き終えた）と、
 * 現れる度合い、字を書いた割合、ダイスごとの目・位置・高さ・向きを持つ。
 */

import { feel } from '../core/feel.js';
import { createRng } from '../core/rng.js';
import { pathAt, planThrow } from './dicePath.js';
import { DIE_SIDES, faceUp, multiply, rotationAbout } from './dieShape.js';

/** まだ振っていないダイスの、ひねる角度の幅（ラジアン。0 を中心に、この半分まで） */
const TURN_RANGE = 1.1;

/**
 * つままれているダイスの、指からの離れ方。ring は指のまわりに並ぶ半径（2個まで）と、それより多いときの半径、
 * flat は縦の潰し方、above は指より上へずらす量、turn は指のまわりを回る速さ（ラジアン/秒）、
 * follow は指へ寄る速さ（1/秒）、height は持ち上がる高さ。長さは CSS ピクセル
 */
const HELD = Object.freeze({ ring: 17, wideRing: 23, flat: 0.7, above: 6, turn: 3.85, follow: 20, height: 34 });

/** つままれている間に回る速さの下限と、乱数で足す幅（ラジアン/秒） */
const HELD_SPIN = Object.freeze({ min: 5, range: 7 });

/** つままれている間の回転の軸 */
const TUMBLE_AXIS = Object.freeze([0.8, 0.6, 0]);
const FACE_AXIS = Object.freeze([0, 0, 1]);

/**
 * ダイス1個の様子。
 * @typedef {object} DieState
 * @property {number} eye 上を向いている目
 * @property {ReadonlyArray<number>} rotation 向き（dieShape.js の回転）
 * @property {number | null} u 置き場所（trialPlace.js の zone）の幅に対する横の割合。null は置く所（spots）
 * @property {number | null} v 置き場所の高さに対する縦の割合。null は置く所
 * @property {number} height 浮いている高さ（CSS ピクセル）
 */

/**
 * ダイスの段階。placed は置かれている、held はつままれている、rolling は転がっている、
 * stopped は転がり終えて write か rest を、writing は結果の字を書いていて、written は書き終えて rest を待っている。
 * @typedef {'placed' | 'held' | 'rolling' | 'stopped' | 'writing' | 'written'} DicePhase
 */

/**
 * 指の位置と、そのときの置き方。
 * @typedef {object} DicePoint
 * @property {number} x 指の横の位置（CSS ピクセル）
 * @property {number} y 指の縦の位置（CSS ピクセル）
 * @property {Readonly<import('./trialPlace.js').Rect>} zone ダイスの置き場所
 * @property {ReadonlyArray<{ x: number, y: number }>} spots ダイスを置く所
 */

/**
 * ダイスの様子。
 * @typedef {object} ActiveDice
 * @property {string} id ダイスのある項目の ID
 * @property {number} rise 現れた度合い（0〜1）
 * @property {DicePhase} phase 段階
 * @property {boolean} thrown 置いてから振り終えたことがあるか、残っている結果があれば true
 * @property {number} writing 結果の字を書いた割合（0〜1）。書いている間のほかは 1
 * @property {ReadonlyArray<Readonly<DieState>>} dice ダイス（戦闘は前の半分が読者）
 * @property {Readonly<import('../book/trials.js').CheckOutcome
 *   | import('../book/trials.js').FightOutcome> | null} outcome 出ている結果（まだ振っていなければ null）
 */

/**
 * ダイスの動きの状態と、その操作の口。
 * 段階と位置は、ここだけが持つ。動かすのは操作の受け取り（input/diceInput.js）と main.js だけで、
 * 描画は active（Scene.trial に入れた値）を読むだけとする。操作は描画を呼ばず、時間も待たない。
 * @typedef {object} DiceMotion
 * @property {Readonly<ActiveDice> | null} active いまの写し（ダイスがなければ null）
 * @property {(id: string, options: { count: number, eyes: ReadonlyArray<number> | null,
 *   outcome: ActiveDice['outcome'] }) => void} arrive 項目にダイスを置く
 * @property {() => void} leave ダイスをなくす
 * @property {(point: DicePoint) => void} hold つまむ。転がる途中なら、その回はなかったことにする
 * @property {(point: DicePoint) => void} drag つまんでいる指が動いた（つまんでいなければ何もしない）
 * @property {() => void} drop 振らずに、最後に置かれていた形へ戻す（つまんでいなければ何もしない）
 * @property {(options: { velocity: { x: number, y: number }, eyes: ReadonlyArray<number>,
 *   zone: Readonly<import('./trialPlace.js').Rect>, spots: ReadonlyArray<{ x: number, y: number }>,
 *   die: number }) => void} throwTo 放して、eyes の目へ向けて転がす（つまんでいなければ何もしない）
 * @property {() => void} halt 転がる途中なら、その場で止まった形にする（段階は stopped）
 * @property {(outcome: NonNullable<ActiveDice['outcome']>) => void} write 止まったダイスの結果の字を書き始める
 *   （止まっていなければ何もしない）。書き終えると段階は written
 * @property {(outcome: ActiveDice['outcome']) => void} rest ダイスを、結果と一緒に置かれた形にする
 * @property {() => void} forget 出ている結果（計算の字）をなくす。ダイスと目はそのまま
 * @property {() => void} recenter 画面の大きさが変わったとき。置かれているダイスを、置く所へ戻す
 * @property {(dt: number) => boolean} advance 動きを dt 秒進める（次のコマも要るなら true）
 * @property {() => void} reset 本を作り直したとき。ダイスがない状態にする
 */

/**
 * 項目の何番目のダイスかから、乱数の種を作る。開くたびに、同じ目と向きになる。
 * @param {string} id 項目の ID
 * @param {number} index 何番目のダイスか
 * @returns {number} 32ビットの種
 */
function seedOf(id, index) {
  return Array.from(`${id}#${index}`)
    .reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0, 7);
}

/**
 * ダイスの動きの状態を作る。
 * @param {object} options 指定
 * @param {() => number} options.random 0以上1未満の値を返す乱数（core/rng.js のもの）。転がり方だけに使い、
 *   出る目を決めるものとは分ける
 * @returns {DiceMotion} ダイスがない状態
 */
export function createDiceMotion({ random }) {
  /** @type {string | null} ダイスのある項目の ID（ダイスがなければ null） */
  let current = null;
  /** 現れた度合い */
  let rise = 0;
  /** @type {ReadonlyArray<Readonly<DieState>>} */
  let dice = Object.freeze([]);
  /** @type {ActiveDice['outcome']} */
  let shown = null;
  /** @type {DicePhase} */
  let phase = 'placed';
  /** 振り終えたことがあるか、残っている結果があれば true */
  let thrown = false;
  /** 最後に置かれていた形（drop で戻す）。ダイスがなければ null */
  let kept = null;
  /** つまんでいる指（phase が held の間だけ使う） @type {DicePoint | null} */
  let finger = null;
  /** つままれているダイスごとの、回る速さ @type {number[][]} */
  let spins = [];
  /** 転がる道のり（phase が rolling の間だけ使う） @type {import('./dicePath.js').ThrowPlan | null} */
  let plan = null;
  /** 道のりの置き場所 @type {Readonly<import('./trialPlace.js').Rect> | null} */
  let ground = null;
  /** つまんでから、放してから、または書き始めてからの秒数 */
  let seconds = 0;

  /**
   * ダイスがない状態にする。
   * @returns {void}
   */
  function clear() {
    current = null;
    rise = 0;
    dice = Object.freeze([]);
    shown = null;
    phase = 'placed';
    thrown = false;
    kept = null;
    finger = null;
    plan = null;
    ground = null;
  }

  /**
   * いまの形を、最後に置かれていた形として覚える。
   * @returns {void}
   */
  function keep() {
    kept = { dice, shown, thrown };
  }

  /**
   * ダイスの中心のいまの位置を求める。
   * @param {Readonly<DieState>} state ダイス
   * @param {number} index 何番目のダイスか
   * @param {DicePoint} point 置き方
   * @returns {{ x: number, y: number }} 中心
   */
  function centerOf({ u, v }, index, { zone, spots }) {
    return {
      x: u === null ? spots[index].x : zone.x + zone.width * u,
      y: v === null ? spots[index].y : zone.y + zone.height * v,
    };
  }

  /**
   * ダイス1個を、画面の位置の形にする。
   * @param {Readonly<DieState>} state もとのダイス
   * @param {Readonly<import('./trialPlace.js').Rect>} zone ダイスの置き場所
   * @param {{ x: number, y: number, height: number, rotation: number[] }} to 中心、高さ、向き
   * @returns {Readonly<DieState>} 動かしたダイス
   */
  function moved(state, zone, { x, y, height, rotation }) {
    return Object.freeze({
      eye: state.eye,
      rotation: Object.freeze(rotation),
      u: zone.width > 0 ? (x - zone.x) / zone.width : 0,
      v: zone.height > 0 ? (y - zone.y) / zone.height : 0,
      height,
    });
  }

  /**
   * つままれているダイスを、指のまわりへ寄せて回す。
   * @param {number} dt 進める秒数
   * @returns {void}
   */
  function follow(dt) {
    seconds += dt;
    const near = 1 - Math.exp(-dt * HELD.follow);
    const radius = dice.length > 2 ? HELD.wideRing : HELD.ring;
    dice = Object.freeze(dice.map((state, i) => {
      const angle = (i / dice.length) * Math.PI * 2 + seconds * HELD.turn;
      const from = centerOf(state, i, finger);
      const [tumble, turn] = spins[i];
      return moved(state, finger.zone, {
        x: from.x + (finger.x + Math.cos(angle) * radius - from.x) * near,
        y: from.y + (finger.y - HELD.above + Math.sin(angle) * radius * HELD.flat - from.y) * near,
        height: state.height + (HELD.height - state.height) * near,
        rotation: multiply(rotationAbout(TUMBLE_AXIS, dt * tumble),
          multiply(rotationAbout(FACE_AXIS, dt * turn), state.rotation)),
      });
    }));
  }

  /**
   * 転がるダイスを進める。全部が止まったら、段階を stopped にする。
   * @param {number} dt 進める秒数（Infinity なら止まった形）
   * @returns {void}
   */
  function roll(dt) {
    seconds += dt;
    let done = true;
    dice = Object.freeze(dice.map((state, i) => {
      const at = pathAt(plan, i, seconds);
      done &&= at.done;
      return moved(state, ground, at);
    }));
    if (done) phase = 'stopped';
  }

  return {
    /**
     * いまの写し。
     * @returns {Readonly<ActiveDice> | null} ダイスがなければ null
     */
    get active() {
      if (current === null) return null;
      const writing = phase === 'writing' ? Math.min(1, seconds / feel.trialWrite) : 1;
      return Object.freeze({ id: current, rise, phase, thrown, writing, dice, outcome: shown });
    },

    /**
     * 項目にダイスを置く。目の指定がなければ、項目と何番目かで決まる目にする。
     * feel.diceRise が 0 なら、すぐ現れた形にする。
     * @param {string} id 項目の ID
     * @param {object} options 指定
     * @param {number} options.count ダイスの数
     * @param {ReadonlyArray<number> | null} options.eyes 残っている目（なければ null）
     * @param {ActiveDice['outcome']} options.outcome 残っている結果（なければ null）
     * @returns {void}
     */
    arrive(id, { count, eyes, outcome }) {
      clear();
      current = id;
      shown = outcome;
      thrown = outcome !== null;
      rise = feel.diceRise > 0 ? 0 : 1;
      dice = Object.freeze(Array.from({ length: count }, (_, index) => {
        const seeded = createRng(seedOf(id, index));
        const eye = eyes?.[index] ?? 1 + Math.floor(seeded() * DIE_SIDES.length);
        const rotation = Object.freeze(faceUp(eye, (seeded() - 0.5) * TURN_RANGE));
        return Object.freeze({ eye, rotation, u: null, v: null, height: 0 });
      }));
      keep();
    },

    leave: clear,

    /**
     * ダイスをつまむ。出ている結果は消し、現れる途中なら現れきらせる。
     * @param {DicePoint} point 指の位置と置き方
     * @returns {void}
     */
    hold(point) {
      if (current === null) return;
      phase = 'held';
      finger = point;
      shown = null;
      plan = null;
      rise = 1;
      seconds = 0;
      spins = dice.map(() => [
        HELD_SPIN.min + random() * HELD_SPIN.range,
        (HELD_SPIN.min + random() * HELD_SPIN.range) * 0.5,
      ]);
    },

    /**
     * つまんでいる指が動いた。ダイスは advance で寄っていく。
     * @param {DicePoint} point 指の位置と置き方
     * @returns {void}
     */
    drag(point) {
      if (current !== null && phase === 'held') finger = point;
    },

    /**
     * 振らなかったことにして、最後に置かれていた目と結果で置き直す。
     * @returns {void}
     */
    drop() {
      if (current === null || phase !== 'held') return;
      ({ dice, shown, thrown } = kept);
      phase = 'placed';
      finger = null;
    },

    /**
     * 放して転がす。止まる場所と道のりは dicePath.js が決める。
     * @param {object} options 指定
     * @param {{ x: number, y: number }} options.velocity 放したときの速さ（px/秒）
     * @param {ReadonlyArray<number>} options.eyes 出る目（ダイスの数だけ）
     * @param {Readonly<import('./trialPlace.js').Rect>} options.zone ダイスの置き場所
     * @param {ReadonlyArray<{ x: number, y: number }>} options.spots ダイスを置く所
     * @param {number} options.die ダイス1個の一辺
     * @returns {void}
     */
    throwTo({ velocity, eyes, zone, spots, die }) {
      if (current === null || phase !== 'held') return;
      const starts = dice.map((state, i) => centerOf(state, i, { zone, spots }));
      plan = planThrow({ starts, spots, eyes, zone, die, velocity, random });
      ground = zone;
      dice = Object.freeze(dice.map((state, i) => Object.freeze({ ...state, eye: eyes[i] })));
      phase = 'rolling';
      finger = null;
      seconds = 0;
    },

    /**
     * 転がる途中なら、その場で止まった形にする。
     * @returns {void}
     */
    halt() {
      if (current !== null && phase === 'rolling') roll(Infinity);
    },

    /**
     * 止まったダイスの結果の字を書き始める。feel.trialWrite が 0 なら、すぐ書き終えた形にする。
     * 置かれていた形（drop で戻すもの）は、rest まで変えない。
     * @param {NonNullable<ActiveDice['outcome']>} outcome 結果
     * @returns {void}
     */
    write(outcome) {
      if (current === null || phase !== 'stopped') return;
      shown = outcome;
      thrown = true;
      seconds = 0;
      phase = feel.trialWrite > 0 ? 'writing' : 'written';
    },

    /**
     * ダイスを置かれた形にして、結果を出す。
     * @param {ActiveDice['outcome']} outcome 結果（出さなければ null）
     * @returns {void}
     */
    rest(outcome) {
      if (current === null) return;
      shown = outcome;
      thrown = true;
      phase = 'placed';
      keep();
    },

    /**
     * 出ている結果をなくす（戦闘の回を消したとき）。つまみ直しを打ち切ったときに、消した結果が戻らないように、
     * 最後に置かれていた形からもなくす。振り終えたことは残すので、まだ振っていないときのひとことは出さない。
     * 字を書いている途中には呼ばない。
     * @returns {void}
     */
    forget() {
      if (current === null) return;
      shown = null;
      kept = { ...kept, shown: null };
    },

    /**
     * 画面の大きさが変わると置き方が変わるので、置かれているダイスを、ずれのない置く所へ戻す。
     * 転がる途中とつままれている間は、先に止めるか、戻してから呼ぶ。
     * @returns {void}
     */
    recenter() {
      if (current === null || phase !== 'placed') return;
      dice = Object.freeze(dice.map((state) => Object.freeze({ ...state, u: null, v: null, height: 0 })));
      keep();
    },

    /**
     * 現れる動き（feel.diceRise 秒）と、つままれている・転がる・字を書く動きを進める。
     * @param {number} dt 進める秒数
     * @returns {boolean} 現れる途中、つままれている間、転がる間、書いている間と、止まったコマ・書き終えたコマなら
     *   true（置かれているだけなら false）
     */
    advance(dt) {
      if (current === null) return false;
      let rising = false;
      if (rise < 1) {
        rise = feel.diceRise > 0 ? Math.min(1, rise + dt / feel.diceRise) : 1;
        rising = rise < 1;
      }
      if (phase === 'held') {
        follow(dt);
        return true;
      }
      if (phase === 'rolling') {
        roll(dt);
        return true;
      }
      if (phase === 'writing') {
        seconds += dt;
        if (seconds >= feel.trialWrite) phase = 'written';
        return true;
      }
      return rising;
    },

    reset: clear,
  };
}
