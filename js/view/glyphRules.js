/**
 * @file 縦書きで、文字の種類ごとのマス内の置き方（ずれ、回転、反転）を決める。
 */

/*
 * 置き方の表はこのファイルにだけ書く。種類を足すときは、RULES に1行足す。
 * 描く側の基準は textAlign = 'center'、textBaseline = 'alphabetic' で、
 * ベースラインはマスの中心から下へ BASELINE_SHIFT（em）。
 */

/** マスの中心からベースラインまでの距離（em） */
export const BASELINE_SHIFT = 0.38;

/**
 * 文字の置き方。
 * @typedef {object} GlyphRule
 * @property {number} dx 右へのずれ（em）
 * @property {number} dy 下へのずれ（em。上へずらすときは負）
 * @property {boolean} rotate マスの中心のまわりに、時計回りに90度回すか
 * @property {boolean} mirror 回したうえで、左右を反転するか
 * @property {boolean} centerInk 字の墨の中心を、マスの中心に合わせるか（ベースラインは使わない）
 */

/**
 * 置き方を作る。
 * @param {Partial<GlyphRule>} [changes] ふつうの置き方と違う項目
 * @returns {Readonly<GlyphRule>} 置き方
 */
function rule(changes) {
  return Object.freeze({
    dx: 0, dy: 0, rotate: false, mirror: false, centerInk: false, ...changes,
  });
}

/** どの種類にも当たらない文字の置き方 */
const PLAIN = rule();

/** 文字の種類ごとの置き方 */
const RULES = [
  // 句読点
  { chars: '、。，．', rule: rule({ dx: 0.62, dy: -0.62 }) },
  // 小書き
  { chars: 'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ', rule: rule({ dx: 0.12, dy: -0.12 }) },
  // 括弧
  { chars: '「」『』（）【】〈〉《》', rule: rule({ rotate: true }) },
  // 長音など
  { chars: 'ー〜', rule: rule({ rotate: true, mirror: true, centerInk: true }) },
  // 点と線
  { chars: '…‥—―', rule: rule({ rotate: true, centerInk: true }) },
];

/** 文字から置き方を引く表 */
const RULE_OF = new Map(
  RULES.flatMap((kind) => Array.from(kind.chars, (ch) => [ch, kind.rule])),
);

/**
 * 文字の置き方を引く。
 * @param {string} ch 1文字
 * @returns {Readonly<GlyphRule>} 置き方
 */
export function glyphRuleOf(ch) {
  return RULE_OF.get(ch) ?? PLAIN;
}
