/* 教室 UNO · 三张红木圆桌
   ------------------------------------------------------------------
   场景/椅子/第一人称视角/转头同步全部沿用教室斗地主那一套（room.js +
   avatar.js + voxel.js），桌子在 furniture.js 里换成红木圆桌。每张桌是
   一个独立的 UNO 对局（服务器 uno/server.js 的固定桌号 UNO301/302/303），
   三张桌放在同一间教室，同 stage 互相看得见谁坐着、椅子转到哪。

   规则在服务器（2D 版同一套 rules.js）；本机「单机练习」时才在浏览器里
   跑一份 window.UNORules。客户端只拿自己那份手牌。 */

import * as THREE from 'three';
import { scene as mapScene, world, mergeStatic, setMapRenderer, ceilLamps } from './room.js?v=14';
import { buildUnoFurniture } from './furniture.js?v=15';
import { loadUnoTextures, makeUnoCard, makeUnoBack, handLayout, CARD_W, mobileCardFaceUrl } from './ucards3d.js?v=2';
import { makeAvatar } from './avatar.js?v=14';
import { lookFromName, accentOf } from './looks.js?v=14';
import { connectUno } from './net.js?v=1';

const R = window.UNORules;
if (!R) throw new Error('rules.js 没加载到：单机对局起不来');

/* ── 三张桌（和斗地主教室同一间屋、同一组坐标） ─────────────────────── */
const TABLES = [
  { code: 'UNO301', x: 8.15, z: -0.30, label: '左前桌' },
  { code: 'UNO302', x: 9.90, z: -2.95, label: '中间桌' },
  { code: 'UNO303', x: 11.75, z: -0.30, label: '右前桌' },
];
const STAGE = 'uno301';
const SEAT_DEG = [45, 135, 225, 315];
const SEAT_A = SEAT_DEG.map((d) => (d * Math.PI) / 180);
const SEAT_R = 1.10;                 // 椅子中心到桌心
const CAM_R = 1.18;                  // 相机坐在椅子上
const TOP_Y = 0.745;                 // 桌面中线
const TOP_FACE_Y = TOP_Y + 0.024;    // 桌面上表面（板厚 0.048 的一半）
const PILE_Y = TOP_FACE_Y + 0.004;

let myTable = 0;
let TABLE = TABLES[0];

const seatPos = (s, r, ti = myTable) => new THREE.Vector3(
  TABLES[ti].x + Math.cos(SEAT_A[s]) * r, 0, TABLES[ti].z + Math.sin(SEAT_A[s]) * r);
const restYaw = (s) => Math.atan2(-Math.cos(SEAT_A[s]), -Math.sin(SEAT_A[s]));
const tableOf = (code) => {
  const i = TABLES.findIndex((t) => t.code === String(code));
  return i < 0 ? 0 : i;
};

/* ── 场景：只留这一间教室 ─────────────────────────────────────────── */
const KEEP = new THREE.Box3(new THREE.Vector3(5.5, -0.2, -6.2), new THREE.Vector3(14.1, 3.25, 2.95));
mapScene.updateMatrixWorld(true);
{
  const box = new THREE.Box3(), kill = [];
  mapScene.traverse((o) => {
    if (!o.isMesh) return;
    box.setFromObject(o);
    if (!box.intersectsBox(KEEP)) kill.push(o);
  });
  for (const o of kill) o.parent && o.parent.remove(o);
  mergeStatic(world);
}
for (const L of ceilLamps) {
  L.visible = TABLES.some((t) => Math.abs(L.position.x - t.x) < 0.9 && Math.abs(L.position.z - t.z) < 0.9);
}

const root = new THREE.Scene();
root.background = new THREE.Color(0x0c0d0e);
root.add(mapScene);

const chairsByTable = [];
for (let i = 0; i < TABLES.length; i++) {
  const f = buildUnoFurniture(TABLES[i].x, TABLES[i].z);
  chairsByTable.push(f.userData.chairs || []);
  root.add(f);
}
const chairsOf = (ti) => chairsByTable[ti] || [];

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
setMapRenderer(renderer);

/* ── 相机 ─────────────────────────────────────────────────────────── */
const EYE_Y = 1.18;
const mobileUi = window.matchMedia('(max-width: 700px)');
const portraitView = () => mobileUi.matches && window.innerHeight > window.innerWidth;
let lastPortraitView = portraitView();
const cam = new THREE.PerspectiveCamera(portraitView() ? 85 : 64,
  window.innerWidth / window.innerHeight, 0.03, 60);
cam.rotation.order = 'YXZ';
let camYaw = 0, camPitch = 0, myRestYaw = 0;
let EYE_SEAT = 0;
let sentLook = 0;
const PITCH_MIN = -1.15, PITCH_MAX = 0.55;
function applyCam() { cam.rotation.set(camPitch, camYaw, 0); }
root.add(cam);

const handGroup = new THREE.Group();
cam.add(handGroup);
handGroup.visible = !mobileUi.matches;

