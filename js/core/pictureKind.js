/**
 * @file 絵の描き方の種類の名前と、種類ごとの値（型、省いたときの値、取れる範囲）の表を持つ。
 */

/*
 * 種類を1つ足すときは、下の PICTURE_KIND と PICTURE_KINDS に加えて、次の所にも書き足す。
 * - view/pictureStrokes.js の描き方
 * - test/data/pictureFormat.test.mjs のテスト
 * data/pictureFormat.js の検査は、この表に従う。値の型（VALUE_TYPE）を足すときは、検査にも書き足す。
 */

/**
 * 絵の描き方の種類の名前。
 * @readonly
 * @enum {string}
 */
export const PICTURE_KIND = Object.freeze({
  /** 折れ線 */
  LINE: 'line',
  /** なめらかな線 */
  CURVE: 'curve',
  /** 塗り */
  FILL: 'fill',
  /** 平行線の影 */
  HATCH: 'hatch',
  /** 円・楕円の線 */
  RING: 'ring',
  /** 円・楕円の塗り */
  DOT: 'dot',
  /** 散った点 */
  SNOW: 'snow',
  /** 中心から外へ変わる光・闇 */
  GLOW: 'glow',
});

/**
 * 値の型。
 * @readonly
 * @enum {string}
 */
export const VALUE_TYPE = Object.freeze({
  /** 有限の数 */
  NUMBER: 'number',
  /** 点の並び [x, y, x, y, …]（有限の数が偶数個） */
  POINTS: 'points',
  /** 色の文字列（'#rgb'・'#rrggbb' などの16進か、'rgb(…)'・'rgba(…)'） */
  COLOR: 'color',
  /** 真偽 */
  FLAG: 'flag',
  /** 色の段の並び [[位置（0〜1）, 色], …]（2段以上） */
  STOPS: 'stops',
});

/**
 * 1つの値の決まり。
 * @typedef {object} ValueRule
 * @property {string} type 値の型（VALUE_TYPE の値）
 * @property {number|boolean|null} [value] 省いたときの値（省ける値だけ。色の null は、絵の墨）
 * @property {number} [min] 取れる下限（この値を含む。NUMBER だけ）
 * @property {number} [above] この値より大きいこと（NUMBER だけ）
 * @property {boolean} [integer] 整数であること（NUMBER だけ）
 * @property {number} [minPoints] 点の数の下限（POINTS だけ）
 */

/**
 * 1つの種類の決まり。
 * @typedef {object} KindRule
 * @property {{[name: string]: ValueRule}} required 省けない値
 * @property {{[name: string]: ValueRule}} optional 省ける値
 */

/**
 * 値の決まりを作る。
 * @param {string} type 値の型
 * @param {object} [limits] 省いたときの値と、取れる範囲
 * @returns {Readonly<ValueRule>} 凍結した決まり
 */
function rule(type, limits = {}) {
  return Object.freeze({ type, ...limits });
}

/**
 * 種類の決まりを作る。
 * @param {{[name: string]: ValueRule}} required 省けない値
 * @param {{[name: string]: ValueRule}} [optional] 省ける値
 * @returns {Readonly<KindRule>} 凍結した決まり
 */
function kind(required, optional = {}) {
  return Object.freeze({ required: Object.freeze(required), optional: Object.freeze(optional) });
}

/** 省けない数の決まり。 */
const number = rule(VALUE_TYPE.NUMBER);
/** 半径。負の値は、キャンバスの描画が例外を出す。 */
const radius = rule(VALUE_TYPE.NUMBER, { min: 0 });

/**
 * 値の名前ごとの、省ける値の決まりを作る（既定の値は、試作の Pen の値）。
 * @param {number} value 省いたときの値
 * @returns {Readonly<ValueRule>} 数の決まり
 */
const defaultNumber = (value) => rule(VALUE_TYPE.NUMBER, { value });
/** 省ける色の決まり。 */
const color = rule(VALUE_TYPE.COLOR, { value: null });

/** 折れ線となめらかな線に共通の、省ける値。 */
const strokeOptions = {
  width: defaultNumber(1),
  alpha: defaultNumber(0.85),
  shake: defaultNumber(1),
  color,
};

/**
 * 種類ごとの値の表。鍵は PICTURE_KIND の値。
 *
 * 座標は、絵の中心を (0, 0)、絵の大きさを 100 とする（はみ出してもよい）。右と下が正。
 * データに書く座標は、小数2桁までに丸める。
 * width はどの種類でも線の太さだけを表し、範囲の幅と高さは spanX・spanY とする。
 * x・y は、hatch と snow では範囲の左上、ring・dot・glow では中心。
 * shake は線の震えの倍率（1 が試作の Pen の震え、0 で震えない）。
 * @type {Readonly<{[kind: string]: Readonly<KindRule>}>}
 */
export const PICTURE_KINDS = Object.freeze({
  [PICTURE_KIND.LINE]: kind(
    { points: rule(VALUE_TYPE.POINTS, { minPoints: 2 }) },
    { ...strokeOptions },
  ),
  [PICTURE_KIND.CURVE]: kind(
    { points: rule(VALUE_TYPE.POINTS, { minPoints: 2 }) },
    { ...strokeOptions, closed: rule(VALUE_TYPE.FLAG, { value: false }) },
  ),
  [PICTURE_KIND.FILL]: kind(
    { points: rule(VALUE_TYPE.POINTS, { minPoints: 3 }) },
    { alpha: defaultNumber(0.12), smooth: rule(VALUE_TYPE.FLAG, { value: false }), color },
  ),
  [PICTURE_KIND.HATCH]: kind(
    { x: number, y: number, spanX: number, spanY: number },
    {
      // step が 0 以下だと、平行線を引き終わらない。
      step: rule(VALUE_TYPE.NUMBER, { value: 2.4, above: 0 }),
      alpha: defaultNumber(0.4),
      slant: defaultNumber(0.5),
      width: defaultNumber(0.45),
      shake: defaultNumber(1),
      color,
    },
  ),
  [PICTURE_KIND.RING]: kind(
    { x: number, y: number, rx: radius, ry: radius },
    { width: defaultNumber(1), alpha: defaultNumber(0.85), color },
  ),
  [PICTURE_KIND.DOT]: kind(
    { x: number, y: number, rx: radius, ry: radius },
    { alpha: defaultNumber(1), color },
  ),
  [PICTURE_KIND.SNOW]: kind(
    {
      x: number,
      y: number,
      spanX: number,
      spanY: number,
      count: rule(VALUE_TYPE.NUMBER, { min: 0, integer: true }),
    },
    { alpha: defaultNumber(0.45), color },
  ),
  [PICTURE_KIND.GLOW]: kind({
    x: number,
    y: number,
    inner: radius,
    outer: radius,
    rx: radius,
    ry: radius,
    stops: rule(VALUE_TYPE.STOPS),
  }),
});
