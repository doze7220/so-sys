/**
 * @file 端末の localStorage に、JSON の値を読み書きし、消す。
 */

/**
 * 端末に残す名前の頭に付ける文字。試作（proto/index.html）の 'usui_hon:' とは重ならない。
 */
const PREFIX = 'so-sys:';

/*
 * localStorage に触れるのはこのファイルだけ。
 * 設定によっては localStorage という名前に触れるだけで例外になるので、参照も含めて try の中で行う。
 * 失敗は戻り値で返し、例外もエラーの表示も出さない。
 */

/**
 * 端末に残した値を読む。
 * @param {string} key 名前（頭の 'so-sys:' を除いた部分）
 * @returns {unknown} JSON を読んだ値。なければ、または失敗したら null
 */
export function readStored(key) {
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * 値を JSON にして端末に残す。同じ名前の値があれば置き換える。
 * @param {string} key 名前（頭の 'so-sys:' を除いた部分）
 * @param {unknown} value 残す値（JSON にできるもの）
 * @returns {boolean} 成功したら true、失敗したら false
 */
export function writeStored(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * 端末に残した値を消す。その名前の値がなくても成功とする。
 * @param {string} key 名前（頭の 'so-sys:' を除いた部分）
 * @returns {boolean} 成功したら true、失敗したら false
 */
export function removeStored(key) {
  try {
    localStorage.removeItem(PREFIX + key);
    return true;
  } catch {
    return false;
  }
}