let PILE, VIEW, RIGHT;
function placeAtTable() {
  cam.position.copy(seatPos(EYE_SEAT, CAM_R)).setY(EYE_Y);
  const home = new THREE.Vector3(TABLE.x - cam.position.x, 1.02 - cam.position.y,
                                 TABLE.z - cam.position.z).normalize();
  camYaw = Math.atan2(-home.x, -home.z);
  camPitch = Math.asin(home.y) - (portraitView() ? 0.22 : 0);
  applyCam();
  PILE = new THREE.Vector3(TABLE.x, PILE_Y, TABLE.z);
  VIEW = PILE.clone().sub(cam.position).setY(0).normalize();
  RIGHT = new THREE.Vector3().crossVectors(VIEW, new THREE.Vector3(0, 1, 0)).normalize();
  cam.updateMatrixWorld(true);
  myRestYaw = camYaw;
  sentLook = 0;
  const chair = chairsOf(myTable)[EYE_SEAT];
  if (chair) chair.rotation.y = restYaw(EYE_SEAT);
}
placeAtTable();

/* ── 小人 ─────────────────────────────────────────────────────────── */
const NPC_LOOK = {
  '学霸姐': { skin: '#f0c9a6', hairStyle: 'long', hairColor: '#2a2430', eye: 'narrow', eyeColor: '#5b4a86', cloth: '#8b6cc0', clothAlt: '#63468f', clothPattern: 'solid', pants: '#3b3f4d', acc: 'none', accColor: '#b67a56', packColor: '#8b6cc0' },
  '算法哥': { skin: '#e9bb92', hairStyle: 'short', hairColor: '#1b1a1c', eye: 'narrow', eyeColor: '#238d9a', cloth: '#2b3038', clothAlt: '#171b21', clothPattern: 'solid', pants: '#2a2e36', acc: 'none', accColor: '#b67a56', packColor: '#2b3038' },
  '老丁': { skin: '#e8bd98', hairStyle: 'short', hairColor: '#a8afb8', eye: 'round', eyeColor: '#3a4a70', cloth: '#2b3a5e', clothAlt: '#1a2440', clothPattern: 'solid', pants: '#26314d', acc: 'none', accColor: '#b67a56', packColor: '#2b3a5e' },
};
const MY_FALLBACK = { skin: '#e0ae87', hairStyle: 'short', hairColor: '#3c291f', eye: 'round', eyeColor: '#238d9a', cloth: '#c94f4f', clothAlt: '#293944', clothPattern: 'stripe', pants: '#3d5274', acc: 'none', accColor: '#b67a56', packColor: '#b4552f' };
const lookOfSeat = (info) => (info && info.look) || NPC_LOOK[info && info.name] || lookFromName(info ? info.name : '玩家');

const avs = [null, null, null, null];                 // 自己这张桌的绝对座位
const avMeta = [null, null, null, null];
const otherAvatars = TABLES.map(() => [null, null, null, null]);
const otherMeta = TABLES.map(() => [null, null, null, null]);
const lookDelta = [0, 0, 0, 0];

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
    }
  });
}

function makeSeatAvatar(seat, name, ti = myTable, opts = {}) {
  const look = opts.look || lookOfSeat({ name });
  const av = makeAvatar({ name, look, accent: look.cloth || accentOf(name), tag: opts.ai ? '电脑' : '' });
  const p = seatPos(seat, SEAT_R, ti);
  av.group.position.set(p.x, 0, p.z);
  av.group.rotation.y = restYaw(seat);
  root.add(av.group);
  av.faceCamera(cam.position);
  return av;
}

/* 牌桌第一人称只画对手；自己的座位由相机占据。 */
function ensureMyAvatars() {
  for (let s = 0; s < 4; s++) {
    if (s === EYE_SEAT) continue;
    const info = seatsOf(roomSeats, s);
    if (!info) {
      if (avs[s]) { root.remove(avs[s].group); disposeGroup(avs[s].group); avs[s] = null; avMeta[s] = null; }
      continue;
    }
    const key = info.name + '|' + (info.bot ? 1 : 0) + '|' + JSON.stringify(info.look || null);
    if (!avs[s] || avMeta[s] !== key) {
      if (avs[s]) { root.remove(avs[s].group); disposeGroup(avs[s].group); }
      avs[s] = makeSeatAvatar(s, info.name, myTable, { ai: info.bot, look: info.look });
      avMeta[s] = key;
    }
    avs[s].group.rotation.y = restYaw(s) + (lookDelta[s] || 0);
    avs[s].faceCamera(cam.position);
  }
}
const seatsOf = (arr, seat) => (arr || []).find((x) => x && Number(x.seat) === seat) || null;

function syncOtherTable(ti, arr) {
  if (ti === myTable) return;
  for (let s = 0; s < 4; s++) {
    const info = seatsOf(arr, s);
    let av = otherAvatars[ti][s];
    if (!info) {
      if (av) { root.remove(av.group); disposeGroup(av.group); otherAvatars[ti][s] = null; otherMeta[ti][s] = null; }
      continue;
    }
    const key = info.name + '|' + (info.bot ? 1 : 0) + '|' + JSON.stringify(info.look || null);
    if (!av || otherMeta[ti][s] !== key) {
      if (av) { root.remove(av.group); disposeGroup(av.group); }
      av = makeSeatAvatar(s, info.name, ti, { ai: info.bot, look: info.look });
      otherAvatars[ti][s] = av;
      otherMeta[ti][s] = key;
    }
    const yaw = Number(info.yaw) || 0;
    av.group.rotation.y = restYaw(s) + yaw;
    const chair = chairsOf(ti)[s];
    if (chair) chair.rotation.y = restYaw(s) + yaw;
    av.faceCamera(cam.position);
  }
}

