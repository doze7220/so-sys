/**
 * @file ページの種類の名前の一覧を持つ。
 */

/*
 * 種類を1つ足すときは、下の一覧に加えて、次の所にも書き足す。
 * - data/bookFormat.js の検査（本のファイルの pages に書ける種類のとき）
 * - data/itemPages.js（pages には書かず、本のファイルの items から作る種類のとき）
 * - data/bookPages.js（pages には書かず、扉、絵、巻末のページとしてエンジンが足す種類のとき）
 * - view/pageView.js の描き分けと、isPlainPaper（白い紙だけに見える種類のとき）
 */

/**
 * ページの種類の名前。
 * 本のファイルの pages に書けるのは NUMBER と TEXT の2つ。ITEM は pages には書けず、本のファイルの items から作る。
 * PICTURE と TITLE と EPILOGUE と BLANK と ENDPAPER と COVER はエンジンの中だけで使う
 * （本のファイルの pages に "type": "item" や "type": "cover" と書いても、知らない種類とする）。
 * @readonly
 * @enum {string}
 */
export const PAGE_KIND = Object.freeze({
  /** 項目番号だけのページ */
  NUMBER: 'number',
  /** 本文のページ */
  TEXT: 'text',
  /** 項目のページ（番号・本文・選択肢。items から作る） */
  ITEM: 'item',
  /** 項目の絵のページ（どの項目の絵かを id に持つ） */
  PICTURE: 'picture',
  /** 扉（題名と、持ち主の名前の欄） */
  TITLE: 'title',
  /** 巻末の裏（巻末の一言を持つページ） */
  EPILOGUE: 'epilogue',
  /** 白いページ */
  BLANK: 'blank',
  /** 見返し */
  ENDPAPER: 'endpaper',
  /** 表紙と裏表紙 */
  COVER: 'cover',
});
