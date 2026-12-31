/**
 * @file キャラクターシートを描く。
 */

/*
 * 動かない部分（紙、縁の線、名前の行、欄の名前、道具、中身）は1枚の画像にして、鍵（pictureKey）が
 * 変わったときだけ作り直す。数字は、画像の上に毎回描く（書き直しを見せるのを待っている欄は held の行で、
 * 書いている途中の欄は writing の割合で描く。どちらも画像に入らないので、鍵には足さない）。
 * 書き足している途中の持ち物の名前（penned）も、画像には入れず（場所と線は空けておく）、画像の上に毎回描く。
 * こちらは画像の中身が変わるので、除く名前の並びを鍵に足す（割合は足さないので、作り直すのは、名前が
 * 届いたときと、書き終えたときだけ）。位置は charSheetPlace.js と charSheetParts.js が決め、ここでは数え直さない。
 * 画像は pictureUnit の倍率で作る。紙の倍率が違う間（選択肢の上へ動く間）は、作り直さずに拡大縮小して置く。
 *
 * 中身を足す手順
 *   1. BODY_PAINTERS に、中身の名前と、描く関数を1行足す（範囲は parts.body をもらう）。中身に、画像の上へ
 *      毎回描くものがあれば、BODY_PENNERS にも1行足す（なければ、足さない）。
 *   2. その中身が読む値を、CharSheetScene に足し、pictureKey にも足す（足し忘れると、値が変わっても
 *      画像が古いままになる）。
 *   3. scene を作る main.js で、body にその名前を入れ、値を渡す。
 * 面を足すときは、FACE_PAINTERS に1行足し、charSheetParts.js の FACES にも足す。
 */

import { CHAR_SHEET_BODY, CHAR_SHEET_NAME_ROW, CHAR_SHEET_STAT_ROW } from '../core/charSheetSpec.js';
import { bookFontOf } from './bookFont.js';
import { belongingPlaces, charSheetParts, charSheetSize } from './charSheetParts.js';
import { charSheetPlace } from './charSheetPlace.js';
import { paintFightLog, penFightLog } from './fightLogView.js';
import { INK, PENCIL } from './inkColor.js';
import { nameFontOf } from './nameFont.js';
import { drawPaperPiece } from './paperPiece.js';
import { drawEraser, drawPencil, drawPencilNumbers, penIn } from './pencilView.js';
import { createSharpSheet } from './texture.js';

/** 紙の色 */
const PAPER_COLOR = '#f1e8d2';

/** 画像の、紙の外に持つ影の分の余白（CSS ピクセル） */
const SHADOW_ROOM = 24;

/** 紙の内側の縁の線の、紙の端からの距離 */
const BORDER_INSET = 6.5;

/** 行の上端から、字のベースラインまでの距離 */
const BASELINE = 31;

/** 行の上端から、下の線までの距離 */
const UNDERLINE = 39;

/**
 * 描くシート。
 * @typedef {object} CharSheetScene
 * @property {number} amount 出た度合い（CharSheetSlide の amount）
 * @property {number} rise 顔を出している高さ（CSS ピクセル）
 * @property {-1 | 0 | 1} goal 出入りの行き先
 * @property {Readonly<import('./charSheetLay.js').ActiveCharSheetLay> | null} lay 戦闘のときの置き方
 *   （いつもの所なら null）
 * @property {number} statCount 数字の欄の数
 * @property {ReadonlyArray<Readonly<import('../book/charSheet.js').CharSheetRow>>} stats 数字の欄
 * @property {string} owner 持ち主の名前（なければ空の文字列）
 * @property {ReadonlyArray<string>} belongings 持ち物の名前（書き足している途中の名前も含む）
 * @property {ReadonlyArray<Readonly<{ name: string, progress: number }>>} penned
 *   書き足している途中の持ち物の名前と、書いた割合（0〜1。なければ空）
 * @property {ReadonlyArray<Readonly<import('../book/charSheet.js').CharSheetRow>>} held
 *   書き直しを見せるのを待っている欄の、書き直す前の行（なければ空）
 * @property {ReadonlyArray<Readonly<{ name: string, progress: number }>>} writing
 *   書いている途中の欄の名前と、書いた割合（0〜1。なければ空）
 * @property {'front'} face 見せている面
 * @property {'belongings' | 'fight'} body 中身の種類
 * @property {Readonly<import('./fightLogView.js').FightLogScene> | null} fight たたかいの覚え（body が 'fight' の
 *   ときだけ。ほかは null）
 */