function applyOtherLook(ti, seat, yaw) {
  if (ti === myTable || !Number.isFinite(yaw)) return;
  const av = otherAvatars[ti][seat];
  if (av) av.group.rotation.y = restYaw(seat) + yaw;
  const chair = chairsOf(ti)[seat];
  if (chair) chair.rotation.y = restYaw(seat) + yaw;
  if (av) av.faceCamera(cam.position);
  kick();
}

function faceAllAvatars() {
  for (const av of avs) if (av) av.faceCamera(cam.position);
  for (const row of otherAvatars) for (const av of row) if (av) av.faceCamera(cam.position);
}

/* ── 转头同步（椅子 + 人一起转） ──────────────────────────────────── */
setInterval(() => {
  let d = camYaw - myRestYaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const chair = chairsOf(myTable)[EYE_SEAT];
  if (chair) chair.rotation.y = restYaw(EYE_SEAT) + d;
  if (mode !== 'net' || !net || !net.open || !inRoom) return;
  if (Math.abs(d - sentLook) < 0.03) return;
  sentLook = d;
  net.look(+d.toFixed(3));
}, 120);

/* ── 渲染（要动才画） ─────────────────────────────────────────────── */
let dirty = true, rafId = 0;
function frame() {
  rafId = 0;
  if (!dirty) return;
  dirty = false;
  renderer.render(root, cam);
}
function kick() {
  dirty = true;
  if (!rafId) rafId = requestAnimationFrame(frame);
}

/* ── 手牌 ─────────────────────────────────────────────────────────── */
const handMesh = new Map();
const selected = new Set();
let shownHandSig = '';
let handNeedsLayout = false;

const COLOR_ORDER = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };
const VAL_ORDER = { skip: 10, reverse: 11, draw2: 12, wild: 13, wild4: 14 };
function sortHand(cards) {
  return cards.slice().sort((a, b) => {
    if (a.c !== b.c) return (COLOR_ORDER[a.c] ?? 9) - (COLOR_ORDER[b.c] ?? 9);
    const av = VAL_ORDER[a.v] ?? Number(a.v);
    const bv = VAL_ORDER[b.v] ?? Number(b.v);
    return av - bv;
  });
}
function handMaxW() {
  const tanV = Math.tan((cam.fov * Math.PI) / 360);
  return Math.max(0.34, 2 * 0.42 * tanV * cam.aspect * 0.80);
}

function clearHand() {
  while (handGroup.children.length) handGroup.remove(handGroup.children[0]);
  handMesh.clear();
  selected.clear();
}

function buildHand(cards) {
  clearHand();
  const list = sortHand(cards);
  const lay = handLayout(list.length, handMaxW());
  list.forEach((c, i) => {
    const m = makeUnoCard(c);
    handMesh.set(c.id, m);
    handGroup.add(m);
    const L = lay[i];
    m.position.copy(L.pos);
    m.rotation.copy(L.rot);
    m.scale.setScalar(1);
  });
  handNeedsLayout = false;
  kick();
}

function refreshSelection() {
  const cards = sortHand((S && S.hands[me]) || []);
  const lay = handLayout(cards.length, handMaxW());
  cards.forEach((c, i) => {
    const m = handMesh.get(c.id);
    if (!m) return;
    const L = lay[i];
    const p = L.pos.clone();
    if (selected.has(c.id)) p.y += 0.048;
    m.position.copy(p);
    m.rotation.copy(L.rot);
  });
  renderMobileHand();
  kick();
}

/* ── 桌心的牌堆、弃牌、对手牌背 ───────────────────────────────────── */
let pileMeshes = [];
let shownPileKey = '';
const qFlat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const qYaw = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);

function clearPile() {
  for (const m of pileMeshes) if (m.parent) m.parent.remove(m);
  pileMeshes = [];
}

function renderPile() {
  const top = S && S.discard && S.discard.length ? S.discard[S.discard.length - 1] : null;
  const key = top ? top.id + '|' + top.c + '|' + top.v + '|' + (S.color || '') : '';
  if (key === shownPileKey) return;
  shownPileKey = key;
  clearPile();
  if (!top) return;

  /* 牌堆：一摞牌背（只画最上面 8 张，够看就行） */
  const deckN = Math.min(8, (S.deck || []).length);
  const deckPos = PILE.clone().addScaledVector(VIEW, -0.13);
  for (let i = 0; i < deckN; i++) {
    const m = makeUnoBack();
    m.position.copy(deckPos).setY(PILE_Y + i * 0.0032);
    m.quaternion.copy(qYaw(i * 0.21)).multiply(qFlat);
    root.add(m);
    pileMeshes.push(m);
  }

  /* 弃牌顶牌：平躺在桌心，轻轻转一个角度 */
  const discPos = PILE.clone().addScaledVector(VIEW, 0.13);
  const m = makeUnoCard(top);
  m.position.copy(discPos).setY(PILE_Y + 0.004);
  m.quaternion.copy(qYaw((top.id * 2.399) % (Math.PI * 2))).multiply(qFlat);
  root.add(m);
  pileMeshes.push(m);

  /* 牌堆左上角立一个"当前色"小方块，隔着桌子也能看见颜色 */
  const markerGeo = new THREE.PlaneGeometry(0.10, 0.10);
  const markerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(
    { red: 0xc93a30, yellow: 0xe3a400, blue: 0x2e6fb5, green: 0x3a8f4c }[S.color] || 0x232327) });
  const mk = new THREE.Mesh(markerGeo, markerMat);
  mk.position.copy(deckPos).addScaledVector(RIGHT, -0.20).setY(PILE_Y + 0.002);
  mk.quaternion.copy(qFlat);
  root.add(mk);
  pileMeshes.push(mk);
}

