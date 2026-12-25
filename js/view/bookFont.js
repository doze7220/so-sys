/**
 * @file 本の書体を読み込み、キャンバスに指定する書体の文字列を作る。
 */

/** 読み込んだ書体を指す名前（端末に入っている書体と重ならない名前にする） */
const FAMILY = 'SO Book Mincho';

/** 書体を読み込めないときと、書体にない字に使う代わりの書体 */
const FALLBACK = '"Hiragino Mincho ProN", "Yu Mincho", "YuMincho", "Noto Serif CJK JP", "Noto Serif JP", serif';

/**
 * 書体のファイルの場所。道具（tools/makeBook.mjs）も、同じファイルの字の一覧を読むために使う
 * （書体のファイル名は、ここにだけ書く）。
 */
export const FONT_URL = new URL('../../assets/fonts/zen-old-mincho-japanese-400-normal.woff2', import.meta.url);

/**
 * 本の書体を読み込み、document.fonts に足す。例外は出さない。
 * @returns {Promise<boolean>} 読み込めたら true、失敗したら false
 */
export async function loadBookFont() {
  try {
    const face = new FontFace(FAMILY, `url("${FONT_URL.href}")`);
    await face.load();
    document.fonts.add(face);
    return true;
  } catch (error) {
    console.warn(`本の書体を読み込めないため、代わりの書体を使う: ${FONT_URL.href}`, error);
    return false;
  }
}

/**
 * ctx.font に渡す文字列を作る。
 * @param {number} sizePx 文字の大きさ（CSS ピクセル）
 * @returns {string} 本の書体と代わりの書体を並べた指定
 */
export function bookFontOf(sizePx) {
  return `${sizePx}px "${FAMILY}", ${FALLBACK}`;
}
