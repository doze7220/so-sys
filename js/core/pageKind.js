/**
 * @file ページの種類の名前の一覧を持つ。
 */

/*
 * 種類を1つ足すときは、下の一覧に加えて、次の所にも書き足す。
 * - data/bookFormat.js の検査（本のファイルに書ける種類のとき）
 * - view/pageView.js の描き分け
 */

/**
 * ページの種類の名前。
 * 本のファイルに書けるのは NUMBER と TEXT の2つ。BLANK と ENDPAPER と COVER はエンジンの中だけで使う
 * （本のファイルに "type": "cover" と書いても、知らない種類とする）。
 * @readonly
 * @enum {string}
 */
export const PAGE_KIND = Object.freeze({
  /** 項目番号だけのページ */
  NUMBER: 'number',
  /** 本文のページ */
  TEXT: 'text',
  /** 白いページ */
  BLANK: 'blank',
  /** 見返し */
  ENDPAPER: 'endpaper',
  /** 表紙と裏表紙 */
  COVER: 'cover',
});