const fanGroups = [null, null, null, null];
const fanMeshes = [[], [], [], []];
for (let s = 0; s < 4; s++) {
  const g = new THREE.Group();
  root.add(g);
  fanGroups[s] = g;
}
function buildFan(s, n) {
  const g = fanGroups[s];
  if (!g) return;
  while (g.children.length) g.remove(g.children[0]);
  fanMeshes[s] = [];
  const dir = new THREE.Vector3(Math.cos(SEAT_A[s]), 0, Math.sin(SEAT_A[s]));
  const tang = new THREE.Vector3(-dir.z, 0, dir.x);
  const base = new THREE.Vector3(TABLE.x, 0, TABLE.z).addScaledVector(dir, 0.58);
  const show = Math.min(8, Math.max(1, Math.ceil(n / 2)));
  for (let i = 0; i < show; i++) {
    const m = makeUnoBack();
    const t = show === 1 ? 0 : (i / (show - 1)) * 2 - 1;
    m.position.copy(base).addScaledVector(tang, t * 0.042).setY(PILE_Y + i * 0.0028);
    m.scale.setScalar(0.82);
    m.quaternion.copy(qYaw(t * 0.12)).multiply(qFlat);
    g.add(m);
    fanMeshes[s].push(m);
  }
  kick();
}

/* ── 桌面状态 ─────────────────────────────────────────────────────── */
let S = null;                 // 当前视图（服务器给 / 单机自己算）
let localSt = null;           // 单机规则状态
let me = 0;
let mode = 'local';           // 'local' | 'net'
let myName = '玩家';
let myLook = null;
let roomSeats = [];
let roomCode = '';
let hostId = null;
let myUserId = null;
let inRoom = false;
let net = null;
let botTimer = 0;
let localMoves = 0;
let stageRooms = {};
let pendingWild = null;
let lastEvSig = '';

const $ = (id) => document.getElementById(id);

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), 1600);
}

const CN_COL = { red: '红', yellow: '黄', blue: '蓝', green: '绿', wild: '彩' };
const CN_VAL = { skip: '跳过', reverse: '反转', draw2: '+2', wild: '变色', wild4: '+4' };
function cardLabel(c) {
  return c.c === 'wild' ? (CN_VAL[c.v] || '万能') : CN_COL[c.c] + ' ' + (CN_VAL[c.v] || c.v);
}
function shortLabel(c) {
  const g = { skip: '⊘', reverse: '⇄', draw2: '+2', wild: '✦', wild4: '+4' }[c.v] || c.v;
  return (c.c === 'wild' ? '万能' : CN_COL[c.c]) + g;
}

/* ── 状态应用 ─────────────────────────────────────────────────────── */
function applyState() {
  if (!S) return;
  const playing = S.winner < 0;
  document.documentElement.classList.toggle('uno-playing', playing);
  const inviteOverlay = document.getElementById('campusInviteOverlay');
  if (playing && inviteOverlay) inviteOverlay.hidden = true;
  const hand = S.hands[me] || [];
  const hs = hand.map((c) => c.id).join(',');
  if (hs !== shownHandSig) {
    shownHandSig = hs;
    buildHand(hand);
  }
  ensureMyAvatars();
  for (let s = 0; s < 4; s++) {
    if (s === EYE_SEAT) continue;
    if (avs[s]) {
      const n = (S.hands[s] || []).length;
      avs[s].setCount(n);
      if (fanMeshes[s].length !== Math.min(8, Math.max(1, Math.ceil(n / 2)))) buildFan(s, n);
    }
  }
  renderPile();
  bubbleEvents();
  updateHUD();
  updateButtons();
  if (S.winner >= 0) showResult();
  kick();
}

function bubbleEvents() {
  if (!S || !S.events || !S.events.length) return;
  const e = S.events[S.events.length - 1];
  const sig = JSON.stringify(e);
  if (sig === lastEvSig) return;
  lastEvSig = sig;
  if (e.p == null || e.p === EYE_SEAT) return;
  const av = avs[e.p];
  if (!av) return;
  const who = S.names[e.p] || '';
  let text = '';
  if (e.t === 'play') text = shortLabel(e.card);
  else if (e.t === 'draw') text = '摸牌';
  else if (e.t === 'pass') text = '过牌';
  else if (e.t === 'draw2') text = '罚摸2张';
  else if (e.t === 'skip') text = '被跳过';
  else if (e.t === 'reverse') text = '反转';
  else if (e.t === 'unoCall') text = 'UNO!';
  else if (e.t === 'unoPenalty') text = '罚2张';
  else if (e.t === 'win') text = '赢了';
  if (!text) return;
  av.speak(text);
  clearTimeout(av._t);
  av._t = setTimeout(() => av.speak(''), 1800);
}

