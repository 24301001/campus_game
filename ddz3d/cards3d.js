/* 3D 扑克：卡面用 cardface.js 现画的 216×302，贴在一张薄片正反两面。
   一副 54 张贴图建一次就够。 */
import * as THREE from 'three';
import { cardFaceCanvas, cardBackCanvas, CARD_TEX_W, CARD_TEX_H } from './cardface.js?v=11';
import { makeDeck } from './ddz/cards.js?v=11';

export const CARD_W = 0.070;
export const CARD_H = CARD_W * (CARD_TEX_H / CARD_TEX_W);
const CARD_T = 0.0022;

let faceTex = new Map();
let matFace = new Map();
let matBack = null, matEdge = null;

function toTex(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function loadCardTextures() {
  for (const card of makeDeck()) {
    faceTex.set(card.id, toTex(cardFaceCanvas(card)));
  }
  matBack = new THREE.MeshStandardMaterial({
    map: toTex(cardBackCanvas()), roughness: 0.82, metalness: 0.02 });
  matEdge = new THREE.MeshStandardMaterial({ color: 0xefe8d6, roughness: 0.9, metalness: 0 });
}

function faceMaterial(card) {
  let m = matFace.get(card.id);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      map: faceTex.get(card.id) || null, roughness: 0.84, metalness: 0.02 });
    matFace.set(card.id, m);
  }
  return m;
}

/* 一张牌：薄盒子，局部 +z 是牌面。
   ⚠ userData.card 必须挂在网格上：点牌拾取、甩牌排序全靠它。 */
export function makeCardMesh(card) {
  const geo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T);
  const m = new THREE.Mesh(geo, [matEdge, matEdge, matEdge, matEdge, faceMaterial(card), matBack]);
  m.userData.card = card;
  return m;
}

export function makeBackMesh() {
  const geo = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T);
  return new THREE.Mesh(geo, [matEdge, matEdge, matEdge, matEdge, matBack, matBack]);
}

/* ── 两个摆牌布局 ─────────────────────────────────────────────────── */

/* 手牌扇形（相机局部坐标）。maxW 是允许的最大总宽，按窗口宽高比算好了传进来，
   牌再多也不会顶出屏幕。 */
export function handLayout(n, maxW, base = -0.17, R = 1.15, z = -0.42) {
  const out = [];
  const half = Math.max(0.06, (maxW - CARD_W) / 2);
  const spread = n > 1 ? Math.min(0.40, Math.asin(Math.min(1, half / R))) : 0;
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

/* 桌心那摊牌：从左往右一张压一张（后出的压住前一张的右半边）。
   ⚠ 所有牌共用一个朝向（整摊牌对准相机方向），不能每张各自去对准相机那个点 ——
     那样相邻两张的平面有夹角，只隔几毫米就会互相插进去，出现"第一张盖住最后一张"的怪象。
   每张牌再沿自己的法线往前挪 5 毫米，前一张明确压在它下面。
   间距固定成 0.30 张牌宽：摊多宽只跟出几张有关，不再为了"每种牌型摊一样长"
   去把三五张的牌硬拉开。（只有窄窗口放不下时才往回收一点，这是屏幕边界，不是排版。） */
const _pileDummy = new THREE.Object3D();
const PILE_STEP = 0.30;               // 相对牌宽：相邻两张露出约三成
export function pileLayout(n, center, right, camPos, maxW, scale = 2) {
  const cw = CARD_W * scale;
  const step = n > 1
    ? Math.max(cw * 0.10, Math.min(cw * PILE_STEP, (maxW - cw) / (n - 1)))
    : 0;
  _pileDummy.position.copy(center);
  _pileDummy.up.set(0, 1, 0);
  _pileDummy.lookAt(camPos);
  const quat = _pileDummy.quaternion.clone();
  const nrm = new THREE.Vector3(0, 0, 1).applyQuaternion(quat);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const p = center.clone()
      .addScaledVector(right, (t * step * (n - 1)) / 2)
      .addScaledVector(nrm, i * 0.005);
    out.push({ pos: p, quat: quat.clone(), t });
  }
  return out;
}
