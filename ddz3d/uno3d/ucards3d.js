/* UNO 牌的 3D 卡面：和斗地主一样，一张薄盒子、正面贴程序化画的牌面。
   ------------------------------------------------------------------
   108 张牌不预先生成贴图，按需画、按 颜色|点数 缓存；同一张牌反复出现
   也只是同一个材质。牌面口径跟 2D 版 board.js 一致：
   数字牌：白椭圆 + 彩色数字；功能牌：⊘ / ⇄ / +2；万能和 +4 是四色底黑椭圆。
   牌尺寸 2:3，比扑克略宽，红木桌上看得清。 */

import * as THREE from 'three';

export const CARD_W = 0.074;
export const CARD_H = CARD_W * 1.5;
const CARD_T = 0.0026;

export const CARD_COLOR = {
  red: '#c93a30',
  yellow: '#e3a400',
  blue: '#2e6fb5',
  green: '#3a8f4c',
  wild: '#232327',
};

const GLYPH = { skip: '⊘', reverse: '⇄', draw2: '+2', wild: '✦', wild4: '+4' };
const glyphOf = (v) => GLYPH[v] || v;

const TEX_W = 216, TEX_H = 324;
const faceTex = new Map();
const faceMat = new Map();
const mobileFaceUrls = new Map();
let matBack = null, matEdge = null;

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function faceCanvas(card) {
  const cv = document.createElement('canvas');
  cv.width = TEX_W; cv.height = TEX_H;
  const g = cv.getContext('2d');
  const col = CARD_COLOR[card.c] || CARD_COLOR.wild;

  /* 卡底 */
  g.fillStyle = col;
  roundRect(g, 3, 3, TEX_W - 6, TEX_H - 6, 26);
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  roundRect(g, 8, 8, TEX_W - 16, TEX_H - 16, 22);
  g.stroke();

  const cx = TEX_W / 2, cy = TEX_H / 2;

  if (card.v === 'wild' || card.v === 'wild4') {
    /* 万能牌：四色牌底、黑椭圆和白色图案，与实体牌面一致。 */
    g.save();
    roundRect(g, 12, 12, TEX_W - 24, TEX_H - 24, 18);
    g.clip();
    for (const [color, x, y] of [
      [CARD_COLOR.green, 0, 0], [CARD_COLOR.red, cx, 0],
      [CARD_COLOR.blue, 0, cy], [CARD_COLOR.yellow, cx, cy],
    ]) {
      g.fillStyle = color;
      g.fillRect(x, y, cx, cy);
    }
    g.restore();
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.35);
    g.fillStyle = '#181a1f';
    g.beginPath();
    g.ellipse(0, 0, 76, 108, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.fillStyle = '#fff';
    g.font = card.v === 'wild' ? 'bold 112px system-ui, "Microsoft YaHei", sans-serif'
      : 'bold 96px "Arial Black", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(card.v === 'wild' ? '✦' : '+4', cx, cy + 3);
  } else {
    /* 普通 / 功能牌：白椭圆 + 彩色字 */
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.35);
    g.fillStyle = '#f7f2e6';
    g.beginPath();
    g.ellipse(0, 0, 82, 108, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.fillStyle = col;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const big = /^[0-9]$/.test(card.v) ? 132 : 108;
    g.font = `bold ${big}px "Arial Black", system-ui, sans-serif`;
    g.fillText(glyphOf(card.v), cx, cy + 4);

    /* 两个角上的小字 */
    const small = /^[0-9]$/.test(card.v) ? 44 : 36;
    g.font = `bold ${small}px "Arial Black", system-ui, sans-serif`;
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.textAlign = 'left';
    g.fillText(glyphOf(card.v), 22, 34);
    g.save();
    g.translate(TEX_W - 22, TEX_H - 34);
    g.rotate(Math.PI);
    g.textAlign = 'left';
    g.fillText(glyphOf(card.v), 0, 0);
    g.restore();
  }

  /* 牌堆/弃牌顶部再压一道细高光，别看着太塑料 */
  const hi = g.createLinearGradient(0, 0, TEX_W, TEX_H);
  hi.addColorStop(0, 'rgba(255,255,255,0.10)');
  hi.addColorStop(0.5, 'rgba(255,255,255,0.00)');
  hi.addColorStop(1, 'rgba(0,0,0,0.10)');
  g.fillStyle = hi;
  roundRect(g, 3, 3, TEX_W - 6, TEX_H - 6, 26);
  g.fill();
  return cv;
}

/* 手机手牌复用 3D 卡面绘制，不另做文字版。每种牌面只编码一次。 */
export function mobileCardFaceUrl(card) {
  const key = card.c + '|' + card.v;
  if (!mobileFaceUrls.has(key)) mobileFaceUrls.set(key, faceCanvas(card).toDataURL('image/png'));
  return mobileFaceUrls.get(key);
}

function backCanvas() {
  const cv = document.createElement('canvas');
  cv.width = TEX_W; cv.height = TEX_H;
  const g = cv.getContext('2d');
  g.fillStyle = '#232327';
  roundRect(g, 3, 3, TEX_W - 6, TEX_H - 6, 26);
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  roundRect(g, 8, 8, TEX_W - 16, TEX_H - 16, 22);
  g.stroke();
  g.save();
  g.translate(TEX_W / 2, TEX_H / 2);
  g.rotate(-0.35);
  g.fillStyle = '#c9302c';
  g.beginPath();
  g.ellipse(0, 0, 78, 102, 0, 0, Math.PI * 2);
  g.fill();
  g.rotate(0.35);
  g.fillStyle = '#f2c94c';
  g.font = 'italic bold 58px "Arial Black", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('UNO', 0, 2);
  g.restore();
  return cv;
}

function toTex(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function loadUnoTextures() {
  if (matBack) return;
  matBack = new THREE.MeshStandardMaterial({ map: toTex(backCanvas()), roughness: 0.80, metalness: 0.02 });
  matEdge = new THREE.MeshStandardMaterial({ color: 0xefe8d6, roughness: 0.9, metalness: 0 });
}

function materialFor(card) {
  const key = card.c + '|' + card.v;
  let m = faceMat.get(key);
  if (!m) {
    const tex = faceTex.get(key) || toTex(faceCanvas(card));
    faceTex.set(key, tex);
    m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.02 });
    faceMat.set(key, m);
  }
  return m;
}

/* 一张牌：局部 +z 是牌面。userData.card 供拾取/排序用。 */
export function makeUnoCard(card) {
  const geo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T);
  const m = new THREE.Mesh(geo,
    [matEdge, matEdge, matEdge, matEdge, materialFor(card), matBack]);
  m.userData.card = card;
  return m;
}

export function makeUnoBack() {
  const geo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T);
  return new THREE.Mesh(geo, [matEdge, matEdge, matEdge, matEdge, matBack, matBack]);
}

/* 手牌扇形（相机局部坐标），和斗地主同一套算式 */
export function handLayout(n, maxW, base = -0.175, R = 1.15, z = -0.42) {
  const out = [];
  const half = Math.max(0.06, (maxW - CARD_W) / 2);
  const spread = n > 1 ? Math.min(0.42, Math.asin(Math.min(1, half / R))) : 0;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const a = t * spread;
    out.push({
      pos: new THREE.Vector3(R * Math.sin(a), R * Math.cos(a) - R + base, z + i * 0.0012),
      rot: new THREE.Euler(0, 0, -a),
      t,
    });
  }
  return out;
}