function updateHUD() {
  if (!S) return;
  const turnName = S.winner >= 0 ? '本局结束' : `轮到 ${S.names[S.turn]}${S.turn === EYE_SEAT ? '（你）' : ''}`;
  $('phase').textContent = `第 ${S.moves || 0} 手 · ${turnName} · 当前色 ${CN_COL[S.color] || '—'}${S.dir === -1 ? ' · 逆时针' : ''}`;
  $('me').textContent = `${S.names[EYE_SEAT] || myName}　手牌 ${(S.hands[EYE_SEAT] || []).length} 张`;
  const mobilePlayers = $('mobilePlayers');
  if (mobilePlayers && mobileUi.matches) {
    mobilePlayers.replaceChildren();
    for (let seat = 0; seat < 4; seat++) {
      const item = document.createElement('span');
      item.className = 'seat' + (seat === EYE_SEAT ? ' self' : '') + (seat === S.turn && S.winner < 0 ? ' turn' : '');
      item.textContent = `${S.names[seat] || '空位'} · ${(S.hands[seat] || []).length}张`;
      mobilePlayers.appendChild(item);
    }
  }
  $('hint').textContent = S.turn === EYE_SEAT && S.winner < 0
    ? '点牌选中 · 万能牌要先选颜色' : '拖鼠标转头 · 看别桌的人';
  renderMobileHand();
}

function myTurn() {
  return S && S.winner < 0 && S.turn === EYE_SEAT && !$('cover').classList.contains('on');
}
function canPlayView(card) {
  if (!S || !card) return false;
  const hand = S.hands[EYE_SEAT] || [];
  if (S.lockTo != null) return card.id === S.lockTo;
  if (card.v === 'wild') return true;
  if (card.v === 'wild4') return !hand.some((h) => h.c === S.color);
  if (card.c === S.color) return true;
  const top = S.discard && S.discard.length ? S.discard[S.discard.length - 1] : null;
  return !!top && top.c !== 'wild' && top.v === card.v;
}
function updateButtons() {
  const t = !!myTurn();
  const sel = selected.size === 1 ? [...selected][0] : null;
  const card = (t && sel != null && S) ? (S.hands[EYE_SEAT] || []).find((c) => c.id === sel) : null;
  $('bPlay').disabled = !(t && card && canPlayView(card));
  $('bDraw').disabled = !(t && !S.drewThisTurn);
  $('bPass').disabled = !(t && S.drewThisTurn && S.lockTo == null);
  $('bUno').disabled = !(t && (S.hands[EYE_SEAT] || []).length === 2 && !S.uno[EYE_SEAT]);
}

function showResult() {
  if (!S || S.winner < 0) return;
  const box = $('result');
  box.classList.add('on');
  box.textContent = '';
  /* ⚠ 昵称是别人填的，一律 textContent，不拼 innerHTML */
  const title = document.createElement('b');
  title.textContent = `${S.names[S.winner]} 赢下这局`;
  box.appendChild(title);
  box.appendChild(document.createElement('br'));
  box.appendChild(document.createTextNode(
    S.hands.map((h, i) => `${S.names[i]} ${h.length} 张`).join('　')));
  box.appendChild(document.createElement('br'));
  const isHost = mode === 'local' || hostId === myUserId;
  if (isHost) {
    const b = document.createElement('button');
    b.className = 'act primary again';
    b.textContent = '再来一局';
    b.onclick = () => { box.classList.remove('on'); if (mode === 'local') startSolo(); else net.again(); };
    box.appendChild(b);
  } else {
    const p = document.createElement('div');
    p.textContent = '等桌主开下一局';
    p.style.cssText = 'font-size:13px;color:#93a6bd;margin-top:8px';
    box.appendChild(p);
  }
}

/* ── 出牌操作 ─────────────────────────────────────────────────────── */
function sendAct(a) {
  if (mode === 'net') {
    if (!net || !net.open) return toast('连接断了，稍等');
    net.act(a);
    return;
  }
  if (!localSt) return;
  let ev = null;
  if (a.k === 'play') ev = R.playCard(localSt, EYE_SEAT, a.cardId, a.color);
  else if (a.k === 'draw') ev = R.drawOne(localSt, EYE_SEAT);
  else if (a.k === 'pass') ev = R.passTurn(localSt, EYE_SEAT);
  else if (a.k === 'uno') ev = R.callUno(localSt, EYE_SEAT);
  if (!ev) return toast(localSt.lastError || '这个动作现在做不了');
  localMoves++;
  localAfter();
}

function playSelected() {
  if (!myTurn()) return;
  const sel = selected.size === 1 ? [...selected][0] : null;
  if (sel == null) return toast('先点一张牌');
  const card = (S.hands[EYE_SEAT] || []).find((c) => c.id === sel);
  if (!card) return;
  if (!canPlayView(card)) return toast('这张牌现在出不了');
  if (card.c === 'wild') {
    pendingWild = card.id;
    $('colorPick').classList.add('on');
    return;
  }
  sendAct({ k: 'play', cardId: card.id, color: null });
  selected.clear();
  refreshSelection();
}
function drawOne() {
  if (!myTurn()) return;
  sendAct({ k: 'draw' });
}
function passTurn() {
  if (!myTurn()) return;
  sendAct({ k: 'pass' });
}
function callUno() {
  if (!myTurn()) return;
  sendAct({ k: 'uno' });
}

$('bPlay').onclick = playSelected;
$('bDraw').onclick = drawOne;
$('bPass').onclick = passTurn;
$('bUno').onclick = callUno;
for (const b of document.querySelectorAll('.cbtn')) {
  b.onclick = () => {
    const color = b.dataset.color;
    $('colorPick').classList.remove('on');
    if (pendingWild != null) {
      sendAct({ k: 'play', cardId: pendingWild, color });
      pendingWild = null;
      selected.clear();
      refreshSelection();
    }
  };
}