/**
 * 線を1本引く。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {number} from 左端
 * @param {number} to 右端
 * @param {number} y 高さ
 * @param {string} color 色
 * @returns {void}
 */
function rule(ctx, from, to, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(from, y);
  ctx.lineTo(to, y);
  ctx.stroke();
}

/**
 * 持ち物の名前を1つ描く。画像の中の名前も、書いている途中の名前も、ここで描く（見え方を揃えるため）。
 * 書いている途中は、pencilView.js の penIn で見せる。ctx の状態は元に戻す。
 * @param {CanvasRenderingContext2D} ctx 描く先（紙の左上が 0,0、倍率1の長さ）
 * @param {import('./charSheetParts.js').BelongingPlace} place 名前の場所
 * @param {number} fontSize 字の大きさ
 * @param {number} [progress] 書いた割合（0〜1。省くか 1 なら、書き終えた形）
 * @returns {void}
 */
function drawBelonging(ctx, { name, x, y, width }, fontSize, progress = 1) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PENCIL;
  ctx.font = nameFontOf(fontSize);
  const textWidth = Math.min(width, ctx.measureText(name).width);
  penIn(ctx, {
    left: x - 2,
    top: y - fontSize * 0.85,
    width: textWidth + 6,
    height: fontSize * 1.7,
    tipY: y + fontSize * 0.15,
    progress,
  }, () => ctx.fillText(name, x, y, width));
  ctx.restore();
}

/**
 * 持ち物の並びの中で、書き足している途中の名前の場所を求める。同じ名前があれば、後ろのものから当てる。
 * 持ち物にない名前（書き終える前に使われたもの）には、場所がない。画像から除く名前と、画像の上に描く名前は、
 * どちらもこの結果で決める。
 * @param {CharSheetScene} sheet 描くシート
 * @returns {Map<number, number>} belongings の中の番号と、書いた割合
 */
function pennedPlaces({ belongings, penned }) {
  const found = new Map();
  for (const { name, progress } of penned) {
    for (let index = belongings.length - 1; index >= 0; index -= 1) {
      if (belongings[index] !== name || found.has(index)) continue;
      found.set(index, progress);
      break;
    }
  }
  return found;
}

/**
 * 持ち物の中身（見出しと、持ち物の並び）を描く。書き足している途中の名前は、場所と線だけを残して描かない。
 * @param {CanvasRenderingContext2D} ctx 描く先（紙の左上が 0,0、倍率1の長さ）
 * @param {import('./charSheetParts.js').CharSheetParts['body']} body 中身の範囲
 * @param {CharSheetScene} sheet 描くシート
 * @returns {void}
 */
function paintBelongings(ctx, { heading, area }, sheet) {
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.85;
  ctx.font = bookFontOf(CHAR_SHEET_BODY.headingSize);
  ctx.fillText('持ち物', heading.x, heading.y + heading.height / 2);
  ctx.globalAlpha = 1;

  const { fontSize, places } = belongingPlaces(area, sheet.belongings);
  if (fontSize <= 0) return;
  const skipped = pennedPlaces(sheet);
  places.forEach((place, index) => {
    const { x, y, width } = place;
    rule(ctx, x, x + width, y + fontSize * 0.66, 'rgba(90,58,28,.28)');
    if (!skipped.has(index)) drawBelonging(ctx, place, fontSize);
  });
}

/**
 * 書き足している途中の持ち物の名前を、画像の上に描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（紙の左上が 0,0、倍率1の長さ）
 * @param {import('./charSheetParts.js').CharSheetParts['body']} body 中身の範囲
 * @param {CharSheetScene} sheet 描くシート
 * @returns {void}
 */
function penBelongings(ctx, { area }, sheet) {
  const found = pennedPlaces(sheet);
  if (found.size === 0) return;
  const { fontSize, places } = belongingPlaces(area, sheet.belongings);
  if (fontSize <= 0) return;
  for (const [index, progress] of found) drawBelonging(ctx, places[index], fontSize, progress);
}

