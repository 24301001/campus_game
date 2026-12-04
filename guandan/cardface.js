/* 卡面：216×302 现画，不再用 44×60 的像素图放大。
   数字牌中间一个大花色，J/Q/K 是框里一个字母，大小王竖着写字。 */

const INK = '#2b3038';
const RED = '#c0392b';
const PAPER_T = '#fffdf7';
const PAPER_B = '#f2ecdd';
const SUIT = ['♠', '♥', '♣', '♦'];
const RANK = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
const CW = 216, CH = 302;

function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

/* 角标：花色 + 点数，右上角自带 180° 副本 */
function corner(g, label, suitChar, ink, isJoker) {
  g.fillStyle = ink;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = `bold ${isJoker ? 34 : 52}px "Times New Roman", Georgia, serif`;
  if (isJoker) {
    g.textAlign = 'left';
    g.fillText(label[0], 16, 56);
    g.fillText(label[1], 16, 96);
  } else {
    g.fillText(label, 42, 60);
    g.font = '36px "Segoe UI Symbol", serif';
    g.fillText(suitChar, 42, 100);
  }
}

export function cardFaceCanvas(card) {
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const g = cv.getContext('2d');
  const red = card.v >= 16 ? card.v === 17 : (card.suit === 1 || card.suit === 3);
  const ink = red ? RED : INK;
  const isJoker = card.v >= 16;
  const label = isJoker ? (card.v === 16 ? '小王' : '大王') : (RANK[card.v] || String(card.v));
  const suitChar = isJoker ? '' : SUIT[card.suit];

  const grad = g.createLinearGradient(0, 0, 0, CH);
  grad.addColorStop(0, PAPER_T); grad.addColorStop(1, PAPER_B);
  rrect(g, 2, 2, CW - 4, CH - 4, 16);
  g.fillStyle = grad; g.fill();
  g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
  rrect(g, 10, 10, CW - 20, CH - 20, 10);
  g.lineWidth = 1.4; g.strokeStyle = 'rgba(43,48,56,0.20)'; g.stroke();

  corner(g, label, suitChar, ink, isJoker);

  g.save();
  g.translate(CW, CH);
  g.rotate(Math.PI);
  corner(g, label, suitChar, ink, isJoker);
  g.restore();

  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (isJoker) {
    g.fillStyle = ink;
    g.beginPath();
    const cx = CW / 2;
    g.moveTo(cx - 34, 112); g.lineTo(cx - 20, 78); g.lineTo(cx - 6, 102);
    g.lineTo(cx + 8, 70); g.lineTo(cx + 20, 102); g.lineTo(cx + 34, 78);
    g.lineTo(cx + 34, 118); g.lineTo(cx - 34, 118);
    g.closePath(); g.fill();
    g.font = 'bold 30px "Microsoft YaHei", serif';
    g.fillText('JOKER', cx, 148);
    g.font = 'bold 66px "Microsoft YaHei", serif';
    g.fillText(card.v === 17 ? '大' : '小', cx, 212);
  } else if (card.v >= 11) {
    rrect(g, 46, 92, CW - 92, 148, 10);
    g.fillStyle = red ? 'rgba(192,57,43,0.09)' : 'rgba(43,48,56,0.07)';
    g.fill();
    g.lineWidth = 2; g.strokeStyle = ink; g.stroke();
    g.fillStyle = ink;
    g.font = 'bold 94px "Times New Roman", Georgia, serif';
    g.fillText(label, CW / 2, 166);
    g.font = '32px "Segoe UI Symbol", serif';
    g.fillText(suitChar, CW / 2, 216);
  } else {
    g.fillStyle = ink;
    g.font = '112px "Segoe UI Symbol", serif';
    g.fillText(suitChar, CW / 2, 146);
    g.globalAlpha = 0.32;
    g.font = 'bold 50px "Times New Roman", Georgia, serif';
    g.fillText(label, CW / 2, 218);
    g.globalAlpha = 1;
  }
  return cv;
}

/* 牌背：跟卡面同尺寸，深蓝底 + 金色斜格 + 中间菱形校徽 */
export function cardBackCanvas() {
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const g = cv.getContext('2d');
  rrect(g, 2, 2, CW - 4, CH - 4, 16);
  g.fillStyle = '#fbf7ec'; g.fill();
  rrect(g, 8, 8, CW - 16, CH - 16, 12);
  g.fillStyle = '#2b4c88'; g.fill();
  g.lineWidth = 3; g.strokeStyle = '#d8b45e'; g.stroke();
  g.save();
  rrect(g, 16, 16, CW - 32, CH - 32, 8);
  g.clip();
  g.strokeStyle = 'rgba(216,180,94,0.30)'; g.lineWidth = 5;
  for (let i = -CH; i < CW + CH; i += 26) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + CH, CH); g.stroke();
    g.beginPath(); g.moveTo(i, CH); g.lineTo(i + CH, 0); g.stroke();
  }
  g.restore();
  const cx = CW / 2, cy = CH / 2;
  g.fillStyle = '#fbf7ec';
  rrect(g, cx - 40, cy - 40, 80, 80, 10); g.fill();
  g.strokeStyle = '#d8b45e'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#2b4c88';
  g.beginPath();
  g.moveTo(cx, cy - 26); g.lineTo(cx + 24, cy); g.lineTo(cx, cy + 26); g.lineTo(cx - 24, cy);
  g.closePath(); g.fill();
  return cv;
}

export const CARD_TEX_W = CW;
export const CARD_TEX_H = CH;