/* ── 单机练习 ─────────────────────────────────────────────────────── */
function localView(st, seat) {
  return {
    names: st.names.slice(),
    hands: st.hands.map((h) => h.slice()),
    deck: st.deck.map(() => null),
    discard: st.discard.slice(-2).map((c, i, a) => (i === a.length - 1 ? c : null)),
    dir: st.dir, turn: st.turn, color: st.color, winner: st.winner,
    uno: st.uno.slice(), lockTo: st.turn === seat ? st.lockTo : null,
    drewThisTurn: st.drewThisTurn, events: st.events.slice(-6), moves: localMoves,
  };
}
function localAfter() {
  if (!localSt) return;
  S = localView(localSt, EYE_SEAT);
  applyState();
  scheduleLocalBot();
}
function scheduleLocalBot() {
  clearTimeout(botTimer);
  if (mode !== 'local' || !localSt || localSt.winner >= 0) return;
  if (localSt.turn === EYE_SEAT) return;
  botTimer = setTimeout(localBotStep, 850);
}
function localBotStep() {
  if (!localSt || localSt.winner >= 0) return;
  const p = localSt.turn;
  if (p === EYE_SEAT) return;
  const hand = localSt.hands[p];
  if (hand.length === 2 && !localSt.uno[p]) {
    R.callUno(localSt, p);
    localAfter();
    return;
  }
  const playable = R.playableCards(localSt);
  if (playable.length) {
    playable.sort((a, b) => {
      const rank = (c) => (c.v === 'wild4' ? 0 : c.v === 'wild' ? 1 : /^[0-9]$/.test(c.v) ? 3 : 2);
      return rank(b) - rank(a) || a.id - b.id;
    });
    const card = playable[0];
    let color = null;
    if (card.c === 'wild') {
      const count = { red: 0, yellow: 0, blue: 0, green: 0 };
      hand.forEach((c) => { if (count[c.c] != null) count[c.c]++; });
      color = R.COLORS.reduce((a, b) => (count[b] > count[a] ? b : a), 'red');
    }
    R.playCard(localSt, p, card.id, color);
    localAfter();
    return;
  }
  R.drawOne(localSt, p);
  if (localSt.lockTo != null) {
    const card = hand.find((c) => c.id === localSt.lockTo);
    let color = null;
    if (card && card.c === 'wild') color = 'red';
    R.playCard(localSt, p, localSt.lockTo, color);
  } else if (localSt.turn === p && localSt.drewThisTurn) {
    R.passTurn(localSt, p);
  }
  localAfter();
}

function startSolo() {
  mode = 'local';
  inRoom = false;
  hideCover();
  myTable = 0;
  TABLE = TABLES[myTable];
  EYE_SEAT = 0;
  resetTableState();
  placeAtTable();
  const nm = myName || '我';
  const names = [nm, '学霸姐', '算法哥', '老丁'];
  roomSeats = names.map((n, i) => ({
    seat: i, name: n, bot: i !== 0, online: true,
    look: i === 0 ? (myLook || MY_FALLBACK) : NPC_LOOK[n],
  }));
  localSt = R.createGame(names, (Date.now() ^ (Math.random() * 1e9)) >>> 0);
  localMoves = 0;
  S = localView(localSt, EYE_SEAT);
  $('result').classList.remove('on');
  applyState();
  scheduleLocalBot();
}

/* ── 联机 ─────────────────────────────────────────────────────────── */
function getToken() {
  try { return localStorage.getItem('mpToken') || ''; } catch (e) { return ''; }
}

let lobbyAttempt = 0, lobbyDeadline = 0, lobbyReconnect = 0;
function showLobbyFailure(message) {
  const box = $('tableList');
  const note = document.createElement('div');
  note.className = 'room-row room-error'; note.setAttribute('role', 'status'); note.textContent = message;
  const retry = document.createElement('button');
  retry.type = 'button'; retry.className = 'room-row'; retry.textContent = '重新加载座位表';
  retry.onclick = () => connectLobby('');
  box.replaceChildren(note, retry);
  $('netHint').textContent = message;
}
function connectLobby(autoCode, quiet = false) {
  const attempt = ++lobbyAttempt;
  clearTimeout(lobbyDeadline); clearTimeout(lobbyReconnect);
  if (net) { try { net.close(); } catch (e) {} }
  net = null;
  const token = getToken();
  if (!token) {
    showLobbyFailure('未登录：请先在校园大厅登录，也可以单机练习');
    return;
  }
  if (!quiet) {
    $('tableList').textContent = '正在取座位表…';
    $('netHint').textContent = '正在连接，最长等待 12 秒';
  }
  let expired = false;
  const current = () => attempt === lobbyAttempt && !expired;
  const reconnect = () => {
    clearTimeout(lobbyReconnect);
    lobbyReconnect = setTimeout(() => { if (attempt === lobbyAttempt && (!net || !net.open)) connectLobby('', true); }, 2500);
  };
  lobbyDeadline = setTimeout(() => {
    if (!current()) return;
    expired = true;
    showLobbyFailure('座位表加载超时，请检查网络后重试');
    if (net) net.close();
    reconnect();
  }, 12000);
  net = connectUno({
    token, code: autoCode || '', stage: STAGE,
    onReady: user => { if (current()) { myUserId = user.id; myName = user.name; } },
    onRoom: m => { if (current()) onRoom(m); },
    onState: m => { if (current()) onState(m); },
    onStage: m => {
      if (!current()) return;
      clearTimeout(lobbyDeadline); clearTimeout(lobbyReconnect);
      $('netHint').textContent = '座位表已更新，点一张桌加入';
      onStage(m);
    },
    onLook: m => { if (current()) onLook(m); },
    onErr: msg => {
      if (!current()) return;
      if (!inRoom) showLobbyFailure(msg || '座位表加载失败，请重试');
      else toast(msg);
    },
    onClose: () => {
      if (!current()) return;
      clearTimeout(lobbyDeadline);
      if (inRoom) backToCover('连接断了');
      showLobbyFailure('座位表连接中断，请检查网络或点击重试');
      reconnect();
    },
  });
  if (!net) { clearTimeout(lobbyDeadline); reconnect(); }
}
window.addEventListener('online', () => { if (!net || !net.open) connectLobby('', true); });