/** 中身ごとの、画像に入る部分の描き方。中身を足すときは、ここに1行足す */
const BODY_PAINTERS = Object.freeze({ belongings: paintBelongings, fight: paintFightLog });

/** 中身ごとの、画像の上に毎回描く部分の描き方。毎回描くものがない中身は、行を持たない */
const BODY_PENNERS = Object.freeze({ belongings: penBelongings, fight: penFightLog });

/**
 * 表の面の動かない部分を描く。紙は呼び出し側が描く。
 * @param {CanvasRenderingContext2D} ctx 描く先（紙の左上が 0,0、倍率1の長さ）
 * @param {import('./charSheetParts.js').CharSheetParts} parts 各部の位置
 * @param {CharSheetScene} sheet 描くシート
 * @returns {void}
 */
function paintFront(ctx, { size, nameRow, stats, body }, sheet) {
  ctx.strokeStyle = 'rgba(120,84,46,.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(BORDER_INSET, BORDER_INSET, size.width - BORDER_INSET * 2, size.height - BORDER_INSET * 2);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.75;
  ctx.font = bookFontOf(CHAR_SHEET_NAME_ROW.labelSize);
  ctx.fillText('名前', nameRow.label.x, nameRow.label.y + BASELINE);
  ctx.globalAlpha = 1;

  const { name } = nameRow;
  const nameLength = Array.from(sheet.owner).length;
  if (nameLength > 0) {
    ctx.fillStyle = PENCIL;
    ctx.font = nameFontOf(Math.min(CHAR_SHEET_NAME_ROW.nameSize, name.width / nameLength));
    ctx.fillText(sheet.owner, name.x, name.y + BASELINE + 2, name.width);
  }
  rule(ctx, name.x - 4, name.x + name.width, name.y + UNDERLINE, 'rgba(90,58,28,.45)');

  const margin = CHAR_SHEET_STAT_ROW.label.left;
  stats.forEach(({ label, eraser, pencil }, index) => {
    const statName = sheet.stats[index].name;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.85;
    ctx.font = bookFontOf(Math.min(CHAR_SHEET_STAT_ROW.labelSize, label.width / Array.from(statName).length));
    ctx.fillText(statName, label.x, label.y + BASELINE, label.width);
    ctx.globalAlpha = 1;
    rule(ctx, label.x, pencil.x + pencil.width - margin, label.y + UNDERLINE, 'rgba(90,58,28,.3)');

    drawEraser(ctx, eraser.x + eraser.width / 2, eraser.y + eraser.height / 2, 1, -0.35);
    // 鉛筆の絵の中央が、触れる範囲の中央に来るように、芯の先を左下へ置く
    drawPencil(ctx, pencil.x + pencil.width / 2 - 9, pencil.y + pencil.height / 2 + 8.5, 0.8, -0.75);
  });

  BODY_PAINTERS[sheet.body](ctx, body, sheet);
}

/** 面ごとの描き方。面を足すときは、ここに1行足す（裏の面はまだない） */
const FACE_PAINTERS = Object.freeze({ front: paintFront });

/**
 * 動かない部分の画像を作り直す条件を、1つの文字列にする。
 * @param {import('./charSheetPlace.js').CharSheetPlace} place 配置
 * @param {CharSheetScene} sheet 描くシート
 * @param {{ dpr: number, fontLoaded: boolean, nameFontLoaded: boolean }} condition 画面の細かさと、書体の読み込み
 * @returns {string} 鍵
 */
function pictureKey(place, sheet, { dpr, fontLoaded, nameFontLoaded }) {
  const { paper, unit, form } = place;
  const { fight } = sheet;
  const log = fight && [
    fight.rounds.map(({ own, foe, result }) => [own, foe, result]),
    fight.pending !== null, fight.undoable, fight.foeName, fight.lifeName,
  ];
  return JSON.stringify([
    paper.width, paper.height, unit, form, dpr, sheet.face, sheet.body, sheet.owner,
    sheet.stats.map((row) => row.name), sheet.belongings, sheet.penned.map(({ name }) => name),
    log, fontLoaded, nameFontLoaded,
  ]);
}

