/**
 * @file 項目の並びを、番号を付けたページの並びにする。
 */

import { PAGE_KIND } from '../core/pageKind.js';
import { layoutItem, longestNumberLength } from './itemLayout.js';

/**
 * 項目の並びを、渡された順に1項目1ページにする。番号は、並びの最初が 1。
 * 行と、先頭の何行が見出しか（headingLines）と、どの行がどの選択肢かは data/itemLayout.js の layoutItem が決め、
 * ここでは数え直さない。
 * 要る持ち物（uses）と得な道の印（good）は行の計算に混ぜず、layoutItem が選択肢の順に返した行の範囲に、ある選択肢だけ付ける。
 * @param {import('./itemFormat.js').Item[]} items 整えた項目の並び（行き先はすべて並びの中か巻末。書き換えない）
 * @returns {import('./bookFormat.js').Page[]} ITEM のページの並び（白いページは足さない）
 */
export function toItemPages(items) {
  const numbers = new Map(items.map((item, i) => [item.id, i + 1]));
  const numbering = {
    numberOf: (id) => numbers.get(id),
    numberLength: longestNumberLength(items.length),
  };
  return items.map((item) => {
    const layout = layoutItem(item, numbering);
    const choices = layout.choices.map((rows, i) => {
      const { uses, good } = item.choices[i];
      const choice = { ...rows };
      if (uses !== undefined) choice.uses = uses;
      if (good !== undefined) choice.good = good;
      return choice;
    });
    return { type: PAGE_KIND.ITEM, id: item.id, ...layout, choices };
  });
}