function onStage(m) {
  stageRooms = m.rooms || {};
  renderTableList();
  for (let ti = 0; ti < TABLES.length; ti++) {
    if (ti === myTable) continue;
    const info = stageRooms[TABLES[ti].code];
    syncOtherTable(ti, info ? info.seats : []);
  }
  kick();
}

function onRoom(m) {
  roomCode = m.code;
  me = m.you;
  EYE_SEAT = me;
  myTable = tableOf(roomCode);
  TABLE = TABLES[myTable];
  hostId = m.host;
  roomSeats = m.seats || [];
  inRoom = true;
  mode = 'net';
  hideCover();
  placeAtTable();
  resetTableState();
  updateStartBox();
  ensureMyAvatars();
  kick();
}

function updateStartBox() {
  const box = $('startBox');
  if (!inRoom || S) { box.classList.remove('on'); return; }
  const isHost = hostId === myUserId;
  box.classList.add('on');
  $('startHint').textContent = isHost
    ? '空位由电脑补齐 · 坐满四人也可以再开'
    : '等桌主开局…';
  $('btnStart').hidden = !isHost;
}

function onState(m) {
  roomCode = m.code;
  me = m.you;
  EYE_SEAT = me;
  myTable = tableOf(roomCode);
  TABLE = TABLES[myTable];
  roomSeats = m.seats || [];
  S = m.state;
  inRoom = true;
  mode = 'net';
  $('startBox').classList.remove('on');
  hideCover();
  ensureMyAvatars();
  applyState();
}

function onLook(m) {
  const seat = Number(m.seat);
  if (!Number.isFinite(seat) || seat === EYE_SEAT) return;
  const ti = tableOf(m.code);
  if (ti === myTable) {
    lookDelta[seat] = Number(m.yaw) || 0;
    const av = avs[seat];
    if (av) { av.group.rotation.y = restYaw(seat) + lookDelta[seat]; av.faceCamera(cam.position); }
    const chair = chairsOf(myTable)[seat];
    if (chair) chair.rotation.y = restYaw(seat) + lookDelta[seat];
    kick();
  } else {
    applyOtherLook(ti, seat, Number(m.yaw) || 0);
  }
}

function joinTable(code) {
  if (!net) { connectLobby(code); return; }
  stageRooms = stageRooms || {};
  net.sit(code);
  $('netHint').textContent = `正在坐进 ${code}…`;
}

function backToCover(msg) {
  document.documentElement.classList.remove('uno-playing');
  inRoom = false;
  S = null; localSt = null;
  roomSeats = [];
  shownHandSig = ''; shownPileKey = ''; lastEvSig = '';
  clearPile(); clearHand();
  $('result').classList.remove('on');
  $('startBox').classList.remove('on');
  $('colorPick').classList.remove('on');
  for (let ti = 0; ti < TABLES.length; ti++) if (ti !== myTable) syncOtherTable(ti, []);
  if (msg) toast(msg);
  showCover();
  if (net) { try { net.watch && net.watch(STAGE); } catch (e) {} }
}

function resetTableState() {
  for (let s = 0; s < 4; s++) {
    if (s === EYE_SEAT) continue;
    if (avs[s]) { root.remove(avs[s].group); disposeGroup(avs[s].group); avs[s] = null; avMeta[s] = null; }
    if (fanGroups[s]) { while (fanGroups[s].children.length) fanGroups[s].remove(fanGroups[s].children[0]); fanMeshes[s] = []; }
  }
  lookDelta.fill(0);
  shownHandSig = ''; shownPileKey = ''; lastEvSig = '';
  clearPile(); clearHand();
}

/* ── 房间列表（cover 上三张桌的座位表） ───────────────────────────── */
function renderTableList() {
  const box = $('tableList');
  if (!box) return;
  box.textContent = '';
  for (let i = 0; i < TABLES.length; i++) {
    const t = TABLES[i];
    const info = stageRooms[t.code];
    const seats = info && info.seats ? info.seats.filter(Boolean) : [];
    const humans = seats.filter((s) => !s.bot).length;
    const b = document.createElement('button');
    b.className = 'room-row';
    const left = document.createElement('b');
    left.textContent = `${t.label} · ${t.code}`;
    const right = document.createElement('span');
    const names = seats.map((s) => s.name + (s.bot ? '（电脑）' : '')).join('、');
    right.textContent = !seats.length ? '空闲' : `${seats.length}/4 人` +
      (info.started ? ' · 已开局' : ' · 等待开局') + (names ? ' · ' + names : '');
    if (info && info.started) {
      const em = document.createElement('em');
      em.textContent = '（这桌在打）';
      right.append(em);
    }
    b.append(left, right);
    b.onclick = () => joinTable(t.code);
    box.appendChild(b);
  }
}