/**
 * 動かない部分の画像を作る。
 * @param {import('./charSheetPlace.js').CharSheetPlace} place 配置
 * @param {CharSheetScene} sheet 描くシート
 * @param {number} dpr CSS ピクセル1つあたりの画面の画素数
 * @param {number} pad 紙の外の余白（画素）
 * @returns {HTMLCanvasElement} 紙の左上が (pad, pad) の画素にある画像
 */
function createPicture(place, sheet, dpr, pad) {
  const { paper, unit } = place;
  const room = pad / dpr;
  const { canvas, ctx } = createSharpSheet(paper.width + room * 2, paper.height + room * 2, dpr);
  ctx.translate(room, room);
  drawPaperPiece(ctx, { x: 0, y: 0, width: paper.width, height: paper.height }, dpr, PAPER_COLOR);
  ctx.scale(unit, unit);
  FACE_PAINTERS[sheet.face](ctx, charSheetParts(sheet.face, place), sheet);
  return canvas;
}

/**
 * シートを描く部品を作る。
 * @returns {{ draw: (ctx: CanvasRenderingContext2D, target: {
 *   layout: import('./layout.js').Layout,
 *   grid: { chars: number, lines: number },
 *   sheet: CharSheetScene,
 *   fontLoaded: boolean,
 *   nameFontLoaded: boolean
 * }) => void }} シートを描く部品
 */
export function createCharSheetView() {
  /** @type {HTMLCanvasElement | null} 動かない部分の画像 */
  let picture = null;
  /** picture を作ったときの鍵 */
  let builtFor = '';

  return {
    /**
     * シートを描く。ctx の状態は元に戻す。
     * @param {CanvasRenderingContext2D} ctx 描く先
     * @param {object} target 描くもの
     * @param {import('./layout.js').Layout} target.layout 本をずらす前の配置
     * @param {{ chars: number, lines: number }} target.grid 字数・行数
     * @param {CharSheetScene} target.sheet 描くシート
     * @param {boolean} target.fontLoaded 本の書体を読み終えていれば true
     * @param {boolean} target.nameFontLoaded 名前の書体を読み終えていれば true
     * @returns {void}
     */
    draw(ctx, { layout, grid, sheet, fontLoaded, nameFontLoaded }) {
      const { statCount, amount, rise, lay } = sheet;
      const place = charSheetPlace(layout, { grid, statCount, amount, rise, lay });
      const { paper, unit, pictureUnit } = place;
      if (paper.y - SHADOW_ROOM >= layout.height || unit <= 0) return;

      const { dpr } = layout;
      const pad = Math.ceil(SHADOW_ROOM * dpr);
      const size = charSheetSize(place);
      const built = {
        ...place,
        unit: pictureUnit,
        paper: { ...paper, width: size.width * pictureUnit, height: size.height * pictureUnit },
      };
      const key = pictureKey(built, sheet, { dpr, fontLoaded, nameFontLoaded });
      if (!picture || key !== builtFor) {
        picture = createPicture(built, sheet, dpr, pad);
        builtFor = key;
      }

      // 画像は画素の整数の位置へ置き（紙の倍率が pictureUnit なら等倍）、数字と、書いている途中の名前も同じ位置を基準にする
      const zoom = unit / pictureUnit;
      const x = Math.round(paper.x * dpr);
      const y = Math.round(paper.y * dpr);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(picture, x - pad * zoom, y - pad * zoom, picture.width * zoom, picture.height * zoom);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, x, y);
      const { stats, body } = charSheetParts(sheet.face, place);
      stats.forEach(({ number }, index) => {
        const { name } = sheet.stats[index];
        const row = sheet.held.find((other) => other.name === name) ?? sheet.stats[index];
        drawPencilNumbers(ctx, {
          x: number.x,
          y: number.y + BASELINE,
          width: number.width,
          crossed: row.crossed,
          value: row.value,
          seed: index + 1,
          progress: sheet.writing.find((other) => other.name === name)?.progress,
        });
      });
      BODY_PENNERS[sheet.body]?.(ctx, body, sheet);
      ctx.restore();
    },
  };
}