/* ── 覆盖层 ───────────────────────────────────────────────────────── */
function hideCover() {
  const c = $('cover');
  c.classList.remove('on');
  c.inert = true;
  c.setAttribute('aria-hidden', 'true');
  $('btnQuit').hidden = false;
}
function showCover() {
  const c = $('cover');
  c.inert = false;
  c.removeAttribute('aria-hidden');
  c.classList.add('on');
  $('btnQuit').hidden = true;
}

function leaveRoom() {
  if (net && inRoom) { try { net.leave(); } catch (e) {} }
  backToCover('');
  if (net) { try { net.watch && net.watch(STAGE); } catch (e) {} }
}

/* ── 鼠标：拖动转头 / 点牌 ─────────────────────────────────────────── */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, mx: 0, my: 0 };
  if (!mobileUi.matches) pickCard(e);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  drag.mx += Math.abs(dx); drag.my += Math.abs(dy);
  if (!drag.moved && drag.mx + drag.my > 5) drag.moved = true;
  if (!drag.moved) return;
  camYaw -= dx * 0.0034;
  camPitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, camPitch - dy * 0.0034));
  applyCam();
  faceAllAvatars();
  kick();
});
window.addEventListener('pointerup', () => { drag = null; });
window.addEventListener('pointercancel', () => { drag = null; });
window.addEventListener('blur', () => { drag = null; });

function pickCard(e) {
  if (!myTurn()) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const hit = ray.intersectObjects(handGroup.children, false)[0];
  if (!hit) return;
  const id = hit.object.userData.card.id;
  const was = selected.has(id);
  selected.clear();
  if (!was) selected.add(id);
  refreshSelection();
  updateButtons();
}

/* ── 手机手牌条 ───────────────────────────────────────────────────── */
function renderMobileHand() {
  const tray = $('mobileHand');
  if (!tray) return;
  const hand = S ? sortHand(S.hands[EYE_SEAT] || []) : [];
  tray.hidden = !mobileUi.matches || !hand.length || $('cover').classList.contains('on');
  if (tray.hidden) return;
  const cards = $('mobileHandCards');
  const canPick = myTurn();
  cards.style.gridTemplateColumns = `repeat(${Math.ceil(hand.length / 2)}, 50px)`;
  const fragment = document.createDocumentFragment();
  hand.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mobile-card';
    b.setAttribute('aria-label', cardLabel(c));
    const face = document.createElement('img');
    face.src = mobileCardFaceUrl(c);
    face.alt = '';
    face.draggable = false;
    b.appendChild(face);
    b.title = cardLabel(c);
    b.setAttribute('aria-pressed', String(selected.has(c.id)));
    b.disabled = !canPick;
    b.onclick = () => {
      selected.clear();
      selected.add(c.id);
      refreshSelection();
      updateButtons();
    };
    fragment.appendChild(b);
  });
  cards.replaceChildren(fragment);
  $('mobileHandStatus').textContent = canPick ? '点一张牌再按「出牌」' : '等待轮到你';
}

/* ── 开张 ─────────────────────────────────────────────────────────── */
await loadUnoTextures();

const Q = new URLSearchParams(location.search);
myName = (Q.get('name') || localStorage.getItem('mpNickname') || '玩家').slice(0, 12);

if (mobileUi.matches) {
  $('hint').textContent = '点牌选中 · 手牌条在下方';
}

$('btnSolo').onclick = () => startSolo();
$('btnDdz').onclick = () => {
  const name = encodeURIComponent(myName || '玩家');
  /* 本页可能挂在 /ddz3d/uno3d/ 或 /uno3d/ 下，退到所在目录的上一级 */
  const base = location.pathname.replace(/uno3d\/[^/]*$/, '');
  location.href = `${base}?name=${name}`;
};
$('btnStart').onclick = () => { if (net && inRoom) net.start(); };
$('btnQuit').onclick = () => leaveRoom();

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (inRoom) leaveRoom();
    if (window.parent !== window) { try { parent.postMessage({ px: 'uno-exit' }, '*'); } catch (err) {} }
  }
});

window.addEventListener('resize', () => {
  const portraitChanged = lastPortraitView !== portraitView();
  lastPortraitView = portraitView();
  cam.fov = portraitView() ? 85 : 64;
  cam.aspect = window.innerWidth / window.innerHeight;
  cam.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  handGroup.visible = !mobileUi.matches;
  if (portraitChanged) { placeAtTable(); ensureMyAvatars(); }
  if (S) { buildHand(S.hands[EYE_SEAT] || []); refreshSelection(); }
  renderMobileHand();
  kick();
});

/* 登录了就先把门口座位表接起来；带 ?room= 的直接坐下 */
const autoRoom = (Q.get('room') || '').toUpperCase();
if (getToken()) {
  connectLobby(TABLES.some((t) => t.code === autoRoom) ? autoRoom : '');
} else {
  showLobbyFailure('未登录：可以单机练习；登录校园后回这里就能进教室联机');
}

/* 调试口：验收时用，不影响正常玩 */
window.__uno3d = {
  get S() { return S; },
  get table() { return myTable; },
  get seat() { return EYE_SEAT; },
  cam, root, handGroup, selected,
  finish() { renderer.render(root, cam); },
  pick(x, y) { pickCard({ clientX: x, clientY: y }); return selected.size; },
};
